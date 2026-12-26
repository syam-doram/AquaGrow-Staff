import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type StaffProduct,
  computeBaseQtyFromUnit,
  computeReceiptDisplaySummary,
  computeStaffCartSummary,
  formatAvailableStockDisplay,
  formatExpiredStockDisplay,
  formatPackDescriptor,
  getCompatibleBillingUnits,
  getDefaultPackageUnit,
  getLineSellingTaxBasis,
  getPackageAndUnitRatesPaise,
  getProductBillingStatus,
  getWhatsAppDeliveryUiMeta,
  isValidStockUnit,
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

test('Cash vs Credit approved MRP-discount selling rates are applied distinctly and never add GST twice', () => {
  const dualProd: StaffProduct = {
    _id: 'p-dual',
    name: 'ProFeed 25kg',
    code: 'PF-25',
    company: 'Avanti',
    packageType: 'Bag',
    packSize: 25,
    unit: 'kg',
    baseStockUnit: 'kg',
    pricingBasis: 'per_package',
    mrp: 1500,
    mrpPerPackagePaise: 150000,
    cashSellingRate: 1350,
    cashSellingRatePaise: 135000,
    cashSellingRatePerPackagePaise: 135000,
    cashSellingRatePerBaseUnitPaise: 5400,
    creditSellingRate: 1425,
    creditSellingRatePaise: 142500,
    creditSellingRatePerPackagePaise: 142500,
    creditSellingRatePerBaseUnitPaise: 5700,
    gstRate: 5,
    gstInclusive: true,
    allowLooseSale: true,
    billingEligible: true,
    stockQuantity: 100,
  };

  assert.equal(getPackageAndUnitRatesPaise(dualProd, 'cash').packageRatePaise, 135000);
  assert.equal(getPackageAndUnitRatesPaise(dualProd, 'credit').packageRatePaise, 142500);

  const cashEst = previewLineEstimatePaise({ product: dualProd, quantity: '1', unit: 'Bag' }, 'cash');
  assert.equal(cashEst.totalPaise, 135000);
  assert.equal(cashEst.taxablePaise + cashEst.gstPaise, 135000);

  const creditEst = previewLineEstimatePaise({ product: dualProd, quantity: '1', unit: 'Bag' }, 'credit');
  assert.equal(creditEst.totalPaise, 142500);
  assert.equal(creditEst.taxablePaise + creditEst.gstPaise, 142500);

  const looseCreditEst = previewLineEstimatePaise({ product: dualProd, quantity: '5', unit: 'kg' }, 'credit');
  assert.equal(looseCreditEst.totalPaise, 28500);
});

test('Invalid baseStockUnit values ("5", "1", "2") are flagged without silent migration and never render "0 Packet (0 5)"', () => {
  for (const invalidUnit of ['5', '1', '2', '', '   ']) {
    assert.equal(isValidStockUnit(invalidUnit), false);
  }
  for (const validUnit of ['kg', 'g', 'L', 'ml', 'Bag', 'Bottle', 'Packet', 'Box', 'Can', 'pcs']) {
    assert.equal(isValidStockUnit(validUnit), true);
  }

  const brokenPacket: StaffProduct = {
    _id: 'p-broken',
    name: 'Mineral Mix',
    code: 'MM-5',
    company: 'Test',
    packageType: 'Packet',
    packSize: 1,
    baseStockUnit: '5',
    cashSellingRatePerPackagePaise: 50000,
    creditSellingRatePerPackagePaise: 52000,
    sellableStockQuantity: 0,
    allowLooseSale: false,
    billingEligible: true,
  };

  const stockDisplay = formatAvailableStockDisplay(brokenPacket);
  assert.equal(stockDisplay.displayText, '0 Packets');
  assert.equal(stockDisplay.displayText.includes('0 5'), false);
  assert.equal(stockDisplay.hasInvalidUnit, true);
  assert.equal(formatPackDescriptor(brokenPacket), 'Packet (Unit config invalid)');
  assert.deepEqual(getCompatibleBillingUnits(brokenPacket), ['Packet']);

  const status = getProductBillingStatus(brokenPacket, 'cash');
  assert.equal(status.enabled, false);
  assert.ok(status.reasons.includes('Invalid Product Configuration'));
  assert.ok(status.reasons.includes('Out of Stock'));
  assert.match(validateLineItemInput({ product: brokenPacket, quantity: '1', unit: 'Packet' }, 'cash') || '', /Invalid Product Configuration/i);
});

test('Stock displays clearly as Bags, Bottles, Packets, Boxes, or Cans and shows loose KG/L only when applicable', () => {
  const sealedBags: StaffProduct = {
    _id: 'p-bags',
    name: 'Feed 25kg',
    code: 'FD-25',
    company: 'Avanti',
    packageType: 'Bag',
    packSize: 25,
    unit: 'kg',
    baseStockUnit: 'kg',
    allowLooseSale: false,
    sellableStockQuantity: 50,
    cashSellingRatePerPackagePaise: 180000,
  };
  assert.equal(formatAvailableStockDisplay(sealedBags).displayText, '2 Bags');

  const looseBags: StaffProduct = { ...sealedBags, allowLooseSale: true };
  assert.equal(formatAvailableStockDisplay(looseBags).displayText, '2 Bags (50 kg)');

  const oneBox: StaffProduct = {
    _id: 'p-box',
    name: 'Kit Box',
    code: 'KB-1',
    company: 'Avanti',
    packageType: 'Box',
    packSize: 10,
    unit: 'pcs',
    baseStockUnit: 'pcs',
    allowLooseSale: false,
    sellableStockQuantity: 10,
    cashSellingRatePerPackagePaise: 90000,
  };
  assert.equal(formatAvailableStockDisplay(oneBox).displayText, '1 Box');

  const fiveCans: StaffProduct = {
    _id: 'p-can',
    name: 'Liquid Can',
    code: 'LC-5',
    company: 'Avanti',
    packageType: 'Can',
    packSize: 5,
    unit: 'L',
    baseStockUnit: 'L',
    allowLooseSale: false,
    sellableStockQuantity: 25,
    cashSellingRatePerPackagePaise: 120000,
  };
  assert.equal(formatAvailableStockDisplay(fiveCans).displayText, '5 Cans');
});

test('Staff Cash and Credit billing enable valid products independently and show exact disabled reasons', () => {
  const cashOnly: StaffProduct = {
    _id: 'p-cash-only',
    name: 'Cash Special',
    code: 'CS-1',
    company: 'Avanti',
    packageType: 'Bottle',
    packSize: 1,
    unit: 'L',
    baseStockUnit: 'L',
    cashSellingRatePerPackagePaise: 85000,
    creditSellingRatePerPackagePaise: null,
    approvedSellingRatePaise: 85000,
    sellableStockQuantity: 4,
    billingEligible: true,
  };
  const cashStatus = getProductBillingStatus(cashOnly, 'cash');
  assert.equal(cashStatus.enabled, true);
  assert.deepEqual(cashStatus.reasons, []);

  const creditStatus = getProductBillingStatus(cashOnly, 'credit');
  assert.equal(creditStatus.enabled, false);
  assert.equal(creditStatus.packageRatePaise, 0);
  assert.deepEqual(creditStatus.reasons, ['Credit Rate Not Approved']);

  const creditOnly: StaffProduct = {
    ...cashOnly,
    _id: 'p-credit-only',
    cashSellingRatePerPackagePaise: 0,
    creditSellingRatePerPackagePaise: 92000,
  };
  assert.equal(getProductBillingStatus(creditOnly, 'credit').enabled, true);
  assert.deepEqual(getProductBillingStatus(creditOnly, 'cash').reasons, ['Cash Rate Not Approved']);

  const expiredOnly: StaffProduct = {
    ...cashOnly,
    _id: 'p-expired',
    creditSellingRatePerPackagePaise: 90000,
    sellableStockQuantity: 0,
    expiredStockQuantity: 3,
  };
  const expiredStatus = getProductBillingStatus(expiredOnly, 'cash');
  assert.equal(expiredStatus.enabled, false);
  assert.deepEqual(expiredStatus.reasons, ['Expired Stock']);
  assert.equal(formatExpiredStockDisplay(expiredOnly), '3 Bottles');
});

test('Virkon 500g with legacy invalid baseStockUnit="2" shows 2 Bottles (not 1,000) and gives actionable config reason', () => {
  const virkonBroken: StaffProduct = {
    _id: 'virkon-legacy',
    name: 'Virkon',
    code: 'CPF-010',
    company: 'CPF',
    packageType: 'Bottle',
    packSize: 500,
    unit: 'g',
    baseStockUnit: '2',
    cashSellingRatePerPackagePaise: 110000,
    creditSellingRatePerPackagePaise: 120000,
    sellableStockQuantity: 1000,
    allowLooseSale: false,
  };
  const disp = formatAvailableStockDisplay(virkonBroken);
  assert.equal(disp.displayText, '2 Bottles');
  assert.equal(disp.hasInvalidUnit, true);
  const st = getProductBillingStatus(virkonBroken, 'cash');
  assert.equal(st.enabled, false);
  assert.ok(st.reasons.includes('Invalid Product Configuration'));
  assert.match(st.configInvalidReason || '', /Base Stock Unit "2" is invalid/i);
});

test('Exclusive vs Inclusive GST billingHelpers never conflate sellingTaxBasis or add duplicate GST', () => {
  const exclProd: StaffProduct = {
    _id: 'p-excl',
    name: 'Excl Chemical 1kg',
    code: 'EXC-1',
    company: 'CP',
    packageType: 'Packet',
    packSize: 1,
    unit: 'kg',
    baseStockUnit: 'kg',
    pricingBasis: 'per_package',
    mrp: 1500,
    mrpPerPackagePaise: 150000,
    cashSellingRate: 1000,
    cashSellingRatePaise: 100000,
    cashSellingRatePerPackagePaise: 100000,
    creditSellingRate: 1100,
    creditSellingRatePaise: 110000,
    creditSellingRatePerPackagePaise: 110000,
    gstRate: 18,
    gstInclusive: false,
    sellingTaxBasis: 'exclusive',
    allowLooseSale: false,
    billingEligible: true,
    sellableStockQuantity: 10,
  };
  assert.equal(getLineSellingTaxBasis(exclProd, 'cash'), 'exclusive');
  const exclLine = previewLineEstimatePaise({ product: exclProd, quantity: '1', unit: 'Packet' }, 'cash');
  assert.equal(exclLine.taxablePaise, 100000);
  assert.equal(exclLine.gstPaise, 18000);
  assert.equal(exclLine.totalPaise, 118000);

  const inclProd: StaffProduct = {
    _id: 'p-incl',
    name: 'Incl Feed 10kg',
    code: 'INC-1',
    company: 'CP',
    packageType: 'Bag',
    packSize: 10,
    unit: 'kg',
    baseStockUnit: 'kg',
    pricingBasis: 'per_package',
    mrp: 2000,
    mrpPerPackagePaise: 200000,
    cashSellingRate: 1400,
    cashSellingRatePaise: 140000,
    cashSellingRatePerPackagePaise: 140000,
    creditSellingRate: 1600,
    creditSellingRatePaise: 160000,
    creditSellingRatePerPackagePaise: 160000,
    gstRate: 18,
    gstInclusive: true,
    sellingTaxBasis: 'inclusive',
    allowLooseSale: false,
    billingEligible: true,
    sellableStockQuantity: 10,
  };
  const inclLine = previewLineEstimatePaise({ product: inclProd, quantity: '1', unit: 'Bag' }, 'cash');
  // ₹1,400 GST-inclusive NEVER adds 18% GST again
  assert.equal(inclLine.totalPaise, 140000);
  assert.equal(inclLine.taxablePaise, 118644);
  assert.equal(inclLine.gstPaise, 21356);

  // Multi-slab + product % + overall ₹ pro-rata discount reconciliation
  const summary = computeStaffCartSummary({
    billingMode: 'cash',
    items: [
      { product: inclProd, quantity: '1', unit: 'Bag', discountMode: 'percent', discountValue: '10' }, // 1400 -> 1260
      { product: exclProd, quantity: '1', unit: 'Packet', discountMode: 'amount', discountValue: '180' }, // 1180 -> 1000
    ],
    overallDiscountMode: 'amount',
    overallDiscountValue: '113', // 2260 total -> 2147
  });
  assert.equal(summary.originalSubtotalPaise, 258000);
  assert.equal(summary.productDiscountTotalPaise, 32000);
  assert.equal(summary.overallDiscountPaise, 11300);
  assert.equal(summary.discountTotalPaise, 43300);
  assert.equal(summary.totalPaise, 214700);
  assert.equal(summary.taxablePaise + summary.gstPaise, summary.totalPaise);

  // Validation blocks negative, >100%, and fixed discount exceeding line amount
  assert.ok(validateLineItemInput({ product: inclProd, quantity: '1', unit: 'Bag', discountMode: 'percent', discountValue: '-5' }));
  assert.ok(validateLineItemInput({ product: inclProd, quantity: '1', unit: 'Bag', discountMode: 'percent', discountValue: '105' }));
  assert.ok(validateLineItemInput({ product: inclProd, quantity: '1', unit: 'Bag', discountMode: 'amount', discountValue: '1500' }));
});

test('Overall bill discount does not show discounts on individual product rows in PDF/Receipt', () => {
  const overallOnlyInvoice = {
    originalSubtotalPaise: 893835,
    productDiscountTotalPaise: 0,
    overallDiscountPaise: 25000,
    discountTotalPaise: 25000,
    subtotalPaise: 778510,
    gstTotalPaise: 90325,
    totalAmountPaise: 868835,
    items: [
      { productName: 'ALPHA PRO ADVANCE', quantity: 1, gstPercent: 0, discountAmountPaise: 6083, gstAmountPaise: 0, totalPaise: 211382 },
      { productName: 'PRO SOFT', quantity: 2, gstPercent: 18, discountAmountPaise: 4810, gstAmountPaise: 25502, totalPaise: 167180 },
      { productName: 'K -MAX', quantity: 2, gstPercent: 18, discountAmountPaise: 7334, gstAmountPaise: 38878, totalPaise: 254866 },
      { productName: 'SUPER BIOTIC', quantity: 1, gstPercent: 0, discountAmountPaise: 1879, gstAmountPaise: 0, totalPaise: 65321 },
      { productName: 'Soda Mix', quantity: 2, gstPercent: 18, discountAmountPaise: 4894, gstAmountPaise: 25945, totalPaise: 170086 },
    ],
  };

  const overallSummary = computeReceiptDisplaySummary(overallOnlyInvoice);
  assert.equal(overallSummary.hasAnyProductDiscount, false);
  assert.equal(overallSummary.itemsSubtotalPaise, 893835);
  assert.equal(overallSummary.billDiscountPaise, 25000);
  assert.equal(overallSummary.itemsSubtotalPaise - overallSummary.billDiscountPaise, 868835);
  assert.deepEqual(
    overallSummary.lines.map((l) => l.productDiscPaise),
    [0, 0, 0, 0, 0]
  );
  assert.deepEqual(
    overallSummary.lines.map((l) => l.displayTotalPaise),
    [217465, 171990, 262200, 67200, 174980]
  );
  assert.equal(overallSummary.lines[1].displayGstPaise, 26236);

  // Mixed: product discount only on Item 1, Item 2 has no product discount + overall bill discount
  const mixedInvoice = {
    productDiscountTotalPaise: 10000,
    overallDiscountPaise: 5000,
    discountTotalPaise: 15000,
    totalAmountPaise: 185000,
    items: [
      {
        productName: 'Item A',
        quantity: 1,
        gstPercent: 18,
        discountMode: 'amount',
        discountAmount: 100,
        originalTotalPaise: 100000,
        discountAmountPaise: 12368, // 10000 product + 2368 bill alloc
        totalPaise: 87632,
      },
      {
        productName: 'Item B',
        quantity: 1,
        gstPercent: 18,
        discountMode: 'none',
        originalTotalPaise: 100000,
        discountAmountPaise: 2632, // 0 product + 2632 bill alloc
        totalPaise: 97368,
      },
    ],
  };
  const mixedSummary = computeReceiptDisplaySummary(mixedInvoice);
  assert.equal(mixedSummary.hasAnyProductDiscount, true);
  assert.equal(mixedSummary.lines[0].productDiscPaise, 10000);
  assert.equal(mixedSummary.lines[0].displayTotalPaise, 90000);
  assert.equal(mixedSummary.lines[1].productDiscPaise, 0);
  assert.equal(mixedSummary.lines[1].displayTotalPaise, 100000);
  assert.equal(mixedSummary.itemsSubtotalPaise, 190000);
  assert.equal(mixedSummary.billDiscountPaise, 5000);
  assert.equal(mixedSummary.itemsSubtotalPaise - mixedSummary.billDiscountPaise, 185000);
});

test('Staff WhatsApp delivery UI meta protects against duplicate sends and ambiguous timeout retries', () => {
  const autoOff = getWhatsAppDeliveryUiMeta({ status: 'disabled_by_admin' });
  assert.equal(autoOff.canSend, true);
  assert.equal(autoOff.canRetry, false);
  assert.equal(autoOff.isAmbiguousLocked, false);

  const delivered = getWhatsAppDeliveryUiMeta({ status: 'delivered', logId: 'log-1', canRetrySafely: false });
  assert.equal(delivered.label, 'Delivered');
  assert.equal(delivered.canSend, false);
  assert.equal(delivered.canRetry, false);
  assert.equal(delivered.isTerminalDelivered, true);
  assert.equal(delivered.isAmbiguousLocked, false);

  const read = getWhatsAppDeliveryUiMeta({ status: 'read', logId: 'log-2' });
  assert.equal(read.label, 'Read by Customer');
  assert.equal(read.canSend, false);
  assert.equal(read.canRetry, false);

  const deterministicFail = getWhatsAppDeliveryUiMeta({
    status: 'failed',
    logId: 'log-3',
    ambiguousFailure: false,
    canRetrySafely: true,
  });
  assert.equal(deterministicFail.canRetry, true);
  assert.equal(deterministicFail.canSend, true);

  const ambiguous = getWhatsAppDeliveryUiMeta({
    status: 'ambiguous_review_required',
    logId: 'log-4',
    ambiguousFailure: true,
    canRetrySafely: false,
  });
  assert.equal(ambiguous.isAmbiguousLocked, true);
  assert.equal(ambiguous.canSend, false);
  assert.equal(ambiguous.canRetry, false);
});

test('Staff sent/read and in-flight locks never display a false uncertain-send warning', () => {
  for (const status of ['sent', 'delivered', 'read', 'queued', 'dispatching']) {
    const meta = getWhatsAppDeliveryUiMeta({ status, logId: 'log', canRetrySafely: false, ambiguousFailure: false });
    assert.equal(meta.isAmbiguousLocked, false, status);
    assert.equal(meta.canSend, false, status);
    assert.equal(meta.canRetry, false, status);
  }
  const accepted = getWhatsAppDeliveryUiMeta({ status: 'sent', logId: 'log', canRetrySafely: false, ambiguousFailure: true });
  assert.equal(accepted.label, 'Sent to Meta');
  assert.equal(accepted.isAmbiguousLocked, false);
  assert.equal(accepted.canSend, false);

  const lockedFailure = getWhatsAppDeliveryUiMeta({ status: 'failed', logId: 'log', canRetrySafely: false, ambiguousFailure: false });
  assert.equal(lockedFailure.isAmbiguousLocked, false);
  assert.equal(lockedFailure.canSend, false);
  assert.equal(lockedFailure.canRetry, false);

  const genuineUnknown = getWhatsAppDeliveryUiMeta({ status: 'failed', logId: 'log', canRetrySafely: false, ambiguousFailure: true });
  assert.equal(genuineUnknown.isAmbiguousLocked, true);
  assert.equal(genuineUnknown.canSend, false);
  assert.equal(genuineUnknown.canRetry, false);
});
