import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { useStaffI18n } from '../i18n/staffLabels';
import { SearchableBuyerSelect } from '../components/SearchableBuyerSelect';
import api from '../services/api';
import { extractApiError, fmtIstDate, fmtIstDateTime, fmtPaise, todayIstKey } from '../utils/billingHelpers';
import {
  filterReceivablesForBuyer,
  hasBuyerSelectionForTargets,
  normalizeBuyerOptionsResponse,
} from '../utils/buyerSelectionHelpers';

interface BuyerOption {
  _id: string;
  buyerCode: string;
  buyerName: string;
  companyName?: string;
  mobileNumber: string;
  location?: string;
  isActive: boolean;
}

interface HarvestReceivableRow {
  key: string;
  harvestSettlementId: string;
  harvestDraftId?: string;
  harvestReference: string;
  harvestDate?: string;
  cultureStatus?: string;
  farmerId: string;
  farmerName: string;
  farmerCode?: string;
  cultureId?: string;
  cultureCode?: string;
  buyerAllocationId: string;
  buyerSource: 'registered_master' | 'external_farmer_buyer' | string;
  buyerId?: string;
  buyerCode?: string;
  buyerName: string;
  buyerMobile?: string;
  harvestArrangementType?: string;
  paymentArrangement?: string;
  dueDate?: string | null;
  isOverdue?: boolean;
  overdueDays?: number;
  grossValuePaise: number;
  proposedCreditRecoveryPaise?: number;
  expectedBuyerPaymentToFarmerPaise?: number;
  verifiedPaidToKakatiyaPaise?: number;
  verifiedPaidDirectToFarmerPaise?: number;
  verifiedTotalPaidPaise?: number;
  pendingVerificationPaise?: number;
  pendingDirectFarmerPaise?: number;
  buyerPaymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
}

interface StaffBuyerPaymentRow {
  _id: string;
  paymentReference: string;
  buyerSource: string;
  buyerId?: any;
  buyerCodeSnapshot?: string;
  payerName: string;
  payerMobile?: string;
  payerCompany?: string;
  payerLocation?: string;
  receivingParty: 'KAKATIYA' | 'FARMER';
  farmerId?: string;
  paymentDate: string;
  amountPaise: number;
  amount?: number;
  method: string;
  utrReference?: string;
  chequeNumber?: string;
  chequeDate?: string;
  chequeBankName?: string;
  chequeClearanceStatus?: string;
  proofEvidence?: {
    proofType?: string;
    proofRef?: string;
    proofUrl?: string;
    notes?: string;
    farmerConfirmed?: boolean;
    farmerConfirmationBy?: string;
  };
  notes?: string;
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'REVERSED';
  rejectionReason?: string;
  reversalReason?: string;
  reversalEntryRef?: string;
  allocatedAmountPaise: number;
  unallocatedAmountPaise: number;
  requestedAllocations?: any[];
  allocations?: any[];
  statusHistory?: any[];
  recordedByName?: string;
  createdAt?: string;
}

interface DraftTargetRow {
  harvestSettlementId: string;
  buyerAllocationId: string;
  purpose: 'HARVEST_PROCEEDS' | 'FARMER_CREDIT_RECOVERY' | 'OTHER_APPROVED_CHARGE';
  allocatedAmount: string;
}

const VERIF_BADGE: Record<string, string> = {
  PENDING_VERIFICATION: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  VERIFIED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  REJECTED: 'bg-red-500/15 text-red-300 border-red-500/30',
  REVERSED: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
};

const PAY_STATUS_BADGE: Record<string, string> = {
  PAID: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  PARTIALLY_PAID: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  UNPAID: 'bg-zinc-500/15 text-zinc-300 border-white/15',
};

const BuyerPayments: React.FC = () => {
  const { user } = useAuth();
  const { t } = useStaffI18n();
  const canCreate = hasStaffPermission(user, 'buyer_payments:create') || ['owner', 'super_admin', 'shop_manager', 'operations_admin', 'billing_staff'].includes(user?.role || '');

  const [activeTab, setActiveTab] = useState<'transfers' | 'receivables'>('transfers');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [payments, setPayments] = useState<StaffBuyerPaymentRow[]>([]);
  const [receivables, setReceivables] = useState<HarvestReceivableRow[]>([]);
  const [buyers, setBuyers] = useState<BuyerOption[]>([]);
  const [buyersLoading, setBuyersLoading] = useState(false);
  const [buyersError, setBuyersError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [partyFilter, setPartyFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');

  const [detailRow, setDetailRow] = useState<StaffBuyerPaymentRow | null>(null);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Record Payment form state
  const [buyerMode, setBuyerMode] = useState<'registered' | 'external'>('registered');
  const [buyerId, setBuyerId] = useState('');
  const [externalBuyerName, setExternalBuyerName] = useState('');
  const [externalBuyerMobile, setExternalBuyerMobile] = useState('');
  const [externalBuyerCompany, setExternalBuyerCompany] = useState('');
  const [externalBuyerLocation, setExternalBuyerLocation] = useState('');
  const [receivingParty, setReceivingParty] = useState<'KAKATIYA' | 'FARMER'>('KAKATIYA');
  const [paymentDate, setPaymentDate] = useState(() => todayIstKey());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'UPI' | 'NEFT' | 'RTGS' | 'IMPS' | 'CASH' | 'CHEQUE' | 'OTHER'>('UPI');
  const [utrReference, setUtrReference] = useState('');
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDate, setChequeDate] = useState('');
  const [chequeBankName, setChequeBankName] = useState('');
  const [proofType, setProofType] = useState('SCREENSHOT');
  const [proofRef, setProofRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [farmerConfirmed, setFarmerConfirmed] = useState(false);
  const [farmerConfirmationBy, setFarmerConfirmationBy] = useState('');
  const [notes, setNotes] = useState('');
  const [targets, setTargets] = useState<DraftTargetRow[]>([]);
  const [idemKey, setIdemKey] = useState('');

  const loadBuyers = useCallback(async () => {
    setBuyersLoading(true);
    setBuyersError(null);
    try {
      const buyersRes = await api.get('/shop/buyers', { params: { isActive: 'true', limit: 200 } });
      setBuyers(normalizeBuyerOptionsResponse(buyersRes.data) as BuyerOption[]);
    } catch (err) {
      setBuyers([]);
      setBuyersError(extractApiError(err, 'Unable to load registered buyers'));
    } finally {
      setBuyersLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashResult, listResult, recResult, buyersResult] = await Promise.allSettled([
        api.get('/shop/buyer-payments/dashboard'),
        api.get('/shop/buyer-payments', {
          params: {
            q: q.trim() || undefined,
            verificationStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
            receivingParty: partyFilter !== 'ALL' ? partyFilter : undefined,
            method: methodFilter !== 'ALL' ? methodFilter : undefined,
            limit: 100,
          },
        }),
        api.get('/shop/buyer-payments/receivables', { params: { q: q.trim() || undefined } }),
        api.get('/shop/buyers', { params: { isActive: 'true', limit: 200 } }),
      ]);
      if (dashResult.status === 'fulfilled') setDashboard(dashResult.value.data);
      if (listResult.status === 'fulfilled') {
        setPayments(Array.isArray(listResult.value.data?.items) ? listResult.value.data.items : []);
      } else {
        setError(extractApiError(listResult.reason, 'Failed to load buyer payments'));
      }
      if (recResult.status === 'fulfilled') {
        setReceivables(Array.isArray(recResult.value.data?.items) ? recResult.value.data.items : []);
      }
      if (buyersResult.status === 'fulfilled') {
        setBuyers(normalizeBuyerOptionsResponse(buyersResult.value.data) as BuyerOption[]);
        setBuyersError(null);
      } else {
        setBuyers([]);
        setBuyersError(extractApiError(buyersResult.reason, 'Unable to load registered buyers'));
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load buyer payments'));
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, partyFilter, methodFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const matchingReceivables = useMemo(
    () =>
      filterReceivablesForBuyer({
        receivables,
        buyerMode,
        buyerId,
        externalBuyerName,
        externalBuyerMobile,
      }),
    [receivables, buyerMode, buyerId, externalBuyerName, externalBuyerMobile]
  );

  const canSelectTargets = hasBuyerSelectionForTargets({
    buyerMode,
    buyerId,
    externalBuyerName,
    externalBuyerMobile,
  });

  const historicalSelectedBuyer = useMemo(() => {
    if (!buyerId || buyers.some((b) => b._id === buyerId)) return null;
    const match = receivables.find((r) => String(r.buyerId || '') === buyerId);
    if (!match) return null;
    return {
      _id: buyerId,
      buyerCode: match.buyerCode,
      buyerName: match.buyerName,
      mobileNumber: match.buyerMobile,
      isActive: false,
    };
  }, [buyerId, buyers, receivables]);

  const openRecordModal = (prefillRec?: HarvestReceivableRow) => {
    setError(null);
    setIdemKey(`staff-bpay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setPaymentDate(todayIstKey());
    setMethod('UPI');
    setUtrReference('');
    setChequeNumber('');
    setChequeDate('');
    setChequeBankName('');
    setProofType('SCREENSHOT');
    setProofRef('');
    setProofUrl('');
    setNotes('');
    setFarmerConfirmed(false);

    if (prefillRec) {
      if (prefillRec.buyerId) {
        setBuyerMode('registered');
        setBuyerId(prefillRec.buyerId);
        setExternalBuyerName('');
        setExternalBuyerMobile('');
        setExternalBuyerCompany('');
        setExternalBuyerLocation('');
      } else {
        setBuyerMode('external');
        setBuyerId('');
        setExternalBuyerName(prefillRec.buyerName || '');
        setExternalBuyerMobile(prefillRec.buyerMobile || '');
        setExternalBuyerCompany('');
        setExternalBuyerLocation('');
      }
      const preferDirect = prefillRec.paymentArrangement === 'DIRECT_TO_FARMER' || (prefillRec.pendingDirectFarmerPaise || 0) > 0;
      const party = preferDirect && prefillRec.paymentArrangement !== 'FULL_VIA_KAKATIYA' ? 'FARMER' : 'KAKATIYA';
      setReceivingParty(party);
      setFarmerConfirmationBy(prefillRec.farmerName || '');
      const suggestedPurpose: DraftTargetRow['purpose'] =
        party === 'FARMER'
          ? 'HARVEST_PROCEEDS'
          : prefillRec.paymentArrangement === 'CREDIT_RECOVERY_ONLY'
            ? 'FARMER_CREDIT_RECOVERY'
            : 'HARVEST_PROCEEDS';
      const suggestedPaise =
        party === 'FARMER'
          ? Number(prefillRec.pendingDirectFarmerPaise || 0)
          : Number(prefillRec.proposedCreditRecoveryPaise || 0) > 0 && prefillRec.paymentArrangement === 'CREDIT_RECOVERY_ONLY'
            ? Number(prefillRec.proposedCreditRecoveryPaise || 0)
            : Number(prefillRec.grossValuePaise || 0);
      const rsText = suggestedPaise > 0 ? String((suggestedPaise / 100).toFixed(2)) : '';
      setAmount(rsText);
      setTargets([
        {
          harvestSettlementId: prefillRec.harvestSettlementId,
          buyerAllocationId: prefillRec.buyerAllocationId,
          purpose: suggestedPurpose,
          allocatedAmount: rsText,
        },
      ]);
    } else {
      setBuyerMode('registered');
      setBuyerId('');
      setExternalBuyerName('');
      setExternalBuyerMobile('');
      setExternalBuyerCompany('');
      setExternalBuyerLocation('');
      setReceivingParty('KAKATIYA');
      setFarmerConfirmationBy('');
      setAmount('');
      setTargets([]);
    }
    setShowRecordModal(true);
  };

  const inspectDetail = async (id: string) => {
    try {
      const res = await api.get(`/shop/buyer-payments/${id}`);
      setDetailRow(res.data?.payment || res.data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch payment details'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError('Enter a positive payment amount in rupees.');
      return;
    }
    if (buyerMode === 'registered' && !buyerId) {
      setError('Select a registered buyer.');
      return;
    }
    if (buyerMode === 'external' && !externalBuyerName.trim()) {
      setError('Enter the external buyer payer name.');
      return;
    }
    if (['UPI', 'NEFT', 'RTGS', 'IMPS'].includes(method) && !utrReference.trim()) {
      setError(`UTR / Transaction Reference is required for ${method}.`);
      return;
    }
    if (method === 'CHEQUE' && !chequeNumber.trim()) {
      setError('Cheque number is required for Cheque payments.');
      return;
    }

    const cleanTargets = targets
      .filter((row) => row.harvestSettlementId && Number(row.allocatedAmount) > 0)
      .map((row) => ({
        harvestSettlementId: row.harvestSettlementId,
        buyerAllocationId: row.buyerAllocationId || undefined,
        purpose: row.purpose,
        allocatedAmount: Number(row.allocatedAmount),
      }));

    const hasUnrelatedTarget = cleanTargets.some(
      (t) =>
        !matchingReceivables.some(
          (mr) =>
            mr.harvestSettlementId === t.harvestSettlementId &&
            (!t.buyerAllocationId || mr.buyerAllocationId === t.buyerAllocationId)
        )
    );
    if (hasUnrelatedTarget) {
      setError('Allocation targets must belong strictly to the selected buyer.');
      return;
    }

    setSubmitting(true);
    try {
      const firstRec = receivables.find((r) => r.harvestSettlementId === cleanTargets[0]?.harvestSettlementId);
      const res = await api.post('/shop/buyer-payments', {
        buyerId: buyerMode === 'registered' ? buyerId : undefined,
        externalBuyerName: buyerMode === 'external' ? externalBuyerName.trim() : undefined,
        externalBuyerMobile: buyerMode === 'external' ? externalBuyerMobile.trim() || undefined : undefined,
        externalBuyerCompany: buyerMode === 'external' ? externalBuyerCompany.trim() || undefined : undefined,
        externalBuyerLocation: buyerMode === 'external' ? externalBuyerLocation.trim() || undefined : undefined,
        receivingParty,
        farmerId: receivingParty === 'FARMER' ? firstRec?.farmerId : undefined,
        paymentDate,
        amount: numAmt,
        method,
        utrReference: utrReference.trim() || undefined,
        chequeNumber: method === 'CHEQUE' ? chequeNumber.trim() : undefined,
        chequeDate: method === 'CHEQUE' && chequeDate ? chequeDate : undefined,
        chequeBankName: method === 'CHEQUE' && chequeBankName.trim() ? chequeBankName.trim() : undefined,
        proofEvidence: {
          proofType,
          proofRef: proofRef.trim() || undefined,
          proofUrl: proofUrl.trim() || undefined,
          farmerConfirmed: receivingParty === 'FARMER' ? farmerConfirmed : false,
          farmerConfirmationBy: receivingParty === 'FARMER' ? farmerConfirmationBy.trim() || undefined : undefined,
        },
        notes: notes.trim() || undefined,
        requestedAllocations: cleanTargets,
        idempotencyKey: idemKey,
      });
      const ref = res.data?.payment?.paymentReference || 'BPAY';
      setShowRecordModal(false);
      setToast(`Recorded ${ref} as Pending Verification. Awaiting Finance Admin verification.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Failed to record buyer payment'));
    } finally {
      setSubmitting(false);
    }
  };

  const totalTargetRupees = targets.reduce((s, r) => s + (Number(r.allocatedAmount) || 0), 0);
  const enteredAmountNum = Number(amount) || 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Wallet size={20} className="text-emerald-400" />
            {t('buyerPaymentsTitle')}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">{t('buyerPaymentsSub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-medium text-zinc-200 transition"
          >
            <RefreshCw size={13} /> Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              data-testid="record-buyer-payment-btn"
              onClick={() => openRecordModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
            >
              <Plus size={14} /> {t('recordBuyerPayment')}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
        <Shield size={14} className="shrink-0 text-amber-400" />
        <span>
          Operational recording only: payments enter Pending Verification and require Finance Admin confirmation. Confidential financial terms are hidden.
        </span>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><CheckCircle2 size={14} /> {toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-emerald-300 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/12 px-3.5 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle size={14} /> <span>{error}</span>
        </div>
      )}

      {/* Operational KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-zinc-900 border border-white/8 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">{t('pendingVerificationLabel')}</p>
          <p className="text-lg font-bold text-amber-300 mt-1">{fmtPaise(dashboard?.awaitingVerificationPaise ?? 0)}</p>
          <p className="text-[11px] text-zinc-500 mt-0.5">{dashboard?.awaitingVerificationCount ?? 0} transfer(s) waiting</p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-white/8 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">Direct Farmer Verified</p>
          <p className="text-lg font-bold text-emerald-300 mt-1">{fmtPaise(dashboard?.verifiedDirectFarmerPaise ?? 0)}</p>
          <p className="text-[11px] text-zinc-500 mt-0.5">Pending Direct: {fmtPaise(dashboard?.pendingDirectFarmerPaise ?? 0)}</p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-white/8 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">Harvest Allocation Status</p>
          <p className="text-sm font-semibold text-white mt-1.5">
            {dashboard?.allocationCounts?.unpaidCount ?? 0} Unpaid · {dashboard?.allocationCounts?.partialCount ?? 0} Partial · {dashboard?.allocationCounts?.paidCount ?? 0} Paid
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">Across active buyer slices</p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-white/8 p-4">
          <p className="text-[11px] uppercase tracking-wider text-zinc-400">Rejected / Reversed</p>
          <p className="text-lg font-bold text-zinc-200 mt-1">{dashboard?.rejectedCount ?? 0} Rejected · {dashboard?.reversedCount ?? 0} Reversed</p>
          <p className="text-[11px] text-zinc-500 mt-0.5">Auditable immutable trail</p>
        </div>
      </div>

      {/* Tabs + Search Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-zinc-900 border border-white/8">
          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'transfers' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'}`}
          >
            Recorded Transfers ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('receivables')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'receivables' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'}`}
          >
            Harvest Receivables ({receivables.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial">
          <div className="relative min-w-[210px] flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search BPAY ref, UTR, buyer, harvest..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          {activeTab === 'transfers' && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200"
              >
                <option value="ALL">All Verification</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="VERIFIED">Verified</option>
                <option value="REJECTED">Rejected</option>
                <option value="REVERSED">Reversed</option>
              </select>
              <select
                value={partyFilter}
                onChange={(e) => setPartyFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200"
              >
                <option value="ALL">All Parties</option>
                <option value="KAKATIYA">To Kakatiya</option>
                <option value="FARMER">Direct to Farmer</option>
              </select>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200"
              >
                <option value="ALL">All Methods</option>
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT</option>
                <option value="RTGS">RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
                <option value="OTHER">Other</option>
              </select>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-zinc-400 text-sm gap-2">
          <Loader2 size={18} className="animate-spin text-emerald-400" /> Loading buyer transfers...
        </div>
      ) : activeTab === 'transfers' ? (
        <div className="space-y-3">
          {payments.length === 0 ? (
            <div className="rounded-2xl bg-zinc-900 border border-white/8 p-10 text-center text-sm text-zinc-500">
              No buyer payment transfers match the selected filters.
            </div>
          ) : (
            payments.map((p) => (
              <div key={p._id} className="rounded-2xl bg-zinc-900 border border-white/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-400">{p.paymentReference}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${VERIF_BADGE[p.verificationStatus] || VERIF_BADGE.PENDING_VERIFICATION}`}>
                      {p.verificationStatus.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/6 text-zinc-300 border border-white/10">
                      {p.receivingParty === 'FARMER' ? 'Direct to Farmer' : 'To Kakatiya'} · {p.method}
                    </span>
                    {p.method === 'CHEQUE' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        Cheque: {p.chequeClearanceStatus}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {p.payerName} {p.buyerCodeSnapshot ? <span className="text-xs text-zinc-400">({p.buyerCodeSnapshot})</span> : <span className="text-[11px] text-amber-300">(External Buyer)</span>}
                  </p>
                  <p className="text-xs text-zinc-400 flex flex-wrap gap-3">
                    <span>Date: {fmtIstDate(p.paymentDate)}</span>
                    {p.utrReference && <span className="font-mono text-zinc-300">UTR: {p.utrReference}</span>}
                    {p.chequeNumber && <span className="font-mono text-zinc-300">Cheque: {p.chequeNumber}</span>}
                    <span>Recorded by: {p.recordedByName || 'Staff'}</span>
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-right">
                    <p className="text-base font-bold text-white">{fmtPaise(p.amountPaise)}</p>
                    {p.verificationStatus === 'VERIFIED' && p.unallocatedAmountPaise > 0 && (
                      <p className="text-[11px] text-amber-300">Unallocated: {fmtPaise(p.unallocatedAmountPaise)}</p>
                    )}
                    {p.rejectionReason && <p className="text-[11px] text-red-300 truncate max-w-[200px]">Reason: {p.rejectionReason}</p>}
                    {p.reversalReason && <p className="text-[11px] text-purple-300 truncate max-w-[200px]">Rev: {p.reversalEntryRef}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => inspectDetail(p._id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-zinc-200 transition"
                  >
                    <Eye size={13} /> Details
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {receivables.length === 0 ? (
            <div className="rounded-2xl bg-zinc-900 border border-white/8 p-10 text-center text-sm text-zinc-500">
              No buyer-harvest allocations found.
            </div>
          ) : (
            receivables.map((r) => (
              <div key={r.key} className="rounded-2xl bg-zinc-900 border border-white/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-400">{r.harvestReference}</span>
                    <span className="text-xs text-zinc-400">Slice {r.buyerAllocationId}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${PAY_STATUS_BADGE[r.buyerPaymentStatus] || PAY_STATUS_BADGE.UNPAID}`}>
                      {r.buyerPaymentStatus.replace(/_/g, ' ')}
                    </span>
                    {r.isOverdue && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/20 text-red-300 border border-red-500/30">
                        OVERDUE {r.overdueDays}d
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {r.buyerName} {r.buyerCode ? <span className="text-xs text-zinc-400">({r.buyerCode})</span> : <span className="text-[11px] text-amber-300">(External)</span>}
                    <span className="text-zinc-500 mx-1.5">·</span>
                    <span className="text-xs text-zinc-300">Farmer: {r.farmerName} ({r.cultureCode || 'Culture'})</span>
                  </p>
                  <p className="text-xs text-zinc-400 flex flex-wrap gap-3">
                    <span>Harvest Gross Value: <strong className="text-zinc-200">{fmtPaise(r.grossValuePaise)}</strong></span>
                    <span>Paid to Kakatiya: <strong className="text-emerald-300">{fmtPaise(r.verifiedPaidToKakatiyaPaise ?? 0)}</strong></span>
                    <span>Direct to Farmer: <strong className="text-sky-300">{fmtPaise(r.verifiedPaidDirectToFarmerPaise ?? 0)}</strong></span>
                    {(r.pendingVerificationPaise ?? 0) > 0 && (
                      <span className="text-amber-300">Pending Verif: {fmtPaise(r.pendingVerificationPaise)}</span>
                    )}
                  </p>
                </div>
                {canCreate && r.buyerPaymentStatus !== 'PAID' && (
                  <button
                    type="button"
                    onClick={() => openRecordModal(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition shrink-0"
                  >
                    <Plus size={13} /> Record Payment
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Detail Modal */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-zinc-900 border border-white/10 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-emerald-400">{detailRow.paymentReference}</p>
                <h2 className="text-lg font-bold text-white">{detailRow.payerName} — {fmtPaise(detailRow.amountPaise)}</h2>
              </div>
              <button type="button" onClick={() => setDetailRow(null)} className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-300">
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Verification Status</p>
                <p className="font-semibold text-white mt-0.5">{detailRow.verificationStatus}</p>
              </div>
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Receiving Party</p>
                <p className="font-semibold text-white mt-0.5">{detailRow.receivingParty === 'FARMER' ? 'Direct to Farmer' : 'Kakatiya Aqua Needs'}</p>
              </div>
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Method / Ref</p>
                <p className="font-semibold text-white mt-0.5">{detailRow.method} {detailRow.utrReference || detailRow.chequeNumber || ''}</p>
              </div>
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Allocated</p>
                <p className="font-semibold text-emerald-300 mt-0.5">{fmtPaise(detailRow.allocatedAmountPaise)}</p>
              </div>
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Unallocated Balance</p>
                <p className="font-semibold text-amber-300 mt-0.5">{fmtPaise(detailRow.unallocatedAmountPaise)}</p>
              </div>
              <div className="rounded-xl bg-zinc-950/70 p-3 border border-white/6">
                <p className="text-zinc-500">Proof</p>
                <p className="font-semibold text-zinc-200 mt-0.5 truncate">{detailRow.proofEvidence?.proofType} {detailRow.proofEvidence?.proofRef ? `· ${detailRow.proofEvidence.proofRef}` : ''}</p>
              </div>
            </div>

            {((detailRow.allocations && detailRow.allocations.length > 0) || (detailRow.requestedAllocations && detailRow.requestedAllocations.length > 0)) && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {detailRow.verificationStatus === 'VERIFIED' ? 'Verified Harvest Allocations' : 'Requested Target Allocations'}
                </h3>
                <div className="space-y-1.5">
                  {(detailRow.verificationStatus === 'VERIFIED' ? detailRow.allocations : detailRow.requestedAllocations)!.map((a: any, idx: number) => (
                    <div key={idx} className="rounded-xl bg-zinc-950/70 px-3 py-2 border border-white/6 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono text-emerald-400">{a.harvestReference || a.harvestSettlementId}</span>
                        <span className="text-zinc-400 mx-1.5">·</span>
                        <span className="text-zinc-200">{a.buyerAllocationId}</span>
                        <span className="text-zinc-400 mx-1.5">·</span>
                        <span className="text-sky-300">{a.purpose}</span>
                      </div>
                      <span className="font-semibold text-white">{fmtPaise(a.allocatedAmountPaise)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(detailRow.statusHistory) && detailRow.statusHistory.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Audit Status Timeline</h3>
                {detailRow.statusHistory.map((h: any, idx: number) => (
                  <div key={idx} className="rounded-xl bg-zinc-950/50 px-3 py-2 border border-white/6 text-xs flex justify-between gap-2">
                    <div>
                      <span className="font-semibold text-white">{h.action}</span>
                      <span className="text-zinc-400"> by {h.actorName || 'User'}</span>
                      {(h.reason || h.notes) && <p className="text-zinc-400 text-[11px]">{h.reason || h.notes}</p>}
                    </div>
                    <span className="text-zinc-500 text-[11px] shrink-0">{fmtIstDateTime(h.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Record Buyer Payment Modal */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-zinc-900 border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/8 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">Record Buyer Payment / Advance</h2>
                <p className="text-[11px] text-zinc-400">Submits with PENDING_VERIFICATION status for Finance Admin approval.</p>
              </div>
              <button type="button" onClick={() => setShowRecordModal(false)} className="p-1.5 rounded-lg bg-white/8 text-zinc-300 hover:text-white">
                <X size={16} />
              </button>
            </div>
            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/12 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle size={13} /> <span>{error}</span>
              </div>
            )}

            {/* Buyer Source Switch */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (buyerMode !== 'registered') {
                    setBuyerMode('registered');
                    setTargets([]);
                  }
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${buyerMode === 'registered' ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300' : 'bg-zinc-950 border-white/10 text-zinc-400'}`}
              >
                Registered Buyer Master
              </button>
              <button
                type="button"
                onClick={() => {
                  if (buyerMode !== 'external') {
                    setBuyerMode('external');
                    setBuyerId('');
                    setTargets([]);
                  }
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${buyerMode === 'external' ? 'bg-amber-600/20 border-amber-500/40 text-amber-300' : 'bg-zinc-950 border-white/10 text-zinc-400'}`}
              >
                External Farmer-Arranged Buyer
              </button>
            </div>

            {buyerMode === 'registered' ? (
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Registered Buyer *</label>
                <SearchableBuyerSelect
                  buyers={buyers}
                  value={buyerId}
                  onChange={(nextId) => {
                    if (nextId !== buyerId) {
                      setBuyerId(nextId);
                      setTargets([]);
                    }
                  }}
                  historicalBuyer={historicalSelectedBuyer}
                  loading={buyersLoading}
                  error={buyersError}
                  onRetry={loadBuyers}
                  allowClear
                  placeholder="-- Search & Select Registered Buyer --"
                  testId="staff-payment-buyer-select"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">External Buyer Name *</label>
                  <input
                    type="text"
                    value={externalBuyerName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setExternalBuyerName(nextName);
                      const validKeys = new Set(
                        filterReceivablesForBuyer({
                          receivables,
                          buyerMode: 'external',
                          externalBuyerName: nextName,
                          externalBuyerMobile,
                        }).map((mr) => `${mr.harvestSettlementId}::${mr.buyerAllocationId}`)
                      );
                      setTargets((prev) =>
                        prev.filter((t) => validKeys.has(`${t.harvestSettlementId}::${t.buyerAllocationId}`))
                      );
                    }}
                    placeholder="e.g. Ramesh Traders"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Mobile Number</label>
                  <input
                    type="text"
                    value={externalBuyerMobile}
                    onChange={(e) => {
                      const nextMobile = e.target.value;
                      setExternalBuyerMobile(nextMobile);
                      const validKeys = new Set(
                        filterReceivablesForBuyer({
                          receivables,
                          buyerMode: 'external',
                          externalBuyerName,
                          externalBuyerMobile: nextMobile,
                        }).map((mr) => `${mr.harvestSettlementId}::${mr.buyerAllocationId}`)
                      );
                      setTargets((prev) =>
                        prev.filter((t) => validKeys.has(`${t.harvestSettlementId}::${t.buyerAllocationId}`))
                      );
                    }}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Company (Optional)</label>
                  <input
                    type="text"
                    value={externalBuyerCompany}
                    onChange={(e) => setExternalBuyerCompany(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Location (Optional)</label>
                  <input
                    type="text"
                    value={externalBuyerLocation}
                    onChange={(e) => setExternalBuyerLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Receiving Party *</label>
                <select
                  value={receivingParty}
                  onChange={(e) => setReceivingParty(e.target.value as 'KAKATIYA' | 'FARMER')}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                >
                  <option value="KAKATIYA">Kakatiya Aqua Needs</option>
                  <option value="FARMER">Direct to Farmer</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Payment Method *</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Payment Date *</label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  required
                />
              </div>
              {method === 'CHEQUE' ? (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Cheque Number *</label>
                  <input
                    type="text"
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="6-digit cheque no."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    UTR / Transaction Reference {['UPI', 'NEFT', 'RTGS', 'IMPS'].includes(method) ? '*' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    value={utrReference}
                    onChange={(e) => setUtrReference(e.target.value)}
                    placeholder="Unique UTR / Ref"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                    required={['UPI', 'NEFT', 'RTGS', 'IMPS'].includes(method)}
                  />
                </div>
              )}
            </div>

            {method === 'CHEQUE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Cheque Date</label>
                  <input
                    type="date"
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Issuing Bank Name</label>
                  <input
                    type="text"
                    value={chequeBankName}
                    onChange={(e) => setChequeBankName(e.target.value)}
                    placeholder="e.g. SBI / HDFC"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white"
                  />
                </div>
              </div>
            )}

            {/* Proof & Evidence */}
            <div className="rounded-xl bg-zinc-950/70 border border-white/8 p-3.5 space-y-3">
              <p className="text-xs font-semibold text-zinc-200">Payment Proof & Supporting Evidence</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Proof Type</label>
                  <select
                    value={proofType}
                    onChange={(e) => setProofType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  >
                    <option value="SCREENSHOT">WhatsApp / App Screenshot</option>
                    <option value="UPI_RECEIPT">UPI Receipt</option>
                    <option value="CASH_RECEIPT">Cash Receipt Voucher</option>
                    <option value="DIRECT_TRANSFER_SLIP">Direct Transfer Slip</option>
                    <option value="FARMER_CONFIRMATION">Farmer Confirmation</option>
                    <option value="OTHER">Other Proof</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Proof / Voucher Ref</label>
                  <input
                    type="text"
                    value={proofRef}
                    onChange={(e) => setProofRef(e.target.value)}
                    placeholder="Slip / Voucher Ref"
                    className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Proof URL / Image Ref</label>
                  <input
                    type="text"
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    placeholder="https://... or file ref"
                    className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                </div>
              </div>
              {receivingParty === 'FARMER' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={farmerConfirmed}
                      onChange={(e) => setFarmerConfirmed(e.target.checked)}
                      className="rounded border-zinc-600"
                    />
                    Farmer confirmed receipt of direct payment
                  </label>
                  <input
                    type="text"
                    value={farmerConfirmationBy}
                    onChange={(e) => setFarmerConfirmationBy(e.target.value)}
                    placeholder="Confirmed by farmer name"
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                </div>
              )}
            </div>

            {/* Requested Allocation Targets */}
            <div className="rounded-xl bg-zinc-950/70 border border-white/8 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-200">Target Harvest Allocations (Optional)</p>
                  <p className="text-[11px] text-zinc-400">Leave blank to record an Unallocated Advance for Admin allocation later.</p>
                </div>
                <button
                  type="button"
                  disabled={!canSelectTargets || matchingReceivables.length === 0}
                  onClick={() =>
                    setTargets((prev) => [
                      ...prev,
                      {
                        harvestSettlementId: matchingReceivables[0]?.harvestSettlementId || '',
                        buyerAllocationId: matchingReceivables[0]?.buyerAllocationId || 'BA-01',
                        purpose: 'HARVEST_PROCEEDS',
                        allocatedAmount: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus size={12} /> Add Harvest Target
                </button>
              </div>

              {!canSelectTargets ? (
                <p data-testid="staff-targets-select-buyer-hint" className="text-[11px] text-amber-300">
                  {buyerMode === 'registered'
                    ? 'Select a registered buyer first to see their eligible harvest obligations.'
                    : 'Enter external buyer name or mobile number to match eligible harvest obligations.'}
                </p>
              ) : matchingReceivables.length === 0 ? (
                <p data-testid="staff-targets-empty-hint" className="text-[11px] text-zinc-400">
                  No matching harvest obligations for this buyer. Leave targets empty to record an Unallocated Advance.
                </p>
              ) : null}

              {targets.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <select
                    value={`${row.harvestSettlementId}::${row.buyerAllocationId}`}
                    onChange={(e) => {
                      const [hId, bId] = e.target.value.split('::');
                      setTargets((prev) => prev.map((it, i) => (i === idx ? { ...it, harvestSettlementId: hId, buyerAllocationId: bId } : it)));
                    }}
                    className="sm:col-span-5 px-2.5 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                  >
                    <option value="::">-- Select Harvest Allocation --</option>
                    {matchingReceivables.map((mr) => (
                      <option key={mr.key} value={`${mr.harvestSettlementId}::${mr.buyerAllocationId}`}>
                        {mr.harvestReference} ({mr.buyerAllocationId}) — {mr.farmerName} ({fmtPaise(mr.grossValuePaise)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={row.purpose}
                    onChange={(e) =>
                      setTargets((prev) => prev.map((it, i) => (i === idx ? { ...it, purpose: e.target.value as any } : it)))
                    }
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                  >
                    <option value="HARVEST_PROCEEDS">Harvest Proceeds</option>
                    {receivingParty === 'KAKATIYA' && <option value="FARMER_CREDIT_RECOVERY">Farmer Credit Recovery</option>}
                    {receivingParty === 'KAKATIYA' && <option value="OTHER_APPROVED_CHARGE">Other Approved Charge</option>}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={row.allocatedAmount}
                    onChange={(e) =>
                      setTargets((prev) => prev.map((it, i) => (i === idx ? { ...it, allocatedAmount: e.target.value } : it)))
                    }
                    placeholder="Amount ₹"
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setTargets((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-2 rounded-lg text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}

              <div className="flex justify-between text-[11px] text-zinc-400 pt-1 border-t border-white/6">
                <span>Requested Allocation Total: ₹{totalTargetRupees.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                <span>Estimated Unallocated Advance: ₹{Math.max(0, enteredAmountNum - totalTargetRupees).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Transfer remarks..."
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRecordModal(false)}
                className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-medium text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {submitting && <Loader2 size={13} className="animate-spin" />}
                Submit for Verification
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default BuyerPayments;
