import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poLineProgress, poProgress, receivingQueueState, suggestedReceivedQuantity } from '../src/utils/poReceivingWorkspace.ts';

test('pending includes submitted review; new delivery is only unaccounted quantity', () => {
  const item = { productId: 'p1', orderedPackages: 10, receivedPackages: 2, pendingPackages: 8, inReviewPackages: 3 };
  assert.deepEqual(poLineProgress(item, [{ productId: 'p1', receivedPackages: 2 }]), {
    ordered: 10, posted: 2, inReview: 3, draft: 2, awaitingGrn: 8, toReceive: 3, excess: 0,
  });
  assert.equal(suggestedReceivedQuantity(item, []), '5');
});
test('full receipt awaiting review is never auto-filled again', () => {
  const item = { productId: 'p1', orderedPackages: 5, receivedPackages: 0, pendingPackages: 5, inReviewPackages: 5 };
  assert.equal(receivingQueueState([item], 'ORDERED'), 'review');
  assert.equal(suggestedReceivedQuantity(item, []), '');
});
test('draft batches are isolated by product and editing exclusions', () => {
  const item = { productId: 'p1', orderedPackages: 5 };
  const lines = [{ productId: 'p1', receivedPackages: 2, tempId: 'a' }, { productId: 'p1', receivedPackages: 1, tempId: 'b' }, { productId: 'p2', receivedPackages: 9 }];
  assert.equal(poLineProgress(item, lines).toReceive, 2);
  assert.equal(poLineProgress(item, lines, 'a').toReceive, 4);
  assert.equal(poProgress([item, { productId: 'p2', orderedPackages: 8 }], lines).excess, 1);
});
test('extra quantity is not offset by a different short product, and history is distinct', () => {
  const totals = poProgress([{ productId: 'a', orderedPackages: 5, receivedPackages: 6 }, { productId: 'b', orderedPackages: 5, receivedPackages: 0 }]);
  assert.equal(totals.toReceive, 5);
  assert.equal(totals.excess, 1);
  assert.equal(receivingQueueState([], 'CANCELLED'), 'history');
  assert.equal(receivingQueueState([], 'closed'), 'history');
});
test('legacy quantity names and fractional packs are supported', () => {
  assert.equal(poLineProgress({ orderedQty: 4.25, receivedQty: 1.5, inReviewPackages: .25 }).toReceive, 2.5);
});

test('screenshot case: four five-package products in review are not another twenty to receive', () => {
  const items = ['s1','s2','2sp','3sp'].map(productId => ({ productId, orderedPackages: 5, receivedPackages: 0, pendingPackages: 5, inReviewPackages: 5 }));
  assert.deepEqual(poProgress(items), { ordered: 20, posted: 0, inReview: 20, draft: 0, awaitingGrn: 20, toReceive: 0, excess: 0 });
  assert.equal(receivingQueueState(items, 'ORDERED'), 'review');
});
