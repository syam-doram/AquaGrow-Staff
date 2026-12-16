import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeRelativeApiPath, resolveApiBaseUrl } from '../src/services/apiConfig.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('Staff resolveApiBaseUrl requires explicit config and prevents staging -> production fallback', () => {
  assert.throws(() => resolveApiBaseUrl({}), /Missing required VITE_API_BASE_URL/i);
  assert.throws(
    () =>
      resolveApiBaseUrl({
        VITE_API_BASE_URL: 'https://aquagrow.onrender.com/api',
        VITE_APP_ENV: 'staging',
      }),
    /production host/i
  );
  assert.equal(
    resolveApiBaseUrl({
      VITE_API_BASE_URL: 'https://aquagrow-core-api-staging.onrender.com/api/',
      VITE_APP_ENV: 'staging',
    }),
    'https://aquagrow-core-api-staging.onrender.com/api'
  );
});

test('Staff normalizeRelativeApiPath prevents duplicate /api/api/ prefixes', () => {
  const base = 'https://aquagrow-core-api-staging.onrender.com/api';
  assert.equal(normalizeRelativeApiPath('/sales/invoices', base), '/sales/invoices');
  assert.equal(normalizeRelativeApiPath('/api/sales/invoices', base), '/sales/invoices');
  assert.equal(normalizeRelativeApiPath('invoices', base), '/invoices');
});

test('Staff source code contains no silent aquagrow.onrender.com URL or /api/ Double-Prefix api calls', async () => {
  const pagesDir = path.join(rootDir, 'src', 'pages');
  const servicesDir = path.join(rootDir, 'src', 'services');
  const files = [
    ...(await fs.readdir(servicesDir)).map((f) => path.join(servicesDir, f)),
    ...(await fs.readdir(pagesDir)).map((f) => path.join(pagesDir, f)),
  ];

  for (const file of files) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = await fs.readFile(file, 'utf8');
    assert.equal(text.includes('https://aquagrow.onrender.com'), false, `Unexpected prod fallback in ${file}`);
    assert.equal(/api\.(get|post|put|delete)\s*\(\s*['"`]\/api\//.test(text), false, `Unexpected /api/ call in ${file}`);
  }
});

test('Staff HarvestDraft keeps pond optional and Buyers page redacts financial fields', async () => {
  const harvestDraft = await fs.readFile(path.join(rootDir, 'src', 'pages', 'HarvestDraft.tsx'), 'utf8');
  assert.equal(/Pond ID is required/i.test(harvestDraft), false, 'Staff HarvestDraft must not require Pond ID');
  assert.ok(harvestDraft.includes('Parcel Harvest'));
  assert.ok(harvestDraft.includes('Final Harvest'));

  const buyersPage = await fs.readFile(path.join(rootDir, 'src', 'pages', 'Buyers.tsx'), 'utf8');
  assert.equal(
    /defaultCommissionPercent|bankDetails|ifscCode|accountNumber/.test(buyersPage),
    false,
    'Staff Buyers page must never reference confidential commission or bank fields'
  );
});

test('Staff Harvest Management supports multi-buyer/vehicle allocations and never accesses commission or bank fields', async () => {
  const harvestPage = await fs.readFile(path.join(rootDir, 'src', 'pages', 'HarvestDraft.tsx'), 'utf8');
  assert.ok(harvestPage.includes('/harvests/operations'), 'Must call canonical /harvests/operations endpoints');
  assert.ok(harvestPage.includes('/start'), 'Must support starting operational harvests');
  assert.ok(harvestPage.includes('/progress'), 'Must support saving intermediate progress');
  assert.ok(harvestPage.includes('/submit'), 'Must support submitting harvests for manager review');
  assert.ok(harvestPage.includes('CORRECTION_REQUIRED'), 'Must surface returned correction status');
  assert.ok(harvestPage.includes('buyerAllocations'), 'Must support multi-buyer allocations');
  assert.ok(harvestPage.includes('vehicleAllocations'), 'Must support multi-vehicle batch allocations');
  assert.ok(harvestPage.includes('weight-reconciliation-banner'), 'Must show live weight reconciliation status');
  assert.equal(
    /defaultCommissionPercent|appliedCommissionPercent|commissionPaise|combinedBuyerObligation|kakatiyaEarnings|bankDetails|ifscCode|accountNumber/.test(harvestPage),
    false,
    'Staff Harvest Management must never access confidential buyer commission, earnings or bank fields'
  );
});

test('Staff BuyerPayments page never exposes confidential commission, earnings, bank details, or Admin verify/reverse controls', async () => {
  const buyerPaymentsPage = await fs.readFile(path.join(rootDir, 'src', 'pages', 'BuyerPayments.tsx'), 'utf8');
  assert.ok(buyerPaymentsPage.includes('/shop/buyer-payments'), 'Must use canonical /shop/buyer-payments API');
  assert.ok(buyerPaymentsPage.includes('PENDING_VERIFICATION'), 'Must submit payments with Pending Verification notice');
  assert.equal(
    /defaultCommissionPercent|appliedCommissionPercent|commissionPaise|combinedBuyerObligation|kakatiyaEarnings|bankDetails|ifscCode|accountNumber|BUYER_COMMISSION/.test(buyerPaymentsPage),
    false,
    'Staff BuyerPayments page must never reference confidential buyer commission or bank fields'
  );
});
