import { previewBatchBilling, confirmBatchBilling } from '../utils/confirmBatchBilling';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  History,
  Loader2,
  Search,
  Smartphone,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { useStaffI18n } from '../i18n/staffLabels';
import {
  AdditionalDiscountMode,
  BillingLineItem,
  StaffProduct,
  computeStaffCartSummary,
  extractApiError,
  fmtIstDate,
  fmtIstDateTime,
  fmtPaise,
  fmtRs,
  generateIdempotencyKey,
  getDefaultPackageUnit,
  todayIstKey,
  validateLineItemInput,
} from '../utils/billingHelpers';
import { ProductSelectorCard } from '../components/ProductSelectorCard';
import { InvoiceReceiptModal } from '../components/InvoiceReceiptModal';
import { DiscountGovernancePanel, type DiscountGateState } from '../components/DiscountGovernancePanel';

type CashCustomerMode = 'new' | 'existing' | 'walk_in';
type CashPayMethod = 'Cash' | 'UPI' | 'Bank' | 'Pay Later';

interface CustomerRecord {
  _id: string;
  farmerCode?: string;
  name: string;
  phoneNumber: string;
  address?: string;
  village?: string;
  customerCategory?: string;
  whatsappOptIn?: boolean;
  creditStatus?: string;
  totalCreditPaise?: number;
}

export default function CashBillingPage() {
  const { t } = useStaffI18n();
  const { user } = useAuth();
  const canRegister = hasStaffPermission(user, 'farmers:create');

  const [customerMode, setCustomerMode] = useState<CashCustomerMode>('existing');
  const [products, setProducts] = useState<StaffProduct[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // New Customer fields
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newWhatsappOptIn, setNewWhatsappOptIn] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Existing Customer search
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState<CustomerRecord[]>([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);

  // Walk-in fields
  const [walkInName, setWalkInName] = useState('');
  const [walkInWhatsapp, setWalkInWhatsapp] = useState('');
  const [walkInAddress, setWalkInAddress] = useState('');
  const [walkInWhatsappOptIn, setWalkInWhatsappOptIn] = useState(false);

  // Cart + payment + additional discounts
  const [items, setItems] = useState<BillingLineItem[]>([]);
  const [overallDiscountMode, setOverallDiscountMode] = useState<AdditionalDiscountMode>('none');
  const [overallDiscountValue, setOverallDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [discountResetSignal, setDiscountResetSignal] = useState(0);
  const [discountGate, setDiscountGate] = useState<DiscountGateState>({ blocked: false, blockMessage: null });
  const [payMethod, setPayMethod] = useState<CashPayMethod>('Cash');
  const [payReference, setPayReference] = useState('');
  const canPayLater = customerMode !== 'walk_in' && !!selectedCustomer && selectedCustomer.creditStatus === 'approved';
  useEffect(() => { if (!canPayLater && payMethod === 'Pay Later') setPayMethod('Cash'); }, [canPayLater, payMethod]);
  const [notes, setNotes] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('cash'));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  // Receipt modal
  const [receiptState, setReceiptState] = useState<{ invoiceId: string; delivery?: any } | null>(null);

  // Customer purchase history modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState(() => todayIstKey());
  const [historyRows, setHistoryRows] = useState<any[]>([]);

  const loadProducts = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [prodRes, custRes] = await Promise.all([
        api.get('/shop/products'),
        api.get('/shop/farmers', { params: { limit: 20 } }),
      ]);
      const pList = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || [];
      setProducts(pList);
      const cList = Array.isArray(custRes.data) ? custRes.data : custRes.data?.farmers || [];
      setCustomerResults(cList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load products and customers'));
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Debounced server search for Existing Customer / Farmer
  useEffect(() => {
    if (customerMode !== 'existing') return;
    const timer = setTimeout(async () => {
      setSearchingCustomers(true);
      try {
        const res = await api.get('/shop/farmers', {
          params: customerSearch.trim() ? { q: customerSearch.trim(), limit: 25 } : { limit: 25 },
        });
        const list = Array.isArray(res.data) ? res.data : res.data?.farmers || [];
        setCustomerResults(list);
      } catch {
        // Keep current list on transient search error
      } finally {
        setSearchingCustomers(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [customerSearch, customerMode]);

  useEffect(() => {
    if (customerMode === 'walk_in') {
      setWhatsappOptIn(walkInWhatsappOptIn && Boolean(walkInWhatsapp.trim()));
    } else if (selectedCustomer) {
      setWhatsappOptIn(Boolean(selectedCustomer.whatsappOptIn));
    }
  }, [customerMode, selectedCustomer, walkInWhatsappOptIn, walkInWhatsapp]);

  const handleSaveNewCustomer = async () => {
    if (!canRegister) return;
    setError('');
    setInfoNotice('');
    if (!newName.trim()) {
      setError('Customer name is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(newPhone.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSavingCustomer(true);
    try {
      const res = await api.post('/shop/farmers', {
        name: newName.trim(),
        phoneNumber: newPhone.trim(),
        address: newAddress.trim(),
        village: newAddress.trim(),
        customerCategory: 'cash_customer',
        whatsappOptIn: newWhatsappOptIn,
        whatsappLifecycleOptIn: newWhatsappOptIn,
      });
      const created: CustomerRecord = res.data;
      setSelectedCustomer(created);
      setNewWhatsappOptIn(false);
      setCustomerResults((prev) => [created, ...prev.filter((c) => c._id !== created._id)]);
      setWhatsappOptIn(Boolean(created.whatsappOptIn));
      setInfoNotice(`Customer "${created.name}" (${created.farmerCode || created.phoneNumber}) saved for cash billing.`);
    } catch (err: any) {
      const existing = err?.response?.data?.existingFarmer;
      if (err?.response?.status === 409 && existing) {
        setSelectedCustomer(existing);
        setWhatsappOptIn(Boolean(existing.whatsappOptIn));
        setInfoNotice(`Existing customer "${existing.name}" (${existing.farmerCode || existing.phoneNumber}) matched and selected.`);
      } else {
        setError(extractApiError(err, 'Could not register cash customer'));
      }
    } finally {
      setSavingCustomer(false);
    }
  };

  const loadCustomerHistory = useCallback(async (farmerId: string, fromDate = historyFrom, toDate = historyTo) => {
    setHistoryLoading(true);
    try {
      const params: Record<string, string> = {};
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      const res = await api.get(`/shop/farmers/${farmerId}/purchases`, { params });
      setHistoryRows(res.data?.invoices || res.data?.purchases || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load customer purchase history'));
    } finally {
      setHistoryLoading(false);
    }
  }, [historyFrom, historyTo]);

  const openHistoryModal = () => {
    if (!selectedCustomer?._id) return;
    setHistoryOpen(true);
    loadCustomerHistory(selectedCustomer._id, historyFrom, historyTo);
  };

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
      return [
        ...prev,
        {
          product,
          quantity: '1',
          unit: getDefaultPackageUnit(product),
        },
      ];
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
        billingMode: 'cash',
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

  const validationError = useMemo(() => {
    for (const item of items) {
      const msg = validateLineItemInput(item, 'cash');
      if (msg) return msg;
    }
    return null;
  }, [items]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (customerMode !== 'walk_in' && !selectedCustomer) {
      setError(
        customerMode === 'new'
          ? 'Click "Save Customer & Select" first, or switch to Walk-in Customer.'
          : 'Select an existing Customer / Farmer first.'
      );
      return;
    }

    if (items.length === 0) {
      setError('Add at least one product to generate the bill.');
      return;
    }

    if (validationError) {
      setError(validationError);
      return;
    }

    if (discountGate.blocked) {
      setError(discountGate.blockMessage || 'Additional discount requires valid reason or Admin approval.');
      return;
    }

    if (customerMode === 'walk_in' && walkInWhatsapp.trim() && !/^[6-9]\d{9}$/.test(walkInWhatsapp.trim())) {
      setError('Walk-in WhatsApp mobile must be a valid 10-digit Indian mobile number.');
      return;
    }

    if (payMethod === 'Pay Later' && !canPayLater) { setError('Pay Later requires a registered customer with owner-approved credit.'); return; }
    setSubmitting(true);
    try {
      const ovNum = Number(overallDiscountValue || 0);
      const payload: any = {
        billingMode: 'cash',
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
        payLater: payMethod === 'Pay Later',
        payment: payMethod === 'Pay Later' ? { method: 'Credit', amountPaise: 0 } : {
          method: payMethod,
          details: payReference.trim() ? { transactionId: payReference.trim() } : {},
        },
        whatsappOptIn,
        notes: notes.trim() || undefined,
        idempotencyKey,
      };

      if (customerMode === 'walk_in') {
        payload.customerType = 'walk_in';
        payload.customerCategory = 'walk_in';
        payload.walkInCustomer = {
          name: walkInName.trim() || 'Walk-in Customer',
          phoneNumber: walkInWhatsapp.trim() || undefined,
          address: walkInAddress.trim() || undefined,
          whatsappOptIn: whatsappOptIn && Boolean(walkInWhatsapp.trim()),
        };
      } else {
        payload.customerType = 'shop_farmer';
        payload.customerCategory = selectedCustomer?.customerCategory || 'cash_customer';
        payload.farmerId = selectedCustomer?._id;
      }

      const preview = await previewBatchBilling(payload);
      if (!confirmBatchBilling(preview)) return;
      const res = await api.post('/shop/sales', { ...payload, expectedPricingFingerprint: preview.draftFingerprint });
      const invoiceId = res.data?._id || res.data?.invoice?._id;
      setReceiptState({
        invoiceId,
        delivery: res.data?.whatsappDelivery || null,
      });

      // Reset cart & rotate idempotencyKey ONLY after confirmed invoice creation
      setItems([]);
      setOverallDiscountMode('none');
      setOverallDiscountValue('');
      setDiscountReason('');
      setDiscountResetSignal((c) => c + 1);
      setPayReference('');
      setPayMethod('Cash');
      setNotes('');
      setIdempotencyKey(generateIdempotencyKey('cash'));
      loadProducts();
    } catch (err) {
      setError(extractApiError(err, 'Failed to create cash invoice'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="flex items-center justify-center h-64 text-zinc-400 gap-2 text-sm">
        <Loader2 size={18} className="animate-spin text-emerald-400" />
        Loading Cash Billing…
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
              <Banknote size={20} className="text-emerald-400" />
              {t('navCashBilling')}
            </h1>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              Cash pricing
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Cash / UPI / Bank billing. Pay Later is available for registered customers with an owner-approved limit; walk-in bills require full payment.
          </p>
        </div>
        <Link
          to="/invoice/credit"
          className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 text-xs font-medium transition"
        >
          Switch to {t('navCreditBilling')} →
        </Link>
      </div>

      {error && (
        <div
          data-testid="cash-billing-error"
          className="flex items-start gap-2 bg-red-500/10 border border-red-500/25 text-red-300 rounded-xl px-4 py-3 text-xs"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {infoNotice && (
        <div className="flex items-start gap-2 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 rounded-xl px-4 py-2.5 text-xs">
          <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          <span>{infoNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="staff-billing-grid">
        <div className="staff-billing-entry space-y-4">
        {/* Customer Type Card */}
        <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">
              {t('customerType')}
            </span>
            <div className="flex gap-1.5 flex-wrap">
              {[
                { id: 'new' as const, label: t('newCustomer'), icon: UserPlus },
                { id: 'existing' as const, label: t('existingCustomer'), icon: Users },
                { id: 'walk_in' as const, label: t('walkInCustomer'), icon: Smartphone },
              ].filter(({ id }) => id !== 'new' || canRegister).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`cash-customer-type-${id}`}
                  onClick={() => {
                    if (id !== customerMode) {
                      setSelectedCustomer(null);
                      setInfoNotice('');
                    }
                    setCustomerMode(id);
                    setError('');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                    customerMode === id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-zinc-200'
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. New Customer */}
          {customerMode === 'new' && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={`${t('customerName')} *`}
                  data-testid="new-customer-name"
                  className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
                />
                <input
                  value={newPhone}
                  onChange={(e) => { setNewPhone(e.target.value); setNewWhatsappOptIn(false); }}
                  placeholder={`${t('mobileNumber')} (10 digits) *`}
                  maxLength={10}
                  data-testid="new-customer-phone"
                  className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
                />
                <input
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder={`${t('addressVillage')} (Optional)`}
                  data-testid="new-customer-address"
                  className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
                />
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newWhatsappOptIn}
                    onChange={(e) => setNewWhatsappOptIn(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  {t('accountWhatsappOptInLabel')}
                </label>
                <button
                  type="button"
                  onClick={handleSaveNewCustomer}
                  disabled={savingCustomer}
                  data-testid="save-new-customer-btn"
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  {savingCustomer ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                  {t('saveCustomerBtn')}
                </button>
              </div>
            </div>
          )}

          {/* 2. Existing Customer / Farmer */}
          {customerMode === 'existing' && (
            <div className="space-y-2.5 pt-1">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={customerSearch}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    if (selectedCustomer) setSelectedCustomer(null);
                  }}
                  placeholder={t('searchFarmerPlaceholder')}
                  data-testid="cash-existing-search"
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
                />
                {searchingCustomers && (
                  <Loader2 size={14} className="animate-spin text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              {!selectedCustomer && (
                <div className="max-h-48 overflow-y-auto bg-zinc-900/70 border border-white/10 rounded-xl divide-y divide-white/5">
                  {customerResults.length === 0 ? (
                    <p className="p-3 text-xs text-zinc-500 text-center">No matching customers or farmers found.</p>
                  ) : (
                    customerResults.slice(0, 15).map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        data-testid={`select-cash-customer-${c.farmerCode || c._id}`}
                        onClick={() => {
                          setSelectedCustomer(c);
                          setError('');
                        }}
                        className="w-full text-left px-3 py-2.5 hover:bg-white/5 flex items-center justify-between gap-2 transition"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-white">{c.name}</span>
                            {c.farmerCode && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                                {c.farmerCode}
                              </span>
                            )}
                            {c.creditStatus === 'approved' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                                Credit Farmer
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            {c.phoneNumber} {c.village || c.address ? `· ${c.village || c.address}` : ''}
                          </p>
                        </div>
                        <span className="text-[11px] text-emerald-400 font-medium">Select</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Selected Customer Banner (New or Existing) */}
          {customerMode !== 'walk_in' && selectedCustomer && (
            <div
              data-testid="selected-cash-customer-banner"
              className="flex items-center justify-between gap-3 flex-wrap bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2.5"
            >
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-white">{selectedCustomer.name}</span>
                  {selectedCustomer.farmerCode && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                      {selectedCustomer.farmerCode}
                    </span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    {payMethod === 'Pay Later' ? 'Pay Later · Outstanding increases' : 'Cash bill · Pay now'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {selectedCustomer.phoneNumber}
                  {selectedCustomer.village || selectedCustomer.address ? ` · ${selectedCustomer.village || selectedCustomer.address}` : ''}
                  {selectedCustomer.totalCreditPaise ? ` · Existing Appu: ${fmtPaise(selectedCustomer.totalCreditPaise)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openHistoryModal}
                  data-testid="view-customer-history-btn"
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 text-xs flex items-center gap-1 transition"
                >
                  <History size={12} /> History
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="text-xs text-zinc-400 hover:text-white underline"
                >
                  Change
                </button>
              </div>
            </div>
          )}

          {/* 3. Walk-in Customer */}
          {customerMode === 'walk_in' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <input
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Walk-in Name (Optional)"
                data-testid="walkin-name-input"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
              />
              <input
                value={walkInWhatsapp}
                onChange={(e) => {
                  setWalkInWhatsapp(e.target.value);
                  if (e.target.value.trim().length === 10) setWalkInWhatsappOptIn(true);
                }}
                placeholder={t('whatsappNumber')}
                maxLength={10}
                data-testid="walkin-whatsapp-input"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
              />
              <input
                value={walkInAddress}
                onChange={(e) => setWalkInAddress(e.target.value)}
                placeholder="Village / Note (Optional)"
                data-testid="walkin-address-input"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
              />
            </div>
          )}
        </div>

        {/* Product Selection */}
        <ProductSelectorCard
          products={products}
          items={items}
          billingMode="cash"
          onAddProduct={addProduct}
          onUpdateQty={updateQty}
          onUpdateUnit={updateUnit}
          onUpdateDiscount={updateDiscount}
          summaryLines={cartSummary.lines}
          onRemoveItem={removeItem}
        />

        </div>
        <div className="staff-billing-checkout space-y-4">
        {/* Additional Discounts, Governance Check & Bottom Totals */}
        <DiscountGovernancePanel
          billingMode="cash"
          customerType={customerMode === 'walk_in' ? 'walk_in' : 'shop_farmer'}
          farmerId={selectedCustomer?._id}
          items={items}
          cartSummary={cartSummary}
          overallDiscountMode={overallDiscountMode}
          overallDiscountValue={overallDiscountValue}
          discountReason={discountReason}
          onChangeOverallMode={setOverallDiscountMode}
          onChangeOverallValue={setOverallDiscountValue}
          onChangeDiscountReason={setDiscountReason}
          onGateChange={setDiscountGate}
          upfrontPaidPaise={payMethod === 'Pay Later' ? 0 : estimateTotals.totalPaise}
          paymentModeLabel={payMethod}
          resetSignal={discountResetSignal}
        />

        {/* Payment Method + Totals */}
        <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">
              {t('paymentMethod')}
            </label>
            <div className="flex gap-2 flex-wrap">
              {([
                { id: 'Cash' as const, label: 'Cash', icon: Banknote },
                { id: 'UPI' as const, label: 'UPI', icon: Smartphone },
                { id: 'Bank' as const, label: 'Bank Transfer', icon: Building2 },
                ...(canPayLater ? [{ id: 'Pay Later' as const, label: 'Pay Later', icon: History }] : []),
              ]).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`cash-pay-method-${id.toLowerCase()}`}
                  onClick={() => setPayMethod(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                    payMethod === id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="staff-payment-fields grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {payMethod !== 'Cash' && payMethod !== 'Pay Later' && (
              <input
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder={`${payMethod} UTR / Transaction Reference (Optional)`}
                data-testid="cash-pay-reference-input"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
              />
            )}
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Counter Notes (Optional)"
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
            />
          </div>

          {payMethod === 'Pay Later' && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">No payment received now. Invoice will be UNPAID and listed in Payments. Cash pricing is retained; outstanding increases against the approved customer limit.</div>}
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappOptIn}
              onChange={(e) => {
                setWhatsappOptIn(e.target.checked);
                if (customerMode === 'walk_in') setWalkInWhatsappOptIn(e.target.checked);
              }}
              data-testid="cash-whatsapp-optin"
              className="accent-emerald-500"
            />
            {t('whatsappOptInLabel')}
          </label>

          {/* Estimate Summary */}
          <div className="border-t border-white/8 pt-3 flex items-center justify-between flex-wrap gap-3">
            <div className="text-xs text-zinc-400 space-y-0.5">
              <div>
                Est. Taxable: <span className="text-zinc-200">{fmtPaise(estimateTotals.taxablePaise)}</span> · GST:{' '}
                <span className="text-zinc-200">{fmtPaise(estimateTotals.gstPaise)}</span>
              </div>
              <div className="text-sm font-bold text-white" data-testid="cash-bill-total-preview">
                Estimated Payable (confirm batch rates): <span className="text-emerald-400">{fmtPaise(estimateTotals.totalPaise)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || items.length === 0 || Boolean(validationError) || discountGate.blocked}
              data-testid="submit-cash-bill-btn"
              className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-zinc-950 font-bold text-sm flex items-center gap-2 transition"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              {submitting ? t('creatingBill') : payMethod === 'Pay Later' ? 'Create Unpaid Bill' : t('createCashBill')}
            </button>
          </div>
        </div>
        </div>
      </form>

      {/* Customer Date-wise Purchase History Modal */}
      {historyOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-900 border border-white/15 rounded-2xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Purchase History — {selectedCustomer.name}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {selectedCustomer.farmerCode} · {selectedCustomer.phoneNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 border-b border-white/10 flex items-center gap-2 flex-wrap">
              <input
                type="date"
                value={historyFrom}
                onChange={(e) => setHistoryFrom(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <span className="text-xs text-zinc-500">to</span>
              <input
                type="date"
                value={historyTo}
                onChange={(e) => setHistoryTo(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => loadCustomerHistory(selectedCustomer._id, historyFrom, historyTo)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-medium"
              >
                Filter
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2">
              {historyLoading ? (
                <div className="text-center py-8 text-xs text-zinc-400 flex items-center justify-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Loading history…
                </div>
              ) : historyRows.length === 0 ? (
                <p className="text-center py-8 text-xs text-zinc-500">No purchases found for selected date range.</p>
              ) : (
                historyRows.map((inv) => (
                  <div
                    key={inv._id}
                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">{inv.invoiceNumber}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                          {inv.paymentMode}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {fmtIstDateTime(inv.createdAt)} · {(inv.items || []).map((it: any) => `${it.productName} x${it.quantity}`).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-white">{fmtRs(inv.totalAmount)}</div>
                      <div className="text-[10px] text-zinc-500">{fmtIstDate(inv.createdAt)}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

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
