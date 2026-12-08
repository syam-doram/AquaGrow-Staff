import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Percent,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import api from '../services/api';
import {
  type AdditionalDiscountMode,
  type BillingLineItem,
  type StaffCartSummaryResult,
  extractApiError,
  fmtPaise,
} from '../utils/billingHelpers';
import { useStaffI18n } from '../i18n/staffLabels';

export interface DiscountGateState {
  blocked: boolean;
  blockMessage: string | null;
  discountApprovalId?: string;
}

interface Props {
  billingMode: 'cash' | 'credit';
  customerType: 'shop_farmer' | 'walk_in';
  farmerId?: string;
  items: BillingLineItem[];
  cartSummary: StaffCartSummaryResult;
  overallDiscountMode: AdditionalDiscountMode;
  overallDiscountValue: string;
  discountReason: string;
  onChangeOverallMode: (mode: AdditionalDiscountMode) => void;
  onChangeOverallValue: (val: string) => void;
  onChangeDiscountReason: (reason: string) => void;
  onGateChange: (gate: DiscountGateState) => void;
  upfrontPaidPaise?: number;
  paymentModeLabel?: string;
  resetSignal?: number;
}

export const DiscountGovernancePanel: React.FC<Props> = ({
  billingMode,
  customerType,
  farmerId,
  items,
  cartSummary,
  overallDiscountMode,
  overallDiscountValue,
  discountReason,
  onChangeOverallMode,
  onChangeOverallValue,
  onChangeDiscountReason,
  onGateChange,
  upfrontPaidPaise,
  paymentModeLabel,
  resetSignal = 0,
}) => {
  const { t } = useStaffI18n();
  const [limits, setLimits] = useState<any>(null);
  const [previewData, setPreviewData] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [approvalDoc, setApprovalDoc] = useState<any>(null);
  const [requestingApproval, setRequestingApproval] = useState(false);
  const [refreshingApproval, setRefreshingApproval] = useState(false);
  const [draftResetNotice, setDraftResetNotice] = useState<string | null>(null);

  const loadLimits = useCallback(async () => {
    try {
      const res = await api.get('/shop/discounts/my-limits');
      setLimits(res.data);
    } catch {
      setLimits(null);
    }
  }, []);

  useEffect(() => {
    loadLimits();
  }, [loadLimits]);

  useEffect(() => {
    setApprovalDoc(null);
    setDraftResetNotice(null);
  }, [resetSignal]);

  // Run authoritative server preview whenever draft items/discounts/customer change
  useEffect(() => {
    if (items.length === 0) {
      setPreviewData(null);
      setPreviewErr(null);
      onGateChange({ blocked: false, blockMessage: null });
      return;
    }

    const validItems = items.filter((i) => Number(i.quantity) > 0);
    if (validItems.length === 0) {
      setPreviewData(null);
      return;
    }

    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewErr(null);
      try {
        const overallNum = Number(overallDiscountValue || 0);
        const res = await api.post('/shop/sales/preview', {
          billingMode,
          customerType,
          farmerId: customerType === 'shop_farmer' ? farmerId : undefined,
          items: validItems.map((i) => {
            const dNum = Number(i.discountValue || 0);
            return {
              productId: i.product._id,
              quantity: Number(i.quantity),
              unit: i.unit,
              ...(i.discountMode === 'amount' && dNum > 0
                ? { discountMode: 'amount', discountAmount: dNum }
                : i.discountMode === 'percent' && dNum > 0
                  ? { discountMode: 'percent', discountPercent: dNum }
                  : { discountMode: 'none' }),
            };
          }),
          overallDiscount:
            overallDiscountMode !== 'none' && overallNum > 0
              ? { mode: overallDiscountMode, value: overallNum }
              : { mode: 'none', value: 0 },
          discountReason: discountReason.trim() || undefined,
          discountApprovalId: approvalDoc?._id || undefined,
        });
        const data = res.data;
        setPreviewData(data);

        // Security guard: invalidate any stale approval if draftFingerprint changed
        if (approvalDoc && data?.draftFingerprint && approvalDoc.draftFingerprint !== data.draftFingerprint) {
          setApprovalDoc(null);
          setDraftResetNotice('Cart items, quantities, or discounts changed after approval. Re-approval is required.');
        }
      } catch (err: any) {
        setPreviewData(null);
        setPreviewErr(extractApiError(err, 'Discount preview validation failed'));
      } finally {
        setPreviewLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [
    billingMode,
    customerType,
    farmerId,
    items,
    overallDiscountMode,
    overallDiscountValue,
    discountReason,
    approvalDoc,
  ]);

  const hasAnyDiscount = cartSummary.discountTotalPaise > 0;
  const maxPct =
    billingMode === 'credit'
      ? Number(limits?.creditDiscountLimitPercent ?? 1)
      : Number(limits?.cashDiscountLimitPercent ?? 3);
  const maxInvoiceRupees = Number(limits?.maxDiscountAmountPerInvoicePaise ?? 50000) / 100;
  const canOverride = Boolean(limits?.canOverrideDiscount);
  const gov = previewData?.discountGovernance;

  // Evaluate submission gate cleanly
  useEffect(() => {
    if (!hasAnyDiscount) {
      onGateChange({ blocked: false, blockMessage: null });
      return;
    }
    if (previewErr) {
      onGateChange({ blocked: true, blockMessage: previewErr });
      return;
    }
    if (limits?.mandatoryDiscountReason !== false && !discountReason.trim()) {
      onGateChange({ blocked: true, blockMessage: 'Enter a Discount Reason before completing billing.' });
      return;
    }
    const fingerprintMatch = Boolean(
      approvalDoc &&
        approvalDoc.status === 'APPROVED' &&
        previewData?.draftFingerprint &&
        approvalDoc.draftFingerprint === previewData.draftFingerprint
    );
    if (fingerprintMatch) {
      onGateChange({
        blocked: false,
        blockMessage: null,
        discountApprovalId: approvalDoc._id,
      });
      return;
    }
    if (gov && !gov.withinStandardLimit) {
      const needsFin = Boolean(gov.requiresFinancialAdminApproval);
      const staffCanPass = needsFin ? Boolean(limits?.canOverrideBelowCost) : canOverride;
      if (!staffCanPass) {
        onGateChange({
          blocked: true,
          blockMessage:
            approvalDoc?.status === 'REJECTED'
              ? `Admin rejected discount request: ${approvalDoc.rejectionReason || 'Reduce discount within limits.'}`
              : needsFin
                ? 'Financial Admin approval required (below landed cost, missing batch cost, or margin protection).'
                : `Additional discount exceeds permitted ${maxPct}% / ₹${maxInvoiceRupees} cap. Request Admin Approval or reduce discount.`,
        });
        return;
      }
    }
    onGateChange({ blocked: false, blockMessage: null });
  }, [hasAnyDiscount, previewErr, limits, discountReason, approvalDoc, previewData, gov, canOverride, maxPct, maxInvoiceRupees, onGateChange]);

  const handleRequestApproval = async () => {
    if (!discountReason.trim()) {
      setPreviewErr('Enter a Discount Reason before requesting Admin approval.');
      return;
    }
    setRequestingApproval(true);
    setPreviewErr(null);
    setDraftResetNotice(null);
    try {
      const validItems = items.filter((i) => Number(i.quantity) > 0);
      const overallNum = Number(overallDiscountValue || 0);
      const res = await api.post('/shop/discounts/approvals', {
        billingMode,
        customerType,
        farmerId: customerType === 'shop_farmer' ? farmerId : undefined,
        items: validItems.map((i) => {
          const dNum = Number(i.discountValue || 0);
          return {
            productId: i.product._id,
            quantity: Number(i.quantity),
            unit: i.unit,
            ...(i.discountMode === 'amount' && dNum > 0
              ? { discountMode: 'amount', discountAmount: dNum }
              : i.discountMode === 'percent' && dNum > 0
                ? { discountMode: 'percent', discountPercent: dNum }
                : { discountMode: 'none' }),
          };
        }),
        overallDiscount:
          overallDiscountMode !== 'none' && overallNum > 0
            ? { mode: overallDiscountMode, value: overallNum }
            : { mode: 'none', value: 0 },
        reason: discountReason.trim(),
      });
      setApprovalDoc(res.data);
    } catch (err: any) {
      setPreviewErr(extractApiError(err, 'Failed to request Admin approval'));
    } finally {
      setRequestingApproval(false);
    }
  };

  const handleRefreshApproval = async () => {
    if (!approvalDoc?._id) return;
    setRefreshingApproval(true);
    try {
      const res = await api.get(`/shop/discounts/approvals/${approvalDoc._id}`);
      setApprovalDoc(res.data);
    } catch (err: any) {
      setPreviewErr(extractApiError(err, 'Failed to check approval status'));
    } finally {
      setRefreshingApproval(false);
    }
  };

  const displaySummary = previewData?.originalSubtotalPaise != null
    ? {
        originalSubtotalPaise: previewData.originalSubtotalPaise,
        productDiscountTotalPaise: previewData.productDiscountTotalPaise,
        overallDiscountPaise: previewData.overallDiscountPaise,
        discountTotalPaise: previewData.discountTotalPaise,
        additionalDiscountPercent: previewData.additionalDiscountPercent,
        subtotalPaise: previewData.subtotalPaise,
        gstTotalPaise: previewData.gstTotalPaise,
        totalAmountPaise: previewData.totalAmountPaise,
      }
    : {
        originalSubtotalPaise: cartSummary.originalSubtotalPaise,
        productDiscountTotalPaise: cartSummary.productDiscountTotalPaise,
        overallDiscountPaise: cartSummary.overallDiscountPaise,
        discountTotalPaise: cartSummary.discountTotalPaise,
        additionalDiscountPercent: cartSummary.additionalDiscountPercent,
        subtotalPaise: cartSummary.taxablePaise,
        gstTotalPaise: cartSummary.gstPaise,
        totalAmountPaise: cartSummary.totalPaise,
      };

  const needsApproval = Boolean(
    hasAnyDiscount &&
      gov &&
      !gov.withinStandardLimit &&
      !(gov.requiresFinancialAdminApproval ? limits?.canOverrideBelowCost : canOverride)
  );

  return (
    <div className="space-y-4">
      {/* Overall Bill Additional Discount + Mandatory Reason */}
      <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Percent size={14} className="text-amber-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {t('overallBillDiscount')}
            </span>
          </div>
          {limits && (
            <span
              data-testid="staff-discount-limit-pill"
              className={`text-[11px] px-2.5 py-0.5 rounded-full border ${
                limits.discountEnabled === false
                  ? 'bg-red-500/10 text-red-300 border-red-500/25'
                  : 'bg-white/5 text-zinc-300 border-white/15'
              }`}
            >
              {limits.discountEnabled === false
                ? 'Additional Discounts Disabled for Account'
                : `${billingMode === 'credit' ? 'Credit' : 'Cash'} Cap: ${maxPct}% or ₹${maxInvoiceRupees}/bill`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Bill Discount Type</label>
            <select
              value={overallDiscountMode}
              disabled={limits?.discountEnabled === false}
              onChange={(e) => {
                const next = e.target.value as AdditionalDiscountMode;
                onChangeOverallMode(next);
                if (next === 'none') onChangeOverallValue('');
              }}
              data-testid="overall-disc-mode"
              className="w-full bg-zinc-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            >
              <option value="none">{t('discModeNone')}</option>
              <option value="percent">{t('discModePercent')}</option>
              <option value="amount">{t('discModeAmount')}</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">
              {overallDiscountMode === 'amount' ? 'Bill Discount (₹)' : 'Bill Discount (%)'}
            </label>
            <input
              type="number"
              min="0"
              max={overallDiscountMode === 'percent' ? '100' : undefined}
              step="0.01"
              disabled={overallDiscountMode === 'none' || limits?.discountEnabled === false}
              value={overallDiscountValue}
              onChange={(e) => onChangeOverallValue(e.target.value)}
              placeholder={overallDiscountMode === 'amount' ? '₹' : '%'}
              data-testid="overall-disc-val"
              className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 disabled:opacity-40 outline-none focus:border-emerald-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-[11px] text-zinc-400 block mb-1">
              {t('discountReason')} {hasAnyDiscount ? '' : '(Optional if ₹0 discount)'}
            </label>
            <input
              value={discountReason}
              onChange={(e) => onChangeDiscountReason(e.target.value)}
              placeholder={t('discountReasonPlaceholder')}
              data-testid="discount-reason-input"
              className={`w-full bg-white/5 border rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none ${
                hasAnyDiscount && limits?.mandatoryDiscountReason !== false && !discountReason.trim()
                  ? 'border-amber-500/60'
                  : 'border-white/15 focus:border-emerald-500'
              }`}
            />
          </div>
        </div>

        {draftResetNotice && (
          <div className="text-xs text-amber-200 bg-amber-500/12 border border-amber-500/30 rounded-xl px-3 py-2 flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0 text-amber-400" />
            <span>{draftResetNotice}</span>
          </div>
        )}

        {previewErr && (
          <div
            data-testid="discount-preview-error"
            className="text-xs text-red-200 bg-red-500/12 border border-red-500/30 rounded-xl px-3 py-2 flex items-center gap-2"
          >
            <ShieldAlert size={14} className="shrink-0 text-red-400" />
            <span>{previewErr}</span>
          </div>
        )}

        {needsApproval && (
          <div
            data-testid="discount-approval-banner"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="text-xs text-amber-200 space-y-0.5">
                <p className="font-semibold flex items-center gap-1.5 text-amber-300">
                  <ShieldAlert size={14} />
                  {gov.requiresFinancialAdminApproval
                    ? 'Financial Admin Approval Required (Below Cost / Missing Batch Cost / Restricted)'
                    : `Additional Discount Exceeds Limit (${maxPct}% / ₹${maxInvoiceRupees})`}
                </p>
                <p className="text-[11px] text-zinc-300">
                  Reduce the discount within allowed limits OR submit this exact cart for Admin approval before billing.
                </p>
              </div>
              {limits?.requireAdminApprovalAboveLimit !== false && (
                <div className="flex items-center gap-2">
                  {!approvalDoc || approvalDoc.status === 'REJECTED' ? (
                    <button
                      type="button"
                      disabled={requestingApproval || !discountReason.trim()}
                      onClick={handleRequestApproval}
                      data-testid="request-discount-approval-btn"
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition"
                    >
                      {requestingApproval ? <Loader2 size={12} className="animate-spin" /> : <Percent size={12} />}
                      {t('requestAdminApproval')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={refreshingApproval}
                      onClick={handleRefreshApproval}
                      data-testid="refresh-discount-approval-btn"
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <RefreshCw size={12} className={refreshingApproval ? 'animate-spin' : ''} />
                      Check Status ({approvalDoc.requestNumber})
                    </button>
                  )}
                </div>
              )}
            </div>

            {approvalDoc && (
              <div
                data-testid="discount-approval-status"
                className={`text-xs px-3 py-2 rounded-lg border flex items-center justify-between gap-2 flex-wrap ${
                  approvalDoc.status === 'APPROVED'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : approvalDoc.status === 'REJECTED'
                      ? 'bg-red-500/15 border-red-500/35 text-red-200'
                      : 'bg-white/5 border-white/15 text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-1.5 font-semibold">
                  {approvalDoc.status === 'APPROVED' ? (
                    <CheckCircle2 size={13} className="text-emerald-400" />
                  ) : (
                    <Clock size={13} className="text-amber-400" />
                  )}
                  {approvalDoc.requestNumber} · Status: {approvalDoc.status}
                  {approvalDoc.reviewedByName ? ` (by ${approvalDoc.reviewedByName})` : ''}
                </span>
                {approvalDoc.rejectionReason && <span>Rejection: {approvalDoc.rejectionReason}</span>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Billing Summary */}
      <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2 text-xs">
        <div className="flex items-center justify-between text-zinc-400">
          <span>
            {(displaySummary.productDiscountTotalPaise || 0) === 0
              ? 'Subtotal'
              : t('originalSubtotal')}
          </span>
          <span data-testid="summary-original-subtotal" className="text-zinc-200 font-semibold">
            {fmtPaise(displaySummary.originalSubtotalPaise)}
          </span>
        </div>
        {(displaySummary.productDiscountTotalPaise || 0) > 0 && (
          <div className="flex items-center justify-between text-amber-300">
            <span>{t('productDiscount')}</span>
            <span
              data-testid={
                (displaySummary.overallDiscountPaise || 0) === 0 ? 'summary-total-discount' : undefined
              }
            >
              -{fmtPaise(displaySummary.productDiscountTotalPaise)}
            </span>
          </div>
        )}
        {(displaySummary.overallDiscountPaise || 0) > 0 && (
          <div className="flex items-center justify-between text-amber-300">
            <span>Bill Discount</span>
            <span
              data-testid={
                (displaySummary.productDiscountTotalPaise || 0) === 0 ? 'summary-total-discount' : undefined
              }
            >
              -{fmtPaise(displaySummary.overallDiscountPaise)}
            </span>
          </div>
        )}
        {(displaySummary.productDiscountTotalPaise || 0) > 0 &&
          (displaySummary.overallDiscountPaise || 0) > 0 && (
            <div className="flex items-center justify-between font-semibold text-amber-200 border-t border-white/8 pt-1.5">
              <span>{t('totalDiscountSaved')} ({displaySummary.additionalDiscountPercent ?? 0}%)</span>
              <span data-testid="summary-total-discount">-{fmtPaise(displaySummary.discountTotalPaise)}</span>
            </div>
          )}
        <div className="flex items-center justify-between text-zinc-400 pt-1">
          <span>{t('taxableAmount')}</span>
          <span className="text-zinc-200">{fmtPaise(displaySummary.subtotalPaise)}</span>
        </div>
        <div className="flex items-center justify-between text-zinc-400">
          <span>{t('gstAmount')} {previewLoading ? '(updating…)' : ''}</span>
          <span data-testid="summary-gst-total" className="text-zinc-200">
            {fmtPaise(displaySummary.gstTotalPaise)}
          </span>
        </div>
        <div className="flex items-center justify-between text-base font-bold text-white border-t border-white/12 pt-2">
          <span>{t('grandTotal')}</span>
          <span data-testid="summary-grand-total" className="text-emerald-400">
            {fmtPaise(displaySummary.totalAmountPaise)}
          </span>
        </div>
        {paymentModeLabel && (
          <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
            <span>
              Mode: <strong className="text-zinc-200">{paymentModeLabel}</strong>
            </span>
            {upfrontPaidPaise != null && (
              <span>
                Paid: <strong className="text-emerald-300">{fmtPaise(upfrontPaidPaise)}</strong> · Credit Due:{' '}
                <strong className="text-amber-300">
                  {fmtPaise(Math.max(0, (displaySummary.totalAmountPaise || 0) - upfrontPaidPaise))}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
