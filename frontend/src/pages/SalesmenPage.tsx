import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { User } from '../types';

interface SalesmanForm {
  name: string;
  email: string;
  password: string;
  phone: string;
}

export function SalesmenPage() {
  const { notify } = useToast();
  const [salesmen, setSalesmen] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SalesmanForm>();

  const loadSalesmen = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/users', { params: { role: 'salesman', limit: 100 } });
      setSalesmen(res.data.data.items);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSalesmen();
  }, [loadSalesmen]);

  const onSubmit = async (values: SalesmanForm) => {
    try {
      await api.post('/users', { ...values, role: 'salesman' });
      notify('Salesman created successfully', 'success');
      setModalOpen(false);
      reset();
      loadSalesmen();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const toggleStatus = async (s: User) => {
    try {
      await api.patch(`/users/${s._id || s.id}`, { isActive: !s.isActive });
      notify(`Salesman ${s.isActive ? 'deactivated' : 'activated'}`, 'success');
      loadSalesmen();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Salesman Management</h1>
          <p className="page-subtitle">Create and manage field sales representatives</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          + Add Salesman
        </button>
      </div>

      <div className="card">
        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <div className="loading-state">Loading salesmen...</div>
        ) : salesmen.length === 0 ? (
          <div className="empty-state">No salesmen found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {salesmen.map((s) => (
                  <tr key={s._id || s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.email}</td>
                    <td>{s.phone || '—'}</td>
                    <td>
                      <StatusBadge status={s.isActive ? 'active' : 'inactive'} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleStatus(s)}
                      >
                        {s.isActive ? 'Deactivate' : 'Activate'}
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
              <h2>Create Salesman</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="form-group">
                <label>Full Name *</label>
                <input {...register('name', { required: 'Name is required' })} />
                {errors.name && <span className="field-error">{errors.name.message}</span>}
              </div>
              <div className="form-group">
                <label>Email *</label>
                <input type="email" {...register('email', { required: 'Email is required' })} />
              </div>
              <div className="form-group">
                <label>Password *</label>
                <input type="password" {...register('password', { required: true, minLength: 6 })} />
              </div>
              <div className="form-group">
                <label>Phone</label>
                <input {...register('phone')} />
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create Salesman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
