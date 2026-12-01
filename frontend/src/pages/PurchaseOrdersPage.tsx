import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { PaginationMeta, Product, PurchaseOrder, Supplier } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

interface POLineDraft {
  productId: string;
  orderedQuantity: number;
  unitCost: number;
  taxRate: number;
}

export function PurchaseOrdersPage() {
  const { notify } = useToast();

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [initialStatus, setInitialStatus] = useState<'draft' | 'ordered'>('ordered');
  const [poNotes, setPoNotes] = useState('');
  const [lines, setLines] = useState<POLineDraft[]>([{ productId: '', orderedQuantity: 10, unitCost: 0, taxRate: 5 }]);
  const [submitting, setSubmitting] = useState(false);

  // Receive modal state
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [receiveQtyMap, setReceiveQtyMap] = useState<Record<string, number>>({});

  const loadAll = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const [poRes, supRes, prodRes] = await Promise.all([
        api.get('/purchase-orders', { params: { page, limit: 15 } }),
        api.get('/suppliers', { params: { limit: 100, activeOnly: true } }),
        api.get('/products', { params: { limit: 100 } }),
      ]);
      setOrders(poRes.data.data.items);
      setPagination(poRes.data.data.pagination);
      setSuppliers(supRes.data.data.items);
      setProducts(prodRes.data.data.items);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll(1);
  }, [loadAll]);

  const handleProductPick = (idx: number, productId: string) => {
    const p = products.find((x) => x._id === productId);
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId,
              unitCost: p ? p.purchasePrice : l.unitCost,
              taxRate: p ? p.taxRate : l.taxRate,
            }
          : l
      )
    );
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.productId && l.orderedQuantity > 0);
    if (!supplierId || validLines.length === 0) {
      notify('Select supplier and at least one product line', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/purchase-orders', {
        supplierId,
        status: initialStatus,
        notes: poNotes,
        items: validLines,
      });
      notify('Purchase order created', 'success');
      setCreateOpen(false);
      setSupplierId('');
      setPoNotes('');
      setLines([{ productId: '', orderedQuantity: 10, unitCost: 0, taxRate: 5 }]);
      loadAll(1);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const submitDraft = async (poId: string) => {
    try {
      await api.post(`/purchase-orders/${poId}/submit`);
      notify('Purchase order submitted to supplier', 'success');
      loadAll(pagination.page);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const cancelPO = async (poId: string) => {
    try {
      await api.post(`/purchase-orders/${poId}/cancel`);
      notify('Purchase order cancelled', 'info');
      loadAll(pagination.page);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const openReceiveModal = (po: PurchaseOrder) => {
    setReceiveTarget(po);
    setSupplierInvoiceNumber('');
    const map: Record<string, number> = {};
    po.items.forEach((item) => {
      const remaining = Math.max(0, item.orderedQuantity - item.receivedQuantity);
      map[item.productId] = remaining;
    });
    setReceiveQtyMap(map);
  };

  const handleReceiveGoods = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    const items = receiveTarget.items
      .map((i) => ({
        productId: i.productId,
        receivedQuantity: receiveQtyMap[i.productId] ?? 0,
      }))
      .filter((i) => i.receivedQuantity > 0);

    if (items.length === 0) {
      notify('Enter a received quantity greater than 0 for at least one item', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/purchase-orders/${receiveTarget._id}/receive`, {
        supplierInvoiceNumber,
        items,
      });
      notify('Goods received, inventory increased, and purchase invoice recorded', 'success');
      setReceiveTarget(null);
      loadAll(pagination.page);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Purchase Orders (Supplier Replenishment)</h1>
          <p className="page-subtitle">Order inventory from suppliers and receive goods into stock</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          + Create Purchase Order
        </button>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-state">Loading purchase orders...</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">No purchase orders created yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PO #</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Items (Ordered / Received)</th>
                  <th>Total Cost</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => (
                  <tr key={po._id}>
                    <td><strong>{po.poNumber}</strong></td>
                    <td>{formatDate(po.createdAt)}</td>
                    <td>{po.supplierId?.businessName || '—'}</td>
                    <td>
                      {po.items
                        .map((i) => `${i.sku}: ${i.receivedQuantity}/${i.orderedQuantity}`)
                        .join(', ')}
                    </td>
                    <td><strong>{formatCurrency(po.totalAmount)}</strong></td>
                    <td><StatusBadge status={po.status} /></td>
                    <td>
                      <div className="btn-row">
                        {po.status === 'draft' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => submitDraft(po._id)}
                          >
                            Submit Order
                          </button>
                        )}
                        {['ordered', 'partially_received'].includes(po.status) && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => openReceiveModal(po)}
                          >
                            Receive Goods
                          </button>
                        )}
                        {['draft', 'ordered'].includes(po.status) && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => cancelPO(po._id)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls pagination={pagination} onPageChange={(p) => loadAll(p)} />
      </div>

      {createOpen && (
        <div className="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>New Purchase Order</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCreateOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleCreatePO}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Supplier *</label>
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                    <option value="">-- Select supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.businessName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Initial Status</label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as 'draft' | 'ordered')}
                  >
                    <option value="ordered">Ordered (Submit Immediately)</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <input value={poNotes} onChange={(e) => setPoNotes(e.target.value)} />
                </div>
              </div>

              <div className="table-wrap" style={{ marginBottom: 12 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Unit Cost</th>
                      <th>Tax %</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={idx}>
                        <td>
                          <select
                            value={line.productId}
                            onChange={(e) => handleProductPick(idx, e.target.value)}
                            required
                          >
                            <option value="">-- Select product --</option>
                            {products.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ width: 95 }}>
                          <input
                            type="number"
                            min={1}
                            value={line.orderedQuantity}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, orderedQuantity: Number(e.target.value) } : l))
                              )
                            }
                            required
                          />
                        </td>
                        <td style={{ width: 110 }}>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={line.unitCost}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, unitCost: Number(e.target.value) } : l))
                              )
                            }
                            required
                          />
                        </td>
                        <td style={{ width: 90 }}>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={line.taxRate}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) => (i === idx ? { ...l, taxRate: Number(e.target.value) } : l))
                              )
                            }
                          />
                        </td>
                        <td>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="btn-row" style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    setLines((prev) => [...prev, { productId: '', orderedQuantity: 10, unitCost: 0, taxRate: 5 }])
                  }
                >
                  + Add Line
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create PO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiveTarget && (
        <div className="modal-backdrop" onClick={() => setReceiveTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Receive Goods — {receiveTarget.poNumber}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReceiveTarget(null)}>
                Close
              </button>
            </div>
            <form onSubmit={handleReceiveGoods}>
              <div className="form-group">
                <label>Supplier Invoice Number *</label>
                <input
                  placeholder="e.g. SUP-INV-2026-001"
                  value={supplierInvoiceNumber}
                  onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                  required
                />
              </div>

              <div className="table-wrap" style={{ marginBottom: 14 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Ordered</th>
                      <th>Already Recv</th>
                      <th>Receive Now</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receiveTarget.items.map((item) => {
                      const remaining = Math.max(0, item.orderedQuantity - item.receivedQuantity);
                      return (
                        <tr key={item.productId}>
                          <td>{item.productName} ({item.sku})</td>
                          <td>{item.orderedQuantity}</td>
                          <td>{item.receivedQuantity}</td>
                          <td style={{ width: 110 }}>
                            <input
                              type="number"
                              min={0}
                              max={remaining}
                              disabled={remaining === 0}
                              value={receiveQtyMap[item.productId] ?? 0}
                              onChange={(e) =>
                                setReceiveQtyMap((prev) => ({
                                  ...prev,
                                  [item.productId]: Number(e.target.value),
                                }))
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setReceiveTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-success" disabled={submitting}>
                  {submitting ? 'Receiving...' : 'Confirm Receipt & Update Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
