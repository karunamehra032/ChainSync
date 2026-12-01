import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PaginationMeta, Payment, SalesInvoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function PaymentsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [payments, setPayments] = useState<Payment[]>([]);
  const [openInvoices, setOpenInvoices] = useState<SalesInvoice[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'cash' | 'cheque' | 'upi' | 'card'>('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const payRes = await api.get('/payments', { params: { page, limit: 20 } });
      setPayments(payRes.data.data.items);
      setPagination(payRes.data.data.pagination);

      if (isAdmin) {
        const [unpaidRes, partialRes] = await Promise.all([
          api.get('/sales-invoices', { params: { paymentStatus: 'unpaid', limit: 50 } }),
          api.get('/sales-invoices', { params: { paymentStatus: 'partial', limit: 50 } }),
        ]);
        setOpenInvoices([...unpaidRes.data.data.items, ...partialRes.data.data.items]);
      }
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify]);

  useEffect(() => {
    loadData(1);
  }, [loadData]);

  const selectedInvoice = openInvoices.find((i) => i._id === invoiceId);

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/payments', {
        invoiceId,
        amount: Number(amount),
        paymentMethod,
        reference,
        notes,
      });
      notify('Payment recorded successfully', 'success');
      setInvoiceId('');
      setAmount('');
      setReference('');
      setNotes('');
      loadData(1);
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
          <h1>{isAdmin ? 'Customer Payments' : 'My Payment History'}</h1>
          <p className="page-subtitle">Record partial or full invoice settlements and prevent overpayments</p>
        </div>
      </div>

      {isAdmin && (
        <div className="card">
          <h2 className="card-title">Record New Payment</h2>
          {openInvoices.length === 0 ? (
            <div className="alert alert-info">All sales invoices are currently paid in full.</div>
          ) : (
            <form onSubmit={handleCreatePayment} className="form-grid">
              <div className="form-group">
                <label>Invoice *</label>
                <select
                  value={invoiceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setInvoiceId(id);
                    const inv = openInvoices.find((x) => x._id === id);
                    if (inv) setAmount(String(inv.outstandingAmount));
                  }}
                  required
                >
                  <option value="">-- Select unpaid/partial invoice --</option>
                  {openInvoices.map((inv) => (
                    <option key={inv._id} value={inv._id}>
                      {inv.invoiceNumber} — {inv.customerId?.businessName} (Due: {formatCurrency(inv.outstandingAmount)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>
                  Amount * {selectedInvoice ? `(Outstanding: ${formatCurrency(selectedInvoice.outstandingAmount)})` : ''}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedInvoice?.outstandingAmount}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Payment Method *</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div className="form-group">
                <label>Reference # *</label>
                <input
                  placeholder="TXN / Receipt ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: 12 }}>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Record Payment'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="card">
        <h2 className="card-title">Payment Ledger</h2>
        {loading ? (
          <div className="loading-state">Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="empty-state">No payments recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Reference</th>
                  <th>Invoice #</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Remaining on Invoice</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td>{formatDate(p.paymentDate)}</td>
                    <td><strong>{p.reference}</strong></td>
                    <td>
                      {p.invoiceId ? (
                        <Link to={`/sales-invoices/${p.invoiceId._id}`}>{p.invoiceId.invoiceNumber}</Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{p.customerId?.businessName || '—'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.paymentMethod.replace('_', ' ')}</td>
                    <td style={{ color: '#15803d', fontWeight: 600 }}>{formatCurrency(p.amount)}</td>
                    <td>{p.invoiceId ? formatCurrency(p.invoiceId.outstandingAmount) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls pagination={pagination} onPageChange={(p) => loadData(p)} />
      </div>
    </div>
  );
}
