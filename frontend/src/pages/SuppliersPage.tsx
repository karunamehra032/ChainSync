import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { Supplier } from '../types';

interface SupplierForm {
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  taxId: string;
}

export function SuppliersPage() {
  const { notify } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<SupplierForm>();

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/suppliers', { params: { limit: 100 } });
      setSuppliers(res.data.data.items);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const openCreate = () => {
    setEditing(null);
    reset({ businessName: '', contactName: '', phone: '', email: '', address: '', taxId: '' });
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    reset({
      businessName: s.businessName,
      contactName: s.contactName,
      phone: s.phone,
      email: s.email,
      address: s.address,
      taxId: s.taxId || '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: SupplierForm) => {
    try {
      if (editing) {
        await api.patch(`/suppliers/${editing._id}`, values);
        notify('Supplier updated', 'success');
      } else {
        await api.post('/suppliers', values);
        notify('Supplier created', 'success');
      }
      setModalOpen(false);
      loadSuppliers();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Suppliers</h1>
          <p className="page-subtitle">Manage wholesale vendors and manufacturers</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + Add Supplier
        </button>
      </div>

      <div className="card">
        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <div className="loading-state">Loading suppliers...</div>
        ) : suppliers.length === 0 ? (
          <div className="empty-state">No suppliers added yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Contact</th>
                  <th>Email / Phone</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s._id}>
                    <td><strong>{s.businessName}</strong></td>
                    <td>{s.contactName}</td>
                    <td>
                      <div>{s.email}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{s.phone}</div>
                    </td>
                    <td>{s.address}</td>
                    <td><StatusBadge status={s.isActive ? 'active' : 'inactive'} /></td>
                    <td>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(s)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? 'Edit Supplier' : 'Add Supplier'}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Business Name *</label>
                  <input {...register('businessName', { required: true })} />
                </div>
                <div className="form-group">
                  <label>Contact Name *</label>
                  <input {...register('contactName', { required: true })} />
                </div>
                <div className="form-group">
                  <label>Email *</label>
                  <input type="email" {...register('email', { required: true })} />
                </div>
                <div className="form-group">
                  <label>Phone *</label>
                  <input {...register('phone', { required: true })} />
                </div>
                <div className="form-group">
                  <label>Tax ID</label>
                  <input {...register('taxId')} />
                </div>
              </div>
              <div className="form-group">
                <label>Address *</label>
                <textarea rows={2} {...register('address', { required: true })} />
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
