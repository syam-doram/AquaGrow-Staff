import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  computeLineDifferenceWarnings,
  isFinancialStaffRole,
} from '../src/utils/stockInwardHelpers.ts';

test('Staff portal role gating restricts wholesale purchase rates and discounts to financial/owner roles', () => {
  assert.equal(isFinancialStaffRole('stock_staff'), false);
  assert.equal(isFinancialStaffRole('billing_staff'), false);
  assert.equal(isFinancialStaffRole('shop_manager'), false);
  assert.equal(isFinancialStaffRole('operations_admin'), false);
  assert.equal(isFinancialStaffRole('inventory_admin'), false);
  assert.equal(isFinancialStaffRole('sales_admin'), false);
  assert.equal(isFinancialStaffRole('owner'), true);
  assert.equal(isFinancialStaffRole('super_admin'), true);
  assert.equal(isFinancialStaffRole('finance_admin'), true);
});

test('Non-financial line difference hints hide PO wholesale rate comparisons while surfacing Admin commercial flags', () => {
  const warnings = computeLineDifferenceWarnings({
    line: {
      receivedPackages: 10,
      freeQtyPackages: 0,
      damagedQtyPackages: 1,
      rejectedQtyPackages: 0,
      printedMrpPerPackage: 1600,
      wholesaleRatePerPackage: 500,
      hsnCode: '23099090',
      gstPercent: 5,
      taxBasis: 'inclusive',
      staffFlaggedRateMismatch: true,
    },
    product: {
      _id: 'p1',
      name: 'BioPro Advance',
      code: 'CPF-01',
      company: 'CPF India',
      category: 'Probiotic',
      packageType: 'Bag',
      packSize: 5,
      unit: 'kg',
      baseStockUnit: 'kg',
      mrp: 1500,
      hsnCode: '23099090',
      gstRate: 18,
      rateTaxBasis: 'exclusive',
    },
    poItem: {
      orderedPackages: 10,
      receivedPackages: 0,
      pendingPackages: 10,
      ratePerPackage: 950,
      gstPercent: 18,
      taxBasis: 'exclusive',
    },
    isFinancial: false,
  });

  assert.equal(warnings.some((w) => w.includes('RATE MISMATCH')), false);
  assert.equal(warnings.some((w) => w.includes('GST % MISMATCH')), false);
  assert.equal(warnings.some((w) => w.includes('TAX BASIS MISMATCH')), false);
  assert.ok(warnings.some((w) => w.includes('MRP DIFFERS')));
  assert.ok(warnings.some((w) => w.includes('DAMAGED/REJECTED')));
  assert.ok(warnings.some((w) => w.includes('COMMERCIAL FLAG')));
});

test('StockInward page gates Wholesale Rate, Invoice Disc, and Printable Checklist rate column behind isFinancialUser', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/StockInward.tsx'), 'utf8');
  assert.ok(src.includes('isFinancialUser = isFinancialStaffRole'));
  assert.ok(src.includes('isFinancialUser ? ('));
  assert.ok(src.includes('staffFlaggedRateMismatch'));
  assert.ok(src.includes('staffFlaggedCommercialIssue'));
  assert.ok(src.includes("{isFinancialUser && <th className=\"border border-slate-400 px-2 py-1.5\">Wholesale Rate</th>}"));
});
