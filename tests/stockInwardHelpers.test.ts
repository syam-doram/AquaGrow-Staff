import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeLineDifferenceWarnings,
  filterCatalogByBrandAndCategory,
  getCategoriesForBrand,
  type CascadeProductItem,
} from '../src/utils/stockInwardHelpers.ts';

const companies = [
  { _id: 'comp-avanti', name: 'Avanti Feeds' },
  { _id: 'comp-cp', name: 'CP Aquaculture' },
];

const catalog: CascadeProductItem[] = [
  {
    _id: 'p-1',
    name: 'Vannamei Starter Feed',
    code: 'AV-FED-01',
    company: 'Avanti Feeds',
    companyId: 'comp-avanti',
    category: 'Feed',
    packageType: 'Bag',
    packSize: 25,
    unit: 'kg',
    baseStockUnit: 'kg',
    mrp: 1800,
    hsnCode: '230990',
    gstRate: 5,
    rateTaxBasis: 'exclusive',
  },
  {
    _id: 'p-2',
    name: 'Probiotic Liquid',
    code: 'AV-PRO-02',
    company: 'Avanti Feeds',
    companyId: 'comp-avanti',
    category: 'Probiotic',
    packageType: 'Bottle',
    packSize: 500,
    unit: 'ml',
    baseStockUnit: 'L',
    mrp: 650,
    hsnCode: '300290',
    gstRate: 12,
    rateTaxBasis: 'inclusive',
  },
  {
    _id: 'p-3',
    name: 'CP Grower Feed',
    code: 'CP-FED-03',
    company: 'CP Aquaculture',
    companyId: 'comp-cp',
    category: 'Feed',
    packageType: 'Bag',
    packSize: 25,
    unit: 'kg',
    baseStockUnit: 'kg',
    mrp: 1900,
    hsnCode: '230990',
    gstRate: 5,
    rateTaxBasis: 'exclusive',
  },
];

test('Cascading Brand -> Category -> Product Master filtering works without duplicates', () => {
  const avantiCats = getCategoriesForBrand(catalog, companies, 'comp-avanti');
  assert.deepEqual(avantiCats, ['Feed', 'Probiotic']);

  const avantiProbiotics = filterCatalogByBrandAndCategory(catalog, companies, 'comp-avanti', 'Probiotic');
  assert.equal(avantiProbiotics.length, 1);
  assert.equal(avantiProbiotics[0].code, 'AV-PRO-02');
  assert.equal(avantiProbiotics[0].packageType, 'Bottle');

  const cpFeeds = filterCatalogByBrandAndCategory(catalog, companies, 'comp-cp', 'Feed');
  assert.equal(cpFeeds.length, 1);
  assert.equal(cpFeeds[0].code, 'CP-FED-03');
});

test('computeLineDifferenceWarnings flags excess qty, unexpected product, rate/GST/MRP/HSN mismatch without mutating master', () => {
  const warnings = computeLineDifferenceWarnings({
    line: {
      receivedPackages: 12,
      freeQtyPackages: 0,
      damagedQtyPackages: 1,
      rejectedQtyPackages: 0,
      printedMrpPerPackage: 1950,
      wholesaleRatePerPackage: 1350,
      hsnCode: '999999',
      gstPercent: 18,
      taxBasis: 'inclusive',
    },
    product: catalog[0],
    poItem: {
      orderedPackages: 10,
      receivedPackages: 0,
      pendingPackages: 10,
      ratePerPackage: 1200,
      gstPercent: 5,
      taxBasis: 'exclusive',
    },
    cumulativeSubmittedForProduct: 12,
  });

  assert.ok(warnings.some((w) => w.includes('EXCESS QTY')));
  assert.ok(warnings.some((w) => w.includes('RATE MISMATCH')));
  assert.ok(warnings.some((w) => w.includes('GST % MISMATCH')));
  assert.ok(warnings.some((w) => w.includes('MRP DIFFERS')));
  assert.ok(warnings.some((w) => w.includes('HSN DIFFERS')));
  assert.ok(warnings.some((w) => w.includes('DAMAGED/REJECTED')));
  assert.equal(catalog[0].mrp, 1800, 'Master catalog record must never mutate');

  const unexpectedWarnings = computeLineDifferenceWarnings({
    line: {
      receivedPackages: 2,
      freeQtyPackages: 0,
      damagedQtyPackages: 0,
      rejectedQtyPackages: 0,
      gstPercent: 12,
      taxBasis: 'inclusive',
    },
    product: catalog[1],
    poItem: null,
  });
  assert.ok(unexpectedWarnings.some((w) => w.includes('UNEXPECTED PRODUCT')));
});
