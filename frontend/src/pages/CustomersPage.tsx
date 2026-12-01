import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Customer, PaginationMeta, User } from '../types';

interface CustomerFormValues {
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  password: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  taxId: string;
  assignedSalesmanId: string;
}

export function CustomersPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';
  const canCreateCustomer = user?.role === 'admin' || user?.role === 'salesman';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesmen, setSalesmen] = useState<User[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>();

  const loadCustomers = useCallback(async (page = 1, q = search) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/customers', { params: { page, limit: 15, search: q || undefined } });
      setCustomers(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCustomers(1, search);
    if (isAdmin) {
      api.get('/users', { params: { role: 'salesman', limit: 100 } })
        .then((res) => setSalesmen(res.data.data.items))
        .catch(() => undefined);
    }
  }, [loadCustomers, search, isAdmin]);

  const openCreate = () => {
    reset({
      businessName: '',
      contactName: '',
      phone: '',
      email: '',
      password: '',
      street: '',
      city: '',
      state: '',
      postalCode: '',
      taxId: '',
      assignedSalesmanId: '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: CustomerFormValues) => {
    try {
      await api.post('/customers', {
        businessName: values.businessName,
        contactName: values.contactName,
        phone: values.phone,
        email: values.email,
        password: values.password,
        address: {
          street: values.street,
          city: values.city,
          state: values.state,
          postalCode: values.postalCode,
        },
        taxId: values.taxId,
        assignedSalesmanId: values.assignedSalesmanId || null,
      });
      notify('Customer account created successfully', 'success');
      setModalOpen(false);
      loadCustomers(1, search);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  const handleAssignSalesman = async (customerId: string, salesmanId: string) => {
    try {
      await api.patch(`/customers/${customerId}/assign-salesman`, {
        salesmanId: salesmanId || null,
      });
      notify('Salesman assignment updated', 'success');
      loadCustomers(pagination.page, search);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isAdmin ? 'Customers (Shopkeepers)' : 'My Assigned Customers'}</h1>
          <p className="page-subtitle">
            {isAdmin
              ? 'Create shopkeeper accounts and assign field salesmen'
              : 'Shopkeepers assigned to your sales territory'}
          </p>
        </div>
        {canCreateCustomer && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Add Customer
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="text"
            className="search-box"
            placeholder="Search business, contact, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <div className="loading-state">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="empty-state">No customers found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>Contact</th>
                  <th>Email / Phone</th>
                  <th>Address</th>
                  <th>Assigned Salesman</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c._id}>
                    <td><strong>{c.businessName}</strong></td>
                    <td>{c.contactName}</td>
                    <td>
                      <div>{c.email}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{c.phone}</div>
                    </td>
                    <td>
                      {c.address.street}, {c.address.city}, {c.address.state} {c.address.postalCode}
                    </td>
                    <td>
                      {isAdmin ? (
                        <select
                          value={c.assignedSalesmanId?._id || ''}
                          onChange={(e) => handleAssignSalesman(c._id, e.target.value)}
                          style={{ minWidth: 170 }}
                        >
                          <option value="">-- Unassigned --</option>
                          {salesmen.map((s) => (
                            <option key={s._id || s.id} value={s._id || s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        c.assignedSalesmanId?.name || 'Unassigned'
                      )}
                    </td>
                    <td>
                      <StatusBadge status={c.isActive ? 'active' : 'inactive'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls pagination={pagination} onPageChange={(p) => loadCustomers(p, search)} />
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add Customer (Shopkeeper)</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Business Name *</label>
                  <input {...register('businessName', { required: 'Required' })} />
                  {errors.businessName && <span className="field-error">{errors.businessName.message}</span>}
                </div>
                <div className="form-group">
                  <label>Contact Person *</label>
                  <input {...register('contactName', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>Login Email *</label>
                  <input type="email" {...register('email', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>Login Password *</label>
                  <input type="password" {...register('password', { required: 'Required', minLength: 6 })} />
                </div>
                <div className="form-group">
                  <label>Phone *</label>
                  <input {...register('phone', { required: 'Required' })} />
                </div>
                {isAdmin ? (
                  <div className="form-group">
                    <label>Assign Salesman</label>
                    <select {...register('assignedSalesmanId')}>
                      <option value="">-- Unassigned --</option>
                      {salesmen.map((s) => (
                        <option key={s._id || s.id} value={s._id || s.id}>
                          {s.name} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="form-group">
                    <label>Assigned Salesman</label>
                    <input value={`${user?.name || 'You'} (Auto-assigned)`} disabled />
                  </div>
                )}
                <div className="form-group">
                  <label>Street *</label>
                  <input {...register('street', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>City *</label>
                  <input {...register('city', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>State *</label>
                  <input {...register('state', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>Postal Code *</label>
                  <input {...register('postalCode', { required: 'Required' })} />
                </div>
                <div className="form-group">
                  <label>Tax ID / GST</label>
                  <input {...register('taxId')} />
                </div>
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
