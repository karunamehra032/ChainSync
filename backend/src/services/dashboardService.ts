import { Customer } from '../models/Customer';
import { Inventory } from '../models/Inventory';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { Product } from '../models/Product';
import { SalesInvoice } from '../models/SalesInvoice';
import { User } from '../models/User';
import { roundCurrency } from '../utils/pagination';

export async function getAdminDashboard() {
  const [
    totalProducts,
    totalCustomers,
    totalSalesmen,
    pendingOrders,
    approvedOrders,
    dispatchedOrders,
    deliveredOrders,
    inventories,
    products,
    invoiceAgg,
    recentOrders,
  ] = await Promise.all([
    Product.countDocuments({ isActive: true }),
    Customer.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'salesman', isActive: true }),
    Order.countDocuments({ status: 'pending' }),
    Order.countDocuments({ status: { $in: ['approved', 'partially_approved'] } }),
    Order.countDocuments({ status: 'dispatched' }),
    Order.countDocuments({ status: 'delivered' }),
    Inventory.find().lean(),
    Product.find({ isActive: true }).lean(),
    SalesInvoice.aggregate([
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$totalAmount' },
          totalPaid: { $sum: '$paidAmount' },
          outstandingPayments: { $sum: '$outstandingAmount' },
        },
      },
    ]),
    Order.find()
      .populate('customerId', 'businessName')
      .populate('salesmanId', 'name')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const lowStockProducts = inventories
    .map((inv) => {
      const product = productMap.get(inv.productId.toString());
      if (!product) return null;
      const availableQuantity = Math.max(0, inv.physicalQuantity - inv.reservedQuantity);
      if (availableQuantity <= product.lowStockThreshold) {
        return {
          productId: product._id,
          name: product.name,
          sku: product.sku,
          physicalQuantity: inv.physicalQuantity,
          reservedQuantity: inv.reservedQuantity,
          availableQuantity,
          lowStockThreshold: product.lowStockThreshold,
        };
      }
      return null;
    })
    .filter(Boolean);

  const financials = invoiceAgg[0] ?? {
    totalSales: 0,
    totalPaid: 0,
    outstandingPayments: 0,
  };

  return {
    totalProducts,
    totalCustomers,
    totalSalesmen,
    pendingOrders,
    approvedOrders,
    dispatchedOrders,
    deliveredOrders,
    lowStockCount: lowStockProducts.length,
    lowStockProducts,
    totalSales: roundCurrency(financials.totalSales),
    totalCollected: roundCurrency(financials.totalPaid),
    outstandingPayments: roundCurrency(financials.outstandingPayments),
    recentOrders,
  };
}

export async function getSalesmanDashboard(salesmanId: string) {
  const [assignedCustomers, ordersBooked, pendingOrders, deliveredOrders, recentOrders] =
    await Promise.all([
      Customer.find({ assignedSalesmanId: salesmanId, isActive: true })
        .select('businessName contactName phone email address')
        .lean(),
      Order.countDocuments({ salesmanId }),
      Order.countDocuments({ salesmanId, status: 'pending' }),
      Order.countDocuments({ salesmanId, status: 'delivered' }),
      Order.find({ salesmanId })
        .populate('customerId', 'businessName contactName')
        .sort({ createdAt: -1 })
      .limit(10)
        .lean(),
    ]);

  return {
    assignedCustomersCount: assignedCustomers.length,
    assignedCustomers,
    ordersBooked,
    pendingOrders,
    deliveredOrders,
    recentOrders,
  };
}

export async function getCustomerDashboard(userId: string) {
  const customer = await Customer.findOne({ userId })
    .populate('assignedSalesmanId', 'name email phone')
    .lean();

  if (!customer) {
    return {
      customer: null,
      totalOrders: 0,
      myOrders: [],
      myInvoices: [],
      paymentHistory: [],
      totalBilled: 0,
      totalPaid: 0,
      outstandingBalance: 0,
    };
  }

  const [myOrders, myInvoices, paymentHistory] = await Promise.all([
    Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(15).lean(),
    SalesInvoice.find({ customerId: customer._id }).sort({ invoiceDate: -1 }).lean(),
    Payment.find({ customerId: customer._id })
      .populate('invoiceId', 'invoiceNumber totalAmount')
      .sort({ paymentDate: -1 })
      .limit(15)
      .lean(),
  ]);

  const totalBilled = roundCurrency(
    myInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0)
  );
  const totalPaid = roundCurrency(
    myInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0)
  );
  const outstandingBalance = roundCurrency(
    myInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0)
  );

  return {
    customer,
    totalOrders: myOrders.length,
    myOrders,
    myInvoices,
    paymentHistory,
    totalBilled,
    totalPaid,
    outstandingBalance,
  };
}
