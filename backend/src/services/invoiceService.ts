import mongoose from 'mongoose';
import { Customer } from '../models/Customer';
import { Order } from '../models/Order';
import { SalesInvoice } from '../models/SalesInvoice';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, generateDocNumber, PaginationParams, roundCurrency } from '../utils/pagination';

interface Viewer {
  id: string;
  role: 'admin' | 'salesman' | 'customer';
}

export async function generateSalesInvoice(
  input: { orderId: string; dueDate?: string; notes?: string },
  adminUserId: string
) {
  const order = await Order.findById(input.orderId).lean();
  if (!order) {
    throw new AppError('Order not found', 404, 'NOT_FOUND');
  }

  if (!['dispatched', 'delivered'].includes(order.status)) {
    throw new AppError(
      `Sales invoice can only be generated after dispatch (current order status: '${order.status}')`,
      409,
      'ORDER_NOT_DISPATCHED'
    );
  }

  const existingInvoice = await SalesInvoice.findOne({ orderId: order._id }).lean();
  if (existingInvoice) {
    throw new AppError(
      `Invoice ${existingInvoice.invoiceNumber} has already been generated for this order`,
      409,
      'DUPLICATE_INVOICE'
    );
  }

  const invoiceItems = order.items
    .filter((item) => item.approvedQuantity > 0)
    .map((item) => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      quantity: item.approvedQuantity,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      lineSubtotal: item.lineSubtotal,
      lineTax: item.lineTax,
      lineTotal: item.lineTotal,
    }));

  const totalAmount = roundCurrency(order.totalAmount);

  const invoice = await SalesInvoice.create({
    invoiceNumber: generateDocNumber('INV'),
    orderId: order._id,
    customerId: order.customerId,
    items: invoiceItems,
    subtotal: roundCurrency(order.subtotal),
    taxTotal: roundCurrency(order.taxTotal),
    totalAmount,
    paidAmount: 0,
    outstandingAmount: totalAmount,
    paymentStatus: 'unpaid',
    invoiceDate: new Date(),
    dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
    issuedBy: adminUserId,
    notes: input.notes ?? '',
  });

  return getSalesInvoiceById(invoice._id.toString(), { id: adminUserId, role: 'admin' });
}

export async function listSalesInvoices(
  params: PaginationParams,
  viewer: Viewer,
  filters: { paymentStatus?: string; customerId?: string } = {}
) {
  const query: Record<string, unknown> = {};

  if (viewer.role === 'customer') {
    const customer = await Customer.findOne({ userId: viewer.id }).lean();
    if (!customer) {
      return buildPaginatedResponse([], 0, params);
    }
    query.customerId = customer._id;
  } else if (viewer.role === 'salesman') {
    const assignedCustomers = await Customer.find({ assignedSalesmanId: viewer.id }).select('_id').lean();
    query.customerId = { $in: assignedCustomers.map((c) => c._id) };
  }

  if (filters.paymentStatus) {
    query.paymentStatus = filters.paymentStatus;
  }
  if (filters.customerId && viewer.role === 'admin') {
    query.customerId = filters.customerId;
  }
  if (params.search) {
    query.invoiceNumber = { $regex: params.search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    SalesInvoice.find(query)
      .populate('customerId', 'businessName contactName phone email address')
      .populate('orderId', 'orderNumber status dispatchDetails deliveryDetails')
      .sort({ invoiceDate: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    SalesInvoice.countDocuments(query),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function getSalesInvoiceById(invoiceId: string, viewer: Viewer) {
  const invoice = await SalesInvoice.findById(invoiceId)
    .populate('customerId', 'businessName contactName phone email address taxId userId assignedSalesmanId')
    .populate('orderId', 'orderNumber status createdAt dispatchDetails deliveryDetails')
    .populate('issuedBy', 'name email')
    .lean();

  if (!invoice) {
    throw new AppError('Sales invoice not found', 404, 'NOT_FOUND');
  }

  const customerObj = invoice.customerId as unknown as {
    userId?: mongoose.Types.ObjectId;
    assignedSalesmanId?: mongoose.Types.ObjectId;
  };

  if (viewer.role === 'customer' && customerObj?.userId?.toString() !== viewer.id) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }
  if (
    viewer.role === 'salesman' &&
    customerObj?.assignedSalesmanId?.toString() !== viewer.id
  ) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  return invoice;
}
