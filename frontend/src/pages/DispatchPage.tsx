import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { Order } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';

export function DispatchPage() {
  const { notify } = useToast();
  const [readyToDispatch, setReadyToDispatch] = useState<Order[]>([]);
  const [inTransit, setInTransit] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const [dispatchModalOrder, setDispatchModalOrder] = useState<Order | null>(null);
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadQueues = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, partRes, dispRes] = await Promise.all([
        api.get('/orders', { params: { status: 'approved', limit: 50 } }),
        api.get('/orders', { params: { status: 'partially_approved', limit: 50 } }),
        api.get('/orders', { params: { status: 'dispatched', limit: 50 } }),
      ]);
      setReadyToDispatch([...appRes.data.data.items, ...partRes.data.data.items]);
      setInTransit(dispRes.data.data.items);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadQueues();
  }, [loadQueues]);

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchModalOrder) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${dispatchModalOrder._id}/dispatch`, {
        carrier,
        trackingNumber,
        vehicleNumber,
      });
      notify('Order dispatched and physical inventory decremented', 'success');
      setDispatchModalOrder(null);
      setCarrier('');
      setTrackingNumber('');
      setVehicleNumber('');
      loadQueues();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeliver = async (orderId: string) => {
    const receivedBy = window.prompt('Enter receiver name at shopkeeper location:');
    if (!receivedBy || receivedBy.trim().length < 2) return;
    try {
      await api.post(`/orders/${orderId}/deliver`, { receivedBy });
      notify('Delivery confirmed!', 'success');
      loadQueues();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  if (loading) return <div className="loading-state">Loading dispatch & delivery queues...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dispatch & Delivery</h1>
          <p className="page-subtitle">Ship approved orders (deducts physical inventory) and confirm deliveries</p>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Ready to Dispatch ({readyToDispatch.length})</h2>
        {readyToDispatch.length === 0 ? (
          <div className="empty-state">No approved orders waiting for dispatch.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Approved Qty Summary</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {readyToDispatch.map((o) => (
                  <tr key={o._id}>
                    <td><Link to={`/orders/${o._id}`}><strong>{o.orderNumber}</strong></Link></td>
                    <td>{o.customerId?.businessName}</td>
                    <td>{o.items.map((i) => `${i.sku} × ${i.approvedQuantity}`).join(', ')}</td>
                    <td>{formatCurrency(o.totalAmount)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setDispatchModalOrder(o)}
                      >
                        Dispatch Shipment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">In Transit — Pending Delivery Confirmation ({inTransit.length})</h2>
        {inTransit.length === 0 ? (
          <div className="empty-state">No orders currently in transit.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Carrier / Tracking</th>
                  <th>Dispatched At</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {inTransit.map((o) => (
                  <tr key={o._id}>
                    <td><Link to={`/orders/${o._id}`}><strong>{o.orderNumber}</strong></Link></td>
                    <td>{o.customerId?.businessName}</td>
                    <td>
                      {o.dispatchDetails?.carrier}
                      {o.dispatchDetails?.trackingNumber ? ` (${o.dispatchDetails.trackingNumber})` : ''}
                    </td>
                    <td>{formatDateTime(o.dispatchDetails?.dispatchedAt)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => handleDeliver(o._id)}
                      >
                        Mark Delivered
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dispatchModalOrder && (
        <div className="modal-backdrop" onClick={() => setDispatchModalOrder(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Dispatch Order {dispatchModalOrder.orderNumber}</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDispatchModalOrder(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleDispatchSubmit}>
              <div className="form-group">
                <label>Carrier / Logistics Provider *</label>
                <input value={carrier} onChange={(e) => setCarrier(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Tracking Number</label>
                <input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Vehicle Number</label>
                <input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} />
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setDispatchModalOrder(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Dispatching...' : 'Confirm Dispatch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
