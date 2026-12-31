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

test('Staff closing uses server schedule, opens automatically at 6:30 PM and expires at midnight', async () => {
  const { getStaffCloseWindowState } = await import('../src/utils/dayCloseHelpers.ts');
  const schedule = {
    serverNowMs: Date.parse('2026-12-31T12:59:59.000Z'),
    opensAtMs: Date.parse('2026-12-31T13:00:00Z'),
    closesAtMs: Date.parse('2026-12-31T18:30:00Z'),
    historicalCorrection: false,
  };
  assert.equal(getStaffCloseWindowState(undefined, 0), 'unavailable');
  assert.equal(getStaffCloseWindowState(schedule, 999), 'waiting');
  assert.equal(getStaffCloseWindowState(schedule, 1000), 'open');
  assert.equal(getStaffCloseWindowState(schedule, schedule.closesAtMs - schedule.serverNowMs), 'expired');
  assert.equal(getStaffCloseWindowState({ ...schedule, historicalCorrection: true }, 0), 'open');
});

test('Actual cash must be explicitly entered, including an empty drawer, and is parsed as integer paise', async () => {
  const { parseStaffPhysicalCashPaise } = await import('../src/utils/dayCloseHelpers.ts');
  assert.equal(parseStaffPhysicalCashPaise(''), null);
  assert.equal(parseStaffPhysicalCashPaise('0'), 0);
  assert.equal(parseStaffPhysicalCashPaise('123.45'), 12345);
  assert.equal(parseStaffPhysicalCashPaise('-5'), null);
  assert.equal(parseStaffPhysicalCashPaise('3.001'), null);
  assert.equal(parseStaffPhysicalCashPaise('NaN'), null);
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/DayClose.tsx'), 'utf8');
  assert.ok(src.includes("closeWindow !== 'open' || actualCashPaise === null"));
  assert.ok(src.includes('actualCashBalancePaise: actualCashPaise'));
  assert.equal(src.includes('Opening Cash Float (₹)'), false);
  assert.equal(src.includes('Note &amp; Coin Denominations'), false);
});
