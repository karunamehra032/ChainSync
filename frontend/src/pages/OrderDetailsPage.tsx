import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Order, SalesInvoice } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';

export function OrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [linkedInvoice, setLinkedInvoice] = useState<SalesInvoice | null>(null);
  const [approvedQtyMap, setApprovedQtyMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Dispatch & delivery form state
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const loadOrder = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/orders/${id}`);
      const o: Order = res.data.data;
      setOrder(o);
      const initialMap: Record<string, number> = {};
      o.items.forEach((item) => {
        initialMap[item.productId] = item.quantity;
      });
      setApprovedQtyMap(initialMap);

      // Check if an invoice already exists for this order
      if (['dispatched', 'delivered'].includes(o.status)) {
        const invRes = await api.get('/sales-invoices', { params: { limit: 50 } });
        const match = (invRes.data.data.items as SalesInvoice[]).find(
          (inv) => inv.orderId?._id === o._id
        );
        setLinkedInvoice(match || null);
      } else {
        setLinkedInvoice(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) return <div className="loading-state">Loading order receipt...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!order) return null;

  const isAdmin = user?.role === 'admin';
  const canSalesmanCancel = user?.role === 'salesman' && order.status === 'pending';

  const handleApprove = async () => {
    setBusy(true);
    try {
      const items = order.items.map((item) => ({
        productId: item.productId,
        approvedQuantity: approvedQtyMap[item.productId] ?? item.quantity,
      }));
      await api.post(`/orders/${order._id}/approve`, { items });
      notify('Order approved and stock reserved', 'success');
      loadOrder();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      notify('Please enter a rejection reason', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/orders/${order._id}/reject`, { reason: rejectReason });
      notify('Order rejected', 'info');
      loadOrder();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${order._id}/cancel`, { reason: 'Cancelled via portal' });
      notify('Order cancelled and any reserved stock released', 'info');
      loadOrder();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/orders/${order._id}/dispatch`, {
        carrier,
        trackingNumber,
        vehicleNumber,
      });
      notify('Order dispatched and physical inventory updated', 'success');
      loadOrder();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/orders/${order._id}/deliver`, { receivedBy });
      notify('Order marked as delivered', 'success');
      loadOrder();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateInvoice = async () => {
    setBusy(true);
    try {
      const res = await api.post('/sales-invoices', { orderId: order._id });
      notify('Sales invoice generated', 'success');
      navigate(`/sales-invoices/${res.data.data._id}`);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1>Order Receipt: {order.orderNumber}</h1>
          <p className="page-subtitle">Booked on {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            Print Receipt
          </button>
          <Link to="/orders" className="btn btn-secondary">
            Back to Orders
          </Link>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Customer</div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{order.customerId?.businessName}</div>
            <div>{order.customerId?.contactName} — {order.customerId?.phone}</div>
            {order.customerId?.address && (
              <div style={{ color: '#64748b', fontSize: 13 }}>
                {order.customerId.address.street}, {order.customerId.address.city},{' '}
                {order.customerId.address.state} {order.customerId.address.postalCode}
              </div>
            )}
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Salesman</div>
            <div style={{ fontWeight: 600 }}>{order.salesmanId?.name}</div>
            <div style={{ color: '#64748b', fontSize: 13 }}>{order.salesmanId?.email}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Status</div>
            <StatusBadge status={order.status} />
            {order.notes && <div style={{ marginTop: 6, fontSize: 12, color: '#475569' }}>Note: {order.notes}</div>}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Unit Price (Snapshot)</th>
                <th>Tax %</th>
                <th>Ordered Qty</th>
                <th>Approved Qty</th>
                {isAdmin && order.status === 'pending' && <th>Avail Stock</th>}
                <th>Line Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.productId}>
                  <td><strong>{item.sku}</strong></td>
                  <td>{item.productName}</td>
                  <td>{formatCurrency(item.unitPrice)}</td>
                  <td>{item.taxRate}%</td>
                  <td>{item.quantity}</td>
                  <td>
                    {isAdmin && order.status === 'pending' ? (
                      <input
                        type="number"
                        min={0}
                        max={item.quantity}
                        value={approvedQtyMap[item.productId] ?? item.quantity}
                        onChange={(e) =>
                          setApprovedQtyMap((prev) => ({
                            ...prev,
                            [item.productId]: Number(e.target.value),
                          }))
                        }
                        style={{ width: 90 }}
                      />
                    ) : (
                      item.approvedQuantity || (order.status === 'pending' ? '—' : 0)
                    )}
                  </td>
                  {isAdmin && order.status === 'pending' && (
                    <td>
                      <span
                        className={`badge ${
                          (item.currentStock?.availableQuantity ?? 0) >= (approvedQtyMap[item.productId] ?? item.quantity)
                            ? 'badge-active'
                            : 'badge-low'
                        }`}
                      >
                        {item.currentStock?.availableQuantity ?? 0}
                      </span>
                    </td>
                  )}
                  <td><strong>{formatCurrency(item.lineTotal)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <div style={{ minWidth: 240, textAlign: 'right' }}>
            <div>Subtotal: <strong>{formatCurrency(order.subtotal)}</strong></div>
            <div>Tax Total: <strong>{formatCurrency(order.taxTotal)}</strong></div>
            <div style={{ fontSize: 18, marginTop: 4 }}>
              Grand Total: <strong>{formatCurrency(order.totalAmount)}</strong>
            </div>
          </div>
        </div>
      </div>

      {order.dispatchDetails?.carrier && (
        <div className="card">
          <h3 className="card-title">Dispatch & Delivery Information</h3>
          <div className="grid-2">
            <div>
              <strong>Dispatched:</strong> {formatDateTime(order.dispatchDetails.dispatchedAt)}<br />
              <strong>Carrier:</strong> {order.dispatchDetails.carrier}<br />
              <strong>Tracking #:</strong> {order.dispatchDetails.trackingNumber || '—'}<br />
              <strong>Vehicle #:</strong> {order.dispatchDetails.vehicleNumber || '—'}
            </div>
            {order.deliveryDetails?.receivedBy && (
              <div>
                <strong>Delivered:</strong> {formatDateTime(order.deliveryDetails.deliveredAt)}<br />
                <strong>Received By:</strong> {order.deliveryDetails.receivedBy}<br />
                <strong>Notes:</strong> {order.deliveryDetails.confirmationNotes || '—'}
              </div>
            )}
          </div>
        </div>
      )}

      {order.rejectionReason && (
        <div className="alert alert-error">
          <strong>Rejection Reason:</strong> {order.rejectionReason}
        </div>
      )}

      {/* Action panels */}
      <div className="no-print">
        {isAdmin && order.status === 'pending' && (
          <div className="card">
            <h3 className="card-title">Admin Approval Actions</h3>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div className="btn-row">
                <button type="button" className="btn btn-success" disabled={busy} onClick={handleApprove}>
                  Approve & Reserve Stock
                </button>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={handleCancel}>
                  Cancel Order
                </button>
              </div>
              <div className="btn-row">
                <input
                  type="text"
                  placeholder="Reason to reject..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  style={{ width: 220 }}
                />
                <button type="button" className="btn btn-danger" disabled={busy} onClick={handleReject}>
                  Reject Order
                </button>
              </div>
            </div>
          </div>
        )}

        {canSalesmanCancel && (
          <div className="card">
            <button type="button" className="btn btn-danger" disabled={busy} onClick={handleCancel}>
              Cancel Pending Order
            </button>
          </div>
        )}

        {isAdmin && ['approved', 'partially_approved'].includes(order.status) && (
          <div className="card">
            <h3 className="card-title">Dispatch Shipment</h3>
            <form onSubmit={handleDispatch} className="form-grid">
              <div className="form-group">
                <label>Carrier / Transport *</label>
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
              <div className="btn-row" style={{ alignItems: 'center' }}>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Confirm Dispatch
                </button>
                <button type="button" className="btn btn-danger" disabled={busy} onClick={handleCancel}>
                  Cancel & Release Stock
                </button>
              </div>
            </form>
          </div>
        )}

        {isAdmin && order.status === 'dispatched' && (
          <div className="card">
            <h3 className="card-title">Confirm Delivery</h3>
            <form onSubmit={handleDeliver} className="btn-row">
              <input
                type="text"
                placeholder="Received by (name) *"
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
                required
                style={{ maxWidth: 260 }}
              />
              <button type="submit" className="btn btn-success" disabled={busy}>
                Mark Delivered
              </button>
            </form>
          </div>
        )}

        {isAdmin && ['dispatched', 'delivered'].includes(order.status) && (
          <div className="card">
            <h3 className="card-title">Sales Invoice</h3>
            {linkedInvoice ? (
              <Link to={`/sales-invoices/${linkedInvoice._id}`} className="btn btn-primary">
                View Invoice {linkedInvoice.invoiceNumber}
              </Link>
            ) : (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={handleGenerateInvoice}>
                Generate Sales Invoice
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
