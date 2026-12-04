import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StaffProduct } from '../src/utils/billingHelpers.ts';
import {
  computeBaseQtyFromUnit,
  extractApiError,
  fmtPaise,
  generateIdempotencyKey,
  getSellableStock,
  previewLineEstimatePaise,
  todayIstKey,
  validateLineItemInput,
} from '../src/utils/billingHelpers.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const baseProduct: StaffProduct = {
  _id: 'prod-1',
  name: 'Vannamei Starter Feed',
  code: 'VSF-01',
  company: 'Avanti',
  baseStockUnit: 'kg',
  packSize: 25,
  approvedSellingRate: 120,
  approvedSellingRatePaise: 12000,
  gstRate: 5,
  gstInclusive: true,
  allowLooseSale: false,
  billingEligible: true,
  stockQuantity: 100,
  sellableStockQuantity: 100,
  expiredStockQuantity: 0,
};

test('validateLineItemInput enforces sealed-pack vs loose-sale fractional rules', () => {
  const sealedFraction = validateLineItemInput({
    product: baseProduct,
    quantity: '1.5',
    unit: 'kg',
  });
  assert.match(sealedFraction || '', /sealed-pack only/i);

  const looseProduct: StaffProduct = { ...baseProduct, allowLooseSale: true };
  const looseFraction = validateLineItemInput({
    product: looseProduct,
    quantity: '1.5',
    unit: 'kg',
  });
  assert.equal(looseFraction, null);
});

test('validateLineItemInput blocks expired-only stock, insufficient stock, and ineligible products', () => {
  const expiredOnly: StaffProduct = {
    ...baseProduct,
    sellableStockQuantity: 0,
    expiredStockQuantity: 20,
    stockQuantity: 20,
  };
  assert.match(
    validateLineItemInput({ product: expiredOnly, quantity: '1', unit: 'kg' }) || '',
    /expired stock/i
  );

  const lowStock: StaffProduct = { ...baseProduct, sellableStockQuantity: 2 };
  assert.match(
    validateLineItemInput({ product: lowStock, quantity: '5', unit: 'kg' }) || '',
    /Insufficient non-expired stock/i
  );

  const ineligible: StaffProduct = { ...baseProduct, billingEligible: false };
  assert.match(
    validateLineItemInput({ product: ineligible, quantity: '1', unit: 'kg' }) || '',
    /Owner pricing\/tax approval/i
  );
});

test('computeBaseQtyFromUnit and previewLineEstimatePaise calculate accurate conversions and integer paise', () => {
  assert.equal(computeBaseQtyFromUnit(baseProduct, 2, 'bag'), 50);
  assert.equal(computeBaseQtyFromUnit(baseProduct, 500, 'g'), 0.5);

  const est = previewLineEstimatePaise({ product: baseProduct, quantity: '2', unit: 'kg' });
  assert.equal(est.baseQty, 2);
  assert.equal(est.ratePaise, 12000);
  assert.equal(est.totalPaise, 24000);
  assert.equal(est.taxablePaise + est.gstPaise, 24000);

  const exclusiveProd: StaffProduct = {
    ...baseProduct,
    gstInclusive: false,
    gstRate: 18,
    approvedSellingRatePaise: 10000,
  };
  const exclEst = previewLineEstimatePaise({ product: exclusiveProd, quantity: '1', unit: 'kg' });
  assert.equal(exclEst.taxablePaise, 10000);
  assert.equal(exclEst.gstPaise, 1800);
  assert.equal(exclEst.totalPaise, 11800);
});

test('formatting helpers, IST date key, getSellableStock, and error extraction behave deterministically', () => {
  assert.equal(getSellableStock({ ...baseProduct, sellableStockQuantity: 15, stockQuantity: 40 }), 15);
  assert.match(todayIstKey(new Date('2026-12-04T20:00:00Z')), /^2026-12-05$/);
  assert.equal(fmtPaise(12500), '₹125.00');
  assert.equal(extractApiError({ response: { data: { error: 'Credit limit exceeded' } } }), 'Credit limit exceeded');
  const k1 = generateIdempotencyKey('cash');
  const k2 = generateIdempotencyKey('cash');
  assert.notEqual(k1, k2);
});

test('Staff portal routes and active pages contain zero legacy /farmers or /invoices API calls and include EN/TE branding', async () => {
  const pagesDir = path.join(rootDir, 'src', 'pages');
  const files = await fs.readdir(pagesDir);
  for (const file of files) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = await fs.readFile(path.join(pagesDir, file), 'utf8');
    assert.equal(
      /api\.(get|post|put|delete)[^(]*\(\s*['"`]\/(farmers|invoices|sales\/invoices)/.test(text),
      false,
      `Found legacy API call in ${file}`
    );
  }

  const labels = await fs.readFile(path.join(rootDir, 'src', 'i18n', 'staffLabels.ts'), 'utf8');
  assert.match(labels, /KAKATIYA AQUA NEEDS/);
  assert.match(labels, /కాకతీయ ఆక్వా నీడ్స్/);
  assert.match(labels, /అప్పు బిల్లింగ్/);
});
