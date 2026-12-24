import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Loader2, Plus } from 'lucide-react';
import api from '../services/api';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { extractApiError, fmtIstDate, fmtRs } from '../utils/billingHelpers';

export interface FarmerCashAdvancePanelProps {
  farmerId: string;
  farmerName?: string;
  fixedCultureId?: string;
}

export const FarmerCashAdvancePanel: React.FC<FarmerCashAdvancePanelProps> = ({
  farmerId,
  farmerName,
  fixedCultureId,
}) => {
  const { user } = useAuth();
  const canRequest = hasStaffPermission(user, 'farmers:advances:request');
  const [advances, setAdvances] = useState<any[]>([]);
  const [cultures, setCultures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [cultureId, setCultureId] = useState(fixedCultureId || '');
  const [advanceDate, setAdvanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [purposeCategory, setPurposeCategory] = useState('HARVEST_LABOUR');
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');

  const loadAdvances = useCallback(async () => {
    if (!farmerId) return;
    setLoading(true);
    setError(null);
    try {
      const [advRes, cultRes] = await Promise.all([
        api.get(`/shop/farmers/${farmerId}/advances`, {
          params: fixedCultureId ? { cultureId: fixedCultureId } : undefined,
        }),
        !fixedCultureId
          ? api.get('/shop/cultures', { params: { farmerId, status: 'active', limit: 50 } }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ]);
      setAdvances(Array.isArray(advRes.data) ? advRes.data : []);
      const cList = Array.isArray(cultRes.data) ? cultRes.data : cultRes.data?.items || [];
      setCultures(cList);
      if (!fixedCultureId && cList.length > 0 && !cultureId) {
        setCultureId(cList[0]._id);
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load cash advances'));
    } finally {
      setLoading(false);
    }
  }, [farmerId, fixedCultureId, cultureId]);

  useEffect(() => {
    void loadAdvances();
  }, [loadAdvances]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRequest || submitting) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || !purpose.trim()) {
      setError('Enter a valid positive amount and purpose.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const idemKey = `fca-${farmerId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post(
        `/shop/farmers/${farmerId}/advances`,
        {
          cultureId: fixedCultureId || cultureId || undefined,
          advanceDate,
          amount: amt,
          paymentMethod,
          purposeCategory,
          purpose: purpose.trim(),
          notes: notes.trim() || undefined,
        },
        { headers: { 'Idempotency-Key': idemKey } }
      );
      setSuccess(
        `Advance request ${res.data?.advance?.advanceNumber || ''} submitted as Pending Verification for Financial Admin approval.`
      );
      setAmount('');
      setPurpose('');
      setNotes('');
      setShowForm(false);
      await loadAdvances();
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit cash advance request'));
    } finally {
      setSubmitting(false);
    }
  };

  const approvedSum = advances
    .filter((a) => a.status === 'APPROVED')
    .reduce((s, a) => s + Number(a.amountPaise || 0), 0);
  const pendingCount = advances.filter((a) => a.status === 'PENDING_VERIFICATION').length;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <Banknote size={15} className="text-emerald-400" />
            {farmerName ? `${farmerName} — ` : ''}Cash Advances
          </h3>
          <p className="text-[11px] text-zinc-400">
            Approved Disbursed: {fmtRs(approvedSum / 100)} · Pending Verification: {pendingCount}
          </p>
        </div>
        {canRequest && <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold"
        >
          <Plus size={13} /> {showForm ? 'Close Form' : 'Request Cash Advance'}
        </button>}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">{error}</div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} /> {success}
        </div>
      )}

      {canRequest && showForm && (
        <form onSubmit={handleSubmit} className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
          <p className="text-[11px] text-amber-300">
            Staff submissions enter strictly as Pending Verification. Financial Admin authorization is required before ledger debit &amp; disbursement.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-zinc-400 mb-1">Advance Date *</label>
              <input
                type="date"
                required
                value={advanceDate}
                onChange={(e) => setAdvanceDate(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 10000"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">Category</label>
              <select
                value={purposeCategory}
                onChange={(e) => setPurposeCategory(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              >
                <option value="HARVEST_LABOUR">Harvest Labour</option>
                <option value="POND_EXPENSE">Pond Expense</option>
                <option value="FEED_SUPPORT">Feed Support</option>
                <option value="PERSONAL_NEED">Farmer Need</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          {!fixedCultureId && cultures.length > 0 && (
            <div>
              <label className="block text-zinc-400 mb-1">Active Culture Cycle</label>
              <select
                value={cultureId}
                onChange={(e) => setCultureId(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              >
                <option value="">General Farmer Account</option>
                {cultures.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.cultureId} ({c.cropType || 'Active'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-zinc-400 mb-1">Purpose / Reason *</label>
              <input
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Harvest net pulling charges"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional operational note"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold"
          >
            {submitting ? 'Submitting...' : 'Submit Advance Request'}
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-6 text-zinc-400">
          <Loader2 size={16} className="animate-spin mr-2" /> Loading advances…
        </div>
      ) : advances.length === 0 ? (
        <div className="p-5 text-center rounded-xl bg-white/4 border border-white/8 text-zinc-500">
          No cash advances recorded for this farmer.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/4">
          <table className="w-full text-left">
            <thead>
              <tr className="text-zinc-400 border-b border-white/10">
                <th className="p-2.5">Ref #</th>
                <th className="p-2.5">Date</th>
                <th className="p-2.5">Purpose</th>
                <th className="p-2.5 text-right">Amount</th>
                <th className="p-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {advances.map((a) => (
                <tr key={a._id}>
                  <td className="p-2.5 font-mono text-emerald-400 font-bold">{a.advanceNumber}</td>
                  <td className="p-2.5 text-zinc-300">{fmtIstDate(a.dateKey || a.advanceDate)}</td>
                  <td className="p-2.5 text-white">
                    <div>{a.purpose}</div>
                    <span className="text-[10px] text-zinc-400">{a.paymentMethod}</span>
                  </td>
                  <td className="p-2.5 text-right font-mono font-bold text-white">
                    {fmtRs(Number(a.amountPaise || 0) / 100)}
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        a.status === 'APPROVED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : a.status === 'PENDING_VERIFICATION'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
