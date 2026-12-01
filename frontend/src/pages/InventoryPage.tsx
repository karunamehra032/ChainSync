import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { InventoryRecord, PaginationMeta, StockMovement } from '../types';
import { formatDateTime } from '../utils/format';

interface AdjustForm {
  delta: number;
  notes: string;
}

export function InventoryPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<'stock' | 'movements'>('stock');
  const [items, setItems] = useState<InventoryRecord[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<InventoryRecord | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<AdjustForm>();

  const loadStock = useCallback(async (page = 1, q = search) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/inventory', { params: { page, limit: 20, search: q || undefined } });
      setItems(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  const loadMovements = useCallback(async (page = 1) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/inventory/movements', { params: { page, limit: 25 } });
      setMovements(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'stock') {
      loadStock(1, search);
    } else {
      loadMovements(1);
    }
  }, [tab, search, loadStock, loadMovements]);

  const openAdjust = (rec: InventoryRecord) => {
    setAdjustTarget(rec);
    reset({ delta: 0, notes: '' });
  };

  const onAdjustSubmit = async (values: AdjustForm) => {
    if (!adjustTarget) return;
    try {
      await api.post('/inventory/adjust', {
        productId: adjustTarget.product?._id || adjustTarget.productId,
        delta: values.delta,
        notes: values.notes,
      });
      notify('Stock adjusted and recorded in movements', 'success');
      setAdjustTarget(null);
      loadStock(pagination.page, search);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Inventory & Stock Ledger</h1>
          <p className="page-subtitle">Physical stock, reserved allocations, available quantity, and movement audit</p>
        </div>
        {isAdmin && (
          <div className="btn-row">
            <button
              type="button"
              className={`btn ${tab === 'stock' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('stock')}
            >
              Current Stock
            </button>
            <button
              type="button"
              className={`btn ${tab === 'movements' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('movements')}
            >
              Stock Movements
            </button>
          </div>
        )}
      </div>

      <div className="card">
        {tab === 'stock' && (
          <div className="toolbar">
            <input
              type="text"
              className="search-box"
              placeholder="Search SKU or product name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="loading-state">Loading inventory data...</div>
        ) : tab === 'stock' ? (
          items.length === 0 ? (
            <div className="empty-state">No inventory records found.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Warehouse</th>
                    <th>Physical</th>
                    <th>Reserved</th>
                    <th>Available</th>
                    <th>Health</th>
                    {isAdmin && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((inv) => (
                    <tr key={inv._id}>
                      <td><strong>{inv.product?.sku || '—'}</strong></td>
                      <td>{inv.product?.name || '—'}</td>
                      <td>{inv.warehouseId}</td>
                      <td>{inv.physicalQuantity}</td>
                      <td>{inv.reservedQuantity}</td>
                      <td><strong>{inv.availableQuantity}</strong></td>
                      <td>
                        <StatusBadge status={inv.isLowStock ? 'low' : 'active'} />
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openAdjust(inv)}
                          >
                            Adjust Stock
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : movements.length === 0 ? (
          <div className="empty-state">No stock movements recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Movement</th>
                  <th>Physical Δ</th>
                  <th>Reserved Δ</th>
                  <th>After (Phys / Res)</th>
                  <th>Reference</th>
                  <th>By</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m._id}>
                    <td>{formatDateTime(m.createdAt)}</td>
                    <td>
                      {typeof m.productId === 'object'
                        ? `${m.productId.name} (${m.productId.sku})`
                        : m.productId}
                    </td>
                    <td>
                      <span className="badge badge-ordered">{m.movementType.replace(/_/g, ' ')}</span>
                    </td>
                    <td style={{ color: m.physicalDelta >= 0 ? '#15803d' : '#b91c1c', fontWeight: 600 }}>
                      {m.physicalDelta > 0 ? `+${m.physicalDelta}` : m.physicalDelta}
                    </td>
                    <td>{m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta}</td>
                    <td>
                      {m.newPhysical} / {m.newReserved}
                    </td>
                    <td>{m.referenceNumber || m.referenceType}</td>
                    <td>{m.performedBy?.name || '—'}</td>
                    <td>{m.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          pagination={pagination}
          onPageChange={(p) => (tab === 'stock' ? loadStock(p, search) : loadMovements(p))}
        />
      </div>

      {adjustTarget && (
        <div className="modal-backdrop" onClick={() => setAdjustTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Adjust Stock — {adjustTarget.product?.name}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdjustTarget(null)}>
                Close
              </button>
            </div>
            <p style={{ margin: '0 0 12px', color: '#64748b' }}>
              Current Physical: <strong>{adjustTarget.physicalQuantity}</strong> | Reserved:{' '}
              <strong>{adjustTarget.reservedQuantity}</strong> | Available:{' '}
              <strong>{adjustTarget.availableQuantity}</strong>
            </p>
            <form onSubmit={handleSubmit(onAdjustSubmit)}>
              <div className="form-group">
                <label>Quantity Change (use negative to decrease, positive to increase) *</label>
                <input
                  type="number"
                  {...register('delta', {
                    required: 'Delta is required',
                    valueAsNumber: true,
                    validate: (v) => v !== 0 || 'Delta cannot be 0',
                  })}
                />
              </div>
              <div className="form-group">
                <label>Audit Reason / Notes *</label>
                <textarea rows={2} {...register('notes', { required: 'Reason is required' })} />
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setAdjustTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
