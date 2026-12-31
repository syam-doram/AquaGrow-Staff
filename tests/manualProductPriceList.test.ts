import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandName, buildManualPriceList, buildManualPricePrintHtml, filterProducts, groupProducts, isPrintableRate, productRates, type BatchPriceRow } from '../src/utils/productPriceList.ts';

const now = new Date('2026-12-31T10:00:00Z');
const row = (p: Partial<BatchPriceRow> = {}): BatchPriceRow => ({
  productId: 'p1', productName: 'Super Ps', company: 'CP manufacturer', brand: 'CPF', category: 'Chemical', code: 'CPF-PS',
  productActive: true, packageType: 'Can', baseUnitsPerPackage: 20, baseStockUnit: 'L',
  batchId: 'b1', batchNumber: 'B-1', stockStatus: 'active', availableQuantity: 20, availablePackages: 1,
  expiryDate: '2027-06-18T00:00:00Z', pricingStatus: 'approved',
  sellingMrpPaise: 529000, cashSellingRatePaise: 290950, creditSellingRatePaise: 343850, saleGstRate: 0, ...p,
});

test('same product and price across batches prints one row and uses explicit brand', () => {
  const data = [row(), row({ batchId: 'b2', batchNumber: 'B-2' }), row({productId:'p2',productName:'DCP Plus',company:'Hi-Tech',brand:undefined,batchId:'b3'})];
  const groups = buildManualPriceList(data, now);
  assert.deepEqual(groups.map(g => g.brand), ['CPF','Hi-Tech']);
  assert.equal(groups[0].rates.length, 1);
  assert.equal(groups[0].rates[0].showBatches, false);
  assert.equal(groups[0].rates[0].gst, 0);
  assert.equal(groups[0].rates[0].cash, 290950);
  assert.equal(groups[0].rates[0].credit, 343850);
  assert.equal(brandName(data[2]), 'Hi-Tech');
});

test('different approved rates on the same product remain separate, with batch references', () => {
  const rates = productRates([row(), row({batchId:'b2',batchNumber:'B-2',sellingMrpPaise:559000,cashSellingRatePaise:307450,creditSellingRatePaise:363350}), row({batchId:'b3',batchNumber:'B-3',pricingStatus:'review_required'})], now);
  assert.equal(rates.length, 2);
  assert.deepEqual(rates.map(r => r.batches), [['B-1'],['B-2']]);
  assert.ok(rates.every(r => r.showBatches));
  assert.equal(productRates([row(), row({batchId:'b3',batchNumber:'B-3',pricingStatus:'review_required'})], now)[0].showBatches, true);
});

test('expired, depleted, disabled, old API, pending, missing and invalid rates never enter manual price sheet', () => {
  for (const overrides of [
    { expiryDate: '2026-12-30T00:00:00Z' }, { expiryDate:'not-a-date' }, { stockStatus:'expired' }, { availableQuantity:0 },
    { stockStatus:'depleted' }, { productActive:false }, { productActive:undefined }, { pricingStatus:'review_required' },
    { cashSellingRatePaise:null }, { creditSellingRatePaise:600000 }, { saleGstRate:null }, { saleGstRate:50 },
    { baseUnitsPerPackage:0 }, { batchId:null }, { batchNumber:null }, { sellingMrpPaise:0 }
  ] as Partial<BatchPriceRow>[]) assert.equal(isPrintableRate(row(overrides), now), false, JSON.stringify(overrides));
  assert.equal(isPrintableRate(row(), now), true);
});

test('brand, category and search filters preserve product identity; multiple batches group into one card', () => {
  const rows = [row(), row({batchId:'b2',batchNumber:'SEARCHME'}), row({productId:'p2',brand:'Different',category:'Feed'})];
  assert.equal(filterProducts(rows,{brand:'cpf',category:'Chemical',search:'searchme',inStock:true},now).length,1);
  assert.equal(groupProducts(rows).length,2);
  assert.equal(groupProducts(rows)[0].length,2);
});

test('print is a compact A4 brand price sheet with only selling information, safely escaped', () => {
  const data = [Object.assign(row({productName:'<img src=x onerror=alert(1)>',brand:'A&B'}), {
    purchaseRatePaise: 9999999, purchaseDiscountPercent: 99, landedCostPaise: 777777, usageInstructions:{dosage:'SECRET_TEST'}
  })];
  const html = buildManualPricePrintHtml(data, now);
  assert.match(html, /size:A4 portrait/);
  assert.match(html, /display:table-header-group/);
  assert.match(html, /A&amp;B/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /Cash price/); assert.match(html, /Credit price/); assert.match(html, /₹2,909\.50/);
  assert.match(html, /Final cash and credit prices include GST/);
  assert.ok(!html.includes('<img src=x') && !html.includes('SECRET_TEST') && !html.includes('9999999') && !html.includes('777777'));
  assert.ok(!html.includes('B-1'));
});
