import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPreviousReceivingBatch, editReceivingBatchNumber, type PreviousReceivingBatch } from '../src/utils/previousReceivingBatch.ts';

const previous: PreviousReceivingBatch = {
  batchNumber: '0002-1566', manufactureDate: '2026-01-10', expiryDate: '2027-01-10', status: 'depleted', expired: false,
};
const draft = { batchNumber: '', manufactureDate: '', expiryDate: '', receivedPackages: '5', printedMrpPerPackage: '1748', gstPercent: '18', wholesaleRatePerPackage: '1000', discountPercent: '10' };

test('selecting a previous batch fills printed lot details only; preserves invoice quantities and current prices', () => {
  assert.deepEqual(applyPreviousReceivingBatch(draft, previous), {
    ...draft, batchNumber: '0002-1566', manufactureDate: '2026-01-10', expiryDate: '2027-01-10',
  });
  assert.equal(draft.batchNumber, '');
});
test('switching to manual new batch clears inherited dates but preserves manually corrected dates', () => {
  const selected = applyPreviousReceivingBatch(draft, previous);
  const changed = editReceivingBatchNumber({ ...selected, expiryDate: '2028-01-10' }, 'NEW-123', previous);
  assert.equal(changed.batchNumber, 'NEW-123');
  assert.equal(changed.manufactureDate, '');
  assert.equal(changed.expiryDate, '2028-01-10');
  assert.equal(changed.wholesaleRatePerPackage, '1000');
});
test('selecting historical batch without dates clears stale draft dates; manual entry needs no history', () => {
  const selected = applyPreviousReceivingBatch({ ...draft, expiryDate: '2027-05-15' }, { ...previous, manufactureDate: null, expiryDate: null });
  assert.equal(selected.expiryDate, '');
  assert.equal(editReceivingBatchNumber(draft, 'MANUAL-01', null).batchNumber, 'MANUAL-01');
});
