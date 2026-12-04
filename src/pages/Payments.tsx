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
  payments?: Array<{ amount: number; method: string }>;
  createdAt: string;
}

const METHODS = ['Cash', 'UPI', 'Bank'] as const;

export default function Payments() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [payForms, setPayForms] = useState<Record<string, { amount: string; method: string; reference: string }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/shop/sales', { params: { limit: 250 } });
      const all: Invoice[] = Array.isArray(res.data) ? res.data : res.data?.items || [];
      const unpaid = all.filter((inv) => {
        if (inv.status === 'cancelled') return false;
        const paid =
          inv.paidAmount != null
            ? inv.paidAmount
            : (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
        const outstanding = inv.balanceDue != null ? inv.balanceDue : inv.totalAmount - paid;
        return outstanding > 0.01;
      });
      setInvoices(unpaid);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load pending invoices.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setForm = (id: string, field: 'amount' | 'method' | 'reference', val: string) =>
    setPayForms((prev) => {
      const base = prev[id] ?? { amount: '', method: 'Cash', reference: '' };
      return {
        ...prev,
        [id]: { ...base, [field]: val },
      };
    });

  const handlePay = async (inv: Invoice) => {
    const form = payForms[inv._id];
    const amt = Number(form?.amount);
    if (!amt || amt <= 0) {
      setError('Enter a valid payment amount');
      return;
    }

    const paid =
      inv.paidAmount != null
        ? inv.paidAmount
        : (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
    const outstanding = inv.balanceDue != null ? inv.balanceDue : inv.totalAmount - paid;
    if (amt > outstanding + 0.01) {
      setError(`Payment ${fmtRs(amt)} exceeds outstanding ${fmtRs(outstanding)}`);
      return;
    }

    setError(null);
    setPaying(inv._id);
    try {
      await api.post(`/shop/sales/${inv._id}/payments`, {
        amount: amt,
        method: form?.method || 'Cash',
        details: form?.reference?.trim() ? { reference: form.reference.trim() } : {},
        idempotencyKey: generateIdempotencyKey(`pay-${inv._id}`),
      });
      await load();
      setPayForms((prev) => {
        const next = { ...prev };
        delete next[inv._id];
        return next;
      });
    } catch (err) {
      setError(extractApiError(err, 'Payment failed'));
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
          onClick={load}
          className="p-2 text-zinc-500 hover:text-white hover:bg-white/8 rounded-xl transition"
        >
          <RefreshCw size={16} />
        </button>
      </div>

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
          <p className="text-white font-semibold">All invoices are settled!</p>
          <p className="text-zinc-500 text-sm mt-1">No outstanding payments at this time.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => {
            const form = payForms[inv._id] || { amount: '', method: 'Cash', reference: '' };
            const paidSoFar =
              inv.paidAmount != null
                ? inv.paidAmount
                : (inv.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
            const outstanding = inv.balanceDue != null ? inv.balanceDue : inv.totalAmount - paidSoFar;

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
                        {inv.status}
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

                <div className="flex gap-2 flex-wrap">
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
                    disabled={paying === inv._id}
                    onClick={() => handlePay(inv)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm flex items-center gap-1.5"
                  >
                    {paying === inv._id ? <Loader2 size={14} className="animate-spin" /> : <IndianRupee size={14} />}
                    Collect
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
