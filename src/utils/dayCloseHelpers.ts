export interface DenominationSpec {
  denominationPaise: number;
  label: string;
}

export const CASH_DENOMINATIONS: DenominationSpec[] = [
  { denominationPaise: 50000, label: '₹500' },
  { denominationPaise: 20000, label: '₹200' },
  { denominationPaise: 10000, label: '₹100' },
  { denominationPaise: 5000, label: '₹50' },
  { denominationPaise: 2000, label: '₹20' },
  { denominationPaise: 1000, label: '₹10' },
  { denominationPaise: 500, label: '₹5' },
  { denominationPaise: 100, label: '₹1 Coins' },
];

export function computeStaffCashDenominationsTotalPaise(
  counts: Record<number, number | string>
): number {
  let total = 0;
  for (const d of CASH_DENOMINATIONS) {
    const cnt = Math.max(0, Math.round(Number(counts[d.denominationPaise] || 0)));
    if (Number.isFinite(cnt) && cnt > 0) {
      total += d.denominationPaise * cnt;
    }
  }
  return total;
}

export function buildDenominationsPayload(counts: Record<number, number | string>) {
  return CASH_DENOMINATIONS.map((d) => ({
    denominationPaise: d.denominationPaise,
    denominationLabel: d.label,
    count: Math.max(0, Math.round(Number(counts[d.denominationPaise] || 0))),
  })).filter((d) => d.count > 0);
}

export function computeStaffDayClosePreview(params: {
  openingCashPaise: number;
  preview: any;
  denominationsPaise: number;
  manualActualCashPaise?: number | null;
}) {
  const openP = Math.max(0, Math.round(Number(params.openingCashPaise || 0)));
  const p = params.preview || {};

  const deltaP =
    p.netExpectedCashDeltaPaise != null
      ? Math.round(Number(p.netExpectedCashDeltaPaise || 0))
      : Math.round(Number(p.cashSalesPaise || 0)) +
        Math.round(Number(p.cashCreditRecoveriesPaise || 0)) +
        Math.round(Number(p.cashTransfersReceivedPaise || 0)) +
        Math.round(Number(p.otherCashReceiptsPaise || 0)) -
        Math.round(Number(p.cashRefundsPaise || 0)) -
        Math.round(Number(p.authorizedCashOutflowsPaise || 0)) -
        Math.round(Number(p.cashTransfersSentPaise || 0));

  const expectedClosingPaise = openP + deltaP;
  const actualCountedPaise =
    params.manualActualCashPaise != null
      ? Math.max(0, Math.round(Number(params.manualActualCashPaise)))
      : params.denominationsPaise > 0
        ? params.denominationsPaise
        : expectedClosingPaise;
  const variancePaise = actualCountedPaise - expectedClosingPaise;

  return {
    expectedClosingPaise,
    actualCountedPaise,
    variancePaise,
    requiresVarianceReason: variancePaise !== 0,
  };
}

export function formatStaffInr(paise?: number | null): string {
  const rupees = Number(paise || 0) / 100;
  return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface StaffCloseSchedule {
  serverNowMs: number;
  opensAtMs: number;
  closesAtMs: number;
  historicalCorrection: boolean;
}

/** Use elapsed monotonic browser time since receipt of the server schedule, not the device wall clock. */
export function getStaffCloseWindowState(schedule: StaffCloseSchedule | null | undefined, elapsedMs: number) {
  if (!schedule || ![schedule.serverNowMs, schedule.opensAtMs, schedule.closesAtMs, elapsedMs].every(Number.isFinite)
    || schedule.closesAtMs <= schedule.opensAtMs) return 'unavailable';
  if (schedule.historicalCorrection === true) return 'open';
  const now = schedule.serverNowMs + Math.max(0, elapsedMs);
  return now < schedule.opensAtMs ? 'waiting' : now >= schedule.closesAtMs ? 'expired' : 'open';
}

/** Blank or invalid amounts are not physical counts. An explicit zero is valid. */
export function parseStaffPhysicalCashPaise(input: string): number | null {
  const value = input.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const result = Math.round(Number(value) * 100);
  return Number.isSafeInteger(result) && result >= 0 ? result : null;
}
