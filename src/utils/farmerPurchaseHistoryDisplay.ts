import { formatMrpRateDiscountPercent, isPackageUnitClient } from './billingHelpers';

const categories = [
  'Feed', 'Medicine', 'Minerals', 'Probiotic', 'Disinfectant', 'Chemical',
  'Equipment', 'IoT', 'Packaging', 'Other',
];
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];

/** The API's category is a reporting bucket; rawCategory preserves the product category. */
export function purchaseHistoryCategory(item: any): string {
  const raw = String(item?.rawCategory || item?.category || '').trim();
  if (!raw) return 'Uncategorized';
  const key = raw.toLowerCase();
  if (key === 'mineral') return 'Minerals';
  return categories.find(category => category.toLowerCase() === key) ?? raw;
}

/** Use the same customer-facing MRP discount as the invoice receipt, never supplier discounts. */
export function purchaseHistoryDiscountPercent(item: any): string {
  if (item?.mrpRateDiscountPercent != null) {
    return formatMrpRateDiscountPercent(item.mrpRateDiscountPercent);
  }
  // Legacy sealed-package invoice: derive only from its own historical MRP and
  // original tax-inclusive line amount (before additional product/bill discounts).
  const mrp = Number(item?.mrpPerPackagePaise);
  const qty = Number(item?.quantity);
  const original = item?.originalTotalPaise ?? item?.grossAmountPaise;
  if (!isPackageUnitClient(item?.unit, item?.packageType)
      || !Number.isFinite(mrp) || mrp <= 0
      || !Number.isFinite(qty) || qty <= 0 || original == null
      || !Number.isFinite(Number(original)) || Number(original) < 0) return '—';
  const discount = Math.max(0, Math.round(((mrp - Number(original) / qty) / mrp) * 10000) / 100);
  return formatMrpRateDiscountPercent(discount);
}

/** Re-group the server's matched line totals without changing invoice or period totals. */
export function purchaseHistoryCategoryTotals(history: any): Array<[string, number]> {
  const totals = new Map<string, number>([['Feed', 0], ['Medicine', 0], ['Minerals', 0]]);
  const rows = Array.isArray(history?.productRows)
    ? history.productRows
    : list(history?.dateGroups).flatMap(group => list(group.invoices).flatMap(invoice => list(invoice.items)));
  for (const item of rows) {
    const category = purchaseHistoryCategory(item);
    const amount = Number(item?.lineTotalPaise ?? item?.totalPaise);
    if (!Number.isFinite(amount)) continue;
    totals.set(category, (totals.get(category) ?? 0) + amount);
  }
  return [...totals];
}
