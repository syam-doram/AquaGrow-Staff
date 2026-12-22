import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, X } from 'lucide-react';
import api from '../services/api';
import { extractApiError, fmtIstDate, fmtRs } from '../utils/billingHelpers';

const STAFF_CONDITION_GRADES = [
  { value: 'SEALED_SALEABLE', label: 'Sealed & Unopened' },
  { value: 'OPENED', label: 'Opened Pack' },
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'BATCH_UNCERTAIN', label: 'Batch Missing / Uncertain' },
] as const;

export interface StaffSaleReturnModalProps {
  invoiceId?: string;
  farmerId?: string;
  cultureId?: string;
  onClose?: () => void;
  onSubmitted?: () => void;
  embedded?: boolean;
}

export const StaffSaleReturnModal: React.FC<StaffSaleReturnModalProps> = ({
  invoiceId,
  farmerId,
  cultureId,
  onClose,
  onSubmitted,
  embedded = false,
}) => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [selectedInvId, setSelectedInvId] = useState(invoiceId || '');
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [refundMethod, setRefundMethod] = useState<'Credit Adjustment' | 'Cash' | 'UPI' | 'Bank'>('Credit Adjustment');
  const [reason, setReason] = useState('');
  const [lineInputs, setLineInputs] = useState<Record<string, { qty: string; grade: string }>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [eligRes, retRes] = await Promise.all([
        api.get('/shop/sales/return-eligible', {
          params: {
            ...(invoiceId ? { invoiceId } : {}),
            ...(farmerId ? { farmerId } : {}),
            ...(cultureId ? { cultureId } : {}),
          },
        }),
        api.get('/shop/sales/returns', {
          params: {
            ...(invoiceId ? { invoiceId } : {}),
            ...(farmerId ? { farmerId } : {}),
            ...(cultureId ? { cultureId } : {}),
          },
        }),
      ]);
      const list = (Array.isArray(eligRes.data) ? eligRes.data : []).filter((inv: any) => inv.hasReturnableItems);
      setInvoices(list);
      setReturnsList(Array.isArray(retRes.data) ? retRes.data : []);
      const firstId = invoiceId && list.some((x: any) => String(x._id) === invoiceId) ? invoiceId : list[0]?._id || '';
      setSelectedInvId(firstId);
      const chosen = list.find((x: any) => String(x._id) === firstId);
      if (chosen) {
        setRefundMethod(chosen.billingMode === 'cash' ? 'Cash' : 'Credit Adjustment');
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load eligible return invoices'));
    } finally {
      setLoading(false);
    }
  }, [invoiceId, farmerId, cultureId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeInv = invoices.find((x) => String(x._id) === selectedInvId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv || submitting) return;
    const items = (activeInv.items || [])
      .map((it: any) => {
        const cur = lineInputs[String(it.saleLineId || it.productId)];
        const qty = Number(cur?.qty || 0);
        if (!Number.isFinite(qty) || qty <= 0) return null;
        return {
          productId: it.productId, saleLineId: it.saleLineId,
          quantity: qty,
          conditionGrade: cur?.grade || 'SEALED_SALEABLE',
        };
      })
      .filter(Boolean);

    if (items.length === 0) {
      setError('Enter return quantity > 0 for at least one product.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const idemKey = `sret-${activeInv._id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await api.post(
        `/shop/sales/${activeInv._id}/return-requests`,
        {
          items,
          refundMethod,
          returnDate,
          reason: reason.trim(),
        },
        { headers: { 'Idempotency-Key': idemKey } }
      );
      setSuccess(
        `Return request ${res.data?.saleReturn?.returnNumber || ''} submitted as Pending Approval for Admin inspection.`
      );
      setLineInputs({});
      setReason('');
      await loadData();
      if (onSubmitted) onSubmitted();
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit return request'));
    } finally {
      setSubmitting(false);
    }
  };

  const body = (
    <div className="space-y-4 text-xs">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">{error}</div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} /> {success}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-6 text-zinc-400">
          <Loader2 size={16} className="animate-spin mr-2" /> Loading returnable items…
        </div>
      ) : (
        <>
          {invoices.length === 0 ? (
            <div className="p-4 rounded-xl bg-white/4 border border-white/8 text-zinc-400 text-center">
              No returnable invoice items available in this scope.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-zinc-400 mb-1">Invoice *</label>
                  <select
                    value={selectedInvId}
                    onChange={(e) => {
                      const chosen = invoices.find((x) => String(x._id) === e.target.value);
                      setSelectedInvId(e.target.value);
                      setRefundMethod(chosen?.billingMode === 'cash' ? 'Cash' : 'Credit Adjustment');
                      setLineInputs({});
                    }}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  >
                    {invoices.map((inv) => (
                      <option key={inv._id} value={inv._id}>
                        {inv.invoiceNumber} ({fmtIstDate(inv.createdAt)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Return Date *</label>
                  <input
                    type="date"
                    required
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Proposed Refund *</label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as any)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                  >
                    <option value="Credit Adjustment">Credit Adjustment</option>
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank">Bank</option>
                  </select>
                </div>
              </div>

              {activeInv && (
                <div className="overflow-x-auto rounded-lg border border-white/10">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="text-zinc-400 border-b border-white/10">
                        <th className="p-2">Product</th>
                        <th className="p-2 text-right">Billed / Rem.</th>
                        <th className="p-2 text-right">Rate</th>
                        <th className="p-2">Return Qty</th>
                        <th className="p-2">Condition</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(activeInv.items || []).map((it: any) => {
                        const pid = String(it.saleLineId || it.productId);
                        const cur = lineInputs[pid] || { qty: '', grade: 'SEALED_SALEABLE' };
                        const rem = Number(it.remainingReturnableQuantity || 0);
                        return (
                          <tr key={pid}>
                            <td className="p-2 text-white">
                              <div className="font-semibold">{it.productName}</div>
                              {it.batchNumber && <span className="text-[10px] text-zinc-400">Batch: {it.batchNumber}</span>}
                            </td>
                            <td className="p-2 text-right font-mono text-zinc-300">
                              {it.billedQuantity} / <strong className="text-emerald-300">{rem}</strong>
                            </td>
                            <td className="p-2 text-right font-mono text-zinc-300">
                              {fmtRs(Number(it.unitPricePaise || 0) / 100)}
                            </td>
                            <td className="p-2 w-24">
                              <input
                                type="number"
                                min="0"
                                max={rem}
                                step="0.001"
                                disabled={!it.isReturnable || rem <= 0}
                                value={cur.qty}
                                onChange={(e) => setLineInputs({ ...lineInputs, [pid]: { ...cur, qty: e.target.value } })}
                                placeholder="0"
                                className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-white"
                              />
                            </td>
                            <td className="p-2">
                              <select
                                disabled={!it.isReturnable || rem <= 0}
                                value={cur.grade}
                                onChange={(e) => setLineInputs({ ...lineInputs, [pid]: { ...cur, grade: e.target.value } })}
                                className="w-full bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                              >
                                {STAFF_CONDITION_GRADES.map((g) => (
                                  <option key={g.value} value={g.value}>
                                    {g.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <label className="block text-zinc-400 mb-1">Return Reason *</label>
                <input
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Farmer returned unopened sealed bags"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold"
              >
                {submitting ? 'Submitting…' : 'Submit Return Request for Admin Approval'}
              </button>
            </form>
          )}

          {returnsList.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase text-zinc-400">Recorded Return Requests ({returnsList.length})</p>
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/4">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="text-zinc-400 border-b border-white/10">
                      <th className="p-2">Ref #</th>
                      <th className="p-2">Date</th>
                      <th className="p-2">Items</th>
                      <th className="p-2 text-right">Amount</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {returnsList.map((r: any) => (
                      <tr key={r._id}>
                        <td className="p-2 font-mono text-amber-300 font-bold">{r.returnNumber}</td>
                        <td className="p-2 text-zinc-300">{fmtIstDate(r.returnDate || r.createdAt)}</td>
                        <td className="p-2 text-white">
                          {(r.items || []).map((it: any) => `${it.productName} ×${it.quantity}`).join(', ')}
                        </td>
                        <td className="p-2 text-right font-mono text-white">
                          {fmtRs(Number(r.totalRefundPaise || 0) / 100)}
                        </td>
                        <td className="p-2">
                          <span className="px-2 py-0.5 rounded bg-white/10 text-zinc-200 font-semibold">
                            {r.approvalStatus || r.refundStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <h2 className="text-white font-bold text-base flex items-center gap-2">
            <RotateCcw size={16} className="text-amber-400" /> Initiate Product Return Request
          </h2>
          {onClose && (
            <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white p-1" aria-label="Close return modal">
              <X size={18} />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto pr-1">{body}</div>
      </div>
    </div>
  );
};
