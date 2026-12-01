import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Order, PaginationMeta, SalesInvoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function SalesInvoicesPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [eligibleOrders, setEligibleOrders] = useState<Order[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);

  const loadInvoices = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const res = await api.get('/sales-invoices', {
        params: {
          page,
          limit: 15,
          paymentStatus: statusFilter || undefined,
          search: search || undefined,
        },
      });
      const invList: SalesInvoice[] = res.data.data.items;
      setInvoices(invList);
      setPagination(res.data.data.pagination);

      if (isAdmin) {
        const [dispRes, delivRes, allInvRes] = await Promise.all([
          api.get('/orders', { params: { status: 'dispatched', limit: 50 } }),
          api.get('/orders', { params: { status: 'delivered', limit: 50 } }),
          api.get('/sales-invoices', { params: { limit: 100 } }),
        ]);
        const invoicedOrderIds = new Set(
          (allInvRes.data.data.items as SalesInvoice[]).map((i) => i.orderId?._id)
        );
        const candidates = [...dispRes.data.data.items, ...delivRes.data.data.items].filter(
          (o: Order) => !invoicedOrderIds.has(o._id)
        );
        setEligibleOrders(candidates);
      }
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, isAdmin, notify]);

  useEffect(() => {
    loadInvoices(1);
  }, [loadInvoices]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setCreating(true);
    try {
      await api.post('/sales-invoices', {
        orderId: selectedOrderId,
        dueDate: dueDate || undefined,
      });
      notify('Sales invoice generated successfully', 'success');
      setSelectedOrderId('');
      setDueDate('');
      loadInvoices(1);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{user?.role === 'customer' ? 'My Sales Invoices' : 'Sales Invoices'}</h1>
          <p className="page-subtitle">Issued to shopkeepers after order dispatch</p>
        </div>
      </div>

      {isAdmin && eligibleOrders.length > 0 && (
        <div className="card">
          <h2 className="card-title">Generate Invoice for Dispatched / Delivered Order</h2>
          <form onSubmit={handleGenerate} className="btn-row">
            <select
              value={selectedOrderId}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              style={{ maxWidth: 380 }}
              required
            >
              <option value="">-- Select uninvoiced order --</option>
              {eligibleOrders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.orderNumber} — {o.customerId?.businessName} ({formatCurrency(o.totalAmount)})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              style={{ maxWidth: 180 }}
              title="Optional due date"
            />
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? 'Generating...' : 'Generate Invoice'}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <input
            type="text"
            className="search-box"
            placeholder="Search invoice number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ maxWidth: 200 }}
          >
            <option value="">All Payment Statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>

        {loading ? (
          <div className="loading-state">Loading sales invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="empty-state">No sales invoices found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td><strong>{inv.invoiceNumber}</strong></td>
                    <td>{formatDate(inv.invoiceDate)}</td>
                    <td>{inv.orderId?.orderNumber || '—'}</td>
                    <td>{inv.customerId?.businessName || '—'}</td>
                    <td>{formatCurrency(inv.totalAmount)}</td>
                    <td style={{ color: '#15803d' }}>{formatCurrency(inv.paidAmount)}</td>
                    <td style={{ color: inv.outstandingAmount > 0 ? '#b91c1c' : '#15803d', fontWeight: 600 }}>
                      {formatCurrency(inv.outstandingAmount)}
                    </td>
                    <td><StatusBadge status={inv.paymentStatus} /></td>
                    <td>
                      <Link to={`/sales-invoices/${inv._id}`} className="btn btn-secondary btn-sm">
                        View Invoice
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls pagination={pagination} onPageChange={(p) => loadInvoices(p)} />
      </div>
    </div>
  );
}
