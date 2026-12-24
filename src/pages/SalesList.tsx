import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CreditCard,
  FileText,
  Loader2,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { useStaffI18n } from '../i18n/staffLabels';
import {
  extractApiError,
  fmtIstDateTime,
  fmtPaise,
  fmtRs,
  generateIdempotencyKey,
} from '../utils/billingHelpers';
import { InvoiceReceiptModal } from '../components/InvoiceReceiptModal';
import { StaffSaleReturnModal } from '../components/StaffSaleReturnModal';

interface SaleRow {
  _id: string;
  invoiceNumber: string;
  createdAt: string;
  customerType: string;
  customerCategory?: string;
  farmerId?: string;
  farmerSummary?: {
    _id: string;
    name: string;
    farmerCode?: string;
    phoneNumber?: string;
  } | null;
  walkInCustomer?: {
    name?: string;
    phoneNumber?: string;
  };
  discountTotalPaise?: number;
  cultureId?: string;
  cultureSummary?: {
    _id: string;
    cultureId?: string;
    cropType?: string;
    pondLabel?: string;
  } | null;
  items: any[];
  totalAmount: number;
  totalAmountPaise?: number;
  paidAmount?: number;
  paidAmountPaise?: number;
  balanceDue?: number;
  balanceDuePaise?: number;
  paymentMode?: string;
  status: string;
}

const MODE_BADGE: Record<string, string> = {
  Cash: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  UPI: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  Bank: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
  Credit: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  Mixed: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
};

export default function SalesList() {
  const { t } = useStaffI18n();
  const { user } = useAuth();
  const canPay = hasStaffPermission(user, 'sales:create');
  const canReturn = hasStaffPermission(user, 'sales:return:request');
  const canViewFarmers = hasStaffPermission(user, 'farmers:view');
  const canViewCultures = hasStaffPermission(user, 'cultures:manage');

  const [invoices, setInvoices] = useState<SaleRow[]>([]);
  const [farmers, setFarmers] = useState<any[]>([]);
  const [cultures, setCultures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [paymentMode, setPaymentMode] = useState('All');
  const [farmerFilter, setFarmerFilter] = useState('');
  const [cultureFilter, setCultureFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Modals
  const [receiptInvoiceId, setReceiptInvoiceId] = useState<string | null>(null);
  const [returnInvoiceId, setReturnInvoiceId] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<SaleRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'Cash' | 'UPI' | 'Bank'>('Cash');
  const [payRef, setPayRef] = useState('');
  const [paying, setPaying] = useState(false);
  const [payErr, setPayErr] = useState('');

  const loadMeta = useCallback(async () => {
    try {
      const [fRes, cRes] = await Promise.all([
        canViewFarmers ? api.get('/shop/farmers', { params: { limit: 200 } }) : Promise.resolve({ data: [] }),
        canViewCultures ? api.get('/shop/cultures', { params: { limit: 200 } }) : Promise.resolve({ data: [] }),
      ]);
      setFarmers(Array.isArray(fRes.data) ? fRes.data : fRes.data?.farmers || []);
      setCultures(Array.isArray(cRes.data) ? cRes.data : cRes.data?.items || []);
    } catch {
      // Non-fatal metadata error
    }
  }, [canViewFarmers, canViewCultures]);

  const fetchSales = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = { limit: '250' };
      if (paymentMode !== 'All') params.paymentMode = paymentMode;
      if (farmerFilter) params.farmerId = farmerFilter;
      if (cultureFilter) params.cultureId = cultureFilter;
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      if (search.trim()) params.q = search.trim();

      const res = await api.get('/shop/sales', { params });
      const rows = Array.isArray(res.data) ? res.data : res.data?.items || [];
      setInvoices(rows);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load sales history'));
    } finally {
      setLoading(false);
    }
  }, [paymentMode, farmerFilter, cultureFilter, fromDate, toDate, search]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const timer = setTimeout(fetchSales, 180);
    return () => clearTimeout(timer);
  }, [fetchSales]);

  const summary = useMemo(() => {
    const active = invoices.filter((i) => i.status !== 'cancelled');
    const sumByMode = (m: string) =>
      active
        .filter((i) => i.paymentMode === m)
        .reduce((s, i) => s + Number(i.totalAmountPaise ?? Math.round((i.totalAmount || 0) * 100)), 0);
    const totalPaise = active.reduce(
      (s, i) => s + Number(i.totalAmountPaise ?? Math.round((i.totalAmount || 0) * 100)),
      0
    );
    return {
      count: active.length,
      totalPaise,
      cashPaise: sumByMode('Cash'),
      upiPaise: sumByMode('UPI'),
      bankPaise: sumByMode('Bank'),
      creditPaise: sumByMode('Credit') + sumByMode('Mixed'),
    };
  }, [invoices]);

  const getCustomerLabel = (inv: SaleRow) => {
    if (inv.farmerSummary) {
      return {
        name: inv.farmerSummary.name,
        sub: [inv.farmerSummary.farmerCode, inv.farmerSummary.phoneNumber].filter(Boolean).join(' · '),
        badge: inv.customerCategory === 'cash_customer' ? 'Cash Customer' : 'Shop Farmer',
      };
    }
    return {
      name: inv.walkInCustomer?.name || 'Walk-in Customer',
      sub: inv.walkInCustomer?.phoneNumber || 'Walk-in',
      badge: 'Walk-in',
    };
  };

  const getBalance = (inv: SaleRow) => {
    if (inv.balanceDuePaise != null) return inv.balanceDuePaise / 100;
    if (inv.balanceDue != null) return inv.balanceDue;
    return Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
  };

  const openPay = (inv: SaleRow) => {
    setPayTarget(inv);
    setPayAmount(getBalance(inv).toFixed(2));
    setPayMethod('Cash');
    setPayRef('');
    setPayErr('');
  };

  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPay || !payTarget) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayErr('Enter a valid amount.');
      return;
    }
    setPaying(true);
    setPayErr('');
    try {
      await api.post(`/shop/sales/${payTarget._id}/payments`, {
        amount: amt,
        method: payMethod,
        details: payRef.trim() ? { reference: payRef.trim() } : {},
        idempotencyKey: generateIdempotencyKey('sales-pay'),
      });
      setPayTarget(null);
      fetchSales();
    } catch (err) {
      setPayErr(extractApiError(err, 'Failed to record payment'));
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ReceiptText size={20} className="text-emerald-400" />
            {t('salesHistoryTitle')}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Filter by payment mode (Cash, UPI, Bank, Credit, Mixed), customer, culture cycle, and IST date.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchSales}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 flex items-center gap-1.5 transition"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">Bills</p>
          <p className="text-base font-bold text-white mt-0.5">{summary.count}</p>
        </div>
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">Total Revenue</p>
          <p className="text-base font-bold text-white mt-0.5">{fmtPaise(summary.totalPaise)}</p>
        </div>
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">Cash</p>
          <p className="text-base font-bold text-emerald-400 mt-0.5">{fmtPaise(summary.cashPaise)}</p>
        </div>
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">UPI</p>
          <p className="text-base font-bold text-sky-400 mt-0.5">{fmtPaise(summary.upiPaise)}</p>
        </div>
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">Bank</p>
          <p className="text-base font-bold text-indigo-400 mt-0.5">{fmtPaise(summary.bankPaise)}</p>
        </div>
        <div className="bg-white/4 border border-white/8 rounded-2xl p-3">
          <p className="text-[11px] text-zinc-500">Credit / Mixed</p>
          <p className="text-base font-bold text-amber-400 mt-0.5">{fmtPaise(summary.creditPaise)}</p>
        </div>
      </div>

      {/* Mode Tabs + Filters */}
      <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
        <div className="flex gap-1.5 flex-wrap">
          {([
            { id: 'All', label: t('filterAll') },
            { id: 'Cash', label: t('filterCash') },
            { id: 'UPI', label: t('filterUpi') },
            { id: 'Bank', label: t('filterBank') },
            { id: 'Credit', label: t('filterCredit') },
            { id: 'Mixed', label: t('filterMixed') },
          ]).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`sales-filter-mode-${tab.id.toLowerCase()}`}
              onClick={() => setPaymentMode(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                paymentMode === tab.id
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="staff-sales-filters">
          <div className="relative staff-sales-search">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Invoice#, customer name, phone, FRM…"
              data-testid="sales-search-input"
              aria-label="Search invoices"
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
            />
          </div>

          <select
            value={farmerFilter}
            onChange={(e) => setFarmerFilter(e.target.value)}
            data-testid="sales-farmer-filter"
            aria-label="Customer or farmer"
            className="bg-zinc-900 border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-500/60"
          >
            <option value="">All Customers / Farmers</option>
            {farmers.map((f) => (
              <option key={f._id} value={f._id}>
                {f.name} ({f.farmerCode || f.phoneNumber})
              </option>
            ))}
          </select>

          <select
            value={cultureFilter}
            onChange={(e) => setCultureFilter(e.target.value)}
            data-testid="sales-culture-filter"
            aria-label="Culture cycle"
            className="bg-zinc-900 border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-500/60"
          >
            <option value="">All Culture Cycles</option>
            {cultures.map((c) => (
              <option key={c._id} value={c._id}>
                {c.cultureId} · {c.cropType || 'Aquaculture'}
              </option>
            ))}
          </select>

          <div className="staff-sales-dates">
            <label className="min-w-0"><span className="block text-xs text-zinc-500 mb-1">From date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-2 py-2 text-xs text-white"
              title="From Date (IST)" aria-label="From Date (IST)"
            /></label>
            <label className="min-w-0"><span className="block text-xs text-zinc-500 mb-1">To date</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-2 py-2 text-xs text-white"
              title="To Date (IST)" aria-label="To Date (IST)"
            /></label>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/25 text-red-300 rounded-xl px-4 py-3 text-xs">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-xs text-zinc-400 gap-2">
          <Loader2 size={16} className="animate-spin text-emerald-400" /> Loading sales…
        </div>
      ) : invoices.length === 0 ? (
        <div className="bg-white/4 border border-white/8 rounded-2xl p-12 text-center text-zinc-500 text-xs">
          <ReceiptText size={34} className="mx-auto mb-3 text-zinc-400" />
          <p className="font-semibold text-base text-white">No invoices found</p>
          <p className="mt-1">New sales will appear here. Try changing the filters.</p>
        </div>
      ) : (
        <div className="bg-white/4 border border-white/8 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="staff-sales-results w-full text-xs">
              <thead>
                <tr className="border-b border-white/8 text-left text-zinc-400">
                  <th className="px-4 py-3">Invoice#</th>
                  <th className="px-4 py-3">Customer / Farmer</th>
                  <th className="px-4 py-3">Culture</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {invoices.map((inv) => {
                  const cust = getCustomerLabel(inv);
                  const bal = getBalance(inv);
                  return (
                    <tr key={inv._id} data-testid={`sales-row-${inv.invoiceNumber}`} className="hover:bg-white/3">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-emerald-400">{inv.invoiceNumber}</div>
                        <div className="text-[10px] text-zinc-500">{fmtIstDateTime(inv.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-white">{cust.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                            {cust.badge}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-500">{cust.sub}</div>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">
                        {inv.cultureSummary?.cultureId ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                            {inv.cultureSummary.cultureId}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            MODE_BADGE[inv.paymentMode || 'Cash'] || 'bg-white/10 text-zinc-300 border-white/10'
                          }`}
                        >
                          {inv.paymentMode || 'Cash'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-white">
                        <div>{fmtRs(inv.totalAmount)}</div>
                        {(inv.discountTotalPaise || 0) > 0 && (
                          <div className="text-[10px] text-amber-300">
                            Disc: -{fmtPaise(inv.discountTotalPaise)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        <span className={bal > 0 ? 'text-amber-400' : 'text-emerald-400'}>{fmtRs(bal)}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            data-testid={`sales-open-receipt-${inv.invoiceNumber}`}
                            onClick={() => setReceiptInvoiceId(inv._id)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-200 border border-white/10 text-[11px] flex items-center gap-1"
                          >
                            <FileText size={12} /> PDF / WA
                          </button>
                          {canReturn && inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setReturnInvoiceId(inv._id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] flex items-center gap-1"
                            >
                              <RotateCcw size={12} /> Return
                            </button>
                          )}
                          {canPay && bal > 0 && inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => openPay(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] flex items-center gap-1"
                            >
                              <CreditCard size={12} /> Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoice Receipt / PDF / WhatsApp Modal */}
      {receiptInvoiceId && (
        <InvoiceReceiptModal invoiceId={receiptInvoiceId} onClose={() => setReceiptInvoiceId(null)} />
      )}

      {/* Staff Return Request Modal */}
      {canReturn && returnInvoiceId && (
        <StaffSaleReturnModal
          invoiceId={returnInvoiceId}
          onClose={() => setReturnInvoiceId(null)}
          onSubmitted={() => void loadMeta()}
        />
      )}

      {/* Collect Payment Modal */}
      {canPay && payTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-white/15 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Collect Payment</h3>
                <p className="text-[11px] text-zinc-400">
                  {payTarget.invoiceNumber} · Due: {fmtRs(getBalance(payTarget))}
                </p>
              </div>
              <button type="button" onClick={() => setPayTarget(null)} className="text-zinc-400 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitPay} className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Amount (₹)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={getBalance(payTarget)}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Method</label>
                <div className="flex gap-2">
                  {(['Cash', 'UPI', 'Bank'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                        payMethod === m
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-white/5 border-white/10 text-zinc-400'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {payMethod !== 'Cash' && (
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Reference (Optional)"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                />
              )}
              {payErr && <p className="text-xs text-red-400">{payErr}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="flex-1 py-2 rounded-xl bg-white/5 text-xs text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="flex-1 py-2 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs"
                >
                  {paying ? 'Saving…' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
