/** Staff-facing, GST-inclusive rates supplied by the batch pricing API. Never infer a selling rate from purchase prices. */
export interface BatchPriceRow {
  productId: string;
  productName: string;
  code?: string;
  company?: string;
  brand?: string;
  category?: string;
  productActive?: boolean;
  packageType?: string;
  baseUnitsPerPackage?: number;
  baseStockUnit?: string;
  batchId?: string | null;
  batchNumber?: string | null;
  manufacturerBatchNumber?: string | null;
  receivedDate?: string | null;
  manufactureDate?: string | null;
  expiryDate?: string | null;
  availableQuantity?: number;
  availablePackages?: number | null;
  receivedQuantity?: number | null;
  soldQuantity?: number;
  returnedQuantity?: number;
  stockStatus?: string;
  ownershipType?: string | null;
  pricingStatus?: string;
  sellingMrpPaise?: number | null;
  cashSellingRatePaise?: number | null;
  creditSellingRatePaise?: number | null;
  cashSellingDiscountPercent?: number | null;
  creditSellingDiscountPercent?: number | null;
  saleGstRate?: number | null;
  hsnCode?: string;
  usageInstructions?: Record<string, unknown> | null;
}

export const brandName = (r: BatchPriceRow) => r.brand?.trim() || r.company?.trim() || 'Unspecified brand';
const compare = (a: string, b: string) => a.localeCompare(b, 'en-IN', { sensitivity: 'base', numeric: true });
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const price = (v: unknown): v is number => positive(v) && Number.isSafeInteger(v);
const gst = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 28;
export const packageLabel = (r: BatchPriceRow) => [
  r.packageType, positive(r.baseUnitsPerPackage) && r.baseStockUnit ? r.baseUnitsPerPackage + ' ' + r.baseStockUnit : r.baseStockUnit
].filter(Boolean).join(' · ') || 'Package';
export const money = (p: number | null | undefined) => typeof p === 'number' && Number.isFinite(p)
  ? '₹' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
export const quantity = (n: number | null | undefined) => typeof n === 'number' && Number.isFinite(n)
  ? n.toLocaleString('en-IN', { maximumFractionDigits: 6 }) : '—';
export function isCurrentStock(r: BatchPriceRow, now = new Date()): boolean {
  // Require actual batch stock. A null / missing expiry follows the API's existing non-expiring convention.
  const expiry = r.expiryDate ? Date.parse(r.expiryDate) : null;
  return r.productActive !== false && !!r.batchId && r.stockStatus === 'active' && positive(r.availableQuantity)
    && (expiry === null || (Number.isFinite(expiry) && expiry > now.getTime()));
}
export function isPrintableRate(r: BatchPriceRow, now = new Date()): boolean {
  // Older API deployments omitted productActive; fail closed rather than printing potentially disabled products.
  return r.productActive === true && isCurrentStock(r, now) && r.pricingStatus === 'approved' &&
    !!r.batchNumber?.trim() && positive(r.baseUnitsPerPackage) && !!r.baseStockUnit?.trim() &&
    price(r.sellingMrpPaise) && price(r.cashSellingRatePaise) && price(r.creditSellingRatePaise) &&
    r.cashSellingRatePaise <= r.sellingMrpPaise && r.creditSellingRatePaise <= r.sellingMrpPaise && gst(r.saleGstRate);
}
export function filterProducts(rows: BatchPriceRow[], filters: { search: string; brand: string; category: string; inStock: boolean }, now = new Date()) {
  const q = filters.search.trim().toLowerCase();
  return rows.filter(r => (!filters.brand || brandName(r).toLowerCase() === filters.brand.toLowerCase())
    && (!filters.category || r.category === filters.category)
    && (!filters.inStock || isCurrentStock(r, now))
    && (!q || [r.productName, r.code, r.company, brandName(r), r.batchNumber, r.manufacturerBatchNumber]
      .some(v => String(v ?? '').toLowerCase().includes(q))));
}

export function groupProducts(rows: BatchPriceRow[]) {
  const grouped = new Map<string, BatchPriceRow[]>();
  for (const row of rows) {
    const group = grouped.get(row.productId) || [];
    group.push(row);
    grouped.set(row.productId, group);
  }
  return [...grouped.values()].sort((a, b) => compare(brandName(a[0]), brandName(b[0])) || compare(a[0].productName, b[0].productName));
}

export interface ProductRate {
  productId: string;
  name: string;
  brand: string;
  pack: string;
  code?: string;
  mrp: number;
  gst: number;
  cash: number;
  credit: number;
  batches: string[];
  showBatches: boolean;
}
function rateKey(r: BatchPriceRow) {
  return JSON.stringify([packageLabel(r), r.sellingMrpPaise, r.saleGstRate, r.cashSellingRatePaise, r.creditSellingRatePaise]);
}

/** Same-rate batches collapse. If current batches disagree (or some await review),
 * preserve the approved batch numbers so manual billing cannot silently use the wrong price. */
export function productRates(rows: BatchPriceRow[], now = new Date()): ProductRate[] {
  const valid = rows.filter(r => isPrintableRate(r, now));
  const groups = new Map<string, BatchPriceRow[]>();
  for (const r of valid) {
    const key = rateKey(r);
    const group = groups.get(key) || [];
    group.push(r);
    groups.set(key, group);
  }
  const showBatches = groups.size > 1 || rows.some(r => isCurrentStock(r, now) && !isPrintableRate(r, now));
  return [...groups.values()].map(group => {
    const r = group[0];
    return {
      productId: r.productId, name: r.productName, brand: brandName(r), pack: packageLabel(r), code: r.code,
      mrp: r.sellingMrpPaise!, gst: r.saleGstRate!, cash: r.cashSellingRatePaise!, credit: r.creditSellingRatePaise!,
      batches: [...new Set(group.map(b => b.batchNumber!))].sort(compare), showBatches,
    };
  });
}

export function buildManualPriceList(rows: BatchPriceRow[], now = new Date()) {
  const groups = groupProducts(rows);
  const all = groups.flatMap(g => productRates(g, now));
  const byBrand = new Map<string, { brand: string; rates: ProductRate[] }>();
  for (const rate of all) {
    const key = rate.brand.toLowerCase();
    const group = byBrand.get(key) || { brand: rate.brand, rates: [] };
    group.rates.push(rate);
    byBrand.set(key, group);
  }
  // A product's name and pack normally identify it; add SKU only for genuine name collisions.
  return [...byBrand.values()].sort((a, b) => compare(a.brand, b.brand)).map(group => ({
    brand: group.brand,
    rates: group.rates.map(r => ({
      ...r,
      code: group.rates.some(other => other.productId !== r.productId &&
        compare(other.name, r.name) === 0 && compare(other.pack, r.pack) === 0) ? r.code : undefined,
    })),
  }));
}

const escapeHtml = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Standalone A4 document; only public selling fields enter the printable markup. */
export function buildManualPricePrintHtml(rows: BatchPriceRow[], generatedAt = new Date()): string {
  const groups = buildManualPriceList(rows, generatedAt);
  const time = generatedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const tables = groups.map(({ brand, rates }) => `<table>
    <colgroup><col style="width:42%"><col style="width:15%"><col style="width:9%"><col style="width:17%"><col style="width:17%"></colgroup>
    <thead><tr class="brand"><th colspan="5">${escapeHtml(brand)}</th></tr>
    <tr><th>Product / Pack</th><th class="num">MRP</th><th class="num">GST</th><th class="num">Cash price</th><th class="num">Credit price</th></tr></thead>
    <tbody>${rates.map(r => `<tr><td><strong>${escapeHtml(r.name)}</strong><span class="pack">${escapeHtml(r.pack)}${r.code ? ' · ' + escapeHtml(r.code) : ''}</span>${r.showBatches ? '<span class="batch">Batch: ' + escapeHtml(r.batches.join(', ')) + '</span>' : ''}</td><td class="num">${escapeHtml(money(r.mrp))}</td><td class="num">${escapeHtml(r.gst)}%</td><td class="num rate">${escapeHtml(money(r.cash))}</td><td class="num rate">${escapeHtml(money(r.credit))}</td></tr>`).join('')}</tbody></table>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kakatiya - Manual Billing Price List</title><style>
  @page{size:A4 portrait;margin:11mm 10mm 13mm}
  *{box-sizing:border-box}body{margin:0;background:white;color:#172b39;font:10pt/1.3 Arial,"Noto Sans",sans-serif}
  main{max-width:190mm;margin:0 auto}header{border-bottom:2px solid #0d746a;padding:0 0 6px;margin-bottom:10px}
  h1{font-size:17pt;margin:0 0 2px;color:#11463f}h2{font-size:13pt;margin:0 0 5px}.meta{font-size:9pt;color:#334c58}
  .note{font-size:8.5pt;color:#334c58;margin:5px 0 10px}
  table{table-layout:fixed;width:100%;border-collapse:collapse;margin:0 0 8px}thead{display:table-header-group;break-inside:avoid;break-after:avoid}tr{break-inside:avoid;page-break-inside:avoid}
  th,td{border:1px solid #b1bec5;padding:5px 6px;vertical-align:middle;text-align:left;overflow-wrap:anywhere}
  th{font-size:9pt;background:#eef2f3;color:#192e3c}.brand th{background:#e2f0ed;color:#104e46;font-size:11pt}
  .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.rate{font-weight:700}.pack,.batch{display:block;font-size:8.5pt;color:#3f5360;margin-top:2px}.batch{overflow-wrap:anywhere}
  .toolbar{max-width:190mm;margin:12px auto;display:flex;justify-content:flex-end}.toolbar button{padding:9px 16px;background:#0d746a;color:#fff;border:0;border-radius:7px;font:600 10pt Arial;cursor:pointer}
  @media screen{body{padding:0 14px 18px}main{border:1px solid #cbd5df;padding:16px}}@media print{.toolbar{display:none!important}main{max-width:none}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><div class="toolbar"><button type="button" id="manual-rate-print">Print / Save as PDF</button></div><main><header><h1>KAKATIYA AQUA NEEDS</h1><h2>Manual Billing Price List</h2><div class="meta">Rates checked: ${escapeHtml(time)} IST · All brands · Per package</div></header>
  <p class="note">Final cash and credit prices include GST; do not add GST again. Use the matching batch where listed. Verify prices again after any rate change. Current approved in-stock batches only; this is a reference sheet, not an invoice.</p>
  ${tables || '<p>No approved in-stock selling rates available.</p>'}
  </main></body></html>`;
}
