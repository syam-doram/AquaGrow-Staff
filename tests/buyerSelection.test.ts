import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  filterBuyerOptions,
  filterReceivablesForBuyer,
  hasBuyerSelectionForTargets,
  mergePreservedBuyerOptions,
  normalizeBuyerOptionsResponse,
} from '../src/utils/buyerSelectionHelpers.ts';

test('Phase A Staff buyer helpers normalize API shapes, search across fields, and preserve saved inactive buyer on edit', () => {
  const fromItems = normalizeBuyerOptionsResponse({
    items: [
      { _id: 'b1', buyerCode: 'BUY-2026-0001', buyerName: 'Murali', mobileNumber: '9876543210', location: 'Kakinada', isActive: true },
      { _id: 'b2', buyerCode: 'BUY-2026-0002', buyerName: 'Godavari Exports', companyName: 'GEPL', mobileNumber: '9123456789', location: 'Bhimavaram', isActive: false },
    ],
  });
  assert.equal(fromItems.length, 2);

  // Active filter omits inactive buyer unless preserved as historical edit selection
  const activeOnly = mergePreservedBuyerOptions(fromItems, null, false);
  assert.equal(activeOnly.length, 1);
  assert.equal(activeOnly[0].buyerName, 'Murali');

  const preservedEdit = mergePreservedBuyerOptions(activeOnly, {
    _id: 'b-old',
    buyerCode: 'BUY-2025-0009',
    buyerName: 'Old Inactive Buyer',
    mobileNumber: '9000011111',
    isActive: false,
  });
  assert.equal(preservedEdit.length, 2);
  assert.equal(preservedEdit[0]._id, 'b-old');
  assert.equal(preservedEdit[0].isActive, false);

  assert.equal(filterBuyerOptions(fromItems, 'kakinada').length, 1);
  assert.equal(filterBuyerOptions(fromItems, 'BUY-2026-0001').length, 1);
  assert.equal(filterBuyerOptions(fromItems, '9123456789').length, 1);
});

test('Phase A Staff payment receivables strictly lock to selected buyer and block cross-buyer targets', () => {
  const sampleReceivables = [
    { key: 's1', harvestSettlementId: 'h1', buyerAllocationId: 'BA-1', buyerId: 'b1', buyerName: 'Murali' },
    { key: 's2', harvestSettlementId: 'h2', buyerAllocationId: 'BA-1', buyerId: 'b2', buyerName: 'Sri Sai' },
    { key: 's3', harvestSettlementId: 'h3', buyerAllocationId: 'BA-2', externalBuyerName: 'Ramesh Traders', buyerName: 'Ramesh Traders', buyerMobile: '9888877777' },
  ];

  // Unselected registered buyer must NEVER show all receivables
  assert.equal(hasBuyerSelectionForTargets({ buyerMode: 'registered', buyerId: '' }), false);
  assert.deepEqual(filterReceivablesForBuyer({ receivables: sampleReceivables, buyerMode: 'registered', buyerId: '' }), []);

  // Selecting b1 shows only b1 obligations
  const b1Targets = filterReceivablesForBuyer({ receivables: sampleReceivables, buyerMode: 'registered', buyerId: 'b1' });
  assert.deepEqual(b1Targets.map((r) => r.key), ['s1']);

  // Unselected external buyer returns empty
  assert.equal(hasBuyerSelectionForTargets({ buyerMode: 'external', externalBuyerName: '', externalBuyerMobile: '' }), false);
  assert.deepEqual(filterReceivablesForBuyer({ receivables: sampleReceivables, buyerMode: 'external' }), []);

  // External buyer matches normalized mobile strictly
  const extTargets = filterReceivablesForBuyer({
    receivables: sampleReceivables,
    buyerMode: 'external',
    externalBuyerName: 'Ramesh',
    externalBuyerMobile: '+91 98888-77777',
  });
  assert.deepEqual(extTargets.map((r) => r.key), ['s3']);
});

test('Phase A Staff HarvestDraft and BuyerPayments integrate SearchableBuyerSelect without leaking financial fields', async () => {
  const rootDir = path.resolve(import.meta.dirname, '..');
  const [harvestSrc, paymentsSrc, selectSrc, helpersSrc] = await Promise.all([
    fs.readFile(path.join(rootDir, 'src', 'pages', 'HarvestDraft.tsx'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src', 'pages', 'BuyerPayments.tsx'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src', 'components', 'SearchableBuyerSelect.tsx'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src', 'utils', 'buyerSelectionHelpers.ts'), 'utf8'),
  ]);

  assert.ok(harvestSrc.includes('SearchableBuyerSelect'), 'HarvestDraft must render SearchableBuyerSelect');
  assert.ok(paymentsSrc.includes('SearchableBuyerSelect'), 'BuyerPayments must render SearchableBuyerSelect');
  assert.ok(paymentsSrc.includes('filterReceivablesForBuyer'), 'BuyerPayments must filter targets with strict buyer lock');

  for (const src of [harvestSrc, paymentsSrc, selectSrc, helpersSrc]) {
    assert.equal(
      /defaultCommissionPercent|appliedCommissionPercent|commissionPaise|combinedBuyerObligation|expectedBuyerPaymentToKakatiya|netCommissionPaise|bankDetails|ifscCode/.test(
        src
      ),
      false,
      'Staff buyer selection UI and helpers must never expose confidential buyer commission or bank fields'
    );
  }
});
