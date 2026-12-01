import mongoose from 'mongoose';
import { Inventory } from '../models/Inventory';
import { Product } from '../models/Product';
import { PurchaseInvoice } from '../models/PurchaseInvoice';
import { PurchaseOrder } from '../models/PurchaseOrder';
import { StockMovement } from '../models/StockMovement';
import { Supplier } from '../models/Supplier';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, generateDocNumber, PaginationParams, roundCurrency } from '../utils/pagination';
import { withOptionalTransaction } from '../utils/transaction';

export async function createPurchaseOrder(
  input: {
    supplierId: string;
    status?: 'draft' | 'ordered';
    expectedDeliveryDate?: string;
    notes?: string;
    items: Array<{
      productId: string;
      orderedQuantity: number;
      unitCost: number;
      taxRate?: number;
    }>;
  },
  adminUserId: string
) {
  const supplier = await Supplier.findById(input.supplierId).lean();
  if (!supplier || !supplier.isActive) {
    throw new AppError('Supplier not found or inactive', 404, 'SUPPLIER_NOT_FOUND');
  }

  // Merge duplicate product lines
  const lineMap = new Map<
    string,
    { orderedQuantity: number; unitCost: number; taxRate?: number }
  >();
  for (const item of input.items) {
    const existing = lineMap.get(item.productId);
    if (existing) {
      existing.orderedQuantity += item.orderedQuantity;
      existing.unitCost = item.unitCost;
      if (item.taxRate !== undefined) existing.taxRate = item.taxRate;
    } else {
      lineMap.set(item.productId, { ...item });
    }
  }

  const productIds = Array.from(lineMap.keys());
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  if (products.length !== productIds.length) {
    throw new AppError('One or more products not found', 400, 'INVALID_PRODUCT');
  }
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let subtotal = 0;
  let taxTotal = 0;

  const poItems = productIds.map((productId) => {
    const product = productMap.get(productId)!;
    const entry = lineMap.get(productId)!;
    const unitCost = roundCurrency(entry.unitCost);
    const taxRate = entry.taxRate ?? product.taxRate;
    const lineSubtotal = roundCurrency(unitCost * entry.orderedQuantity);
    const lineTax = roundCurrency((lineSubtotal * taxRate) / 100);
    const lineTotal = roundCurrency(lineSubtotal + lineTax);

    subtotal = roundCurrency(subtotal + lineSubtotal);
    taxTotal = roundCurrency(taxTotal + lineTax);

    return {
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      orderedQuantity: entry.orderedQuantity,
      receivedQuantity: 0,
      unitCost,
      taxRate,
      lineSubtotal,
      lineTax,
      lineTotal,
    };
  });

  const status = input.status ?? 'ordered';

  const po = await PurchaseOrder.create({
    poNumber: generateDocNumber('PO'),
    supplierId: supplier._id,
    items: poItems,
    subtotal,
    taxTotal,
    totalAmount: roundCurrency(subtotal + taxTotal),
    status,
    orderedAt: status === 'ordered' ? new Date() : undefined,
    expectedDeliveryDate: input.expectedDeliveryDate
      ? new Date(input.expectedDeliveryDate)
      : undefined,
    notes: input.notes ?? '',
    createdBy: adminUserId,
  });

  return getPurchaseOrderById(po._id.toString());
}

export async function listPurchaseOrders(
  params: PaginationParams,
  filters: { status?: string; supplierId?: string } = {}
) {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  if (filters.supplierId) query.supplierId = filters.supplierId;
  if (params.search) {
    query.poNumber = { $regex: params.search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    PurchaseOrder.find(query)
      .populate('supplierId', 'businessName contactName phone email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    PurchaseOrder.countDocuments(query),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function getPurchaseOrderById(poId: string) {
  const po = await PurchaseOrder.findById(poId)
    .populate('supplierId', 'businessName contactName phone email address taxId')
    .populate('createdBy', 'name email')
    .lean();

  if (!po) {
    throw new AppError('Purchase order not found', 404, 'NOT_FOUND');
  }

  const purchaseInvoices = await PurchaseInvoice.find({ purchaseOrderId: po._id })
    .sort({ createdAt: -1 })
    .lean();

  return {
    ...po,
    purchaseInvoices,
  };
}

export async function submitPurchaseOrder(poId: string) {
  const updated = await PurchaseOrder.findOneAndUpdate(
    { _id: poId, status: 'draft' },
    { $set: { status: 'ordered', orderedAt: new Date() } },
    { new: true }
  );

  if (!updated) {
    const existing = await PurchaseOrder.findById(poId).lean();
    if (!existing) throw new AppError('Purchase order not found', 404, 'NOT_FOUND');
    throw new AppError(
      `Only draft purchase orders can be submitted (current status: '${existing.status}')`,
      409,
      'INVALID_PO_STATUS'
    );
  }

  return getPurchaseOrderById(poId);
}

export async function cancelPurchaseOrder(poId: string) {
  const updated = await PurchaseOrder.findOneAndUpdate(
    { _id: poId, status: { $in: ['draft', 'ordered'] } },
    { $set: { status: 'cancelled' } },
    { new: true }
  );

  if (!updated) {
    const existing = await PurchaseOrder.findById(poId).lean();
    if (!existing) throw new AppError('Purchase order not found', 404, 'NOT_FOUND');
    throw new AppError(
      `Cannot cancel purchase order with status '${existing.status}'`,
      409,
      'INVALID_PO_STATUS'
    );
  }

  return getPurchaseOrderById(poId);
}

export async function receivePurchaseOrderGoods(
  poId: string,
  input: {
    supplierInvoiceNumber: string;
    invoiceDate?: string;
    notes?: string;
    items: Array<{ productId: string; receivedQuantity: number }>;
  },
  adminUserId: string
) {
  return withOptionalTransaction(async (session) => {
    const po = await PurchaseOrder.findById(poId, null, session ? { session } : undefined);
    if (!po) {
      throw new AppError('Purchase order not found', 404, 'NOT_FOUND');
    }

    if (!['ordered', 'partially_received'].includes(po.status)) {
      throw new AppError(
        `Cannot receive goods for purchase order with status '${po.status}'`,
        409,
        'INVALID_PO_STATUS'
      );
    }

    const dupInvoice = await PurchaseInvoice.findOne(
      {
        supplierId: po.supplierId,
        supplierInvoiceNumber: input.supplierInvoiceNumber.trim(),
      },
      null,
      session ? { session } : undefined
    ).lean();
    if (dupInvoice) {
      throw new AppError(
        `Supplier invoice '${input.supplierInvoiceNumber}' already recorded for this supplier`,
        409,
        'DUPLICATE_PURCHASE_INVOICE'
      );
    }

    const receiveMap = new Map<string, number>();
    for (const entry of input.items) {
      receiveMap.set(
        entry.productId,
        (receiveMap.get(entry.productId) ?? 0) + entry.receivedQuantity
      );
    }

    const poItemMap = new Map(po.items.map((item) => [item.productId.toString(), item]));
    for (const [productId, qty] of receiveMap.entries()) {
      const poItem = poItemMap.get(productId);
      if (!poItem) {
        throw new AppError(`Product ${productId} is not part of this purchase order`, 400, 'INVALID_PRODUCT');
      }
      const remaining = poItem.orderedQuantity - poItem.receivedQuantity;
      if (qty > remaining) {
        throw new AppError(
          `Cannot receive ${qty} for ${poItem.productName} (${poItem.sku}); remaining ordered quantity is ${remaining}`,
          400,
          'EXCEEDS_ORDERED_QUANTITY'
        );
      }
    }

    let invoiceSubtotal = 0;
    let invoiceTaxTotal = 0;
    const invoiceItems: Array<{
      productId: mongoose.Types.ObjectId;
      productName: string;
      sku: string;
      quantity: number;
      unitCost: number;
      taxRate: number;
      lineSubtotal: number;
      lineTax: number;
      lineTotal: number;
    }> = [];

    const invIncrements: Array<{
      productId: mongoose.Types.ObjectId;
      qty: number;
      previousPhysical: number;
      newPhysical: number;
      reserved: number;
    }> = [];

    try {
      for (const poItem of po.items) {
        const qty = receiveMap.get(poItem.productId.toString()) ?? 0;
        if (qty <= 0) continue;

        poItem.receivedQuantity += qty;

        const lineSubtotal = roundCurrency(poItem.unitCost * qty);
        const lineTax = roundCurrency((lineSubtotal * poItem.taxRate) / 100);
        const lineTotal = roundCurrency(lineSubtotal + lineTax);

        invoiceSubtotal = roundCurrency(invoiceSubtotal + lineSubtotal);
        invoiceTaxTotal = roundCurrency(invoiceTaxTotal + lineTax);

        invoiceItems.push({
          productId: poItem.productId,
          productName: poItem.productName,
          sku: poItem.sku,
          quantity: qty,
          unitCost: poItem.unitCost,
          taxRate: poItem.taxRate,
          lineSubtotal,
          lineTax,
          lineTotal,
        });

        const updatedInv = await Inventory.findOneAndUpdate(
          { productId: poItem.productId },
          { $inc: { physicalQuantity: qty } },
          { new: true, upsert: true, session: session || undefined }
        );

        invIncrements.push({
          productId: poItem.productId,
          qty,
          previousPhysical: updatedInv.physicalQuantity - qty,
          newPhysical: updatedInv.physicalQuantity,
          reserved: updatedInv.reservedQuantity,
        });
      }

      const allReceived = po.items.every((item) => item.receivedQuantity >= item.orderedQuantity);
      po.status = allReceived ? 'received' : 'partially_received';
      await po.save(session ? { session } : undefined);

      const [purchaseInvoice] = await PurchaseInvoice.create(
        [
          {
            supplierInvoiceNumber: input.supplierInvoiceNumber.trim(),
            purchaseOrderId: po._id,
            supplierId: po.supplierId,
            items: invoiceItems,
            subtotal: invoiceSubtotal,
            taxTotal: invoiceTaxTotal,
            totalAmount: roundCurrency(invoiceSubtotal + invoiceTaxTotal),
            invoiceDate: input.invoiceDate ? new Date(input.invoiceDate) : new Date(),
            receivedBy: adminUserId,
            notes: input.notes ?? '',
          },
        ],
        session ? { session } : {}
      );

      await StockMovement.insertMany(
        invIncrements.map((inc) => ({
          productId: inc.productId,
          movementType: 'purchase_received',
          quantity: inc.qty,
          physicalDelta: inc.qty,
          reservedDelta: 0,
          previousPhysical: inc.previousPhysical,
          newPhysical: inc.newPhysical,
          previousReserved: inc.reserved,
          newReserved: inc.reserved,
          referenceType: 'PurchaseOrder',
          referenceId: po._id,
          referenceNumber: `${po.poNumber} / ${purchaseInvoice.supplierInvoiceNumber}`,
          performedBy: adminUserId,
          notes: `Goods received against ${po.poNumber}`,
        })),
        session ? { session } : {}
      );

      return {
        purchaseOrder: await getPurchaseOrderById(po._id.toString()),
        purchaseInvoice: purchaseInvoice.toObject(),
      };
    } catch (error) {
      if (!session && invIncrements.length > 0) {
        for (const inc of invIncrements) {
          await Inventory.updateOne(
            { productId: inc.productId },
            { $inc: { physicalQuantity: -inc.qty } }
          ).catch(() => undefined);
        }
      }
      throw error;
    }
  });
}

export async function listPurchaseInvoices(params: PaginationParams) {
  const query: Record<string, unknown> = {};
  if (params.search) {
    query.supplierInvoiceNumber = { $regex: params.search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    PurchaseInvoice.find(query)
      .populate('supplierId', 'businessName contactName email')
      .populate('purchaseOrderId', 'poNumber status')
      .populate('receivedBy', 'name email')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    PurchaseInvoice.countDocuments(query),
  ]);

  return buildPaginatedResponse(items, total, params);
}
