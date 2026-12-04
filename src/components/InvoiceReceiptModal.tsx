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
import { extractApiError, fmtIstDateTime, fmtPaise, fmtRs } from '../utils/billingHelpers';
import { useStaffI18n } from '../i18n/staffLabels';

interface PrintContract {
  documentType?: string;
  generatedAt?: string;
  company?: {
    name?: string;
    legalName?: string;
    address?: string;
    phone?: string;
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
  status?: string;
  failureReason?: string;
  logId?: string;
  retryCount?: number;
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
  const [contract, setContract] = useState<PrintContract | null>(null);
  const [delivery, setDelivery] = useState<WhatsAppDeliveryState | null>(initialDelivery || null);
  const [shareText, setShareText] = useState('');
  const [waMeUrl, setWaMeUrl] = useState('');
  const [loading, setLoading] = useState(true);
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
        api.post<any>(`/whatsapp/prepare/invoice/${invoiceId}`, {}).catch(() => ({ data: null })),
      ]);
      setContract(printRes.data);
      const hist = histRes.data;
      if (hist?.latest) {
        setDelivery({
          configured: hist.configured,
          status: hist.latest.status,
          failureReason: hist.latest.failureReason,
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
  }, [invoiceId, initialDelivery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const buildPrintableHtml = () => {
    if (!contract) return '';
    const inv = contract.invoice;
    const cust = contract.customer;
    const isBillOfSupply = (inv.gstTotalPaise ?? 0) === 0;
    const docHeading = isBillOfSupply ? 'BILL OF SUPPLY' : 'TAX INVOICE';
    const itemsRows = (inv.items || [])
      .map(
        (it: any, i: number) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(it.productName || it.productId?.name)}</strong><br/><span class="muted">${escapeHtml(it.productCode || '')}</span></td>
        <td>${escapeHtml(it.hsnCode || it.productId?.hsnCode || '—')}</td>
        <td class="num">${escapeHtml(it.quantity)} ${escapeHtml(it.unit || 'unit')}</td>
        <td class="num">${escapeHtml(it.unitPricePaise != null ? fmtPaise(it.unitPricePaise) : fmtRs(it.unitPrice))}</td>
        <td class="num">${escapeHtml(it.gstPercent ?? 0)}%</td>
        <td class="num"><strong>${escapeHtml(it.totalPaise != null ? fmtPaise(it.totalPaise) : fmtRs(it.total))}</strong></td>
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
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 24px; font-size: 12px; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #047857; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr h1 { margin: 0; font-size: 18px; color: #065f46; }
    .muted { color: #555; font-size: 11px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
    .box { border: 1px solid #d4d4d8; border-radius: 6px; padding: 10px; margin-bottom: 12px; }
    .box h3 { margin: 0 0 6px 0; font-size: 12px; text-transform: uppercase; color: #3f3f46; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #e4e4e7; padding: 6px 8px; text-align: left; }
    th { background: #f4f4f5; font-size: 11px; }
    .num { text-align: right; }
    .totals { max-width: 280px; margin-left: auto; }
    .totals td { border: none; padding: 3px 6px; }
    .grand { font-size: 14px; font-weight: bold; border-top: 1px solid #111 !important; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(contract.company?.name || 'KAKATIYA AQUA NEEDS')}</h1>
      <div class="muted">${escapeHtml(contract.company?.address || 'Aquaculture Inputs & Advisory')} ${contract.company?.phone ? '· ' + escapeHtml(contract.company.phone) : ''}</div>
    </div>
    <div style="text-align:right">
      <strong>${docHeading}</strong><br/>
      <div>Invoice #: <strong>${escapeHtml(inv.invoiceNumber || inv._id)}</strong></div>
      <div class="muted">${escapeHtml(fmtIstDateTime(inv.createdAt))}</div>
    </div>
  </div>
  <div class="grid">
    <div class="box">
      <h3>Customer Details</h3>
      <div><strong>${escapeHtml(cust?.name || 'Walk-in Customer')}</strong> ${cust?.farmerCode ? `(${escapeHtml(cust.farmerCode)})` : ''}</div>
      <div>Phone: ${escapeHtml(cust?.phoneNumber || '—')}</div>
      <div>${escapeHtml(cust?.address || cust?.village || '')}</div>
      ${contract.culture ? `<div>Culture: ${escapeHtml(contract.culture.cultureId)} (${escapeHtml(contract.culture.cropType || '')})</div>` : ''}
    </div>
    <div class="box">
      <h3>Payment Summary</h3>
      <div>Payment Mode: <strong>${escapeHtml(inv.paymentMode || 'Cash')}</strong></div>
      <div>Payment Status: <strong>${escapeHtml(String(inv.paymentStatus || inv.status || '').toUpperCase())}</strong></div>
      <div>Paid: ${escapeHtml(inv.paidAmountPaise != null ? fmtPaise(inv.paidAmountPaise) : fmtRs(inv.paidAmount))}</div>
      <div>Credit Due: ${escapeHtml(inv.creditAmountPaise != null ? fmtPaise(inv.creditAmountPaise) : fmtRs(inv.creditAmount))}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr><th>#</th><th>Product</th><th>HSN</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">GST</th><th class="num">Total</th></tr>
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>
  <table class="totals">
    <tr><td>Taxable Subtotal</td><td class="num">${escapeHtml(fmtPaise(inv.subtotalPaise))}</td></tr>
    <tr><td>GST Total</td><td class="num">${escapeHtml(fmtPaise(inv.gstTotalPaise))}</td></tr>
    <tr class="grand"><td>Grand Total</td><td class="num">${escapeHtml(inv.totalAmountPaise != null ? fmtPaise(inv.totalAmountPaise) : fmtRs(inv.totalAmount))}</td></tr>
  </table>
  ${usageBlock}
  <p class="muted" style="text-align:center;margin-top:20px">Thank you for choosing KAKATIYA AQUA NEEDS</p>
</body>
</html>`;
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

  const handleDownloadPdfBlob = () => {
    const html = buildPrintableHtml();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${contract?.invoice?.invoiceNumber || invoiceId}-invoice.html`;
    a.click();
    URL.revokeObjectURL(url);
    openPrintOrPdf(true);
  };

  const handleSendWhatsApp = async (retry = false) => {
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
                {(inv?.gstTotalPaise ?? 0) === 0 ? 'Bill of Supply' : 'Tax Invoice'} · KAKATIYA AQUA NEEDS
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
                    Mode: <strong className="text-white">{inv.paymentMode}</strong> · Status:{' '}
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
                      <th className="text-left px-3 py-2">Product</th>
                      <th className="text-left px-3 py-2">HSN</th>
                      <th className="text-right px-3 py-2">Qty</th>
                      <th className="text-right px-3 py-2">Rate</th>
                      <th className="text-right px-3 py-2">GST</th>
                      <th className="text-right px-3 py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(inv.items || []).map((it: any, i: number) => (
                      <tr key={i} className="border-t border-white/6 text-zinc-200">
                        <td className="px-3 py-2 font-medium">{it.productName || it.productId?.name}</td>
                        <td className="px-3 py-2 font-mono text-zinc-400">{it.hsnCode || it.productId?.hsnCode || '—'}</td>
                        <td className="px-3 py-2 text-right">{it.quantity} {it.unit}</td>
                        <td className="px-3 py-2 text-right">{it.unitPricePaise != null ? fmtPaise(it.unitPricePaise) : fmtRs(it.unitPrice)}</td>
                        <td className="px-3 py-2 text-right">{it.gstPercent ?? 0}%</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-400">
                          {it.totalPaise != null ? fmtPaise(it.totalPaise) : fmtRs(it.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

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
                  onClick={handleDownloadPdfBlob}
                  data-testid="download-pdf-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-semibold transition"
                >
                  <Download size={14} /> {t('downloadPdf')}
                </button>
                <button
                  type="button"
                  disabled={sendingWa}
                  onClick={() => handleSendWhatsApp(false)}
                  data-testid="send-whatsapp-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition"
                >
                  {sendingWa ? <Loader2 size={14} className="animate-spin" /> : <MessageCircle size={14} />}
                  {t('sendWhatsapp')}
                </button>
                {delivery?.logId && (
                  <button
                    type="button"
                    disabled={sendingWa}
                    onClick={() => handleSendWhatsApp(true)}
                    data-testid="retry-whatsapp-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition"
                  >
                    <RefreshCw size={13} /> {t('retryWhatsapp')} ({delivery.retryCount || 0})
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
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      delivery?.status === 'sent' || delivery?.status === 'delivered'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : delivery?.status === 'failed'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-zinc-700 text-zinc-300'
                    }`}
                  >
                    {delivery?.status || 'ready_manual'}
                  </span>
                </div>

                {delivery?.failureReason && (
                  <p className="text-amber-300">
                    Reason: {delivery.failureReason} (Completed sale remains valid &amp; unaffected)
                  </p>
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
