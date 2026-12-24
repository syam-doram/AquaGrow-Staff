/** Quantities are package counts, not base units or monetary values. */
export type PoQuantityItem = {
  productId?: string;
  orderedPackages?: number;
  orderedQty?: number;
  receivedPackages?: number;
  receivedQty?: number;
  pendingPackages?: number;
  inReviewPackages?: number;
};
export type DraftQuantityLine = { productId: string; receivedPackages: number; tempId?: string };
const qty = (value: unknown) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0);
const round = (n: number) => Math.round(n * 10000) / 10000;

export function poLineProgress(item: PoQuantityItem, lines: DraftQuantityLine[] = [], excludeTempId?: string | null) {
  const ordered = qty(item.orderedPackages ?? item.orderedQty);
  const posted = qty(item.receivedPackages ?? item.receivedQty);
  const inReview = qty(item.inReviewPackages);
  const draft = lines.filter(l => String(l.productId) === String(item.productId) && (!excludeTempId || l.tempId !== excludeTempId))
    .reduce((sum, l) => sum + qty(l.receivedPackages), 0);
  // API pending includes unposted receipts. Do not count them again as new delivery.
  const awaitingGrn = qty(item.pendingPackages ?? ordered - posted);
  return { ordered, posted, inReview, draft: round(draft), awaitingGrn,
    toReceive: round(Math.max(0, awaitingGrn - inReview - draft)),
    excess: round(Math.max(0, posted + inReview + draft - ordered)) };
}

export function poProgress(items: PoQuantityItem[] = [], lines: DraftQuantityLine[] = []) {
  const total = { ordered: 0, posted: 0, inReview: 0, draft: 0, awaitingGrn: 0, toReceive: 0, excess: 0 };
  for (const item of items) {
    const progress = poLineProgress(item, lines);
    for (const key of Object.keys(total) as (keyof typeof total)[]) total[key] = round(total[key] + progress[key]);
  }
  return total;
}

export function receivingQueueState(items: PoQuantityItem[], status: string) {
  if (['RECEIVED', 'CLOSED', 'CANCELLED'].includes(String(status).toUpperCase())) return 'history';
  const totals = poProgress(items);
  if (totals.toReceive > 0) return 'receiving';
  if (totals.inReview > 0) return 'review';
  return 'no_balance';
}

/** A batch may be entered for genuine discrepancies, but never prefill an already-submitted quantity. */
export function suggestedReceivedQuantity(item: PoQuantityItem, lines: DraftQuantityLine[]) {
  const remaining = poLineProgress(item, lines).toReceive;
  return remaining > 0 ? String(remaining) : '';
}
