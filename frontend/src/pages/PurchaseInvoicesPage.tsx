import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../api/client';
import { PaginationControls } from '../components/PaginationControls';
import { useToast } from '../context/ToastContext';
import { PaginationMeta, PurchaseInvoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

export function PurchaseInvoicesPage() {
  const { notify } = useToast();
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadInvoices = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const res = await api.get('/purchase-invoices', {
        params: { page, limit: 20, search: search || undefined },
      });
      setInvoices(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, notify]);

  useEffect(() => {
    loadInvoices(1);
  }, [loadInvoices]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Supplier Purchase Invoices</h1>
          <p className="page-subtitle">Vendor bills recorded upon purchase order goods receipt (separate from sales invoices)</p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="text"
            className="search-box"
            placeholder="Search supplier invoice number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div className="loading-state">Loading purchase invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="empty-state">No supplier purchase invoices recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Supplier Invoice #</th>
                  <th>Date</th>
                  <th>PO #</th>
                  <th>Supplier</th>
                  <th>Items Received</th>
                  <th>Subtotal</th>
                  <th>Tax</th>
                  <th>Total Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td><strong>{inv.supplierInvoiceNumber}</strong></td>
                    <td>{formatDate(inv.invoiceDate)}</td>
                    <td>{inv.purchaseOrderId?.poNumber || '—'}</td>
                    <td>{inv.supplierId?.businessName || '—'}</td>
                    <td>{inv.items.map((i) => `${i.sku} × ${i.quantity}`).join(', ')}</td>
                    <td>{formatCurrency(inv.subtotal)}</td>
                    <td>{formatCurrency(inv.taxTotal)}</td>
                    <td><strong>{formatCurrency(inv.totalAmount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls pagination={pagination} onPageChange={(p) => loadInvoices(p)} />
      </div>
    </div>
  );
}
