import mongoose from 'mongoose';
import { Customer } from '../models/Customer';
import { Inventory } from '../models/Inventory';
import { IOrder, Order } from '../models/Order';
import { Product } from '../models/Product';
import { StockMovement } from '../models/StockMovement';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, generateDocNumber, PaginationParams, roundCurrency } from '../utils/pagination';
import { withOptionalTransaction } from '../utils/transaction';

interface Viewer {
  id: string;
  role: 'admin' | 'salesman' | 'customer';
}

export async function createOrder(
  input: {
    customerId: string;
    items: Array<{ productId: string; quantity: number }>;
    notes?: string;
  },
  actor: Viewer
) {
  const customer = await Customer.findById(input.customerId).lean();
  if (!customer || !customer.isActive) {
    throw new AppError('Customer not found or inactive', 404, 'CUSTOMER_NOT_FOUND');
  }

  if (actor.role === 'salesman') {
    if (!customer.assignedSalesmanId || customer.assignedSalesmanId.toString() !== actor.id) {
      throw new AppError(
        'You can only book orders for customers assigned to you',
        403,
        'FORBIDDEN'
      );
    }
  } else if (actor.role !== 'admin') {
    throw new AppError('Only salesmen or administrators can book orders', 403, 'FORBIDDEN');
  }

  // Merge duplicate product entries in the payload
  const mergedQuantities = new Map<string, number>();
  for (const item of input.items) {
    mergedQuantities.set(
      item.productId,
      (mergedQuantities.get(item.productId) ?? 0) + item.quantity
    );
  }

  const productIds = Array.from(mergedQuantities.keys());
  const products = await Product.find({ _id: { $in: productIds }, isActive: true }).lean();
  if (products.length !== productIds.length) {
    throw new AppError('One or more products were not found or are inactive', 400, 'INVALID_PRODUCT');
  }
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let subtotal = 0;
  let taxTotal = 0;

  const orderItems = productIds.map((productId) => {
    const product = productMap.get(productId)!;
    const quantity = mergedQuantities.get(productId)!;
    const unitPrice = roundCurrency(product.sellingPrice);
    const taxRate = product.taxRate;
    const lineSubtotal = roundCurrency(unitPrice * quantity);
    const lineTax = roundCurrency((lineSubtotal * taxRate) / 100);
    const lineTotal = roundCurrency(lineSubtotal + lineTax);

    subtotal = roundCurrency(subtotal + lineSubtotal);
    taxTotal = roundCurrency(taxTotal + lineTax);

    return {
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      quantity,
      approvedQuantity: 0,
      unitPrice,
      taxRate,
      lineSubtotal,
      lineTax,
      lineTotal,
    };
  });

  const totalAmount = roundCurrency(subtotal + taxTotal);
  const salesmanId =
    actor.role === 'salesman'
      ? actor.id
      : customer.assignedSalesmanId?.toString() || actor.id;

  const order = await Order.create({
    orderNumber: generateDocNumber('ORD'),
    customerId: customer._id,
    salesmanId,
    items: orderItems,
    subtotal,
    taxTotal,
    totalAmount,
    status: 'pending',
    notes: input.notes ?? '',
  });

  return getOrderById(order._id.toString(), actor);
}

export async function listOrders(
  params: PaginationParams,
  viewer: Viewer,
  filters: { status?: string; customerId?: string } = {}
) {
  const query: Record<string, unknown> = {};

  if (viewer.role === 'salesman') {
    query.salesmanId = viewer.id;
  } else if (viewer.role === 'customer') {
    const customer = await Customer.findOne({ userId: viewer.id }).lean();
    if (!customer) {
      return buildPaginatedResponse([], 0, params);
    }
    query.customerId = customer._id;
  }

  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.customerId && viewer.role === 'admin') {
    query.customerId = filters.customerId;
  }
  if (params.search) {
    query.orderNumber = { $regex: params.search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    Order.find(query)
      .populate('customerId', 'businessName contactName phone email address')
      .populate('salesmanId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    Order.countDocuments(query),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function getOrderById(orderId: string, viewer: Viewer) {
  const order = await Order.findById(orderId)
    .populate('customerId', 'businessName contactName phone email address userId')
    .populate('salesmanId', 'name email phone')
    .populate('approvedBy', 'name email')
    .lean();

  if (!order) {
    throw new AppError('Order not found', 404, 'NOT_FOUND');
  }

  if (viewer.role === 'salesman') {
    const salesmanRef = (order.salesmanId as unknown as { _id: mongoose.Types.ObjectId })._id.toString();
    if (salesmanRef !== viewer.id) {
      throw new AppError('You do not have access to this order', 403, 'FORBIDDEN');
    }
  } else if (viewer.role === 'customer') {
    const customerUserId = (order.customerId as unknown as { userId?: mongoose.Types.ObjectId })?.userId?.toString();
    if (customerUserId !== viewer.id) {
      throw new AppError('You do not have access to this order', 403, 'FORBIDDEN');
    }
  }

  // Attach current inventory snapshot for admin/salesman visibility
  const productIds = order.items.map((i) => i.productId);
  const inventories = await Inventory.find({ productId: { $in: productIds } }).lean();
  const invMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv]));

  const itemsWithStock = order.items.map((item) => {
    const inv = invMap.get(item.productId.toString());
    const physicalQuantity = inv?.physicalQuantity ?? 0;
    const reservedQuantity = inv?.reservedQuantity ?? 0;
    return {
      ...item,
      currentStock: {
        physicalQuantity,
        reservedQuantity,
        availableQuantity: Math.max(0, physicalQuantity - reservedQuantity),
      },
    };
  });

  return {
    ...order,
    items: itemsWithStock,
  };
}

export async function approveOrder(
  orderId: string,
  input: { items?: Array<{ productId: string; approvedQuantity: number }> },
  adminUserId: string
) {
  return withOptionalTransaction(async (session) => {
    const order = await Order.findById(orderId, null, session ? { session } : undefined);
    if (!order) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }
    if (order.status !== 'pending') {
      throw new AppError(
        `Order cannot be approved because current status is '${order.status}'`,
        409,
        'INVALID_ORDER_STATUS'
      );
    }

    const approvedMap = new Map<string, number>();
    if (input.items && input.items.length > 0) {
      for (const entry of input.items) {
        approvedMap.set(entry.productId, entry.approvedQuantity);
      }
    }

    let isPartial = false;
    let totalApprovedCount = 0;
    let newSubtotal = 0;
    let newTaxTotal = 0;

    const updatedItems = order.items.map((item) => {
      const requested = item.quantity;
      const approvedQty = input.items
        ? approvedMap.get(item.productId.toString()) ?? 0
        : requested;

      if (approvedQty < 0 || approvedQty > requested) {
        throw new AppError(
          `Approved quantity for ${item.sku} must be between 0 and ${requested}`,
          400,
          'INVALID_APPROVED_QUANTITY'
        );
      }

      if (approvedQty < requested) {
        isPartial = true;
      }
      totalApprovedCount += approvedQty;

      const lineSubtotal = roundCurrency(item.unitPrice * approvedQty);
      const lineTax = roundCurrency((lineSubtotal * item.taxRate) / 100);
      const lineTotal = roundCurrency(lineSubtotal + lineTax);

      newSubtotal = roundCurrency(newSubtotal + lineSubtotal);
      newTaxTotal = roundCurrency(newTaxTotal + lineTax);

      return {
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        approvedQuantity: approvedQty,
        unitPrice: item.unitPrice,
        taxRate: item.taxRate,
        lineSubtotal,
        lineTax,
        lineTotal,
      };
    });

    if (totalApprovedCount === 0) {
      throw new AppError(
        'At least one item must have an approved quantity greater than 0. Use reject instead.',
        400,
        'ZERO_APPROVED_QUANTITY'
      );
    }

    const newTotalAmount = roundCurrency(newSubtotal + newTaxTotal);
    const targetStatus: IOrder['status'] = isPartial ? 'partially_approved' : 'approved';

    // Reserve stock atomically per item; track reservations for rollback in standalone mode
    const reservedSoFar: Array<{
      productId: mongoose.Types.ObjectId;
      qty: number;
      previousPhysical: number;
      previousReserved: number;
      newReserved: number;
    }> = [];

    try {
      for (const item of updatedItems) {
        if (item.approvedQuantity === 0) continue;

        const updatedInv = await Inventory.findOneAndUpdate(
          {
            productId: item.productId,
            $expr: {
              $gte: [
                { $subtract: ['$physicalQuantity', '$reservedQuantity'] },
                item.approvedQuantity,
              ],
            },
          },
          { $inc: { reservedQuantity: item.approvedQuantity } },
          { new: true, session: session || undefined }
        );

        if (!updatedInv) {
          const currentInv = await Inventory.findOne({ productId: item.productId }).lean();
          const available = currentInv
            ? Math.max(0, currentInv.physicalQuantity - currentInv.reservedQuantity)
            : 0;
          throw new AppError(
            `Insufficient available stock for ${item.productName} (${item.sku}). Requested: ${item.approvedQuantity}, Available: ${available}`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }

        reservedSoFar.push({
          productId: item.productId,
          qty: item.approvedQuantity,
          previousPhysical: updatedInv.physicalQuantity,
          previousReserved: updatedInv.reservedQuantity - item.approvedQuantity,
          newReserved: updatedInv.reservedQuantity,
        });
      }

      const claimedOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: 'pending' },
        {
          $set: {
            items: updatedItems,
            subtotal: newSubtotal,
            taxTotal: newTaxTotal,
            totalAmount: newTotalAmount,
            status: targetStatus,
            approvedBy: adminUserId,
            approvedAt: new Date(),
          },
        },
        { new: true, session: session || undefined }
      );

      if (!claimedOrder) {
        throw new AppError('Order was already processed by another request', 409, 'ORDER_CONFLICT');
      }

      if (reservedSoFar.length > 0) {
        await StockMovement.insertMany(
          reservedSoFar.map((r) => ({
            productId: r.productId,
            movementType: 'order_reserved',
            quantity: r.qty,
            physicalDelta: 0,
            reservedDelta: r.qty,
            previousPhysical: r.previousPhysical,
            newPhysical: r.previousPhysical,
            previousReserved: r.previousReserved,
            newReserved: r.newReserved,
            referenceType: 'Order',
            referenceId: claimedOrder._id,
            referenceNumber: claimedOrder.orderNumber,
            performedBy: adminUserId,
            notes: `Reserved stock for ${claimedOrder.orderNumber}`,
          })),
          session ? { session } : {}
        );
      }

      return getOrderById(claimedOrder._id.toString(), { id: adminUserId, role: 'admin' });
    } catch (error) {
      if (!session && reservedSoFar.length > 0) {
        for (const r of reservedSoFar) {
          await Inventory.updateOne(
            { productId: r.productId, reservedQuantity: { $gte: r.qty } },
            { $inc: { reservedQuantity: -r.qty } }
          ).catch(() => undefined);
        }
      }
      throw error;
    }
  });
}

export async function rejectOrder(orderId: string, reason: string, adminUserId: string) {
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: 'pending' },
    {
      $set: {
        status: 'rejected',
        rejectionReason: reason,
        approvedBy: adminUserId,
        approvedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Order.findById(orderId).lean();
    if (!existing) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }
    throw new AppError(
      `Only pending orders can be rejected (current status: '${existing.status}')`,
      409,
      'INVALID_ORDER_STATUS'
    );
  }

  return getOrderById(updated._id.toString(), { id: adminUserId, role: 'admin' });
}

export async function cancelOrder(orderId: string, reason: string | undefined, actor: Viewer) {
  return withOptionalTransaction(async (session) => {
    const existing = await Order.findById(orderId, null, session ? { session } : undefined);
    if (!existing) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }

    if (actor.role === 'salesman') {
      if (existing.salesmanId.toString() !== actor.id) {
        throw new AppError('You can only cancel your own orders', 403, 'FORBIDDEN');
      }
      if (existing.status !== 'pending') {
        throw new AppError('Salesmen can only cancel pending orders', 403, 'FORBIDDEN');
      }
    } else if (actor.role !== 'admin') {
      throw new AppError('Unauthorized to cancel orders', 403, 'FORBIDDEN');
    }

    if (!['pending', 'approved', 'partially_approved'].includes(existing.status)) {
      throw new AppError(
        `Order cannot be cancelled when status is '${existing.status}'`,
        409,
        'INVALID_ORDER_STATUS'
      );
    }

    const claimed = await Order.findOneAndUpdate(
      { _id: orderId, status: { $in: ['pending', 'approved', 'partially_approved'] } },
      {
        $set: {
          status: 'cancelled',
          cancellationReason: reason || 'Cancelled',
          cancelledBy: actor.id,
          cancelledAt: new Date(),
        },
      },
      { new: false, session: session || undefined }
    );

    if (!claimed) {
      throw new AppError('Order state changed concurrently', 409, 'ORDER_CONFLICT');
    }

    // Release reserved stock if it had already been approved
    if (claimed.status === 'approved' || claimed.status === 'partially_approved') {
      for (const item of claimed.items) {
        if (item.approvedQuantity <= 0) continue;

        const updatedInv = await Inventory.findOneAndUpdate(
          { productId: item.productId, reservedQuantity: { $gte: item.approvedQuantity } },
          { $inc: { reservedQuantity: -item.approvedQuantity } },
          { new: true, session: session || undefined }
        );

        if (updatedInv) {
          await StockMovement.create(
            [
              {
                productId: item.productId,
                movementType: 'order_reservation_released',
                quantity: item.approvedQuantity,
                physicalDelta: 0,
                reservedDelta: -item.approvedQuantity,
                previousPhysical: updatedInv.physicalQuantity,
                newPhysical: updatedInv.physicalQuantity,
                previousReserved: updatedInv.reservedQuantity + item.approvedQuantity,
                newReserved: updatedInv.reservedQuantity,
                referenceType: 'Order',
                referenceId: claimed._id,
                referenceNumber: claimed.orderNumber,
                performedBy: actor.id,
                notes: `Released reservation on cancellation of ${claimed.orderNumber}`,
              },
            ],
            session ? { session } : undefined
          );
        }
      }
    }

    return getOrderById(orderId, actor);
  });
}

export async function dispatchOrder(
  orderId: string,
  details: { carrier: string; trackingNumber?: string; vehicleNumber?: string; notes?: string },
  adminUserId: string
) {
  return withOptionalTransaction(async (session) => {
    const existing = await Order.findById(orderId, null, session ? { session } : undefined);
    if (!existing) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }

    if (!['approved', 'partially_approved'].includes(existing.status)) {
      throw new AppError(
        `Order cannot be dispatched because current status is '${existing.status}'`,
        409,
        'INVALID_ORDER_STATUS'
      );
    }

    const previousStatus = existing.status;

    const claimed = await Order.findOneAndUpdate(
      { _id: orderId, status: { $in: ['approved', 'partially_approved'] } },
      {
        $set: {
          status: 'dispatched',
          dispatchDetails: {
            dispatchedBy: adminUserId,
            dispatchedAt: new Date(),
            carrier: details.carrier,
            trackingNumber: details.trackingNumber ?? '',
            vehicleNumber: details.vehicleNumber ?? '',
            notes: details.notes ?? '',
          },
        },
      },
      { new: true, session: session || undefined }
    );

    if (!claimed) {
      throw new AppError('Order already dispatched or status changed', 409, 'DUPLICATE_DISPATCH');
    }

    const dispatchedSoFar: Array<{
      productId: mongoose.Types.ObjectId;
      qty: number;
      previousPhysical: number;
      newPhysical: number;
      previousReserved: number;
      newReserved: number;
    }> = [];

    try {
      for (const item of claimed.items) {
        if (item.approvedQuantity <= 0) continue;

        const updatedInv = await Inventory.findOneAndUpdate(
          {
            productId: item.productId,
            physicalQuantity: { $gte: item.approvedQuantity },
            reservedQuantity: { $gte: item.approvedQuantity },
          },
          {
            $inc: {
              physicalQuantity: -item.approvedQuantity,
              reservedQuantity: -item.approvedQuantity,
            },
          },
          { new: true, session: session || undefined }
        );

        if (!updatedInv) {
          throw new AppError(
            `Inventory mismatch while dispatching ${item.productName} (${item.sku})`,
            409,
            'INVENTORY_MISMATCH'
          );
        }

        dispatchedSoFar.push({
          productId: item.productId,
          qty: item.approvedQuantity,
          previousPhysical: updatedInv.physicalQuantity + item.approvedQuantity,
          newPhysical: updatedInv.physicalQuantity,
          previousReserved: updatedInv.reservedQuantity + item.approvedQuantity,
          newReserved: updatedInv.reservedQuantity,
        });
      }

      if (dispatchedSoFar.length > 0) {
        await StockMovement.insertMany(
          dispatchedSoFar.map((d) => ({
            productId: d.productId,
            movementType: 'order_dispatched',
            quantity: d.qty,
            physicalDelta: -d.qty,
            reservedDelta: -d.qty,
            previousPhysical: d.previousPhysical,
            newPhysical: d.newPhysical,
            previousReserved: d.previousReserved,
            newReserved: d.newReserved,
            referenceType: 'Order',
            referenceId: claimed._id,
            referenceNumber: claimed.orderNumber,
            performedBy: adminUserId,
            notes: `Dispatched ${claimed.orderNumber} via ${details.carrier}`,
          })),
          session ? { session } : {}
        );
      }

      return getOrderById(orderId, { id: adminUserId, role: 'admin' });
    } catch (error) {
      if (!session) {
        for (const d of dispatchedSoFar) {
          await Inventory.updateOne(
            { productId: d.productId },
            { $inc: { physicalQuantity: d.qty, reservedQuantity: d.qty } }
          ).catch(() => undefined);
        }
        await Order.updateOne(
          { _id: orderId, status: 'dispatched' },
          { $set: { status: previousStatus }, $unset: { dispatchDetails: 1 } }
        ).catch(() => undefined);
      }
      throw error;
    }
  });
}

export async function deliverOrder(
  orderId: string,
  details: { receivedBy: string; confirmationNotes?: string },
  adminUserId: string
) {
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: 'dispatched' },
    {
      $set: {
        status: 'delivered',
        deliveryDetails: {
          deliveredBy: adminUserId,
          deliveredAt: new Date(),
          receivedBy: details.receivedBy,
          confirmationNotes: details.confirmationNotes ?? '',
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Order.findById(orderId).lean();
    if (!existing) {
      throw new AppError('Order not found', 404, 'NOT_FOUND');
    }
    throw new AppError(
      `Only dispatched orders can be marked delivered (current status: '${existing.status}')`,
      409,
      'INVALID_ORDER_STATUS'
    );
  }

  return getOrderById(orderId, { id: adminUserId, role: 'admin' });
}
