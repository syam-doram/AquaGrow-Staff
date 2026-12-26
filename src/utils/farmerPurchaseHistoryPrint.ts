import { fmtIstDate, fmtIstDateTime, fmtPaise } from './billingHelpers';
import { purchaseHistoryCategory, purchaseHistoryCategoryTotals, purchaseHistoryDiscountPercent } from './farmerPurchaseHistoryDisplay';

const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char] || char));

const display = (value: unknown): string => escapeHtml(value == null || value === '' ? '—' : value);
const money = (paise: number | null | undefined): string => escapeHtml(fmtPaise(paise ?? 0));
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];

/** Render only customer-visible, server-supplied purchase history fields. */
export function buildFarmerPurchaseHistoryPrintHtml(history: any, generatedAt = new Date()): string {
  const filters = history.filters || {};
  const scope = filters.cultureId || 'all';
  const cultureLabel = scope === 'all' ? 'All cultures'
    : scope === 'active' ? 'Active cultures'
    : scope === 'completed' ? 'Completed cultures'
    : list(history.cultures).find((c) => String(c._id) === String(scope))?.cultureId || 'Selected culture';
  const modeLabel = filters.paymentMode === 'cash' ? 'Cash purchases'
    : filters.paymentMode === 'credit' ? 'Credit purchases' : 'Cash & credit';
  const period = `${filters.from ? fmtIstDate(filters.from) : 'Beginning'} to ${filters.to ? fmtIstDate(filters.to) : 'Today'}`;
  const groups = list(history.dateGroups);

  const summary = [
    ['Period purchases', history.totalPurchasedPaise],
    ['Cash purchases', history.cashPurchasedPaise],
    ['Credit purchases', history.creditPurchasedPaise],
    ['Returns credited', history.totalReturnedPaise],
  ].map(([label, amount]) => `<div class="summary-cell"><span>${escapeHtml(label)}</span><strong>${money(amount as number)}</strong></div>`).join('');

  const categories = purchaseHistoryCategoryTotals(history).map(([category, amount]) =>
    `<div><span>${display(category)}</span><b>${money(amount)}</b></div>`).join('');

  const tables = groups.flatMap((group) => list(group.invoices).map((invoice) => {
    const items = list(invoice.items);
    const partial = invoice.recognizedPeriodAmountPaise != null
      && Number(invoice.recognizedPeriodAmountPaise) !== Number(invoice.totalAmountPaise);
    const rows = items.map((item, i) => `<tr>
      <td class="serial">${i + 1}</td>
      <td><strong>${display(item.productName)}</strong></td>
      <td>${display([item.company || item.brand, purchaseHistoryCategory(item)].filter(Boolean).join(' · '))}</td>
      <td class="num">${display([item.quantity ?? 0, item.unit].filter(v => v !== '' && v != null).join(' '))}</td>
      <td class="num">${money(item.approvedRatePaise ?? item.unitPricePaise)}</td>
      <td class="num">${display(purchaseHistoryDiscountPercent(item))}</td>
      <td>${display(item.gstTreatment || '0% GST')}</td>
      <td class="num line-total">${money(item.lineTotalPaise)}</td>
    </tr>`).join('');

    return `<table class="invoice">
      <colgroup><col style="width:5%"><col style="width:19%"><col style="width:16%"><col style="width:10%"><col style="width:13%"><col style="width:11%"><col style="width:13%"><col style="width:13%"></colgroup>
      <thead>
        <tr class="invoice-row"><th colspan="8">
          <div class="flex invoice-meta">
            <strong>${display(invoice.invoiceNumber)}</strong>
            <span><b>Date:</b> ${escapeHtml(fmtIstDate(invoice.dateKey || group.dateKey))}</span>
            <span><b>Type:</b> ${invoice.isCreditPurchase ? 'Credit / Appu' : 'Cash'}</span>
            <span><b>Payment:</b> ${display(invoice.paymentMode || invoice.paymentType || '—')}</span>
            <b>Full bill: ${money(invoice.totalAmountPaise)}</b>
          </div>
          ${invoice.cultureCode || partial ? `<div class="flex details">${invoice.cultureCode ? '<span>Culture: ' + display(invoice.cultureCode) + '</span>' : ''}${partial ? `<b>Matching items: ${money(invoice.recognizedPeriodAmountPaise)}</b>` : ''}</div>` : ''}
        </th></tr>
        <tr class="columns"><th>#</th><th>Product</th><th>Brand / Cat.</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Disc. %</th><th>GST</th><th class="num">Line total</th></tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="8">No matching product lines.</td></tr>'}</tbody>
    </table>`;
  })).join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Purchase History - ${display(history.farmerCode || history.farmerName)}</title>
<style>
@page { size: A4 portrait; margin: 12mm 11mm 15mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10pt/1.4 Arial, "Noto Sans Telugu", sans-serif; color: #17252c; background: #fff; }
.report { max-width: 188mm; margin: 0 auto; }
header { border-bottom: 2px solid #23756b; padding-bottom: 9px; margin-bottom: 12px; }
.eyebrow { color: #166b61; font-size: 11pt; font-weight: 700; letter-spacing: .6px; }
h1 { font-size: 18pt; line-height: 1.15; margin: 4px 0 5px; }
.sub { color: #4b5563; font-size: 9pt; }
.flex { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 2px 10px; }
.customer { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; border: 1px solid #9aadb2; padding: 9px 11px; margin-bottom: 9px; break-inside: avoid; }
.customer div { min-width: 0; overflow-wrap: anywhere; }
.customer span { display: block; color: #44565e; font-size: 8pt; }
.scope { margin: 0 0 10px; font-size: 8.5pt; color: #374151; overflow-wrap: anywhere; }
.summary, .categories { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid #9aadb2; break-inside: avoid; }
.summary-cell, .categories div { padding: 8px; border-right: 1px solid #c1cdd0; overflow-wrap: anywhere; }
.summary-cell:last-child, .categories div:last-child { border-right: 0; }
.summary-cell span, .categories span { display: block; font-size: 8pt; color: #374151; }
.summary-cell strong { display: block; font-size: 12pt; margin-top: 4px; font-variant-numeric: tabular-nums; }
.categories { margin: 8px 0 13px; font-size: 9pt; border: 0; gap: 1px; background: #9aadb2; padding: 1px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.categories div { background: #fff; border: 0; }
.invoice { border-collapse: collapse; table-layout: fixed; width: 100%; margin: 0 0 12px; font-size: 8.5pt; }
.invoice thead { display: table-header-group; }
.invoice th, .invoice td { border: 1px solid #b0bec3; padding: 5px 4px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.invoice tr { break-inside: avoid; page-break-inside: avoid; }
.invoice thead { break-inside: avoid; break-after: avoid; }
.invoice-row th { background: #e8f3f0; color: #143e39; padding: 6px; font-weight: 400; }
.invoice-meta { gap: 3px 8px; }
.invoice-row .details { margin-top: 3px; color: #374151; font-size: 8pt; }
.columns th { background: #e9edef; font-weight: 700; font-size: 8pt; }
.invoice .num { text-align: right; font-variant-numeric: tabular-nums; }
.invoice .serial { text-align: center; }
.line-total { font-weight: 700; }
.note { color: #44565e; font-size: 8pt; padding-top: 7px; border-top: 1px solid #9aadb2; break-inside: avoid; }
.empty { padding: 20px; text-align: center; border: 1px solid #9aadb2; }
.toolbar { display: flex; justify-content: flex-end; max-width: 188mm; margin: 12px auto; }
.toolbar button { font: inherit; font-weight: 700; padding: 9px 16px; border: 1px solid #23756b; color: #fff; border-radius: 6px; background: #166b61; cursor: pointer; }
@media screen { body { padding: 0 15px 24px; } .report { border: 1px solid #c1cdd0; padding: 15px; } }
@media print {
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .toolbar { display: none !important; }
  .report { margin: 0; width: 100%; max-width: none; }
}
</style></head><body>
<div class="toolbar"><button id="print-report" type="button">Print / Save as PDF</button></div>
<main class="report">
  <header><div class="eyebrow">KAKATIYA AQUA NEEDS</div><h1>Farmer Purchase Statement</h1><div class="flex sub"><span>Date-wise product purchase history · ${display(history.billCount ?? 0)} bills</span><span>Generated: ${escapeHtml(fmtIstDateTime(generatedAt))}</span></div></header>
  <section class="customer">
    <div><span>Farmer / Customer</span><strong>${display(history.farmerName)}</strong></div>
    <div><span>Farmer code</span><strong>${display(history.farmerCode)}</strong></div>
    <div><span>Mobile</span><strong>${display(history.phoneNumber)}</strong></div>
    <div><span>Village</span><strong>${display(history.village)}</strong></div>
  </section>
  <p class="scope"><b>Period:</b> ${escapeHtml(period)} &nbsp; | &nbsp; <b>Culture:</b> ${escapeHtml(cultureLabel)} &nbsp; | &nbsp; <b>Type:</b> ${escapeHtml(modeLabel)} &nbsp; | &nbsp; <b>Category:</b> ${display(filters.category === 'all' || !filters.category ? 'All' : filters.category)}${filters.q ? ' &nbsp; | &nbsp; <b>Search:</b> ' + display(filters.q) : ''}<br><b>Order:</b> ${filters.sortOrder === 'asc' ? 'Oldest first' : 'Newest first'}</p>
  <section class="summary">${summary}</section>
  <section class="categories">${categories}</section>
  ${tables || '<div class="empty">No purchase invoices match the selected filters.</div>'}
  <p class="note">Historical approved selling rates and GST treatment are taken from the recorded invoices. Disc. % is the invoice MRP-to-approved-rate discount, before any separate additional discounts; a dash indicates an unavailable historical discount. Filtered purchase totals may differ from full invoice totals. Returns credited are shown separately. This statement is not a payment receipt.</p>
</main>
</body></html>`;
}
