import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PaginationMeta, Product } from '../types';
import { formatCurrency } from '../utils/format';

interface ProductFormValues {
  name: string;
  sku: string;
  description: string;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  taxRate: number;
  lowStockThreshold: number;
  initialStock: number;
}

export function ProductsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [items, setItems] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>();

  const loadProducts = useCallback(async (page = 1, q = search) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/products', { params: { page, limit: 15, search: q || undefined } });
      setItems(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadProducts(1, search);
  }, [loadProducts, search]);

  const openCreate = () => {
    setEditing(null);
    reset({
      name: '',
      sku: '',
      description: '',
      category: 'General',
      unit: 'pcs',
      purchasePrice: 0,
      sellingPrice: 0,
      taxRate: 5,
      lowStockThreshold: 10,
      initialStock: 0,
    });
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    reset({
      name: product.name,
      sku: product.sku,
      description: product.description || '',
      category: product.category || 'General',
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      taxRate: product.taxRate,
      lowStockThreshold: product.lowStockThreshold,
      initialStock: product.inventory.physicalQuantity,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: ProductFormValues) => {
    try {
      if (editing) {
        const { initialStock: _ignored, ...payload } = values;
        await api.patch(`/products/${editing._id}`, payload);
        notify('Product updated successfully', 'success');
      } else {
        await api.post('/products', values);
        notify('Product and opening inventory created', 'success');
      }
      setModalOpen(false);
      loadProducts(pagination.page, search);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const toggleActive = async (product: Product) => {
    try {
      await api.patch(`/products/${product._id}`, { isActive: !product.isActive });
      notify(`Product ${product.isActive ? 'deactivated' : 'activated'}`, 'success');
      loadProducts(pagination.page, search);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Product Catalog</h1>
          <p className="page-subtitle">Wholesale SKUs, pricing, tax rates, and live stock availability</p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Add Product
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="text"
            className="search-box"
            placeholder="Search by name, SKU, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <div className="loading-state">Loading products...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">No products found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Category</th>
                  {isAdmin && <th>Purchase</th>}
                  <th>Selling Price</th>
                  <th>Tax %</th>
                  <th>Available Stock</th>
                  <th>Status</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p._id}>
                    <td><strong>{p.sku}</strong></td>
                    <td>
                      <div>{p.name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Unit: {p.unit}</div>
                    </td>
                    <td>{p.category || 'General'}</td>
                    {isAdmin && <td>{formatCurrency(p.purchasePrice)}</td>}
                    <td>{formatCurrency(p.sellingPrice)}</td>
                    <td>{p.taxRate}%</td>
                    <td>
                      <strong>{p.inventory.availableQuantity}</strong>{' '}
                      <span style={{ fontSize: 11, color: '#64748b' }}>
                        (Phys: {p.inventory.physicalQuantity}, Res: {p.inventory.reservedQuantity})
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={p.isActive ? 'active' : 'inactive'} />
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="btn-row">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleActive(p)}
                          >
                            {p.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls pagination={pagination} onPageChange={(p) => loadProducts(p, search)} />
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? 'Edit Product' : 'Create Product & Opening Stock'}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Product Name *</label>
                  <input {...register('name', { required: 'Product name is required' })} />
                  {errors.name && <span className="field-error">{errors.name.message}</span>}
                </div>
                <div className="form-group">
                  <label>SKU *</label>
                  <input {...register('sku', { required: 'SKU is required' })} />
                  {errors.sku && <span className="field-error">{errors.sku.message}</span>}
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <input {...register('category')} />
                </div>
                <div className="form-group">
                  <label>Unit *</label>
                  <input {...register('unit', { required: 'Unit is required' })} />
                </div>
                <div className="form-group">
                  <label>Purchase Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    {...register('purchasePrice', { required: true, min: 0, valueAsNumber: true })}
                  />
                </div>
                <div className="form-group">
                  <label>Selling Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    {...register('sellingPrice', { required: true, min: 0, valueAsNumber: true })}
                  />
                </div>
                <div className="form-group">
                  <label>Tax Rate (%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    {...register('taxRate', { required: true, min: 0, max: 100, valueAsNumber: true })}
                  />
                </div>
                <div className="form-group">
                  <label>Low Stock Threshold</label>
                  <input
                    type="number"
                    {...register('lowStockThreshold', { min: 0, valueAsNumber: true })}
                  />
                </div>
                {!editing && (
                  <div className="form-group">
                    <label>Initial Opening Stock *</label>
                    <input
                      type="number"
                      {...register('initialStock', { required: true, min: 0, valueAsNumber: true })}
                    />
                  </div>
                )}
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea rows={2} {...register('description')} />
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
