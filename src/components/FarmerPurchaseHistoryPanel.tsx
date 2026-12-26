import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, FileText, Loader2, Printer, Search, Tag } from 'lucide-react';
import api from '../services/api';
import { extractApiError, fmtIstDate, fmtRs } from '../utils/billingHelpers';
import { buildFarmerPurchaseHistoryPrintHtml } from '../utils/farmerPurchaseHistoryPrint';
import { purchaseHistoryCategory, purchaseHistoryCategoryTotals, purchaseHistoryDiscountPercent } from '../utils/farmerPurchaseHistoryDisplay';

export interface FarmerPurchaseHistoryPanelProps {
  farmerId: string;
  farmerName?: string;
  fixedCultureId?: string;
  initialFrom?: string;
  initialTo?: string;
}

export const FarmerPurchaseHistoryPanel: React.FC<FarmerPurchaseHistoryPanelProps> = ({
  farmerId,
  farmerName,
  fixedCultureId,
  initialFrom = '',
  initialTo = '',
}) => {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [cultureId, setCultureId] = useState(fixedCultureId || 'all');
  const [paymentMode, setPaymentMode] = useState<'all' | 'cash' | 'credit'>('all');
  const [category, setCategory] = useState('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [q, setQ] = useState('');

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const historyParams = useCallback(() => {
    const params: Record<string, string> = {
      cultureId: fixedCultureId || cultureId || 'all',
      paymentMode,
      category,
      sortOrder,
    };
    if (from) params.from = from;
    if (to) params.to = to;
    if (q.trim()) params.q = q.trim();
    return params;
  }, [fixedCultureId, cultureId, paymentMode, category, sortOrder, from, to, q]);

  const loadHistory = useCallback(async () => {
    if (!farmerId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/shop/farmers/${farmerId}/purchases`, { params: historyParams() });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load farmer purchase history'));
    } finally {
      setLoading(false);
    }
  }, [farmerId, historyParams]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handlePrint = async () => {
    if (!farmerId || printLoading || loading) return;
    // Open on the user gesture, before the authenticated request, to avoid popup blockers.
    const win = window.open('', '_blank', 'width=960,height=760');
    if (!win) {
      setError('Print window blocked. Allow popups for this site and try Print again, or use Download PDF.');
      return;
    }
    win.opener = null;
    setPrintLoading(true);
    setError(null);
    try {
      win.document.title = 'Preparing purchase statement…';
      win.document.body.textContent = 'Preparing purchase statement…';
      const res = await api.get(`/shop/farmers/${farmerId}/purchases`, { params: historyParams() });
      if (win.closed) return;
      win.document.open();
      win.document.write(buildFarmerPurchaseHistoryPrintHtml(res.data));
      win.document.close();
      win.document.getElementById('print-report')?.addEventListener('click', () => win.print());
      await win.document.fonts.ready;
      if (!win.closed) {
        win.focus();
        win.print();
      }
    } catch (err) {
      if (!win.closed) win.close();
      setError(extractApiError(err, 'Failed to prepare purchase history print'));
    } finally {
      setPrintLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!farmerId || pdfLoading) return;
    setPdfLoading(true);
    setError(null);
    try {
      const res = await api.get(`/shop/farmers/${farmerId}/purchases/pdf`, {
        params: historyParams(),
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `purchase-history-${data?.farmerCode || farmerId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(extractApiError(err, 'Failed to download purchase history PDF'));
    } finally {
      setPdfLoading(false);
    }
  };

  const dateGroups: any[] = Array.isArray(data?.dateGroups) ? data.dateGroups : [];
  const cultures: any[] = Array.isArray(data?.cultures) ? data.cultures : [];
  const categoryTotals = purchaseHistoryCategoryTotals(data);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">
            {farmerName ? `${farmerName} — ` : ''}Date-Wise Purchase History ({data?.billCount ?? 0} bills)
          </h3>
          <p className="text-[11px] text-zinc-400">
            Historical invoice pricing, GST treatment &amp; separated Cash vs Credit totals
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || printLoading}
            onClick={() => void handlePrint()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-zinc-200 font-semibold disabled:opacity-50"
          >
            {printLoading ? <Loader2 size={13} className="animate-spin" /> : <Printer size={13} />}
            {printLoading ? 'Preparing…' : 'Print'}
          </button>
          <button
            type="button"
            disabled={pdfLoading}
            onClick={() => void handleDownloadPdf()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold"
          >
            {pdfLoading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            {pdfLoading ? 'Generating...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">{error}</div>
      )}

      {/* Cash vs Credit KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
          <span className="text-zinc-400 text-[11px] block">Period Total</span>
          <strong className="text-sm text-blue-300 font-mono">
            {fmtRs(Number(data?.totalPurchasedPaise || 0) / 100)}
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <span className="text-zinc-400 text-[11px] block">Cash Purchases</span>
          <strong className="text-sm text-emerald-300 font-mono">
            {fmtRs(Number(data?.cashPurchasedPaise || 0) / 100)}
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <span className="text-zinc-400 text-[11px] block">Credit Purchases</span>
          <strong className="text-sm text-amber-300 font-mono">
            {fmtRs(Number(data?.creditPurchasedPaise || 0) / 100)}
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-white/5 border border-white/10">
          <span className="text-zinc-400 text-[11px] block">Returns Credited</span>
          <strong className="text-sm text-zinc-200 font-mono">
            {fmtRs(Number(data?.totalReturnedPaise || 0) / 100)}
          </strong>
        </div>
      </div>

      {/* Category Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {categoryTotals.map(([cat, grossPaise]) => (
          <div
            key={cat}
            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/4 border border-white/8"
          >
            <span className="text-zinc-400 flex items-center gap-1">
              <Tag size={11} /> {cat}
            </span>
            <strong className="text-zinc-200 font-mono">
              {fmtRs(grossPaise / 100)}
            </strong>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
        />
        {!fixedCultureId && (
          <select
            value={cultureId}
            onChange={(e) => setCultureId(e.target.value)}
            className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
          >
            <option value="all">All Cultures</option>
            <option value="active">Active Cultures</option>
            <option value="completed">Completed Cultures</option>
            {cultures.map((c) => (
              <option key={c._id} value={c._id}>
                {c.cultureId} ({c.status})
              </option>
            ))}
          </select>
        )}
        <select
          value={paymentMode}
          onChange={(e) => setPaymentMode(e.target.value as any)}
          className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="all">Cash &amp; Credit</option>
          <option value="cash">Cash Only</option>
          <option value="credit">Credit Only</option>
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
        >
          <option value="all">All Categories</option>
          <option value="Feed">Feed</option>
          <option value="Medicine">Medicine</option>
          <option value="Minerals">Minerals</option>
          <option value="Probiotic">Probiotic</option>
          <option value="Disinfectant">Disinfectant</option>
          <option value="Chemical">Chemical</option>
          <option value="Equipment">Equipment</option>
          <option value="IoT">IoT</option>
          <option value="Packaging">Packaging</option>
          <option value="Other">All other categories</option>
        </select>
        <div className="flex gap-1">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Product / Inv..."
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
          />
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-bold"
            aria-label="Search purchase history"
          >
            <Search size={13} />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-end">
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as any)}
          className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-zinc-300"
        >
          <option value="desc">Newest Date First</option>
          <option value="asc">Chronological (Oldest)</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-zinc-400">
          <Loader2 size={18} className="animate-spin mr-2" /> Loading purchases…
        </div>
      ) : dateGroups.length === 0 ? (
        <div className="p-6 text-center rounded-xl bg-white/4 border border-white/8 text-zinc-500">
          No purchase invoices match current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {dateGroups.map((dg: any) => (
            <div key={dg.dateKey} className="rounded-xl bg-white/4 border border-white/10 overflow-hidden">
              <div className="px-3.5 py-2 bg-white/6 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Calendar size={13} className="text-emerald-400" />
                  {fmtIstDate(dg.dateKey)} ({dg.invoiceCount} bill{dg.invoiceCount === 1 ? '' : 's'})
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="text-emerald-300">Cash: {fmtRs(Number(dg.cashTotalPaise || 0) / 100)}</span>
                  <span className="text-amber-300">Credit: {fmtRs(Number(dg.creditTotalPaise || 0) / 100)}</span>
                  <span className="font-bold text-white font-mono">
                    Date Total: {fmtRs(Number(dg.dateTotalPaise || 0) / 100)}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-white/8">
                {(dg.invoices || []).map((inv: any) => (
                  <div key={inv._id} className="p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-emerald-400 flex items-center gap-1">
                          <FileText size={12} /> {inv.invoiceNumber}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            inv.isCreditPurchase ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {inv.isCreditPurchase ? 'Credit' : `Cash (${inv.paymentMode || 'Instant'})`}
                        </span>
                        {inv.cultureCode && (
                          <span className="text-[10px] font-mono text-zinc-400">{inv.cultureCode}</span>
                        )}
                      </div>
                      <span className="font-bold text-white font-mono">
                        Bill: {fmtRs(Number(inv.totalAmountPaise || 0) / 100)}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="text-zinc-500 border-b border-white/8">
                            <th className="py-1 pr-2">Product</th>
                            <th className="py-1 pr-2">Brand / Cat</th>
                            <th className="py-1 pr-2 text-right">Qty</th>
                            <th className="py-1 pr-2 text-right">Appr. Rate</th>
                            <th className="py-1 pr-2 text-right">Disc %</th>
                            <th className="py-1 pr-2">GST</th>
                            <th className="py-1 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {(inv.items || []).map((it: any, iIdx: number) => (
                            <tr key={`${inv._id}-it-${iIdx}`}>
                              <td className="py-1.5 pr-2 font-medium text-white">{it.productName}</td>
                              <td className="py-1.5 pr-2 text-zinc-400">
                                {[it.company || it.brand, purchaseHistoryCategory(it)].filter(Boolean).join(' · ') || '—'}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono text-zinc-300">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono text-zinc-300">
                                {fmtRs(Number(it.approvedRatePaise ?? it.unitPricePaise ?? 0) / 100)}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono text-zinc-400">
                                {purchaseHistoryDiscountPercent(it)}
                              </td>
                              <td className="py-1.5 pr-2 text-zinc-400">{it.gstTreatment || '0% GST'}</td>
                              <td className="py-1.5 text-right font-bold font-mono text-white">
                                {fmtRs(Number(it.lineTotalPaise || 0) / 100)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
