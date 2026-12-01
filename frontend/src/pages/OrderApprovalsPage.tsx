import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { Order } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function OrderApprovalsPage() {
  const { notify } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/orders', { params: { status: 'pending', limit: 50 } });
      setOrders(res.data.data.items);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const quickApprove = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await api.post(`/orders/${orderId}/approve`, {});
      notify('Order approved and stock reserved', 'success');
      loadPending();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const quickReject = async (orderId: string) => {
    const reason = window.prompt('Enter rejection reason:');
    if (!reason || reason.trim().length < 2) return;
    setBusyId(orderId);
    try {
      await api.post(`/orders/${orderId}/reject`, { reason });
      notify('Order rejected', 'info');
      loadPending();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Pending Order Approvals</h1>
          <p className="page-subtitle">Review incoming orders, verify available inventory, and reserve stock</p>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-state">Loading pending orders...</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">No pending orders waiting for approval.</div>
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td>
                      <Link to={`/orders/${o._id}`}><strong>{o.orderNumber}</strong></Link>
                    </td>
                    <td>{formatDate(o.createdAt)}</td>
                    <td>{o.customerId?.businessName}</td>
                    <td>{o.salesmanId?.name}</td>
                    <td>
                      {o.items.map((i) => `${i.sku} × ${i.quantity}`).join(', ')}
                    </td>
                    <td><strong>{formatCurrency(o.totalAmount)}</strong></td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>
                      <div className="btn-row">
                        <Link to={`/orders/${o._id}`} className="btn btn-secondary btn-sm">
                          Inspect / Partial
                        </Link>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          disabled={busyId === o._id}
                          onClick={() => quickApprove(o._id)}
                        >
                          Approve All
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === o._id}
                          onClick={() => quickReject(o._id)}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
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
