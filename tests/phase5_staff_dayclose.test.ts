import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  buildDenominationsPayload,
  computeStaffCashDenominationsTotalPaise,
  computeStaffDayClosePreview,
} from '../src/utils/dayCloseHelpers.ts';

test('Staff Cash Counter denominations & variance calculation handle shortages/excess strictly in paise', () => {
  const denomTotal = computeStaffCashDenominationsTotalPaise({
    50000: '8', // 4,000
    10000: 5,   // 500
    5000: '2',  // 100
  });
  assert.equal(denomTotal, 460000);

  const payload = buildDenominationsPayload({ 50000: 8, 10000: 0 });
  assert.equal(payload.length, 1);
  assert.equal(payload[0].denominationLabel, '₹500');

  const calc = computeStaffDayClosePreview({
    openingCashPaise: 300000,
    preview: {
      cashSalesPaise: 200000,
      cashCreditRecoveriesPaise: 50000,
      cashRefundsPaise: 20000,
      authorizedCashOutflowsPaise: 40000,
      cashTransfersSentPaise: 20000,
    },
    denominationsPaise: denomTotal,
  });
  // Expected: 3,000 + 2,000 + 500 - 200 - 400 - 200 = Rs 4,700 (470,000p)
  // Actual denominations = Rs 4,600 (460,000p) => shortage -10,000p -> variance reason mandatory
  assert.equal(calc.expectedClosingPaise, 470000);
  assert.equal(calc.actualCountedPaise, 460000);
  assert.equal(calc.variancePaise, -10000);
  assert.equal(calc.requiresVarianceReason, true);
});

test('Staff DayClose page displays redacted Cash Counter summary and hides confidential Admin financials', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/DayClose.tsx'), 'utf8');
  assert.ok(src.includes('/dayclose/preview'));
  assert.ok(src.includes('Mandatory Cash Variance Reason'));
  assert.ok(src.includes('enforceVarianceReason: true'));
  assert.equal(/supplierOutstanding|bankBalance|profitMargin|wholesaleRate/i.test(src), false);
});
