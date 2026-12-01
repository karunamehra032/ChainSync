import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Customer, Product } from '../types';
import { formatCurrency } from '../utils/format';

interface OrderLineDraft {
  productId: string;
  quantity: number;
}

export function CreateOrderPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<OrderLineDraft[]>([{ productId: '', quantity: 1 }]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [custRes, prodRes] = await Promise.all([
          api.get('/customers', { params: { limit: 100 } }),
          api.get('/products', { params: { limit: 100, activeOnly: true } }),
        ]);
        setCustomers(custRes.data.data.items);
        setProducts(prodRes.data.data.items);
      } catch (err) {
        notify(getErrorMessage(err), 'error');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [notify]);

  const productMap = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const line of lines) {
      const p = productMap.get(line.productId);
      if (!p || line.quantity <= 0) continue;
      const lineSub = p.sellingPrice * line.quantity;
      const lineTax = (lineSub * p.taxRate) / 100;
      subtotal += lineSub;
      taxTotal += lineTax;
    }
    return {
      subtotal,
      taxTotal,
      total: subtotal + taxTotal,
    };
  }, [lines, productMap]);

  const addLine = () => setLines((prev) => [...prev, { productId: '', quantity: 1 }]);
  const removeLine = (idx: number) => setLines((prev) => prev.filter((_, i) => i !== idx));
  const updateLine = (idx: number, patch: Partial<OrderLineDraft>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      notify('Please select a customer', 'error');
      return;
    }
    const validLines = lines.filter((l) => l.productId && l.quantity > 0);
    if (validLines.length === 0) {
      notify('Add at least one valid product and quantity', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/orders', {
        customerId,
        items: validLines,
        notes,
      });
      notify('Order booked as pending! Receipt generated.', 'success');
      navigate(`/orders/${res.data.data._id}`);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="loading-state">Loading customers and catalog...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Book New Sales Order</h1>
          <p className="page-subtitle">
            Orders are created as pending with snapshot pricing; inventory is reserved only upon admin approval
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card">
        <div className="form-grid">
          <div className="form-group">
            <label>Customer (Shopkeeper) *</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
              <option value="">-- Select customer --</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.businessName} ({c.contactName})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Order Notes</label>
            <input
              type="text"
              placeholder="Delivery instructions or remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <h3 style={{ marginTop: 12, marginBottom: 10, fontSize: 14 }}>Order Line Items</h3>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Available Stock</th>
                <th>Unit Price</th>
                <th>Tax %</th>
                <th>Quantity</th>
                <th>Line Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => {
                const prod = productMap.get(line.productId);
                const lineSub = prod ? prod.sellingPrice * line.quantity : 0;
                const lineTotal = prod ? lineSub + (lineSub * prod.taxRate) / 100 : 0;
                const exceedsAvail = prod && line.quantity > prod.inventory.availableQuantity;
                return (
                  <tr key={idx}>
                    <td style={{ minWidth: 240 }}>
                      <select
                        value={line.productId}
                        onChange={(e) => updateLine(idx, { productId: e.target.value })}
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
                    <td>
                      {prod ? (
                        <span className={`badge ${exceedsAvail ? 'badge-low' : 'badge-active'}`}>
                          {prod.inventory.availableQuantity} {prod.unit}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{prod ? formatCurrency(prod.sellingPrice) : '—'}</td>
                    <td>{prod ? `${prod.taxRate}%` : '—'}</td>
                    <td style={{ width: 120 }}>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                        required
                      />
                    </td>
                    <td><strong>{formatCurrency(lineTotal)}</strong></td>
                    <td>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => removeLine(idx)}
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <button type="button" className="btn btn-secondary" onClick={addLine}>
            + Add Product Line
          </button>
          <div style={{ textAlign: 'right' }}>
            <div>Subtotal: <strong>{formatCurrency(totals.subtotal)}</strong></div>
            <div>Tax: <strong>{formatCurrency(totals.taxTotal)}</strong></div>
            <div style={{ fontSize: 18, marginTop: 4 }}>
              Grand Total: <strong>{formatCurrency(totals.total)}</strong>
            </div>
          </div>
        </div>

        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Booking Order...' : 'Book Order'}
          </button>
        </div>
      </form>
    </div>
  );
}
