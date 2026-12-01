import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Payment, SalesInvoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function SalesInvoiceDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [invoice, setInvoice] = useState<SalesInvoice | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'cash' | 'cheque' | 'upi' | 'card'>('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [paying, setPaying] = useState(false);

  const loadInvoice = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const invRes = await api.get(`/sales-invoices/${id}`);
      const inv: SalesInvoice = invRes.data.data;
      setInvoice(inv);
      setAmount(String(inv.outstandingAmount));

      if (user?.role !== 'salesman') {
        const payRes = await api.get('/payments', { params: { invoiceId: id, limit: 50 } });
        setPayments(payRes.data.data.items);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, user?.role]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    setPaying(true);
    try {
      await api.post('/payments', {
        invoiceId: invoice._id,
        amount: Number(amount),
        paymentMethod,
        reference,
        notes,
      });
      notify('Payment recorded and invoice balance updated', 'success');
      setReference('');
      setNotes('');
      loadInvoice();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <div className="loading-state">Loading invoice...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!invoice) return null;

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1>Sales Invoice: {invoice.invoiceNumber}</h1>
          <p className="page-subtitle">Order Reference: {invoice.orderId?.orderNumber}</p>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            Print Invoice
          </button>
          <Link to="/sales-invoices" className="btn btn-secondary">
            Back to Invoices
          </Link>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>Bill To</div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{invoice.customerId?.businessName}</div>
            <div>{invoice.customerId?.contactName} — {invoice.customerId?.phone}</div>
            {invoice.customerId?.address && (
              <div style={{ fontSize: 13, color: '#64748b' }}>
                {invoice.customerId.address.street}, {invoice.customerId.address.city},{' '}
                {invoice.customerId.address.state} {invoice.customerId.address.postalCode}
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div><strong>Invoice Date:</strong> {formatDate(invoice.invoiceDate)}</div>
            {invoice.dueDate && <div><strong>Due Date:</strong> {formatDate(invoice.dueDate)}</div>}
            <div style={{ marginTop: 6 }}>
              <StatusBadge status={invoice.paymentStatus} />
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Tax %</th>
                <th>Subtotal</th>
                <th>Tax</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.productId}>
                  <td>{item.sku}</td>
                  <td>{item.productName}</td>
                  <td>{item.quantity}</td>
                  <td>{formatCurrency(item.unitPrice)}</td>
                  <td>{item.taxRate}%</td>
                  <td>{formatCurrency(item.lineSubtotal)}</td>
                  <td>{formatCurrency(item.lineTax)}</td>
                  <td><strong>{formatCurrency(item.lineTotal)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <div style={{ minWidth: 260, textAlign: 'right' }}>
            <div>Subtotal: <strong>{formatCurrency(invoice.subtotal)}</strong></div>
            <div>Tax Total: <strong>{formatCurrency(invoice.taxTotal)}</strong></div>
            <div style={{ fontSize: 16, marginTop: 4 }}>Invoice Total: <strong>{formatCurrency(invoice.totalAmount)}</strong></div>
            <div style={{ color: '#15803d' }}>Total Paid: <strong>{formatCurrency(invoice.paidAmount)}</strong></div>
            <div style={{ fontSize: 18, color: invoice.outstandingAmount > 0 ? '#b91c1c' : '#15803d', marginTop: 4 }}>
              Outstanding Balance: <strong>{formatCurrency(invoice.outstandingAmount)}</strong>
            </div>
          </div>
        </div>
      </div>

      {isAdmin && invoice.outstandingAmount > 0 && (
        <div className="card no-print">
          <h2 className="card-title">Record Payment</h2>
          <form onSubmit={handleRecordPayment} className="form-grid">
            <div className="form-group">
              <label>Amount (Max {formatCurrency(invoice.outstandingAmount)}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={invoice.outstandingAmount}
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
              <label>Unique Payment Reference *</label>
              <input
                placeholder="e.g. TXN-2026-001"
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
              <button type="submit" className="btn btn-success" disabled={paying}>
                {paying ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {user?.role !== 'salesman' && (
        <div className="card">
          <h2 className="card-title">Payments Applied to This Invoice</h2>
          {payments.length === 0 ? (
            <div className="empty-state">No payments recorded for this invoice yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Reference</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id}>
                      <td>{formatDate(p.paymentDate)}</td>
                      <td><strong>{p.reference}</strong></td>
                      <td style={{ textTransform: 'capitalize' }}>{p.paymentMethod.replace('_', ' ')}</td>
                      <td style={{ color: '#15803d', fontWeight: 600 }}>{formatCurrency(p.amount)}</td>
                      <td>{p.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
