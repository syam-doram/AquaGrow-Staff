import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import api from '../services/api';
import {
  extractApiError,
  fmtIstDateTime,
  fmtRs,
  generateIdempotencyKey,
} from '../utils/billingHelpers';

interface Invoice {
  _id: string;
  invoiceNumber?: string;
  farmerId?: string | { _id: string; name: string };
  farmerSummary?: { name?: string; phoneNumber?: string; farmerCode?: string } | null;
  walkInCustomer?: { name?: string; phoneNumber?: string };
  totalAmount: number;
  paidAmount?: number;
  balanceDue?: number;
  status: string;
  paymentStatus?: string;
  paymentDeferred?: boolean;
  creditAmount?: number;
  payments?: Array<{ amount: number; method: string }>;
  createdAt: string;
}

const METHODS = ['Cash', 'UPI', 'Bank'] as const;

export default function Payments() {
  const [tab, setTab] = useState<'unpaid' | 'partial' | 'paid'>('unpaid');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [notice, setNotice] = useState('');
  const [paymentKeys, setPaymentKeys] = useState<Record<string, string>>({});
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [payForms, setPayForms] = useState<Record<string, { amount: string; method: string; reference: string }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/shop/sales', { params: { paymentStatus: tab, page, limit: 50 } });
      setInvoices(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load pending invoices.'));
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setForm = (id: string, field: 'amount' | 'method' | 'reference', val: string) => {
    if (paymentKeys[id]) { setError('A payment attempt already exists. Retry with the same details or refresh and verify invoice balance before starting another payment.'); return; }
    setPayForms((prev) => {
      const base = prev[id] ?? { amount: '', method: 'Cash', reference: '' };
      return {
        ...prev,
        [id]: { ...base, [field]: val },
      };
    });
  };

  const handlePay = async (inv: Invoice) => {
    if (paying) return;
    const form = payForms[inv._id];
    const amt = Number(form?.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid payment amount');
      return;
    }

    const paid =
      inv.paidAmount != null
        ? inv.paidAmount
        : (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
    const outstanding = inv.creditAmount ?? inv.balanceDue ?? Math.max(0, inv.totalAmount - paid);
    if (amt > outstanding + 0.01) {
      setError(`Payment ${fmtRs(amt)} exceeds outstanding ${fmtRs(outstanding)}`);
      return;
    }

    if (form?.method !== 'Cash' && !form?.reference?.trim()) { setError('Enter the UPI / Bank transaction reference after confirming actual receipt.'); return; }
    if (!window.confirm(`Confirm actual receipt of ${fmtRs(amt)} for ${inv.invoiceNumber || 'this invoice'}?`)) return;
    setError(null);
    setNotice('');
    const key = paymentKeys[inv._id] || generateIdempotencyKey(`pay-${inv._id}`);
    setPaymentKeys(prev => ({ ...prev, [inv._id]: key }));
    setPaying(inv._id);
    try {
      const res = await api.post(`/shop/sales/${inv._id}/payments`, {
        amount: amt,
        method: form?.method || 'Cash',
        details: form?.reference?.trim() ? { transactionId: form.reference.trim() } : {},
        idempotencyKey: key,
      }, { timeout: 45000 });
      const settled = res.data?.invoice?.paymentStatus === 'paid';
      const delivery = res.data?.paymentConfirmation?.[0];
      setNotice(settled ? `Payment recorded. Invoice PAID. WhatsApp: ${delivery?.status || 'not sent on replay'}${delivery?.failureReason ? ' — ' + delivery.failureReason : ''}` : 'Payment recorded. Remaining balance stays pending.');
      setPaymentKeys(prev => { const next = { ...prev }; delete next[inv._id]; return next; });
      setPage(1);
      if (settled) setTab('paid'); else setTab('partial');
      if ((settled ? 'paid' : 'partial') === tab && page === 1) await load();
      setPayForms((prev) => {
        const next = { ...prev };
        delete next[inv._id];
        return next;
      });
    } catch (err) {
      setError(extractApiError(err, 'Payment result uncertain. Refresh and verify the invoice before collecting again.'));
    } finally {
      setPaying(null);
    }
  };

  const customerName = (inv: Invoice): string => {
    if (inv.farmerSummary?.name) return inv.farmerSummary.name;
    if (inv.walkInCustomer?.name) return inv.walkInCustomer.name;
    if (inv.farmerId && typeof inv.farmerId === 'object') return inv.farmerId.name || '—';
    return '—';
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CreditCard size={24} className="text-purple-400" /> Payments
          </h1>
          <p className="text-zinc-500 text-sm mt-0.5">Collect payment against outstanding Shop ERP invoices</p>
        </div>
        <button
          onClick={load} disabled={!!paying}
          className="p-2 text-zinc-500 hover:text-white hover:bg-white/8 rounded-xl transition"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">{(['unpaid', 'partial', 'paid'] as const).map(value => <button key={value} disabled={!!paying} onClick={() => { setTab(value); setPage(1); }} className={`px-4 py-2 rounded-xl border text-sm font-semibold ${tab === value ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'border-white/10 text-zinc-400'}`}>{value === 'unpaid' ? 'Pending' : value === 'partial' ? 'Partially paid' : 'Completed'}</button>)}</div>
      {notice && <div role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-emerald-300 text-sm">{notice}</div>}
      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 size={28} className="animate-spin text-purple-400" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-16">
          <CheckCircle2 size={40} className="text-emerald-400 mx-auto mb-3" />
          <p className="text-white font-semibold">No invoices in this tab</p>
          <p className="text-zinc-500 text-sm mt-1">Try another payment status.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => {
            const form = payForms[inv._id] || { amount: '', method: 'Cash', reference: '' };
            const paidSoFar =
              inv.paidAmount != null
                ? inv.paidAmount
                : (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
            const outstanding = inv.creditAmount ?? inv.balanceDue ?? Math.max(0, inv.totalAmount - paidSoFar);

            return (
              <div key={inv._id} className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText size={13} className="text-zinc-500" />
                      <p className="text-xs text-emerald-400 font-mono font-bold">
                        {inv.invoiceNumber || `#${inv._id.slice(-8).toUpperCase()}`}
                      </p>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 uppercase">
                        {inv.paymentStatus || inv.status}{inv.paymentDeferred ? ' · Pay Later' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {customerName(inv)} · {fmtIstDateTime(inv.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500">Total</p>
                    <p className="text-sm font-bold text-zinc-200">{fmtRs(inv.totalAmount)}</p>
                  </div>
                </div>

                {paidSoFar > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500">Paid so far</span>
                      <span className="text-emerald-400 font-medium">{fmtRs(paidSoFar)}</span>
                    </div>
                    <div className="w-full bg-white/5 rounded-full h-1.5">
                      <div
                        className="bg-emerald-500 h-1.5 rounded-full transition-all"
                        style={{ width: `${Math.min(100, (paidSoFar / inv.totalAmount) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center py-2 border-t border-white/5">
                  <span className="text-sm text-zinc-400">Outstanding</span>
                  <span className="text-lg font-bold text-amber-400">{fmtRs(outstanding)}</span>
                </div>

                {outstanding > 0 && tab !== 'paid' && <div className="flex gap-2 flex-wrap">
                  <button type="button" disabled={!!paying} onClick={() => setForm(inv._id, 'amount', outstanding.toFixed(2))} className="px-3 py-2 rounded-xl border border-emerald-500/40 text-emerald-300 text-xs font-semibold">Full Due</button>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    max={outstanding}
                    value={form.amount}
                    onChange={(e) => setForm(inv._id, 'amount', e.target.value)}
                    placeholder={`Max ${outstanding.toFixed(0)}`}
                    className="flex-1 min-w-[120px] bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  />
                  <select
                    value={form.method}
                    onChange={(e) => setForm(inv._id, 'method', e.target.value)}
                    className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    {METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  {form.method !== 'Cash' && (
                    <input
                      value={form.reference}
                      onChange={(e) => setForm(inv._id, 'reference', e.target.value)}
                      placeholder="UTR / Ref"
                      className="flex-1 min-w-[120px] bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!!paying}
                    onClick={() => handlePay(inv)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm flex items-center gap-1.5"
                  >
                    {paying === inv._id ? <Loader2 size={14} className="animate-spin" /> : <IndianRupee size={14} />}
                    Collect
                  </button>
                </div>}
              </div>
            );
          })}
        </div>
      )}
      {totalPages > 1 && <div className="flex items-center justify-between text-sm text-zinc-300"><button disabled={page <= 1 || !!paying} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page} / {totalPages}</span><button disabled={page >= totalPages || !!paying} onClick={() => setPage(p => p + 1)}>Next</button></div>}
    </div>
  );
}
