import { previewBatchBilling, confirmBatchBilling } from '../utils/confirmBatchBilling';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import api from '../services/api';
import { useStaffI18n } from '../i18n/staffLabels';
import {
  AdditionalDiscountMode,
  BillingLineItem,
  StaffProduct,
  computeStaffCartSummary,
  extractApiError,
  fmtIstDate,
  fmtPaise,
  generateIdempotencyKey,
  getDefaultPackageUnit,
  validateLineItemInput,
} from '../utils/billingHelpers';
import { ProductSelectorCard } from '../components/ProductSelectorCard';
import { DiscountGovernancePanel, type DiscountGateState } from '../components/DiscountGovernancePanel';
import { InvoiceReceiptModal } from '../components/InvoiceReceiptModal';

interface ShopFarmerRow {
  _id: string;
  farmerCode?: string;
  name: string;
  phoneNumber: string;
  village?: string;
  creditStatus?: string;
  creditLimitPaise?: number;
  totalCreditPaise?: number;
  availableCreditPaise?: number;
  whatsappOptIn?: boolean;
}

interface CreditEligibility {
  farmerId: string;
  farmerCode?: string;
  name: string;
  phoneNumber: string;
  village?: string;
  isActive: boolean;
  whatsappOptIn?: boolean;
  creditStatus: string;
  creditLimitPaise: number;
  currentOutstandingPaise: number;
  availableCreditPaise: number;
  agreementStatusSummary: {
    hasAgreement: boolean;
    status: string;
    agreementNumber?: string;
    hasVerifiedAgreement: boolean;
    expired?: boolean;
    reason?: string;
  };
  activeCultures: Array<{
    _id: string;
    cultureCode?: string;
    cropType?: string;
    pondName?: string;
    startDate?: string;
    status: string;
  }>;
  canBillCredit: boolean;
  reasons: string[];
}

export default function CreditBillingPage() {
  const { t } = useStaffI18n();

  const [products, setProducts] = useState<StaffProduct[]>([]);
  const [farmerSearch, setFarmerSearch] = useState('');
  const [farmers, setFarmers] = useState<ShopFarmerRow[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [searchingFarmers, setSearchingFarmers] = useState(false);

  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);
  const [eligibility, setEligibility] = useState<CreditEligibility | null>(null);
  const [loadingEligibility, setLoadingEligibility] = useState(false);
  const [selectedCultureId, setSelectedCultureId] = useState('');

  // Cart & optional upfront partial payment
  const [items, setItems] = useState<BillingLineItem[]>([]);
  const [overallDiscountMode, setOverallDiscountMode] = useState<AdditionalDiscountMode>('none');
  const [overallDiscountValue, setOverallDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [discountResetSignal, setDiscountResetSignal] = useState(0);
  const [discountGate, setDiscountGate] = useState<DiscountGateState>({ blocked: false, blockMessage: null });
  const [upfrontAmount, setUpfrontAmount] = useState('');
  const [upfrontMode, setUpfrontMode] = useState<'Cash' | 'UPI' | 'Bank'>('Cash');
  const [upfrontRef, setUpfrontRef] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('credit'));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receiptState, setReceiptState] = useState<{ invoiceId: string; delivery?: any } | null>(null);

  const loadInitial = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [prodRes, farmRes] = await Promise.all([
        api.get('/shop/products'),
        api.get('/shop/farmers', { params: { limit: 25 } }),
      ]);
      setProducts(Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || []);
      setFarmers(Array.isArray(farmRes.data) ? farmRes.data : farmRes.data?.farmers || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load products or farmers'));
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setSearchingFarmers(true);
      try {
        const res = await api.get('/shop/farmers', {
          params: farmerSearch.trim() ? { q: farmerSearch.trim(), limit: 25 } : { limit: 25 },
        });
        setFarmers(Array.isArray(res.data) ? res.data : res.data?.farmers || []);
      } catch {
        // Ignore transient search error
      } finally {
        setSearchingFarmers(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [farmerSearch]);

  const loadEligibility = useCallback(async (farmerId: string) => {
    setSelectedFarmerId(farmerId);
    setLoadingEligibility(true);
    setError('');
    try {
      const res = await api.get(`/shop/farmers/${farmerId}/credit-eligibility`);
      const data: CreditEligibility = res.data;
      setEligibility(data);
      setWhatsappOptIn(Boolean(data.whatsappOptIn));
      if (data.activeCultures?.length === 1) {
        setSelectedCultureId(data.activeCultures[0]._id);
      } else {
        setSelectedCultureId(data.activeCultures?.[0]?._id || '');
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not verify farmer credit eligibility'));
      setEligibility(null);
    } finally {
      setLoadingEligibility(false);
    }
  }, []);

  const addProduct = (product: StaffProduct) => {
    setError('');
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product._id === product._id);
      if (idx >= 0) {
        const next = [...prev];
        const curr = Number(next[idx].quantity) || 0;
        next[idx] = { ...next[idx], quantity: String(curr + 1) };
        return next;
      }
      return [...prev, { product, quantity: '1', unit: getDefaultPackageUnit(product) }];
    });
  };

  const updateQty = (idx: number, quantity: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity } : it)));
  };

  const updateUnit = (idx: number, unit: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unit } : it)));
  };

  const updateDiscount = (idx: number, discountMode: AdditionalDiscountMode, discountValue: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, discountMode, discountValue } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const cartSummary = useMemo(
    () =>
      computeStaffCartSummary({
        billingMode: 'credit',
        items,
        overallDiscountMode,
        overallDiscountValue,
      }),
    [items, overallDiscountMode, overallDiscountValue]
  );

  const estimateTotals = {
    taxablePaise: cartSummary.taxablePaise,
    gstPaise: cartSummary.gstPaise,
    totalPaise: cartSummary.totalPaise,
  };

  const upfrontPaise = useMemo(() => {
    const val = Number(upfrontAmount || 0);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Math.round(val * 100);
  }, [upfrontAmount]);

  const financedCreditPaise = Math.max(0, estimateTotals.totalPaise - upfrontPaise);
  const exceedsAvailableCredit = Boolean(
    eligibility && financedCreditPaise > (eligibility.availableCreditPaise ?? 0)
  );

  const lineValidationError = useMemo(() => {
    for (const item of items) {
      const msg = validateLineItemInput(item, 'credit');
      if (msg) return msg;
    }
    return null;
  }, [items]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!eligibility) {
      setError('Select a registered Shop Farmer first.');
      return;
    }
    if (!eligibility.canBillCredit) {
      setError(eligibility.reasons?.[0] || 'Farmer is not eligible for credit (Appu) billing.');
      return;
    }
    if (!selectedCultureId) {
      setError('Select an active Culture Cycle before completing a credit bill.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one product.');
      return;
    }
    if (lineValidationError) {
      setError(lineValidationError);
      return;
    }
    if (discountGate.blocked) {
      setError(discountGate.blockMessage || 'Additional discount requires valid reason or Admin approval.');
      return;
    }

    setSubmitting(true);
    try {
      const payment =
        upfrontPaise > 0
          ? {
              method: 'Mixed',
              allocations: [
                {
                  method: upfrontMode,
                  amountPaise: upfrontPaise,
                  ...(upfrontRef.trim() ? { transactionId: upfrontRef.trim() } : {}),
                },
              ],
            }
          : { method: 'Credit', details: {} };

      const ovNum = Number(overallDiscountValue || 0);
      const payload: any = {
        customerType: 'shop_farmer',
        customerCategory: 'shop_farmer',
        billingMode: 'credit',
        strictCreditValidation: true,
        farmerId: eligibility.farmerId,
        cultureId: selectedCultureId,
        whatsappOptIn,
        items: items.map((i) => {
          const dNum = Number(i.discountValue || 0);
          return {
            productId: i.product._id,
            quantity: Number(i.quantity),
            unit: i.unit,
            ...(i.discountMode === 'amount' && dNum > 0
              ? { discountMode: 'amount', discountAmount: dNum }
              : i.discountMode === 'percent' && dNum > 0
                ? { discountMode: 'percent', discountPercent: dNum }
                : {}),
          };
        }),
        ...(overallDiscountMode !== 'none' && ovNum > 0
          ? { overallDiscount: { mode: overallDiscountMode, value: ovNum } }
          : {}),
        ...(discountReason.trim() ? { discountReason: discountReason.trim() } : {}),
        ...(discountGate.discountApprovalId ? { discountApprovalId: discountGate.discountApprovalId } : {}),
        payment,
        notes: notes.trim() || undefined,
        idempotencyKey,
      };
      const preview = await previewBatchBilling(payload);
      if (upfrontPaise >= preview.totalAmountPaise) { setError('Full upfront payment should use Cash Billing.'); return; }
      if (preview.totalAmountPaise - upfrontPaise > (eligibility.availableCreditPaise ?? 0)) { setError('Actual batch-priced bill exceeds available credit.'); return; }
      if (!confirmBatchBilling(preview)) return;
      const res = await api.post('/shop/sales', {...payload, expectedPricingFingerprint:preview.draftFingerprint});
      const invoiceId = res.data?._id || res.data?.invoice?._id;
      setReceiptState({
        invoiceId,
        delivery: res.data?.whatsappDelivery || null,
      });

      setItems([]);
      setOverallDiscountMode('none');
      setOverallDiscountValue('');
      setDiscountReason('');
      setDiscountResetSignal((c) => c + 1);
      setUpfrontAmount('');
      setUpfrontRef('');
      setNotes('');
      setIdempotencyKey(generateIdempotencyKey('credit'));
      await Promise.all([loadInitial(), loadEligibility(eligibility.farmerId)]);
    } catch (err) {
      setError(extractApiError(err, 'Credit invoice creation blocked by server validation'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="flex items-center justify-center h-64 text-zinc-400 gap-2 text-sm">
        <Loader2 size={18} className="animate-spin text-amber-400" />
        Loading Credit Billing…
      </div>
    );
  }

  return (
    <div className="space-y-5 staff-billing-page">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <CreditCard size={20} className="text-amber-400" />
              {t('navCreditBilling')}
            </h1>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
              Strict Agreement &amp; Limit Guard
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Available strictly for active, credit-approved Shop Farmers with a verified agreement, active culture cycle, and available limit.
          </p>
        </div>
        <Link
          to="/invoice/cash"
          className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 text-xs font-medium transition"
        >
          Switch to {t('navCashBilling')} →
        </Link>
      </div>

      {error && (
        <div
          data-testid="credit-billing-error"
          className="flex items-start gap-2 bg-red-500/10 border border-red-500/25 text-red-300 rounded-xl px-4 py-3 text-xs"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="staff-billing-grid">
        <div className="staff-billing-entry space-y-4">
        {/* Farmer Selector & Eligibility Panel */}
        <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">
            Select Credit-Approved Farmer
          </label>

          {!eligibility && (
            <div className="space-y-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={farmerSearch}
                  onChange={(e) => setFarmerSearch(e.target.value)}
                  placeholder={t('searchFarmerPlaceholder')}
                  data-testid="credit-farmer-search"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-500/60"
                />
                {searchingFarmers && (
                  <Loader2 size={14} className="animate-spin text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              <div className="max-h-52 overflow-y-auto bg-zinc-900/70 border border-white/10 rounded-xl divide-y divide-white/5">
                {farmers.length === 0 ? (
                  <p className="p-3 text-xs text-zinc-500 text-center">No matching registered farmers found.</p>
                ) : (
                  farmers.slice(0, 15).map((f) => (
                    <button
                      key={f._id}
                      type="button"
                      data-testid={`select-credit-farmer-${f.farmerCode || f._id}`}
                      onClick={() => loadEligibility(f._id)}
                      className="w-full text-left px-3 py-2.5 hover:bg-white/5 flex items-center justify-between gap-2 transition"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-white">{f.name}</span>
                          {f.farmerCode && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                              {f.farmerCode}
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold ${
                              f.creditStatus === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-red-500/15 text-red-300'
                            }`}
                          >
                            {f.creditStatus || 'pending'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {f.phoneNumber} {f.village ? `· ${f.village}` : ''} · Avail: {fmtPaise(f.availableCreditPaise)}
                        </p>
                      </div>
                      <span className="text-[11px] text-amber-400 font-medium">Check &amp; Select</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {loadingEligibility && (
            <div className="flex items-center gap-2 text-xs text-zinc-400 py-3">
              <Loader2 size={14} className="animate-spin text-amber-400" />
              Checking credit approval, agreement &amp; active culture cycle…
            </div>
          )}

          {eligibility && !loadingEligibility && (
            <div className="space-y-3" data-testid="credit-eligibility-card">
              <div className="flex items-start justify-between gap-3 flex-wrap bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{eligibility.name}</span>
                    {eligibility.farmerCode && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                        {eligibility.farmerCode}
                      </span>
                    )}
                    {eligibility.canBillCredit ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                        <ShieldCheck size={11} /> Eligible for Appu
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/25">
                        <ShieldAlert size={11} /> Blocked for Credit
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {eligibility.phoneNumber} {eligibility.village ? `· ${eligibility.village}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFarmerId(null);
                    setEligibility(null);
                    setSelectedCultureId('');
                  }}
                  className="text-xs text-zinc-400 hover:text-white underline"
                >
                  Change Farmer
                </button>
              </div>

              {/* 4 Credit KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white/4 border border-white/8 rounded-xl p-2.5">
                  <p className="text-[10px] text-zinc-500 uppercase">{t('creditLimit')}</p>
                  <p className="text-sm font-bold text-white mt-0.5" data-testid="credit-limit-value">
                    {fmtPaise(eligibility.creditLimitPaise)}
                  </p>
                </div>
                <div className="bg-white/4 border border-white/8 rounded-xl p-2.5">
                  <p className="text-[10px] text-zinc-500 uppercase">{t('outstandingBalance')}</p>
                  <p className="text-sm font-bold text-amber-300 mt-0.5" data-testid="credit-outstanding-value">
                    {fmtPaise(eligibility.currentOutstandingPaise)}
                  </p>
                </div>
                <div className="bg-white/4 border border-white/8 rounded-xl p-2.5">
                  <p className="text-[10px] text-zinc-500 uppercase">{t('availableCredit')}</p>
                  <p
                    className={`text-sm font-bold mt-0.5 ${
                      eligibility.availableCreditPaise > 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                    data-testid="credit-available-value"
                  >
                    {fmtPaise(eligibility.availableCreditPaise)}
                  </p>
                </div>
                <div className="bg-white/4 border border-white/8 rounded-xl p-2.5">
                  <p className="text-[10px] text-zinc-500 uppercase">{t('agreementStatus')}</p>
                  <p
                    className={`text-xs font-bold mt-1 uppercase ${
                      eligibility.agreementStatusSummary?.hasVerifiedAgreement ? 'text-emerald-300' : 'text-red-300'
                    }`}
                    data-testid="credit-agreement-status"
                  >
                    {eligibility.agreementStatusSummary?.hasVerifiedAgreement
                      ? `Verified (${eligibility.agreementStatusSummary.agreementNumber || 'OK'})`
                      : eligibility.agreementStatusSummary?.status || 'Missing'}
                  </p>
                </div>
              </div>

              {/* Blocking reasons if ineligible */}
              {!eligibility.canBillCredit && eligibility.reasons?.length > 0 && (
                <div
                  data-testid="credit-ineligible-banner"
                  className="bg-red-500/12 border border-red-500/30 rounded-xl p-3 space-y-1 text-xs text-red-200"
                >
                  <div className="font-semibold flex items-center gap-1.5 text-red-300">
                    <AlertTriangle size={14} />
                    Credit Billing Rejected — Needs Owner Approval / Action:
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-red-200">
                    {eligibility.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-emerald-300 pt-1">
                    Note: This farmer can still purchase via{' '}
                    <Link to="/invoice/cash" className="underline font-semibold">
                      Cash Billing
                    </Link>
                    .
                  </p>
                </div>
              )}

              {/* Active Culture Selector (pond optional) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    <Sprout size={13} className="text-emerald-400" />
                    {t('cultureCycle')} *
                  </label>
                  <span className="text-[11px] text-zinc-500">{t('pondOptionalHint')}</span>
                </div>
                {eligibility.activeCultures?.length > 0 ? (
                  <select
                    value={selectedCultureId}
                    onChange={(e) => setSelectedCultureId(e.target.value)}
                    data-testid="credit-culture-select"
                    className="w-full bg-zinc-900 border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-amber-500/60"
                  >
                    {eligibility.activeCultures.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.cultureCode || 'Culture'} · {c.cropType || 'Aquaculture'} · Started {fmtIstDate(c.startDate)}
                        {c.pondName ? ` (${c.pondName})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                    No active culture cycle found. Open a culture cycle in{' '}
                    <Link to="/cultures" className="underline font-semibold">
                      Culture Cycles
                    </Link>{' '}
                    before credit billing.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Product Selection */}
        <ProductSelectorCard
          products={products}
          items={items}
          billingMode="credit"
          onAddProduct={addProduct}
          onUpdateQty={updateQty}
          onUpdateUnit={updateUnit}
          onUpdateDiscount={updateDiscount}
          summaryLines={cartSummary.lines}
          onRemoveItem={removeItem}
        />

        </div>
        <div className="staff-billing-checkout space-y-4">
        {/* Additional Discounts, Governance Check & Totals */}
        <DiscountGovernancePanel
          billingMode="credit"
          customerType="shop_farmer"
          farmerId={eligibility?.farmerId}
          items={items}
          cartSummary={cartSummary}
          overallDiscountMode={overallDiscountMode}
          overallDiscountValue={overallDiscountValue}
          discountReason={discountReason}
          onChangeOverallMode={setOverallDiscountMode}
          onChangeOverallValue={setOverallDiscountValue}
          onChangeDiscountReason={setDiscountReason}
          onGateChange={setDiscountGate}
          upfrontPaidPaise={upfrontPaise}
          paymentModeLabel={upfrontPaise > 0 ? `Mixed (${upfrontMode} + Appu)` : 'Credit (Appu)'}
          resetSignal={discountResetSignal}
        />

        {/* Credit Summary & Optional Partial Payment */}
        <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-4">
          <div className="staff-payment-fields grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">{t('upfrontPaymentOptional')} (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={upfrontAmount}
                onChange={(e) => setUpfrontAmount(e.target.value)}
                placeholder="0.00"
                data-testid="credit-upfront-amount"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-500/60"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Upfront Mode</label>
              <select
                value={upfrontMode}
                onChange={(e) => setUpfrontMode(e.target.value as any)}
                disabled={upfrontPaise <= 0}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white disabled:opacity-45"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Reference / Notes</label>
              <input
                value={upfrontPaise > 0 && upfrontMode !== 'Cash' ? upfrontRef : notes}
                onChange={(e) =>
                  upfrontPaise > 0 && upfrontMode !== 'Cash' ? setUpfrontRef(e.target.value) : setNotes(e.target.value)
                }
                placeholder={upfrontPaise > 0 && upfrontMode !== 'Cash' ? 'UTR / Ref' : 'Optional credit note'}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-500/60"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappOptIn}
              onChange={(e) => setWhatsappOptIn(e.target.checked)}
              data-testid="credit-whatsapp-optin"
              className="accent-amber-500"
            />
            {t('whatsappOptInLabel')}
          </label>

          {exceedsAvailableCredit && eligibility && (
            <div
              data-testid="credit-limit-exceeded-alert"
              className="flex items-start gap-2 bg-red-500/12 border border-red-500/30 text-red-200 rounded-xl px-3.5 py-2.5 text-xs"
            >
              <AlertTriangle size={15} className="shrink-0 text-red-400 mt-0.5" />
              <span>
                Credit required ({fmtPaise(financedCreditPaise)}) exceeds available credit limit (
                {fmtPaise(eligibility.availableCreditPaise)}). Reduce quantities, collect upfront Cash/UPI, or request an Owner limit revision.
              </span>
            </div>
          )}

          <div className="border-t border-white/8 pt-3 flex items-center justify-between flex-wrap gap-3">
            <div className="text-xs text-zinc-400 space-y-0.5">
              <div>
                Estimated Invoice Total: <span className="text-white font-semibold">{fmtPaise(estimateTotals.totalPaise)}</span>
                {upfrontPaise > 0 && (
                  <>
                    {' '}· Upfront: <span className="text-emerald-300">{fmtPaise(upfrontPaise)}</span>
                  </>
                )}
              </div>
              <div className="text-sm font-bold text-white" data-testid="credit-financed-preview">
                Added to Appu: <span className={exceedsAvailableCredit ? 'text-red-400' : 'text-amber-400'}>{fmtPaise(financedCreditPaise)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                submitting ||
                !eligibility?.canBillCredit ||
                !selectedCultureId ||
                items.length === 0 ||
                Boolean(lineValidationError) ||
                discountGate.blocked
              }
              data-testid="submit-credit-bill-btn"
              className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-zinc-950 font-bold text-sm flex items-center gap-2 transition"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              {submitting ? t('creatingBill') : t('createCreditBill')}
            </button>
          </div>
        </div>
        </div>
      </form>

      {receiptState && (
        <InvoiceReceiptModal
          invoiceId={receiptState.invoiceId}
          initialDelivery={receiptState.delivery}
          onClose={() => setReceiptState(null)}
        />
      )}
    </div>
  );
}
