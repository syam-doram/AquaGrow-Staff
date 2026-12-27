/** Package-count presentation only. Stored stock and POST physicalCount remain base units. */
export interface ClosingQuantityUnit {
  unit: string;
  packageLabel?: string;
  baseUnitsPerPackage?: number;
}
export function packageFactor(row: ClosingQuantityUnit): number | undefined {
  const factor = row.baseUnitsPerPackage;
  return row.packageLabel && typeof factor === 'number' && Number.isFinite(factor) && factor > 0 ? factor : undefined;
}
export function closingUnitLabel(row: ClosingQuantityUnit): string {
  return packageFactor(row) ? row.packageLabel! : row.unit + ' (package unknown)';
}
export function countInputFromBase(row: ClosingQuantityUnit, base: number): string {
  return String(base / (packageFactor(row) ?? 1));
}
export function displayClosingQty(row: ClosingQuantityUnit, base: number | undefined): string {
  if (base == null || !Number.isFinite(base)) return '—';
  const quantity = base / (packageFactor(row) ?? 1);
  const rounded = Number(quantity.toFixed(10));
  // A nonzero loose quantity must never be displayed as zero.
  return String(rounded === 0 && quantity !== 0 ? quantity : rounded);
}
export function countToBase(row: ClosingQuantityUnit, value: string | undefined): number | undefined {
  if (value == null || value.trim() === '') return undefined;
  const count = Number(value);
  if (!Number.isFinite(count) || count < 0) return undefined;
  const base = count * (packageFactor(row) ?? 1);
  if (!Number.isFinite(base) || base * 1_000_000 > Number.MAX_SAFE_INTEGER) return undefined;
  return Math.round(base * 1_000_000) / 1_000_000;
}
export function closingVariance(row: ClosingQuantityUnit & { expectedQty: number }, value: string | undefined): number | undefined {
  const actual = countToBase(row, value);
  return actual == null ? undefined : Math.round((actual - row.expectedQty) * 1_000_000) / 1_000_000;
}
