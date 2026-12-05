import assert from 'node:assert/strict';
import test from 'node:test';
import {
  StaffProduct,
  computeBaseQtyFromUnit,
  getCompatibleBillingUnits,
  getDefaultPackageUnit,
  getPackageAndUnitRatesPaise,
  previewLineEstimatePaise,
  validateLineItemInput,
} from '../src/utils/billingHelpers.ts';

const looseBag: StaffProduct = {
  _id: 'p1',
  name: 'GrowFeed 10kg',
  code: 'GF-10',
  company: 'Avanti',
  packageType: 'Bag',
  packSize: 10,
  unit: 'kg',
  baseStockUnit: 'kg',
  pricingBasis: 'per_package',
  approvedSellingRate: 1400,
  approvedSellingRatePaise: 140000,
  gstRate: 0,
  gstInclusive: true,
  allowLooseSale: true,
  billingEligible: true,
  stockQuantity: 100,
};

const sealedBottle: StaffProduct = {
  _id: 'p2',
  name: 'VitaDrop 500ml',
  code: 'VD-500',
  company: 'Avanti',
  packageType: 'Bottle',
  packSize: 500,
  unit: 'ml',
  baseStockUnit: 'L',
  pricingBasis: 'per_package',
  approvedSellingRate: 500,
  approvedSellingRatePaise: 50000,
  gstRate: 12,
  gstInclusive: true,
  allowLooseSale: false,
  billingEligible: true,
  stockQuantity: 10,
};

test('Package-based billing defaults to Package Type and allows loose kg/g/L/ml only when enabled', () => {
  assert.equal(getDefaultPackageUnit(looseBag), 'Bag');
  assert.deepEqual(getCompatibleBillingUnits(looseBag), ['Bag', 'kg', 'g']);

  assert.equal(getDefaultPackageUnit(sealedBottle), 'Bottle');
  assert.deepEqual(getCompatibleBillingUnits(sealedBottle), ['Bottle']);

  assert.equal(computeBaseQtyFromUnit(sealedBottle, 2, 'Bottle'), 1);
  assert.equal(computeBaseQtyFromUnit(looseBag, 2, 'Bag'), 20);
  assert.equal(computeBaseQtyFromUnit(looseBag, 500, 'g'), 0.5);
});

test('Package pricing & proportional loose estimates match server paise math without multiplying by packSize', () => {
  const pkgRates = getPackageAndUnitRatesPaise(looseBag);
  assert.equal(pkgRates.packageRatePaise, 140000);
  assert.equal(pkgRates.baseUnitRatePaise, 14000);

  const bagEst = previewLineEstimatePaise({ product: looseBag, quantity: '2', unit: 'Bag' });
  assert.equal(bagEst.baseQty, 20);
  assert.equal(bagEst.totalPaise, 280000);

  const kgEst = previewLineEstimatePaise({ product: looseBag, quantity: '2.5', unit: 'kg' });
  assert.equal(kgEst.baseQty, 2.5);
  assert.equal(kgEst.totalPaise, 35000);

  const bottleEst = previewLineEstimatePaise({ product: sealedBottle, quantity: '3', unit: 'Bottle' });
  assert.equal(bottleEst.baseQty, 1.5);
  assert.equal(bottleEst.totalPaise, 150000);

  assert.ok(validateLineItemInput({ product: sealedBottle, quantity: '1', unit: 'ml' }));
  assert.equal(validateLineItemInput({ product: sealedBottle, quantity: '1', unit: 'Bottle' }), null);
});
