import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import {
  type ReceiptDisplaySummary,
  computeReceiptDisplaySummary,
  extractApiError,
  fmtIstDateTime,
  fmtPaise,
  formatMrpRateDiscountPercent,
  fmtRs,
  getWhatsAppDeliveryUiMeta,
} from '../utils/billingHelpers';
import { useStaffI18n } from '../i18n/staffLabels';

interface PrintContract {
  documentType?: string;
  documentTitle?: string;
  taxRegistration?: {
    isGstRegistered?: boolean;
    gstin?: string | null;
    invoiceTitle?: string;
    note?: string;
  };
  generatedAt?: string;
  company?: {
    name?: string;
    legalName?: string;
    gstin?: string;
    address?: any;
    phone?: string;
    phoneNumber?: string;
  };
  customer?: {
    customerType?: string;
    name?: string;
    farmerCode?: string;
    phoneNumber?: string;
    village?: string;
    address?: string;
  };
  culture?: {
    cultureId?: string;
    cropType?: string;
    pondLabel?: string;
  } | null;
  invoice: any;
  receiptSummary?: ReceiptDisplaySummary;
  discountSummary?: {
    originalSubtotalPaise?: number;
    productDiscountTotalPaise?: number;
    overallDiscountMode?: string;
    overallDiscountValue?: number;
    overallDiscountPaise?: number;
    discountTotalPaise?: number;
    additionalDiscountPercent?: number;
    discountReason?: string;
  };
  hsnTaxSummary?: Array<{
    hsnCode: string;
    gstPercent: number;
    taxablePaise: number;
    gstPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalPaise: number;
  }>;
  payments?: any[];
  dosageSummary?: Array<{
    productName: string;
    dosage?: string;
    timing?: string;
    applicationMethod?: string;
    precautions?: string;
  }>;
}

interface WhatsAppDeliveryState {
  configured?: boolean;
  autoSendEnabled?: boolean;
  status?: string;
  failureReason?: string;
  metaErrorCode?: string;
  ambiguousFailure?: boolean;
  canRetrySafely?: boolean;
  pdfGenerated?: boolean;
  pdfIncluded?: boolean;
  templateName?: string;
  templateLanguage?: string;
  duplicatePrevented?: boolean;
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
  logId?: string;
  retryCount?: number;
  statusTimeline?: Array<{
    status: string;
    timestamp?: string;
    note?: string;
  }>;
  retryHistory?: Array<{
    attemptAt?: string;
    status?: string;
    failureReason?: string;
    triggeredBy?: string;
  }>;
  manualShareText?: string;
  waMeUrl?: string;
  message?: string;
}

interface Props {
  invoiceId: string;
  initialDelivery?: WhatsAppDeliveryState | null;
  onClose: () => void;
}

function escapeHtml(s: any): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const InvoiceReceiptModal: React.FC<Props> = ({ invoiceId, initialDelivery, onClose }) => {
  const { t } = useStaffI18n();
  const { user } = useAuth();
  const canSendWa = hasStaffPermission(user, 'sales:create');
  const [contract, setContract] = useState<PrintContract | null>(null);
  const [delivery, setDelivery] = useState<WhatsAppDeliveryState | null>(initialDelivery || null);
  const [shareText, setShareText] = useState('');
  const [waMeUrl, setWaMeUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [printRes, histRes, prepRes] = await Promise.all([
        api.get<PrintContract>(`/shop/sales/${invoiceId}/print`),
        api.get<any>(`/whatsapp/invoices/${invoiceId}/history`).catch(() => ({ data: null })),
        canSendWa ? api.post<any>(`/whatsapp/prepare/invoice/${invoiceId}`, {}).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      ]);
      setContract(printRes.data);
      const hist = histRes.data;
      if (hist?.latest) {
        setDelivery({
          configured: hist.configured,
          autoSendEnabled: hist.autoSendEnabled,
          status: hist.latest.status,
          failureReason: hist.latest.failureReason,
          metaErrorCode: hist.latest.metaErrorCode,
          ambiguousFailure: Boolean(hist.latest.ambiguousFailure),
          canRetrySafely: hist.latest.canRetrySafely,
          pdfGenerated: hist.latest.pdfGenerated,
          pdfIncluded: hist.latest.pdfIncluded,
          sentAt: hist.latest.sentAt,
          deliveredAt: hist.latest.deliveredAt,
          readAt: hist.latest.readAt,
          failedAt: hist.latest.failedAt,
          statusTimeline: hist.latest.statusTimeline || [],
          logId: hist.latest._id,
          retryCount: hist.latest.retryCount,
          retryHistory: hist.latest.retryHistory || [],
          manualShareText: prepRes.data?.messageText || hist.latest.content,
          waMeUrl: prepRes.data?.waMeUrl,
        });
      } else if (initialDelivery) {
        setDelivery((prev) => ({
          ...prev,
          configured: hist?.configured ?? prev?.configured,
          autoSendEnabled: hist?.autoSendEnabled ?? prev?.autoSendEnabled,
          manualShareText: prepRes.data?.messageText || prev?.manualShareText,
          waMeUrl: prepRes.data?.waMeUrl || prev?.waMeUrl,
        }));
      }
      setShareText(prepRes.data?.messageText || hist?.latest?.content || '');
      setWaMeUrl(prepRes.data?.waMeUrl || '');
    } catch (err) {
      setError(extractApiError(err, 'Failed to load invoice receipt'));
    } finally {
      setLoading(false);
    }
  }, [invoiceId, initialDelivery, canSendWa]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const buildPrintableHtml = () => {
    if (!contract) return '';
    const inv = contract.invoice;
    const cust = contract.customer;
    const hasGstin = Boolean(contract.taxRegistration?.isGstRegistered ?? contract.company?.gstin);
    const hasGst = Number(inv.gstTotalPaise ?? 0) > 0;
    const docHeading =
      contract.documentTitle ||
      (hasGstin && hasGst ? 'TAX INVOICE' : hasGstin ? 'BILL OF SUPPLY' : 'RETAIL INVOICE');
    const addrText =
      typeof contract.company?.address === 'string'
        ? contract.company.address
        : contract.company?.address
          ? [contract.company.address.line1, contract.company.address.city, contract.company.address.state, contract.company.address.pincode].filter(Boolean).join(', ')
          : 'Aquaculture Inputs & Advisory';
    const receiptSummary = contract.receiptSummary || computeReceiptDisplaySummary(inv, contract.discountSummary);
    const showStatutoryTaxDetails = (contract.documentType || docHeading.replaceAll(' ', '_')) === 'TAX_INVOICE';

    const itemsRows = receiptSummary.lines
      .map(
        ({ item: it, mrpRateDiscountPercent, productDiscPaise, displayTotalPaise }, i: number) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(it.productName || it.productId?.name)}</strong><br/><span class="muted">${escapeHtml(it.productCode || '')}${it.batchNumber ? ` · Batch: ${escapeHtml(it.batchNumber)}` : ''}</span></td>
        <td>${escapeHtml(it.hsnCode || it.productId?.hsnCode || '—')}</td>
        <td class="num">${escapeHtml(it.quantity)} ${escapeHtml(it.unit || 'unit')}</td>
        <td class="num">${escapeHtml(fmtPaise(it.approvedRatePaise ?? it.unitPricePaise))}<br/><span class="muted">${escapeHtml(it.gstPercent ?? 0)}% ${escapeHtml(it.sellingTaxBasis === 'exclusive' || it.gstInclusive === false ? 'Excl. GST' : 'Incl. GST')}</span></td>
        <td class="num">${escapeHtml(formatMrpRateDiscountPercent(mrpRateDiscountPercent))}</td>
        ${receiptSummary.hasAnyProductDiscount ? `<td class="num">${productDiscPaise > 0 ? `-${escapeHtml(fmtPaise(productDiscPaise))}` : '—'}</td>` : ''}
        <td class="num"><strong>${escapeHtml(fmtPaise(displayTotalPaise))}</strong></td>
      </tr>`
      )
      .join('');

    const usageBlock = (contract.dosageSummary || []).length
      ? `<div class="box"><h3>Approved Product Usage Instructions</h3><ul>${(contract.dosageSummary || [])
          .map((d) => {
            const pts = [
              d.dosage ? `Dosage: ${d.dosage}` : '',
              d.timing ? `Timing: ${d.timing}` : '',
              d.applicationMethod ? `Method: ${d.applicationMethod}` : '',
              d.precautions ? `Precautions: ${d.precautions}` : '',
            ]
              .filter(Boolean)
              .map(escapeHtml)
              .join(' | ');
            return `<li><strong>${escapeHtml(d.productName)}:</strong> ${pts}</li>`;
          })
          .join('')}</ul></div>`
      : '';

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(inv.invoiceNumber || invoiceId)} — KAKATIYA AQUA NEEDS</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 22px; font-size: 11px; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #047857; padding-bottom: 10px; margin-bottom: 12px; }
    .hdr h1 { margin: 0; font-size: 18px; color: #065f46; }
    .muted { color: #555; font-size: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
    .box { border: 1px solid #d4d4d8; border-radius: 6px; padding: 9px; margin-bottom: 10px; }
    .box h3 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; color: #3f3f46; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #e4e4e7; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #f4f4f5; font-size: 10px; }
    .num { text-align: right; }
    .totals { max-width: 320px; margin-left: auto; }
    .totals td { border: none; padding: 3px 6px; }
    .grand { font-size: 13px; font-weight: bold; border-top: 1px solid #111 !important; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #d4d4d8; display: flex; justify-content: space-between; font-size: 10px; color: #52525b; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(contract.company?.name || 'KAKATIYA AQUA NEEDS')}</h1>
      <div class="muted">${escapeHtml(addrText)} ${contract.company?.phone || contract.company?.phoneNumber ? '· ' + escapeHtml(contract.company?.phone || contract.company?.phoneNumber) : ''}</div>
      <div class="muted">${contract.company?.gstin ? `GSTIN: <strong>${escapeHtml(contract.company.gstin)}</strong>` : 'GSTIN: Not Registered (Printed as Retail Invoice)'}</div>
    </div>
    <div style="text-align:right">
      <strong style="font-size:13px">${escapeHtml(docHeading)}</strong><br/>
      <div>Invoice #: <strong>${escapeHtml(inv.invoiceNumber || inv._id)}</strong></div>
      <div class="muted">${escapeHtml(fmtIstDateTime(inv.createdAt))}</div>
    </div>
  </div>
  <div class="grid">
    <div class="box">
      <h3>Customer Details</h3>
      <div><strong>${escapeHtml(cust?.name || 'Walk-in Customer')}</strong> ${cust?.farmerCode ? `(${escapeHtml(cust.farmerCode)})` : ''}</div>
      <div>Phone: ${escapeHtml(cust?.phoneNumber || '—')}</div>
      <div>${escapeHtml([cust?.village, cust?.address].filter(Boolean).join(' · ') || '—')}</div>
      ${contract.culture ? `<div>Culture: ${escapeHtml(contract.culture.cultureId)} (${escapeHtml(contract.culture.cropType || '')})</div>` : ''}
    </div>
    <div class="box">
      <h3>Payment Summary</h3>
      <div>Billing / Mode: <strong>${escapeHtml(String(inv.billingMode || 'cash').toUpperCase())} / ${escapeHtml(inv.paymentDeferred && inv.paymentStatus === 'unpaid' ? 'Pending (Pay Later)' : inv.paymentMode || 'Cash')}</strong></div>
      <div>Status: <strong>${escapeHtml(String(inv.paymentStatus || inv.status || '').toUpperCase())}</strong></div>
      <div>Paid: ${escapeHtml(inv.paidAmountPaise != null ? fmtPaise(inv.paidAmountPaise) : fmtRs(inv.paidAmount))}</div>
      <div>Credit Due: ${escapeHtml(inv.creditAmountPaise != null ? fmtPaise(inv.creditAmountPaise) : fmtRs(inv.creditAmount))}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr><th>#</th><th>Product / Batch</th><th>HSN</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Disc %</th>${receiptSummary.hasAnyProductDiscount ? '<th class="num">Addl Disc</th>' : ''}<th class="num">Total</th></tr>
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>
  ${showStatutoryTaxDetails ? `<p class="muted">Taxable: ${escapeHtml(fmtPaise(inv.subtotalPaise))} · GST: ${escapeHtml(fmtPaise(inv.gstTotalPaise))}</p>` : ''}
  <table class="totals">
    ${receiptSummary.billDiscountPaise > 0 ? `
    <tr><td>Subtotal</td><td class="num">${escapeHtml(fmtPaise(receiptSummary.itemsSubtotalPaise))}</td></tr>
    <tr><td>Discount</td><td class="num">-${escapeHtml(fmtPaise(receiptSummary.billDiscountPaise))}</td></tr>` : ''}
    <tr class="grand"><td>Grand Total Payable</td><td class="num">${escapeHtml(inv.totalAmountPaise != null ? fmtPaise(inv.totalAmountPaise) : fmtRs(inv.totalAmount))}</td></tr>
  </table>
  ${inv.discountReason ? `<div class="muted" style="text-align:right;margin-bottom:8px;">Discount Note: ${escapeHtml(inv.discountReason)}</div>` : ''}
  ${usageBlock}
  <div class="footer">
    <span>Thank you for choosing KAKATIYA AQUA NEEDS!</span>
    <span>Authorized Signatory</span>
  </div>
</body></html>`;
  };

  const openPrintOrPdf = (triggerPrint: boolean) => {
    const html = buildPrintableHtml();
    if (!html) return;
    const win = window.open('', '_blank', 'width=900,height=720');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      if (triggerPrint) {
        setTimeout(() => win.print(), 250);
      }
      return;
    }
    // Fallback download as clean HTML receipt file if popup blocked in headless browser
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${contract?.invoice?.invoiceNumber || invoiceId}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdfBlob = async () => {
    setDownloadingPdf(true);
    try {
      const response = await api.get<Blob>(`/shop/sales/${invoiceId}/pdf?download=1`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${contract?.invoice?.invoiceNumber || invoiceId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      openPrintOrPdf(true);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSendWhatsApp = async (retry = false) => {
    if (!canSendWa) return;
    setSendingWa(true);
    try {
      const endpoint = retry ? `/whatsapp/invoices/${invoiceId}/retry` : `/whatsapp/invoices/${invoiceId}`;
      const { data } = await api.post<WhatsAppDeliveryState>(endpoint, {});
      setDelivery(data);
      if (data.manualShareText) setShareText(data.manualShareText);
      if (data.waMeUrl) setWaMeUrl(data.waMeUrl);
    } catch (err) {
      setDelivery((prev) => ({
        ...prev,
        status: 'failed',
        failureReason: extractApiError(err, 'WhatsApp request failed'),
      }));
    } finally {
      setSendingWa(false);
    }
  };

  const handleCopy = async () => {
    if (!shareText) return;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const inv = contract?.invoice;
  const modalReceiptSummary: ReceiptDisplaySummary | null = inv
    ? contract?.receiptSummary || computeReceiptDisplaySummary(inv, contract?.discountSummary)
    : null;
  const waMeta = getWhatsAppDeliveryUiMeta(delivery);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        data-testid="invoice-receipt-modal"
        className="w-full max-w-2xl bg-zinc-900 border border-white/12 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <FileText size={18} className="text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                {inv?.invoiceNumber || t('invoiceTitle')}
              </h2>
              <p className="text-[11px] text-zinc-400">
                {contract
                  ? (contract.documentTitle || ((inv?.gstTotalPaise ?? 0) === 0 ? t('billOfSupplyLabel') : contract?.company?.gstin ? t('taxInvoiceLabel') : t('retailInvoiceLabel')))
                  : t('invoiceTitle')} · KAKATIYA AQUA NEEDS
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-receipt-modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/8"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={24} className="animate-spin text-emerald-400" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
              <AlertCircle size={15} /> {error}
            </div>
          ) : contract && inv ? (
            <>
              {/* Customer & Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-white/4 border border-white/8 rounded-xl p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500">Customer</p>
                  <p className="text-sm font-semibold text-white">
                    {contract.customer?.name || 'Walk-in Customer'}{' '}
                    {contract.customer?.farmerCode ? `(${contract.customer.farmerCode})` : ''}
                  </p>
                  <p className="text-zinc-400">{contract.customer?.phoneNumber || 'No phone provided'}</p>
                  {contract.culture && (
                    <p className="text-emerald-400">
                      Culture: {contract.culture.cultureId} ({contract.culture.cropType})
                    </p>
                  )}
                </div>
                <div className="bg-white/4 border border-white/8 rounded-xl p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500">Amounts (Server Verified)</p>
                  <p className="text-zinc-300">
                    Date: {fmtIstDateTime(inv.createdAt)}
                  </p>
                  <p className="text-zinc-300">
                    Mode: <strong className="text-white">{inv.paymentDeferred && inv.paymentStatus === 'unpaid' ? 'Pending (Pay Later)' : inv.paymentMode}</strong> · Status:{' '}
                    <strong className="text-emerald-400">{String(inv.paymentStatus || inv.status).toUpperCase()}</strong>
                  </p>
                  <p className="text-sm font-bold text-white">
                    Total: {fmtPaise(inv.totalAmountPaise)} · Paid: {fmtPaise(inv.paidAmountPaise)} · Due:{' '}
                    {fmtPaise(inv.creditAmountPaise)}
                  </p>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-white/10 rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-white/5 text-zinc-400">
                    <tr>
                      <th className="text-left px-3 py-2">Product / Batch</th>
                      <th className="text-left px-3 py-2">HSN</th>
                      <th className="text-right px-3 py-2">Qty</th>
                      <th className="text-right px-3 py-2">Rate</th>
                      <th className="text-right px-3 py-2">Disc %</th>
                      {modalReceiptSummary?.hasAnyProductDiscount && (
                        <th className="text-right px-3 py-2">Addl Disc</th>
                      )}
                      <th className="text-right px-3 py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(modalReceiptSummary?.lines || []).map(({ item: it, mrpRateDiscountPercent, productDiscPaise, displayTotalPaise }, i: number) => (
                      <tr key={i} className="border-t border-white/6 text-zinc-200">
                        <td className="px-3 py-2 font-medium">
                          <div>{it.productName || it.productId?.name}</div>
                          {(it.productCode || it.batchNumber) && (
                            <div className="text-[11px] text-zinc-400">
                              {[it.productCode, it.batchNumber ? `Batch: ${it.batchNumber}` : ''].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-zinc-400">{it.hsnCode || it.productId?.hsnCode || '—'}</td>
                        <td className="px-3 py-2 text-right">{it.quantity} {it.unit}</td>
                        <td className="px-3 py-2 text-right">
                          <div>{it.approvedRatePaise != null ? fmtPaise(it.approvedRatePaise) : it.unitPricePaise != null ? fmtPaise(it.unitPricePaise) : fmtRs(it.unitPrice)}</div>
                          <div className="text-[10px] text-zinc-400">
                            {it.gstPercent ?? 0}% {it.sellingTaxBasis === 'exclusive' || it.gstInclusive === false ? 'Excl. GST' : 'Incl. GST'}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right">{formatMrpRateDiscountPercent(mrpRateDiscountPercent)}</td>
                        {modalReceiptSummary?.hasAnyProductDiscount && (
                          <td className="px-3 py-2 text-right text-amber-300">
                            {productDiscPaise > 0 ? `-${fmtPaise(productDiscPaise)}` : '—'}
                          </td>
                        )}
                        <td className="px-3 py-2 text-right font-semibold text-emerald-400">
                          {fmtPaise(displayTotalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {modalReceiptSummary && modalReceiptSummary.billDiscountPaise > 0 && (
                <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl px-3.5 py-2 text-xs text-amber-200 flex flex-wrap justify-between gap-2">
                  <span>
                    Subtotal: <strong>{fmtPaise(modalReceiptSummary.itemsSubtotalPaise)}</strong> ·
                    Bill Discount: <strong>-{fmtPaise(modalReceiptSummary.billDiscountPaise)}</strong>
                  </span>
                  {inv.discountReason && <span>Reason: {inv.discountReason}</span>}
                </div>
              )}

              {/* Product Usage Instructions */}
              {(contract.dosageSummary || []).length > 0 && (
                <div className="bg-emerald-500/8 border border-emerald-500/20 rounded-xl p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-300">
                    Approved Usage Instructions
                  </p>
                  {(contract.dosageSummary || []).map((d, i) => (
                    <div key={i} className="text-xs text-zinc-300">
                      <span className="font-semibold text-white">{d.productName}:</span>{' '}
                      {[
                        d.dosage ? `Dosage: ${d.dosage}` : '',
                        d.timing ? `Timing: ${d.timing}` : '',
                        d.applicationMethod ? `Method: ${d.applicationMethod}` : '',
                        d.precautions ? `Precautions: ${d.precautions}` : '',
                      ]
                        .filter(Boolean)
                        .join(' | ')}
                    </div>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openPrintOrPdf(true)}
                  data-testid="print-invoice-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-white text-xs font-semibold transition"
                >
                  <Printer size={14} /> {t('printInvoice')}
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdfBlob}
                  data-testid="download-pdf-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-60 border border-blue-500/30 text-blue-300 text-xs font-semibold transition"
                >
                  {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} {t('downloadPdf')}
                </button>
                <button
                  type="button"
                  disabled={!canSendWa || sendingWa || !waMeta.canSend}
                  onClick={() => handleSendWhatsApp(false)}
                  data-testid="send-whatsapp-btn"
                  title={!waMeta.canSend ? `WhatsApp status is ${waMeta.label}; duplicate send prevented` : undefined}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {sendingWa ? <Loader2 size={14} className="animate-spin" /> : <MessageCircle size={14} />}
                  {t('sendWhatsapp')}
                </button>
                {canSendWa && waMeta.canRetry && (
                  <button
                    type="button"
                    disabled={sendingWa}
                    onClick={() => handleSendWhatsApp(true)}
                    data-testid="retry-whatsapp-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition"
                  >
                    <RefreshCw size={13} /> {t('retryWhatsapp')} ({delivery?.retryCount || 0})
                  </button>
                )}
              </div>

              {/* WhatsApp Status, Retry History & Manual Fallback */}
              <div className="bg-white/4 border border-white/10 rounded-xl p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <MessageCircle size={14} className="text-emerald-400" />
                    WhatsApp Delivery Status
                  </span>
                  <span
                    data-testid="whatsapp-status-badge"
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${waMeta.badgeClass}`}
                  >
                    {waMeta.label}
                  </span>
                </div>

                {delivery?.templateName && (
                  <p className="text-zinc-300">Template: {delivery.templateName === 'kakatiya_credit_invoice_utility' ? 'Credit Bill (Telugu)' : delivery.templateName === 'kakatiya_invoice_pdf_utility' && delivery.templateLanguage === 'te' ? 'Cash / UPI Bill (Telugu)' : delivery.templateName}</p>
                )}
                {delivery?.status === 'disabled_by_admin' && <p className="text-amber-300">Automatic sending is disabled. Ask Admin to enable invoice auto-send.</p>}
                {waMeta.isAmbiguousLocked && (
                  <p className="text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                    Previous send outcome was uncertain (timeout/5xx). Automatic retry is locked to prevent duplicate invoice delivery — ask Admin to verify in WhatsApp Management.
                  </p>
                )}

                {delivery?.failureReason && (
                  <p className="text-amber-300">
                    Reason: {delivery.failureReason}{delivery.metaErrorCode ? ` (Meta #${delivery.metaErrorCode})` : ''} (Completed sale remains valid &amp; unaffected)
                  </p>
                )}

                {delivery?.pdfGenerated && !['sent', 'delivered', 'read'].includes(delivery?.status || '') && (
                  <p className="text-zinc-300">Invoice PDF is ready, but WhatsApp attachment is not confirmed. Download the official PDF to share manually. Do not retry if the previous outcome is uncertain.</p>
                )}
                {delivery?.pdfIncluded && ['sent', 'delivered', 'read'].includes(delivery?.status || '') && (
                  <p className="text-emerald-300">Invoice PDF accepted by WhatsApp. Delivery and read status update separately.</p>
                )}

                {(delivery?.sentAt || delivery?.deliveredAt || delivery?.readAt) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-400">
                    {delivery.sentAt && <span>Sent: {fmtIstDateTime(delivery.sentAt)}</span>}
                    {delivery.deliveredAt && <span>Delivered: {fmtIstDateTime(delivery.deliveredAt)}</span>}
                    {delivery.readAt && <span>Read: {fmtIstDateTime(delivery.readAt)}</span>}
                  </div>
                )}

                {Array.isArray(delivery?.statusTimeline) && delivery.statusTimeline.length > 0 && (
                  <div className="space-y-1 text-[11px] text-zinc-400">
                    <p className="font-medium text-zinc-300">Status Timeline:</p>
                    {delivery.statusTimeline.map((st, idx) => (
                      <div key={idx} className="flex justify-between gap-2">
                        <span>{st.status}{st.note ? ` · ${st.note}` : ''}</span>
                        <span>{st.timestamp ? fmtIstDateTime(st.timestamp) : ''}</span>
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(delivery?.retryHistory) && delivery.retryHistory.length > 0 && (
                  <div className="space-y-1 text-[11px] text-zinc-400">
                    <p className="font-medium text-zinc-300">Attempt / Retry History ({delivery.retryHistory.length}):</p>
                    {delivery.retryHistory.map((h, i) => (
                      <div key={i} className="flex justify-between gap-2">
                        <span>#{i + 1} · {h.status} ({h.triggeredBy || 'staff'})</span>
                        <span>{fmtIstDateTime(h.attemptAt)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {shareText && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] text-zinc-400">Manual Share Fallback Preview:</p>
                    <pre className="whitespace-pre-wrap bg-zinc-950/70 border border-white/8 rounded-lg p-2.5 text-[11px] text-zinc-300 font-mono max-h-36 overflow-y-auto">
                      {shareText}
                    </pre>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-zinc-200 text-xs"
                      >
                        {copied ? <CheckCircle2 size={13} className="text-emerald-400" /> : <Copy size={13} />}
                        {copied ? 'Copied' : t('copyShareText')}
                      </button>
                      {waMeUrl && (
                        <a
                          href={waMeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="manual-wa-link"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-medium"
                        >
                          <ExternalLink size={13} /> {t('manualWhatsappShare')}
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
