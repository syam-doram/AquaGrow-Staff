import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import {
  AlertCircle,
  Banknote,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import { DayCloseStockTable, type DailyStockRow, printDailyStock } from '../components/DayCloseStockTable';
import {
  CASH_DENOMINATIONS,
  buildDenominationsPayload,
  computeStaffCashDenominationsTotalPaise,
  computeStaffDayClosePreview,
  formatStaffInr,
} from '../utils/dayCloseHelpers';

interface PhysicalCount {
  [productId: string]: string;
}

function getIstTodayKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const DayClose: React.FC = () => {
  const [dateKey, setDateKey] = useState(getIstTodayKey);
  const [stock, setStock] = useState<any>(null);
  const [tab, setTab] = useState<'today' | 'history'>('today');
  const [history, setHistory] = useState<any[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [historyDate, setHistoryDate] = useState('');
  const [historyDetail, setHistoryDetail] = useState<any>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [stockReason, setStockReason] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<PhysicalCount>({});
  const [openingRupees, setOpeningRupees] = useState('0');
  const [manualActualRupees, setManualActualRupees] = useState('');
  const [denomCounts, setDenomCounts] = useState<Record<number, string>>({});
  const [varianceReason, setVarianceReason] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [idemKey, setIdemKey] = useState(() => `dc-staff-${Date.now()}`);

  const rows: DailyStockRow[] = stock?.rows || [];
  const allCounted = rows.every(r => counts[r.productId]?.trim() !== '' && counts[r.productId] != null && Number.isFinite(Number(counts[r.productId])) && Number(counts[r.productId]) >= 0);
  const stockDifference = rows.some(r => counts[r.productId] != null && counts[r.productId] !== '' && Math.abs(Number(counts[r.productId]) - r.expectedQty) > 0.0000005);


  const loadDayClose = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStock(null);
    setCounts({});
    try {
      const [stockRes, prevRes] = await Promise.all([
        api.get('/dayclose/stock-preview', { params: { date: dateKey } }),
        api.get('/dayclose/preview', { params: { date: dateKey } }),
      ]);
      setStock(stockRes.data);
      if (stockRes.data?.status === 'reopened') {
        setCounts(Object.fromEntries((stockRes.data.rows || []).filter((r: DailyStockRow) => r.actualQty != null).map((r: DailyStockRow) => [r.productId, String(r.actualQty)])));
      }
      const prev = prevRes.data || null;
      setPreview(prev);
      if (prev?.suggestedOpeningCashPaise != null) {
        setOpeningRupees(String(Number(prev.suggestedOpeningCashPaise || 0) / 100));
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load Cash Counter closing preview');
    } finally {
      setLoading(false);
    }
  }, [dateKey]);

  useEffect(() => {
    if (tab === 'today') void loadDayClose();
  }, [loadDayClose, tab]);

  const loadHistory = useCallback(async (page: number) => {
    setHistoryLoading(true);
    setError(null);
    try {
      const res = await api.get('/dayclose/stock-history', { params: { page } });
      setHistory(res.data.items || []); setHasMore(Boolean(res.data.hasMore)); setHistoryPage(page);
    } catch (err: any) { setError(err.response?.data?.error || 'Failed to load history'); }
    finally { setHistoryLoading(false); }
  }, []);
  useEffect(() => { if (tab === 'history') void loadHistory(1); }, [tab, loadHistory]);
  const openHistory = async (date: string) => {
    if (!date) return;
    setHistoryDate(date); setHistoryDetail(null); setHistoryLoading(true); setError(null);
    try { const res = await api.get('/dayclose/stock-history', { params: { date } }); setHistoryDetail(res.data); }
    catch (err: any) { setError(err.response?.data?.error || 'Failed to load closing'); }
    finally { setHistoryLoading(false); }
  };

  const denominationsPaise = useMemo(
    () => computeStaffCashDenominationsTotalPaise(denomCounts),
    [denomCounts]
  );

  const manualActualCashPaise = useMemo(() => {
    if (manualActualRupees.trim() === '') return null;
    const n = Number(manualActualRupees);
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : null;
  }, [manualActualRupees]);

  const openingCashPaise = useMemo(() => {
    const n = Number(openingRupees);
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
  }, [openingRupees]);

  const cashCalc = useMemo(
    () =>
      computeStaffDayClosePreview({
        openingCashPaise,
        preview,
        denominationsPaise,
        manualActualCashPaise,
      }),
    [openingCashPaise, preview, denominationsPaise, manualActualCashPaise]
  );

  const setCount = (id: string, val: string) => setCounts((prev) => ({ ...prev, [id]: val }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cashCalc.requiresVarianceReason && !varianceReason.trim()) {
      setError('Mandatory variance reason is required when actual cash differs from expected cash.');
      return;
    }

    if (!stock?.revision || stock.locked || !allCounted || (stockDifference && !stockReason.trim())) {
      setError('Count every product and explain any stock difference before closing.');
      return;
    }
    if (!window.confirm('Save and lock this date’s closing counts? Only Admin can reopen it.')) return;
    const physicalCount = Object.fromEntries(rows.map(r => [r.productId, Number(counts[r.productId])]));

    setError(null);
    setSubmitting(true);
    try {
      const denominations = buildDenominationsPayload(denomCounts);
      const res = await api.post('/dayclose', {
        date: dateKey,
        openingCashPaise,
        actualCashBalancePaise: cashCalc.actualCountedPaise,
        ...(denominations.length > 0 ? { denominations } : {}),
        cashVarianceReason: varianceReason.trim() || undefined,
        enforceVarianceReason: true,
        physicalCount,
        stockRevision: stock.revision,
        stockVarianceReason: stockReason.trim(),
        staffNotes: staffNotes.trim() || undefined,
        idempotencyKey: idemKey,
      });
      setSuccess(
        `Day Close submitted cleanly for ${res.data?.dateKey || dateKey}. Expected ${formatStaffInr(cashCalc.expectedClosingPaise)}, Actual Counted ${formatStaffInr(cashCalc.actualCountedPaise)}.`
      );
      setIdemKey(`dc-staff-${Date.now()}`);
      setDenomCounts({});
      setManualActualRupees('');
      setVarianceReason('');
      setStaffNotes('');
      setStockReason('');
      await loadDayClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit day close');
      if (err.response?.data?.code === 'DAYCLOSE_STOCK_CHANGED') setStock(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && tab === 'today') {
    return (
      <div className="flex justify-center py-24">
        <Loader2 size={28} className="animate-spin text-emerald-400" />
      </div>
    );
  }

  const inflowsTotalPaise =
    Number(preview?.cashSalesPaise || 0) +
    Number(preview?.cashCreditRecoveriesPaise || 0) +
    Number(preview?.cashTransfersReceivedPaise || 0) +
    Number(preview?.otherCashReceiptsPaise || 0);
  const outflowsTotalPaise =
    Number(preview?.cashRefundsPaise || 0) +
    Number(preview?.authorizedCashOutflowsPaise || 0) +
    Number(preview?.cashTransfersSentPaise || 0);

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ClipboardCheck size={24} className="text-teal-400" /> Daily Stock & Cash Closing
          </h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Verify counter cash denominations, cash drawer movements &amp; physical stock for IST {dateKey}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateKey}
            readOnly
            className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => tab === 'history' ? void loadHistory(historyPage) : void loadDayClose()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-white/10 pb-2">
        <button type="button" onClick={() => { setDateKey(getIstTodayKey()); setSuccess(null); setTab('today'); }} className={`px-4 py-2 rounded-xl text-sm font-bold ${tab === 'today' ? 'bg-teal-600 text-white' : 'text-zinc-400'}`}>Today</button>
        <button type="button" onClick={() => { setTab('history'); setHistoryDetail(null); }} className={`px-4 py-2 rounded-xl text-sm font-bold ${tab === 'history' ? 'bg-teal-600 text-white' : 'text-zinc-400'}`}>History</button>
      </div>
      {/* Role Confidentiality Notice */}
      <div className="flex items-center gap-2 p-3 rounded-xl bg-white/4 border border-white/10 text-xs text-zinc-400">
        <Lock size={14} className="text-teal-400 shrink-0" />
        <span>
          Cash Counter view only. UPI/Bank direct settlements, supplier balances, bank balances, wholesale purchase rates &amp; profit margins are restricted to authorized Finance roles.
        </span>
      </div>

      {success && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
          <div className="flex items-center gap-2 font-semibold mb-1">
            <CheckCircle2 size={18} /> Day Close Submitted!
          </div>
          <p className="text-sm">{success}</p>
          <button onClick={() => setSuccess(null)} className="mt-2 text-xs underline text-emerald-300">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}><X size={14} /></button>
        </div>
      )}

      {tab === 'history' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <input type="date" max={getIstTodayKey()} value={historyDate} onChange={e => setHistoryDate(e.target.value)} className="bg-zinc-900 border border-white/15 rounded-xl p-2 text-white" />
            <button type="button" onClick={() => void openHistory(historyDate)} className="bg-teal-600 rounded-xl px-4 py-2 text-white">Find date</button>
          </div>
          {historyLoading && <p className="text-zinc-400">Loading…</p>}
          {!historyLoading && history.length === 0 && <p className="text-zinc-400">No saved closings yet.</p>}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.map(h => <button key={h.dateKey} type="button" onClick={() => void openHistory(h.dateKey)} className="text-left border border-white/10 rounded-xl p-4 bg-white/5 hover:border-teal-400">
              <div className="flex justify-between gap-2 text-white font-bold"><span>{h.dateKey}</span><span className="text-xs text-teal-300 capitalize">{h.status}</span></div>
              <p className="text-xs text-zinc-400 mt-1">{h.submittedByName || 'Staff'} {h.legacy ? '· Earlier cash-only record' : ''}</p>
            </button>)}
          </div>
          <div className="flex gap-2 items-center text-sm text-zinc-300">
            <button type="button" disabled={historyPage <= 1 || historyLoading} onClick={() => void loadHistory(historyPage - 1)} className="px-3 py-2 border border-white/10 rounded-lg disabled:opacity-40">Previous</button>
            Page {historyPage}
            <button type="button" disabled={!hasMore || historyLoading} onClick={() => void loadHistory(historyPage + 1)} className="px-3 py-2 border border-white/10 rounded-lg disabled:opacity-40">Next</button>
          </div>
          {historyDetail && <div className="space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2 className="text-white font-bold">{historyDetail.dateKey} · {historyDetail.status}</h2>
              {!historyDetail.legacy && <button type="button" onClick={() => printDailyStock(historyDetail)} className="px-3 py-2 rounded-xl bg-white/10 text-white">Print / PDF</button>}
              {historyDetail.status === 'reopened' && <button type="button" onClick={() => { setDateKey(historyDetail.dateKey); setSuccess(null); setTab('today'); }} className="px-3 py-2 rounded-xl bg-teal-600 text-white">Correct reopened closing</button>}
            </div>
            {historyDetail.legacy ? <p className="text-amber-300">This older closing has no verified product snapshot. Historical quantities cannot be recovered from current stock.</p> : <DayCloseStockTable rows={historyDetail.rows || []} />}
            {historyDetail.stockVarianceReason && <p className="text-amber-200 text-sm">Stock difference: {historyDetail.stockVarianceReason}</p>}
          </div>}
        </div>
      ) : stock?.locked ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-teal-300 bg-teal-500/10 p-4 rounded-xl">
            <span><Lock className="inline mr-2" size={16} /> {dateKey} saved · {stock.status}. Admin reopen required for correction.</span>
            {!stock.legacy && <button type="button" onClick={() => printDailyStock(stock)} className="px-3 py-2 rounded-xl bg-teal-800 text-white">Print / PDF</button>}
          </div>
          {stock.legacy ? <p className="text-amber-300">No verified stock snapshot for this earlier closing.</p> : <DayCloseStockTable rows={rows} />}
          {stock.stockVarianceReason && <p className="text-amber-200 text-sm">{stock.stockVarianceReason}</p>}
        </div>
      ) : stock && preview ? (
        <>
      {/* Cash Drawer Movement Summary Cards */}
      {preview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white/4 border border-white/10 rounded-xl p-3">
            <p className="text-zinc-400">Suggested Opening Cash</p>
            <p className="text-lg font-bold text-white mt-0.5">{formatStaffInr(preview.suggestedOpeningCashPaise)}</p>
            <p className="text-[11px] text-zinc-500">{preview.priorClosingDateKey ? `Prior closing: ${preview.priorClosingDateKey}` : 'Cash counter float'}</p>
          </div>
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
            <p className="text-emerald-300">Counter Cash Inflows</p>
            <p className="text-lg font-bold text-emerald-400 mt-0.5">+{formatStaffInr(inflowsTotalPaise)}</p>
            <p className="text-[11px] text-zinc-400">Sales {formatStaffInr(preview.cashSalesPaise)} · Rec. {formatStaffInr(preview.cashCreditRecoveriesPaise)}</p>
          </div>
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
            <p className="text-rose-300">Authorized Cash Outflows</p>
            <p className="text-lg font-bold text-rose-400 mt-0.5">-{formatStaffInr(outflowsTotalPaise)}</p>
            <p className="text-[11px] text-zinc-400">Vouchers &amp; refunds from Cash</p>
          </div>
          <div className="bg-teal-500/15 border border-teal-500/30 rounded-xl p-3">
            <p className="text-teal-200 font-semibold">Expected Closing Cash</p>
            <p className="text-lg font-extrabold text-white mt-0.5">{formatStaffInr(cashCalc.expectedClosingPaise)}</p>
          </div>
        </div>
      )}

      {/* Sanitized Cash Counter Vouchers Today */}
      {(preview?.cashCounterTransactions || []).length > 0 && (
        <div className="bg-white/4 border border-white/10 rounded-2xl p-4 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
            <Banknote size={14} className="text-teal-400" /> Cash Drawer Vouchers ({preview.cashCounterTransactions.length})
          </h2>
          <div className="max-h-44 overflow-y-auto divide-y divide-white/6 text-xs">
            {preview.cashCounterTransactions.map((tx: any, i: number) => (
              <div key={`${tx.voucherRef}-${i}`} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-zinc-300">{tx.voucherRef}</span>{' '}
                  <span className="text-zinc-400">· {tx.description}</span>
                </div>
                <span className={`font-mono font-bold ${tx.direction === 'IN' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {tx.direction === 'IN' ? '+' : '-'}{formatStaffInr(tx.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!success && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <DayCloseStockTable rows={rows} counts={counts} onCount={setCount} />
          {stockDifference && <label className="block text-sm text-amber-300">Stock difference reason *
            <textarea required value={stockReason} onChange={e => setStockReason(e.target.value)} className="mt-1 w-full rounded-xl bg-zinc-900 border border-amber-500/40 p-3 text-white" />
          </label>}

          {/* Opening & Denomination Cash Count */}
          <div className="bg-white/4 border border-white/10 rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Opening Cash Float (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingRupees}
                  onChange={(e) => setOpeningRupees(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Manual Physical Cash Override (Optional if using denominations)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualActualRupees}
                  onChange={(e) => setManualActualRupees(e.target.value)}
                  placeholder={String(cashCalc.actualCountedPaise / 100)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                  <Calculator size={14} className="text-teal-400" /> Note &amp; Coin Denominations
                </span>
                <strong className="font-mono text-teal-300">Denominations Total: {formatStaffInr(denominationsPaise)}</strong>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {CASH_DENOMINATIONS.map((d) => (
                  <div key={d.denominationPaise} className="bg-white/5 border border-white/10 rounded-xl p-2 flex items-center justify-between gap-2">
                    <span className="font-bold text-zinc-200">{d.label}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={denomCounts[d.denominationPaise] || ''}
                      onChange={(e) => setDenomCounts((p) => ({ ...p, [d.denominationPaise]: e.target.value }))}
                      className="w-16 bg-zinc-900 border border-white/15 rounded-lg px-2 py-1 text-right font-mono text-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-zinc-900 border border-white/10 text-xs">
              <div>
                <p className="text-zinc-400">Expected Cash</p>
                <p className="font-bold text-white text-sm font-mono">{formatStaffInr(cashCalc.expectedClosingPaise)}</p>
              </div>
              <div>
                <p className="text-zinc-400">Actual Counted</p>
                <p className="font-bold text-white text-sm font-mono">{formatStaffInr(cashCalc.actualCountedPaise)}</p>
              </div>
              <div>
                <p className="text-zinc-400">Cash Variance</p>
                <p className={`font-bold text-sm font-mono ${cashCalc.variancePaise === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {formatStaffInr(cashCalc.variancePaise)}
                </p>
              </div>
            </div>

            {cashCalc.requiresVarianceReason && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                <label className="block text-xs font-bold text-amber-300">Mandatory Cash Variance Reason *</label>
                <input
                  required
                  value={varianceReason}
                  onChange={(e) => setVarianceReason(e.target.value)}
                  placeholder="Explain shortage or excess before submitting"
                  className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Closing Notes</label>
              <input
                value={staffNotes}
                onChange={(e) => setStaffNotes(e.target.value)}
                placeholder="Handover / shift closing remarks"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !stock?.revision || !allCounted || (stockDifference && !stockReason.trim()) || (cashCalc.requiresVarianceReason && !varianceReason.trim())}
            className="w-full flex items-center justify-center gap-2 py-3 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white font-bold rounded-2xl text-sm transition cursor-pointer"
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            {submitting ? 'Submitting…' : 'Close & Save This Date'}
          </button>
        </form>
      )}
        </>
      ) : <p className="text-zinc-400">Refresh to load the closing preview.</p>}
    </div>
  );
};

export default DayClose;
