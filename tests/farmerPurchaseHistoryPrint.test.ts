import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFarmerPurchaseHistoryPrintHtml } from '../src/utils/farmerPurchaseHistoryPrint';

const date = new Date('2026-12-26T02:00:00Z');
const item = {
  productName: 'Sample Feed', company: 'Sample Brand', category: 'Feed',
  quantity: 2, unit: 'Bag', approvedRatePaise: 100000, discountPaise: 0,
  gstTreatment: '18% (Incl. GST)', lineTotalPaise: 200000,
  purchaseRatePaise: 84321, marginPaise: 15679,
};
const invoice = (number: string, items = [item]) => ({
  invoiceNumber: number, totalAmountPaise: 200000, recognizedPeriodAmountPaise: 200000,
  isCreditPurchase: false, paymentMode: 'UPI', items,
});
const history = {
  farmerName: 'Sample Farmer', farmerCode: 'FRM-TEST', phoneNumber: '0000000000', village: 'Sample Village',
  filters: { from: '2026-12-01', to: '2026-12-25', cultureId: 'all', category: 'all', paymentMode: 'all', sortOrder: 'asc' },
  billCount: 3, totalPurchasedPaise: 600000, cashPurchasedPaise: 600000, creditPurchasedPaise: 0,
  totalReturnedPaise: 0, categoryBreakdown: { Feed: { grossPaise: 600000 } },
  dateGroups: [{ dateKey: '2026-12-25', invoiceCount: 3, cashTotalPaise: 600000,
    creditTotalPaise: 0, dateTotalPaise: 600000, invoices: [invoice('INV-01'), invoice('INV-02'), invoice('INV-03')] }],
};

test('print report groups bills, includes all lines, and uses only approved customer-facing amounts', () => {
  const html = buildFarmerPurchaseHistoryPrintHtml(history, date);
  for (const label of ['KAKATIYA AQUA NEEDS', 'FRM-TEST', 'Sample Village', 'INV-01', 'INV-02', 'INV-03', '25-12-2026', '₹6,000.00', '₹2,000.00', '18% (Incl. GST)']) {
    assert.ok(html.includes(label), label);
  }
  assert.equal((html.match(/<table class="invoice">/g) || []).length, 3);
  assert.equal((html.match(/<strong>Sample Feed<\/strong>/g) || []).length, 3);
  assert.ok(!html.includes('84321') && !html.includes('15679') && !html.includes('purchaseRatePaise'));
});

test('long invoices preserve every product line and repeatable print table headers', () => {
  const items = Array.from({ length: 120 }, (_, i) => ({ ...item, productName: `Product-${i + 1}` }));
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history, dateGroups: [{ ...history.dateGroups[0], invoices: [invoice('LONG-INV', items)] }],
  }, date);
  assert.equal((html.match(/<strong>Product-\d+<\/strong>/g) || []).length, 120);
  assert.ok(html.includes('<strong>Product-120</strong>'));
  assert.ok(html.includes('size: A4 portrait'));
  assert.ok(html.includes('display: table-header-group'));
  assert.ok(html.includes('page-break-inside: avoid'));
  assert.ok(!html.includes('overflow: hidden'));
});

test('filtered amounts are distinguished from the full invoice and dynamic text is escaped', () => {
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history, farmerName: '<script>alert(1)</script>',
    filters: { ...history.filters, category: 'Feed', q: '<img src=x>' },
    dateGroups: [{ ...history.dateGroups[0], invoices: [{ ...invoice('INV-FILTER'), recognizedPeriodAmountPaise: 100000 }] }],
  }, date);
  assert.ok(html.includes('Full bill: ₹2,000.00'));
  assert.ok(html.includes('Matching items: ₹1,000.00'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('<script>') && !html.includes('<img'));
});

test('empty history produces a readable report', () => {
  const html = buildFarmerPurchaseHistoryPrintHtml({ ...history, billCount: 0, dateGroups: [] }, date);
  assert.ok(html.includes('No purchase invoices match the selected filters.'));
  assert.ok(!html.includes('<table class="invoice">'));
});


test('invoice headers show individual invoice date, billing type and payment, not repeated date totals', () => {
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history,
    dateGroups: [{
      ...history.dateGroups[0],
      invoices: [
        { ...invoice('INV-UPI'), dateKey: '2026-12-25' },
        { ...invoice('INV-CASH'), paymentMode: 'CASH' },
        { ...invoice('INV-CREDIT'), paymentMode: 'CREDIT', isCreditPurchase: true },
        { ...invoice('INV-UNKNOWN'), paymentMode: undefined },
      ],
    }],
  }, date);
  assert.ok(!html.includes('Date total:'));
  assert.ok(!html.includes('class="date-row"'));
  assert.equal((html.match(/₹6,000.00/g) || []).length, 2); // period and cash summary; category figures reflect actual lines.
  assert.ok(html.includes('<span>Feed</span><b>₹8,000.00</b>'));
  assert.equal((html.match(/<b>Date:<\/b> 25-12-2026/g) || []).length, 4);
  assert.ok(html.includes('<b>Type:</b> Cash'));
  assert.ok(html.includes('<b>Type:</b> Credit / Appu'));
  assert.ok(html.includes('<b>Payment:</b> UPI'));
  assert.ok(html.includes('<b>Payment:</b> CASH'));
  assert.ok(html.includes('<b>Payment:</b> CREDIT'));
  assert.ok(html.includes('<b>Payment:</b> —'));
  assert.equal((html.match(/Full bill: ₹2,000.00/g) || []).length, 4);
});

test('actual categories replace reporting buckets in rows and category summaries', () => {
  const probiotic = { ...item, category: 'Other', rawCategory: 'Probiotic', lineTotalPaise: 200000 };
  const disinfectant = { ...item, category: 'Other', rawCategory: 'Disinfectant', lineTotalPaise: 300000 };
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history,
    productRows: [probiotic, disinfectant],
    dateGroups: [{ ...history.dateGroups[0], invoices: [invoice('INV-CAT', [probiotic, disinfectant])] }],
  }, date);
  assert.ok(html.includes('Sample Brand · Probiotic'));
  assert.ok(html.includes('Sample Brand · Disinfectant'));
  assert.ok(html.includes('<span>Probiotic</span><b>₹2,000.00</b>'));
  assert.ok(html.includes('<span>Disinfectant</span><b>₹3,000.00</b>'));
  assert.ok(!html.includes('Sample Brand · Other'));
  assert.ok(!html.includes('<span>Other</span>'));
});

test('customer-facing discount percent uses invoice MRP discount snapshot rather than extra or supplier discount', () => {
  const items = [
    { ...item, mrpRateDiscountPercent: 26, discountPaise: 0 },
    { ...item, mrpRateDiscountPercent: 35, discountPaise: 2000 },
    { ...item, mrpRateDiscountPercent: 0 },
    { ...item, mrpRateDiscountPercent: undefined, discountPercent: 42 },
  ];
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history, dateGroups: [{ ...history.dateGroups[0], invoices: [invoice('INV-DISC', items)] }],
  }, date);
  assert.ok(html.includes('Disc. %'));
  for (const value of ['26%', '35%', '0%', '—']) {
    assert.ok(html.includes(`<td class="num">${value}</td>`), value);
  }
  assert.ok(!html.includes('<td class="num">42%</td>'));
});

test('legacy discount is derived only from the recorded package MRP and original line amount', () => {
  const historical = { ...item, mrpPerPackagePaise: 200000, originalTotalPaise: 296000, quantity: 2, unit: 'Bag' };
  const metric = { ...historical, unit: 'kg', packageType: 'Bag' };
  const html = buildFarmerPurchaseHistoryPrintHtml({
    ...history, dateGroups: [{ ...history.dateGroups[0], invoices: [invoice('INV-LEGACY', [historical, metric])] }],
  }, date);
  assert.ok(html.includes('<td class="num">26%</td>'));
  assert.ok(html.includes('<td class="num">—</td>'));
});
