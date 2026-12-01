import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/format';

interface AdminDashboardData {
  totalProducts: number;
  totalCustomers: number;
  totalSalesmen: number;
  pendingOrders: number;
  approvedOrders: number;
  dispatchedOrders: number;
  deliveredOrders: number;
  lowStockCount: number;
  lowStockProducts: Array<{
    productId: string;
    name: string;
    sku: string;
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
    lowStockThreshold: number;
  }>;
  totalSales: number;
  totalCollected: number;
  outstandingPayments: number;
  recentOrders: Array<{
    _id: string;
    orderNumber: string;
    customerId?: { businessName: string };
    salesmanId?: { name: string };
    totalAmount: number;
    status: string;
    createdAt: string;
  }>;
}

interface SalesmanDashboardData {
  assignedCustomersCount: number;
  assignedCustomers: Array<{
    _id: string;
    businessName: string;
    contactName: string;
    phone: string;
    address: { city: string; state: string };
  }>;
  ordersBooked: number;
  pendingOrders: number;
  deliveredOrders: number;
  recentOrders: Array<{
    _id: string;
    orderNumber: string;
    customerId?: { businessName: string };
    totalAmount: number;
    status: string;
    createdAt: string;
  }>;
}

interface CustomerDashboardData {
  customer: {
    businessName: string;
    contactName: string;
    assignedSalesmanId?: { name: string; email: string; phone?: string };
  } | null;
  totalOrders: number;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  myOrders: Array<{
    _id: string;
    orderNumber: string;
    totalAmount: number;
    status: string;
    createdAt: string;
  }>;
  myInvoices: Array<{
    _id: string;
    invoiceNumber: string;
    totalAmount: number;
    paidAmount: number;
    outstandingAmount: number;
    paymentStatus: string;
    invoiceDate: string;
  }>;
  paymentHistory: Array<{
    _id: string;
    invoiceId?: { invoiceNumber: string };
    amount: number;
    paymentMethod: string;
    paymentDate: string;
    reference: string;
  }>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await api.get('/dashboard');
        if (active) setData(res.data.data);
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="loading-state">Loading dashboard metrics...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data || !user) return null;

  if (user.role === 'admin') {
    const d = data as AdminDashboardData;
    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Admin Operations Dashboard</h1>
            <p className="page-subtitle">Live overview of inventory, orders, and receivables</p>
          </div>
          <div className="btn-row">
            <Link to="/orders/approvals" className="btn btn-primary">
              Review Pending Orders ({d.pendingOrders})
            </Link>
            <Link to="/dispatch" className="btn btn-secondary">
              Dispatch Queue ({d.approvedOrders})
            </Link>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Total Products</div>
            <div className="stat-value">{d.totalProducts}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Customers</div>
            <div className="stat-value">{d.totalCustomers}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Active Salesmen</div>
            <div className="stat-value">{d.totalSalesmen}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Pending Orders</div>
            <div className="stat-value" style={{ color: '#b45309' }}>
              {d.pendingOrders}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approved Orders</div>
            <div className="stat-value" style={{ color: '#1d4ed8' }}>
              {d.approvedOrders}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Dispatched Orders</div>
            <div className="stat-value">{d.dispatchedOrders}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Low-Stock Products</div>
            <div className="stat-value" style={{ color: d.lowStockCount > 0 ? '#b91c1c' : '#15803d' }}>
              {d.lowStockCount}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Sales Billed</div>
            <div className="stat-value">{formatCurrency(d.totalSales)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Outstanding Payments</div>
            <div className="stat-value" style={{ color: d.outstandingPayments > 0 ? '#b91c1c' : '#15803d' }}>
              {formatCurrency(d.outstandingPayments)}
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <h2 className="card-title">Low-Stock Alerts</h2>
            {d.lowStockProducts.length === 0 ? (
              <div className="empty-state">All products are above threshold.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Product</th>
                      <th>Available</th>
                      <th>Threshold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lowStockProducts.map((p) => (
                      <tr key={p.productId}>
                        <td>{p.sku}</td>
                        <td>{p.name}</td>
                        <td>
                          <span className="badge badge-low">{p.availableQuantity}</span>
                        </td>
                        <td>{p.lowStockThreshold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Recent Orders</h2>
            {d.recentOrders.length === 0 ? (
              <div className="empty-state">No orders booked yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recentOrders.map((o) => (
                      <tr key={o._id}>
                        <td>
                          <Link to={`/orders/${o._id}`}>{o.orderNumber}</Link>
                        </td>
                        <td>{o.customerId?.businessName || '—'}</td>
                        <td>{formatCurrency(o.totalAmount)}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'salesman') {
    const d = data as SalesmanDashboardData;
    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Salesman Dashboard</h1>
            <p className="page-subtitle">Your assigned shopkeepers and booked orders</p>
          </div>
          <Link to="/orders/new" className="btn btn-primary">
            Book New Order
          </Link>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Assigned Customers</div>
            <div className="stat-value">{d.assignedCustomersCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Orders Booked</div>
            <div className="stat-value">{d.ordersBooked}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Pending Orders</div>
            <div className="stat-value" style={{ color: '#b45309' }}>
              {d.pendingOrders}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Delivered Orders</div>
            <div className="stat-value" style={{ color: '#15803d' }}>
              {d.deliveredOrders}
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <h2 className="card-title">Assigned Shopkeepers</h2>
            {d.assignedCustomers.length === 0 ? (
              <div className="empty-state">No customers assigned to you yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Contact</th>
                      <th>City</th>
                      <th>Phone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.assignedCustomers.map((c) => (
                      <tr key={c._id}>
                        <td>{c.businessName}</td>
                        <td>{c.contactName}</td>
                        <td>{c.address.city}</td>
                        <td>{c.phone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Recent Orders</h2>
            {d.recentOrders.length === 0 ? (
              <div className="empty-state">No orders booked yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recentOrders.map((o) => (
                      <tr key={o._id}>
                        <td>
                          <Link to={`/orders/${o._id}`}>{o.orderNumber}</Link>
                        </td>
                        <td>{o.customerId?.businessName || '—'}</td>
                        <td>{formatCurrency(o.totalAmount)}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const d = data as CustomerDashboardData;
  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{d.customer?.businessName || 'Customer Portal'}</h1>
          <p className="page-subtitle">
            {d.customer?.assignedSalesmanId
              ? `Account Rep: ${d.customer.assignedSalesmanId.name} (${d.customer.assignedSalesmanId.email})`
              : 'Your orders, invoices, and payment balance'}
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Orders</div>
          <div className="stat-value">{d.totalOrders}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">My Invoices</div>
          <div className="stat-value">{d.myInvoices.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Paid</div>
          <div className="stat-value" style={{ color: '#15803d' }}>
            {formatCurrency(d.totalPaid)}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Outstanding Balance</div>
          <div className="stat-value" style={{ color: d.outstandingBalance > 0 ? '#b91c1c' : '#15803d' }}>
            {formatCurrency(d.outstandingBalance)}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">My Orders</h2>
          {d.myOrders.length === 0 ? (
            <div className="empty-state">No orders placed yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.myOrders.map((o) => (
                    <tr key={o._id}>
                      <td>
                        <Link to={`/orders/${o._id}`}>{o.orderNumber}</Link>
                      </td>
                      <td>{formatDate(o.createdAt)}</td>
                      <td>{formatCurrency(o.totalAmount)}</td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="card-title">My Sales Invoices</h2>
          {d.myInvoices.length === 0 ? (
            <div className="empty-state">No invoices generated yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Total</th>
                    <th>Outstanding</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.myInvoices.map((inv) => (
                    <tr key={inv._id}>
                      <td>
                        <Link to={`/sales-invoices/${inv._id}`}>{inv.invoiceNumber}</Link>
                      </td>
                      <td>{formatCurrency(inv.totalAmount)}</td>
                      <td>{formatCurrency(inv.outstandingAmount)}</td>
                      <td>
                        <StatusBadge status={inv.paymentStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Payment History</h2>
        {d.paymentHistory.length === 0 ? (
          <div className="empty-state">No payments recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Invoice #</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {d.paymentHistory.map((p) => (
                  <tr key={p._id}>
                    <td>{formatDate(p.paymentDate)}</td>
                    <td>{p.invoiceId?.invoiceNumber || '—'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.paymentMethod.replace('_', ' ')}</td>
                    <td>{p.reference}</td>
                    <td>{formatCurrency(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
