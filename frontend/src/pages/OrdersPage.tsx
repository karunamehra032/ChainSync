import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Order, PaginationMeta } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async (page = 1) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/orders', {
        params: {
          page,
          limit: 15,
          status: statusFilter || undefined,
          search: search || undefined,
        },
      });
      setOrders(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadOrders(1);
  }, [loadOrders]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{user?.role === 'customer' ? 'My Orders' : 'Sales Orders'}</h1>
          <p className="page-subtitle">Track order status, receipts, dispatch, and delivery</p>
        </div>
        {(user?.role === 'salesman' || user?.role === 'admin') && (
          <Link to="/orders/new" className="btn btn-primary">
            + Book Order
          </Link>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="text"
            className="search-box"
            placeholder="Search order number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ maxWidth: 220 }}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="partially_approved">Partially Approved</option>
            <option value="dispatched">Dispatched</option>
            <option value="delivered">Delivered</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <div className="loading-state">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">No orders found matching your criteria.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Salesman</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td><strong>{o.orderNumber}</strong></td>
                    <td>{formatDate(o.createdAt)}</td>
                    <td>{o.customerId?.businessName || '—'}</td>
                    <td>{o.salesmanId?.name || '—'}</td>
                    <td>{o.items.length}</td>
                    <td><strong>{formatCurrency(o.totalAmount)}</strong></td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>
                      <Link to={`/orders/${o._id}`} className="btn btn-secondary btn-sm">
                        View Receipt
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls pagination={pagination} onPageChange={(p) => loadOrders(p)} />
      </div>
    </div>
  );
}
