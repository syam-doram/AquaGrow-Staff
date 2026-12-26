export interface StaffProduct {
  _id: string;
  name: string;
  code: string;
  company: string;
  brand?: string;
  category?: string;
  hsnCode?: string;
  packageType?: string;
  pricingBasis?: 'per_package' | 'per_base_unit';
  sellingRatePerPackagePaise?: number;
  sellingRatePerBaseUnitPaise?: number;
  cashSellingRate?: number | null;
  cashSellingRatePaise?: number | null;
  cashSellingRatePerPackagePaise?: number | null;
  cashSellingRatePerBaseUnitPaise?: number | null;
  cashRateApproved?: boolean;
  cashBillingEligible?: boolean;
  creditSellingRate?: number | null;
  creditSellingRatePaise?: number | null;
  creditSellingRatePerPackagePaise?: number | null;
  creditSellingRatePerBaseUnitPaise?: number | null;
  creditRateApproved?: boolean;
  creditBillingEligible?: boolean;
  baseUnitsPerPackage?: number;
  baseStockUnit: string;
  unit?: string;
  packSize?: number;
  mrp?: number;
  mrpPerPackagePaise?: number;
  approvedSellingRate?: number;
  approvedSellingRatePaise?: number;
  sellingDiscountPercent?: number;
  gstRate?: number;
  gstInclusive?: boolean;
  sellingTaxBasis?: 'inclusive' | 'exclusive';
  allowLooseSale?: boolean;
  taxClassificationStatus?: string;
  taxVerified?: boolean;
  billingEligible?: boolean;
  configValid?: boolean;
  invalidProductConfiguration?: boolean;
  disabledReason?: string | null;
  stockQuantity?: number;
  sellableStockQuantity?: number;
  expiredStockQuantity?: number;
  nearestExpiryDate?: string | null;
  usageInstructions?: {
    purpose?: string;
    dosage?: string;
    timing?: string;
    applicationMethod?: string;
    mixingInstructions?: string;
    precautions?: string;
  };
  isActive?: boolean;
  unitConfigReason?: string | null;
  primaryErrorMessage?: string | null;
}

export type ProductDisableReason =
  | 'Out of Stock'
  | 'Expired Stock'
  | 'Cash Rate Not Approved'
  | 'Credit Rate Not Approved'
  | 'Invalid Product Configuration';

export type AdditionalDiscountMode = 'none' | 'percent' | 'amount';

export interface BillingLineItem {
  product: StaffProduct;
  quantity: string;
  unit: string;
  discountMode?: AdditionalDiscountMode;
  discountValue?: string;
}

export function fmtRs(v?: number | null): string {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtPaise(paise?: number | null): string {
  if (paise == null || !Number.isFinite(Number(paise))) return '—';
  return fmtRs(Number(paise) / 100);
}

export function todayIstKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${y}-${m}-${d}`;
}

export function fmtIstDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = dateStr instanceof Date ? dateStr : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d).replace(/\//g, '-');
}

export function fmtIstDateTime(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = dateStr instanceof Date ? dateStr : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return `${fmtIstDate(d)} ${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d)} IST`;
}

export function extractApiError(err: any, fallback = 'Request failed'): string {
  const data = err?.response?.data;
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  if (typeof err?.message === 'string' && err.message.trim()) return err.message;
  return fallback;
}

export function getSellableStock(p: StaffProduct): number {
  if (p.sellableStockQuantity != null) return Math.max(0, Number(p.sellableStockQuantity));
  return Math.max(0, Number(p.stockQuantity ?? 0));
}

const CONTAINER_PKG_UNITS = new Set([
  'bag', 'bags', 'bottle', 'bottles', 'packet', 'packets', 'pkt', 'pkts',
  'box', 'boxes', 'can', 'cans', 'piece', 'pieces', 'pcs', 'pc', 'unit',
  'units', 'jar', 'jars', 'tin', 'tins', 'sachet', 'sachets', 'pouch',
  'pouches', 'drum', 'drums', 'bucket', 'buckets',
]);

const WEIGHT_UNITS = new Set(['kg', 'kgs', 'g', 'gram', 'grams']);
const VOLUME_UNITS = new Set(['l', 'ltr', 'litre', 'litres', 'ml']);
const LOOSE_MEASUREMENT_UNITS = new Set([...WEIGHT_UNITS, ...VOLUME_UNITS]);

const CANONICAL_UNITS: Record<string, string> = {
  kg: 'kg', kgs: 'kg',
  g: 'g', gram: 'g', grams: 'g',
  l: 'L', ltr: 'L', litre: 'L', litres: 'L',
  ml: 'ml',
  pcs: 'pcs', pc: 'pcs', piece: 'Piece', pieces: 'Piece',
  unit: 'Unit', units: 'Unit',
  bag: 'Bag', bags: 'Bag',
  bottle: 'Bottle', bottles: 'Bottle',
  packet: 'Packet', packets: 'Packet', pkt: 'Packet', pkts: 'Packet',
  box: 'Box', boxes: 'Box',
  can: 'Can', cans: 'Can',
  jar: 'Jar', jars: 'Jar',
  tin: 'Tin', tins: 'Tin',
  sachet: 'Sachet', sachets: 'Sachet',
  pouch: 'Pouch', pouches: 'Pouch',
  drum: 'Drum', drums: 'Drum',
  bucket: 'Bucket', buckets: 'Bucket',
};

const PLURAL_PACKAGE_LABELS: Record<string, string> = {
  Bag: 'Bags',
  Bottle: 'Bottles',
  Packet: 'Packets',
  Box: 'Boxes',
  Can: 'Cans',
  Jar: 'Jars',
  Tin: 'Tins',
  Sachet: 'Sachets',
  Pouch: 'Pouches',
  Drum: 'Drums',
  Bucket: 'Buckets',
  Piece: 'Pieces',
  Unit: 'Units',
};

export function isValidStockUnit(unit?: string | null): boolean {
  const u = (unit ?? '').trim().toLowerCase();
  if (!u || /^\d+(\.\d+)?$/.test(u)) return false;
  return LOOSE_MEASUREMENT_UNITS.has(u) || CONTAINER_PKG_UNITS.has(u);
}

export function isLooseMeasurementUnit(unit?: string | null): boolean {
  const u = (unit ?? '').trim().toLowerCase();
  return LOOSE_MEASUREMENT_UNITS.has(u);
}

export function normalizeDisplayUnit(unit?: string | null): string | null {
  if (!isValidStockUnit(unit)) return null;
  const key = unit!.trim().toLowerCase();
  return CANONICAL_UNITS[key] ?? unit!.trim();
}

export function formatUnitForDisplay(unit?: string | null): string {
  const normalized = normalizeDisplayUnit(unit);
  if (normalized) return normalized;
  const raw = (unit ?? '').trim();
  return raw ? `Invalid unit (${raw})` : 'Unset unit';
}

export function formatQtyNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function formatPackageLabel(packageType: string | undefined | null, qty: number): string {
  const singular = normalizeDisplayUnit(packageType) || 'Bag';
  if (Math.abs(qty - 1) < 1e-6) return singular;
  return PLURAL_PACKAGE_LABELS[singular] ?? `${singular}s`;
}

function getUnitFamily(unit?: string | null): 'weight' | 'volume' | 'count' | null {
  const u = (unit ?? '').trim().toLowerCase();
  if (!isValidStockUnit(u)) return null;
  if (WEIGHT_UNITS.has(u)) return 'weight';
  if (VOLUME_UNITS.has(u)) return 'volume';
  return 'count';
}

export function isPackageUnitClient(unit?: string | null, packageType?: string | null): boolean {
  const u = (unit || '').trim().toLowerCase();
  if (!u) return false;
  if (CONTAINER_PKG_UNITS.has(u)) return true;
  return Boolean(packageType && isValidStockUnit(packageType) && u === packageType.trim().toLowerCase());
}

export function getDefaultPackageUnit(product: Pick<StaffProduct, 'packageType' | 'unit' | 'baseStockUnit'>): string {
  const normalizedPkg = normalizeDisplayUnit(product.packageType);
  if (normalizedPkg) return normalizedPkg;
  return 'Bag';
}

export function computeBaseUnitsPerPackageClient(product: StaffProduct): number {
  if (product.baseUnitsPerPackage && Number(product.baseUnitsPerPackage) > 0) {
    return Number(product.baseUnitsPerPackage);
  }
  const rawBase = (product.baseStockUnit || '').trim().toLowerCase();
  const packUnit = (product.unit || product.baseStockUnit || '').trim().toLowerCase();
  // When legacy baseStockUnit is malformed (e.g. "2") but measurement unit ("g") is valid,
  // still compute true package size instead of falling back to 1 (prevents 1,000 Bottles display),
  // while keeping isValidStockUnit / isProductConfigurationInvalid strictly flagged!
  const effectiveBase = isValidStockUnit(rawBase) ? rawBase : (isValidStockUnit(packUnit) ? packUnit : '');
  if (!effectiveBase) {
    return 1;
  }
  const size = Number(product.packSize ?? 1);
  const safeSize = Number.isFinite(size) && size > 0 ? size : 1;

  if (CONTAINER_PKG_UNITS.has(effectiveBase)) {
    if (['pcs', 'pc', 'piece', 'pieces'].includes(effectiveBase) && ['pcs', 'pc', 'piece', 'pieces'].includes(packUnit)) {
      return safeSize;
    }
    return 1;
  }
  const normBase = normalizeDisplayUnit(effectiveBase)?.toLowerCase() ?? effectiveBase;
  const normPack = normalizeDisplayUnit(packUnit)?.toLowerCase() ?? packUnit;
  if (normPack === normBase) return safeSize;
  if (normBase === 'kg' && normPack === 'g') return Math.round(safeSize * 0.001 * 1_000_000) / 1_000_000;
  if (normBase === 'g' && normPack === 'kg') return Math.round(safeSize * 1000 * 1_000_000) / 1_000_000;
  if (normBase === 'l' && normPack === 'ml') return Math.round(safeSize * 0.001 * 1_000_000) / 1_000_000;
  if (normBase === 'ml' && normPack === 'l') return Math.round(safeSize * 1000 * 1_000_000) / 1_000_000;
  return safeSize;
}

export function getCompatibleBillingUnits(product: StaffProduct): string[] {
  const pkgUnit = getDefaultPackageUnit(product);
  if (!product.allowLooseSale || !isValidStockUnit(product.baseStockUnit)) {
    return [pkgUnit];
  }
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const packU = (product.unit || '').trim().toLowerCase();
  if (WEIGHT_UNITS.has(base) || WEIGHT_UNITS.has(packU)) {
    return Array.from(new Set([pkgUnit, 'kg', 'g']));
  }
  if (VOLUME_UNITS.has(base) || VOLUME_UNITS.has(packU)) {
    return Array.from(new Set([pkgUnit, 'L', 'ml']));
  }
  const cleanBase = normalizeDisplayUnit(product.baseStockUnit);
  return Array.from(new Set([pkgUnit, ...(cleanBase ? [cleanBase] : [])]));
}

export function formatPackDescriptor(
  product: Pick<StaffProduct, 'packageType' | 'packSize' | 'unit' | 'baseStockUnit'>
): string {
  const pkgUnit = getDefaultPackageUnit(product);
  const unitCandidate = normalizeDisplayUnit(product.unit) || normalizeDisplayUnit(product.baseStockUnit);
  if (!unitCandidate) {
    return `${pkgUnit} (Unit config invalid)`;
  }
  const size = Number(product.packSize ?? 1);
  const safeSize = Number.isFinite(size) && size > 0 ? size : 1;
  return `${pkgUnit} (${formatQtyNumber(safeSize)} ${unitCandidate})`;
}

export function formatAvailableStockDisplay(product: StaffProduct): {
  sellable: number;
  pkgsAvail: number;
  packageLabel: string;
  primaryText: string;
  looseText: string | null;
  displayText: string;
  hasInvalidUnit: boolean;
} {
  const sellable = getSellableStock(product);
  const hasInvalidUnit = !isValidStockUnit(product.baseStockUnit);
  const factor = computeBaseUnitsPerPackageClient(product);
  const pkgsAvail = factor > 0 ? Math.round((sellable / factor) * 100) / 100 : sellable;
  const pkgUnit = getDefaultPackageUnit(product);
  const packageLabel = formatPackageLabel(pkgUnit, pkgsAvail);
  const primaryText = `${formatQtyNumber(pkgsAvail)} ${packageLabel}`;

  const cleanBase = normalizeDisplayUnit(product.baseStockUnit);
  const hasLooseFraction = Math.abs(pkgsAvail - Math.round(pkgsAvail)) > 1e-4;
  const showLoose =
    !hasInvalidUnit &&
    cleanBase !== null &&
    isLooseMeasurementUnit(cleanBase) &&
    cleanBase.toLowerCase() !== pkgUnit.toLowerCase() &&
    (Boolean(product.allowLooseSale) || hasLooseFraction);

  const looseText = showLoose ? `${formatQtyNumber(sellable)} ${cleanBase}` : null;
  const displayText = looseText ? `${primaryText} (${looseText})` : primaryText;

  return {
    sellable,
    pkgsAvail,
    packageLabel,
    primaryText,
    looseText,
    displayText,
    hasInvalidUnit,
  };
}

export function formatExpiredStockDisplay(product: StaffProduct): string | null {
  const expired = Math.max(0, Number(product.expiredStockQuantity || 0));
  if (expired <= 0) return null;
  const factor = computeBaseUnitsPerPackageClient(product);
  const expiredPkgs = factor > 0 ? Math.round((expired / factor) * 100) / 100 : expired;
  const pkgUnit = getDefaultPackageUnit(product);
  const primary = `${formatQtyNumber(expiredPkgs)} ${formatPackageLabel(pkgUnit, expiredPkgs)}`;
  const cleanBase = normalizeDisplayUnit(product.baseStockUnit);
  const hasLooseFraction = Math.abs(expiredPkgs - Math.round(expiredPkgs)) > 1e-4;
  if (
    cleanBase &&
    isLooseMeasurementUnit(cleanBase) &&
    cleanBase.toLowerCase() !== pkgUnit.toLowerCase() &&
    (Boolean(product.allowLooseSale) || hasLooseFraction)
  ) {
    return `${primary} (${formatQtyNumber(expired)} ${cleanBase})`;
  }
  return primary;
}

function hasDualModePricingFields(product: StaffProduct): boolean {
  return (
    product.cashSellingRate !== undefined ||
    product.cashSellingRatePaise !== undefined ||
    product.cashSellingRatePerPackagePaise !== undefined ||
    product.cashSellingRatePerBaseUnitPaise !== undefined ||
    product.cashRateApproved !== undefined ||
    product.cashBillingEligible !== undefined ||
    product.creditSellingRate !== undefined ||
    product.creditSellingRatePaise !== undefined ||
    product.creditSellingRatePerPackagePaise !== undefined ||
    product.creditSellingRatePerBaseUnitPaise !== undefined ||
    product.creditRateApproved !== undefined ||
    product.creditBillingEligible !== undefined
  );
}

export function getPackageAndUnitRatesPaise(
  product: StaffProduct,
  billingMode: 'cash' | 'credit' = 'cash'
): {
  packageRatePaise: number;
  baseUnitRatePaise: number;
  packageUnit: string;
  factor: number;
} {
  const packageUnit = getDefaultPackageUnit(product);
  const factor = computeBaseUnitsPerPackageClient(product);

  const modePkgPaise =
    billingMode === 'credit'
      ? product.creditSellingRatePerPackagePaise
      : product.cashSellingRatePerPackagePaise;
  const modeUnitPaise =
    billingMode === 'credit'
      ? product.creditSellingRatePerBaseUnitPaise
      : product.cashSellingRatePerBaseUnitPaise;
  const modeRawPaise =
    billingMode === 'credit'
      ? (product.creditSellingRatePaise != null
          ? Number(product.creditSellingRatePaise)
          : product.creditSellingRate != null
            ? Math.round(Number(product.creditSellingRate) * 100)
            : null)
      : (product.cashSellingRatePaise != null
          ? Number(product.cashSellingRatePaise)
          : product.cashSellingRate != null
            ? Math.round(Number(product.cashSellingRate) * 100)
            : null);

  if (modePkgPaise != null) {
    const pkgRate = Number(modePkgPaise);
    const unitRate = modeUnitPaise != null
      ? Number(modeUnitPaise)
      : (factor > 0 ? Math.round(pkgRate / factor) : pkgRate);
    return { packageRatePaise: pkgRate, baseUnitRatePaise: unitRate, packageUnit, factor };
  }

  if (modeRawPaise != null) {
    if (product.pricingBasis === 'per_base_unit') {
      return {
        packageRatePaise: Math.round(modeRawPaise * factor),
        baseUnitRatePaise: modeRawPaise,
        packageUnit,
        factor,
      };
    }
    return {
      packageRatePaise: modeRawPaise,
      baseUnitRatePaise: factor > 0 ? Math.round(modeRawPaise / factor) : modeRawPaise,
      packageUnit,
      factor,
    };
  }

  // If the product carries dual-mode cash/credit fields, never leak the other mode or legacy fallback rate.
  if (hasDualModePricingFields(product)) {
    return { packageRatePaise: 0, baseUnitRatePaise: 0, packageUnit, factor };
  }

  const rawPaise =
    product.approvedSellingRatePaise != null
      ? Number(product.approvedSellingRatePaise)
      : Math.round((product.approvedSellingRate || 0) * 100);

  if (product.sellingRatePerPackagePaise != null) {
    const pkgRate = Number(product.sellingRatePerPackagePaise);
    const unitRate = product.sellingRatePerBaseUnitPaise != null
      ? Number(product.sellingRatePerBaseUnitPaise)
      : (factor > 0 ? Math.round(pkgRate / factor) : pkgRate);
    return { packageRatePaise: pkgRate, baseUnitRatePaise: unitRate, packageUnit, factor };
  }

  if (product.pricingBasis === 'per_base_unit') {
    return {
      packageRatePaise: Math.round(rawPaise * factor),
      baseUnitRatePaise: rawPaise,
      packageUnit,
      factor,
    };
  }

  // Default: package-based pricing
  return {
    packageRatePaise: rawPaise,
    baseUnitRatePaise: factor > 0 ? Math.round(rawPaise / factor) : rawPaise,
    packageUnit,
    factor,
  };
}

export function getProductConfigInvalidReason(product: StaffProduct): string | null {
  if (product.isActive === false) return 'Product is archived/inactive in Admin Master.';
  if (product.unitConfigReason && String(product.unitConfigReason).trim()) {
    return String(product.unitConfigReason).trim();
  }
  if (!isValidStockUnit(product.baseStockUnit)) {
    const suggested = normalizeDisplayUnit(product.unit) || normalizeDisplayUnit(product.packageType) || 'kg / g / L / ml';
    return `Base Stock Unit "${String(product.baseStockUnit || '').trim() || 'empty'}" is invalid — expected "${suggested}" (Admin fix needed).`;
  }
  if (product.unit != null && product.unit.trim() !== '' && !isValidStockUnit(product.unit)) {
    return `Measurement unit "${product.unit}" is invalid (expected kg, g, L, ml, or pcs).`;
  }
  if (product.packageType != null && product.packageType.trim() !== '' && !isValidStockUnit(product.packageType)) {
    return `Package type "${product.packageType}" is invalid (expected Bag, Bottle, Packet, Box, Can, Piece).`;
  }
  if (product.packSize != null && (!Number.isFinite(Number(product.packSize)) || Number(product.packSize) <= 0)) {
    return `Pack size "${product.packSize}" must be greater than zero.`;
  }
  if (
    product.baseUnitsPerPackage != null &&
    (!Number.isFinite(Number(product.baseUnitsPerPackage)) || Number(product.baseUnitsPerPackage) <= 0)
  ) {
    return 'Base units per package is invalid.';
  }
  const baseFam = getUnitFamily(product.baseStockUnit);
  const packFam = product.unit ? getUnitFamily(product.unit) : null;
  if (
    baseFam &&
    packFam &&
    ((baseFam === 'weight' && packFam === 'volume') || (baseFam === 'volume' && packFam === 'weight'))
  ) {
    return `Unit mismatch: pack unit "${product.unit}" (${packFam}) conflicts with base unit "${product.baseStockUnit}" (${baseFam}).`;
  }
  if (product.taxVerified === false || product.taxClassificationStatus === 'invalid') {
    return 'Tax classification (GST % / HSN) requires Admin verification.';
  }
  if (product.configValid === false || product.invalidProductConfiguration === true) {
    return product.primaryErrorMessage || 'Product configuration requires Admin review.';
  }
  return null;
}

export function isProductConfigurationInvalid(product: StaffProduct): boolean {
  return getProductConfigInvalidReason(product) !== null;
}

export function getProductBillingStatus(
  product: StaffProduct,
  billingMode: 'cash' | 'credit' = 'cash'
): {
  enabled: boolean;
  reasons: ProductDisableReason[];
  primaryReason: ProductDisableReason | null;
  configInvalidReason: string | null;
  packageRatePaise: number;
  baseUnitRatePaise: number;
  packageUnit: string;
  factor: number;
  sellable: number;
  expired: number;
} {
  const sellable = getSellableStock(product);
  const expired = Math.max(0, Number(product.expiredStockQuantity || 0));
  const rates = getPackageAndUnitRatesPaise(product, billingMode);
  const reasons: ProductDisableReason[] = [];
  const configInvalidReason = getProductConfigInvalidReason(product);

  if (configInvalidReason) {
    reasons.push('Invalid Product Configuration');
  }

  if (sellable <= 0) {
    reasons.push(expired > 0 ? 'Expired Stock' : 'Out of Stock');
  }

  const modeExplicitEligible =
    billingMode === 'credit' ? product.creditBillingEligible : product.cashBillingEligible;
  const modeExplicitRateApproved =
    billingMode === 'credit' ? product.creditRateApproved : product.cashRateApproved;

  let rateApproved: boolean;
  if (typeof modeExplicitRateApproved === 'boolean') {
    rateApproved = modeExplicitRateApproved && rates.packageRatePaise > 0;
  } else if (typeof modeExplicitEligible === 'boolean') {
    rateApproved = modeExplicitEligible && rates.packageRatePaise > 0;
  } else if (hasDualModePricingFields(product)) {
    rateApproved = rates.packageRatePaise > 0;
  } else {
    rateApproved = rates.packageRatePaise > 0 && product.billingEligible !== false;
  }

  if (!rateApproved) {
    reasons.push(billingMode === 'credit' ? 'Credit Rate Not Approved' : 'Cash Rate Not Approved');
  }

  return {
    enabled: reasons.length === 0,
    reasons,
    primaryReason: reasons[0] ?? null,
    configInvalidReason,
    ...rates,
    sellable,
    expired,
  };
}

export function computeBaseQtyFromUnit(product: StaffProduct, qty: number, selectedUnit: string): number {
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const unit = (selectedUnit || base).trim().toLowerCase();
  if (isPackageUnitClient(unit, product.packageType)) {
    return Math.round(qty * computeBaseUnitsPerPackageClient(product) * 1_000_000) / 1_000_000;
  }
  const normBase = normalizeDisplayUnit(base)?.toLowerCase() ?? base;
  const normUnit = normalizeDisplayUnit(unit)?.toLowerCase() ?? unit;
  if (!normUnit || normUnit === normBase) return qty;
  if (normBase === 'kg' && normUnit === 'g') return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (normBase === 'g' && normUnit === 'kg') return Math.round(qty * 1000 * 1_000_000) / 1_000_000;
  if (normBase === 'l' && normUnit === 'ml') return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (normBase === 'ml' && normUnit === 'l') return Math.round(qty * 1000 * 1_000_000) / 1_000_000;
  if (product.packSize && product.packSize > 0) return Math.round(qty * computeBaseUnitsPerPackageClient(product) * 1_000_000) / 1_000_000;
  return qty;
}

export function validateLineItemInput(
  item: BillingLineItem,
  billingMode: 'cash' | 'credit' = 'cash'
): string | null {
  const status = getProductBillingStatus(item.product, billingMode);
  if (status.reasons.includes('Invalid Product Configuration')) {
    return `"${item.product.name}" has an Invalid Product Configuration (${status.configInvalidReason || 'Admin fix required'}) and cannot be billed until fixed by Admin.`;
  }
  const qty = Number(item.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return `Enter a valid positive quantity for ${item.product.name}.`;
  }
  if (!item.product.allowLooseSale) {
    if (!Number.isInteger(qty)) {
      return `"${item.product.name}" is sealed-pack only; fractional quantities require loose-sale approval.`;
    }
    if (!isPackageUnitClient(item.unit, item.product.packageType)) {
      const factor = computeBaseUnitsPerPackageClient(item.product);
      const isSingleUnitMatch =
        (item.unit || '').trim().toLowerCase() === (item.product.baseStockUnit || '').trim().toLowerCase() &&
        Math.abs(factor - 1) < 1e-6;
      if (!isSingleUnitMatch) {
        return `"${item.product.name}" is sealed-pack only; sell in whole ${formatPackageLabel(getDefaultPackageUnit(item.product), 2)}.`;
      }
    }
  }
  const baseQty = computeBaseQtyFromUnit(item.product, qty, item.unit);
  const avail = getSellableStock(item.product);
  if (avail <= 0 && status.expired > 0) {
    return `"${item.product.name}" cannot be sold: Expired Stock (FEFO).`;
  }
  if (avail <= 0) {
    return `"${item.product.name}" is Out of Stock.`;
  }
  if (baseQty > avail) {
    const stockDisplay = formatAvailableStockDisplay(item.product);
    return `Insufficient non-expired stock for "${item.product.name}". Available: ${stockDisplay.displayText}.`;
  }
  if (status.reasons.includes('Cash Rate Not Approved')) {
    return `"${item.product.name}" cannot be billed: Cash Rate Not Approved.`;
  }
  if (status.reasons.includes('Credit Rate Not Approved')) {
    return `"${item.product.name}" cannot be billed: Credit Rate Not Approved.`;
  }
  const dMode = item.discountMode || 'none';
  if (dMode !== 'none' && item.discountValue !== undefined && item.discountValue !== '') {
    const dVal = Number(item.discountValue);
    if (!Number.isFinite(dVal) || dVal < 0) {
      return `Discount for "${item.product.name}" cannot be negative.`;
    }
    if (dMode === 'percent' && dVal > 100) {
      return `Discount % for "${item.product.name}" cannot exceed 100%.`;
    }
    if (dMode === 'amount') {
      const noDiscLine = previewLineEstimatePaise({ ...item, discountMode: 'none', discountValue: '' }, billingMode);
      if (Math.round(dVal * 100) > noDiscLine.originalTotalPaise) {
        return `Fixed discount ₹${dVal.toFixed(2)} exceeds line amount ${fmtPaise(noDiscLine.originalTotalPaise)} for "${item.product.name}".`;
      }
    }
  }
  return null;
}

function divideBigIntHalfAway(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) return 0;
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const q = absNum / denominator;
  const r = absNum % denominator;
  const rounded = r * 2n >= denominator ? q + 1n : q;
  return Number(negative ? -rounded : rounded);
}

export function convertTaxBasisPaiseClient(
  amountPaise: number,
  gstPercent: number,
  fromBasis: 'inclusive' | 'exclusive',
  toBasis: 'inclusive' | 'exclusive'
): number {
  const safeAmt = Math.round(amountPaise || 0);
  if (!Number.isFinite(safeAmt) || safeAmt === 0 || gstPercent <= 0 || fromBasis === toBasis) {
    return safeAmt;
  }
  const scaled = BigInt(Math.round(gstPercent * 100));
  if (fromBasis === 'inclusive' && toBasis === 'exclusive') {
    return divideBigIntHalfAway(BigInt(safeAmt) * 10000n, 10000n + scaled);
  }
  return divideBigIntHalfAway(BigInt(safeAmt) * (10000n + scaled), 10000n);
}

export function getLineSellingTaxBasis(
  product: StaffProduct,
  billingMode: 'cash' | 'credit' = 'cash'
): 'inclusive' | 'exclusive' {
  if (product.sellingTaxBasis === 'exclusive' || product.sellingTaxBasis === 'inclusive') {
    return product.sellingTaxBasis;
  }
  if (product.gstInclusive === false) {
    return 'exclusive';
  }
  void billingMode;
  return 'inclusive';
}

function allocateProRataPaiseClient(totalToAllocate: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const totalWeight = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (totalWeight <= 0 || totalToAllocate <= 0) return weights.map(() => 0);

  const allocs = weights.map((w) => Math.floor((totalToAllocate * Math.max(0, w)) / totalWeight));
  let remainder = totalToAllocate - allocs.reduce((s, a) => s + a, 0);
  let idx = 0;
  while (remainder > 0 && weights.length > 0) {
    if (weights[idx % weights.length] > 0) {
      allocs[idx % weights.length] += 1;
      remainder -= 1;
    }
    idx += 1;
    if (idx > weights.length * 3 && remainder > 0) break;
  }
  return allocs;
}

/** Preview line amount in paise using package-based default & proportional loose conversion (server remains source of truth). */
export function previewLineEstimatePaise(
  item: BillingLineItem,
  billingMode: 'cash' | 'credit' = 'cash'
): {
  baseQty: number;
  ratePaise: number;
  unitRatePaise: number;
  sellingTaxBasis: 'inclusive' | 'exclusive';
  gstInclusive: boolean;
  originalTaxablePaise: number;
  originalGstPaise: number;
  originalTotalPaise: number;
  productDiscountPaise: number;
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const baseQty = computeBaseQtyFromUnit(item.product, qty, item.unit);
  const { packageRatePaise, factor } = getPackageAndUnitRatesPaise(item.product, billingMode);
  const pkgQty = factor > 0 ? baseQty / factor : qty;
  const qtyScaled = BigInt(Math.max(0, Math.round(pkgQty * 1_000_000)));
  const grossPaise = divideBigIntHalfAway(BigInt(packageRatePaise) * qtyScaled, 1_000_000n);
  const unitRatePaise =
    qty > 0 ? divideBigIntHalfAway(BigInt(grossPaise) * 1_000_000n, BigInt(Math.round(qty * 1_000_000))) : packageRatePaise;
  const gstPct = Number(item.product.gstRate || 0);
  const sellingTaxBasis = getLineSellingTaxBasis(item.product, billingMode);
  const gstInclusive = sellingTaxBasis === 'inclusive';

  let origTaxable = grossPaise;
  let origGst = 0;
  let origTotal = grossPaise;
  if (gstPct > 0) {
    if (gstInclusive) {
      origTaxable = convertTaxBasisPaiseClient(grossPaise, gstPct, 'inclusive', 'exclusive');
      origGst = grossPaise - origTaxable;
      origTotal = grossPaise;
    } else {
      origGst = divideBigIntHalfAway(BigInt(grossPaise) * BigInt(Math.round(gstPct * 100)), 10000n);
      origTaxable = grossPaise;
      origTotal = grossPaise + origGst;
    }
  }

  let productDiscountPaise = 0;
  let postTaxable = origTaxable;
  let postGst = origGst;
  let postTotal = origTotal;

  const mode = item.discountMode || 'none';
  const rawVal = Number(item.discountValue || 0);
  if (mode === 'percent' && rawVal > 0) {
    const clampedPct = Math.min(100, Math.max(0, rawVal));
    const discPctScaled = BigInt(Math.round(clampedPct * 100));
    if (gstInclusive || gstPct <= 0) {
      const disc = divideBigIntHalfAway(BigInt(origTotal) * discPctScaled, 10000n);
      postTotal = Math.max(0, origTotal - disc);
      postTaxable = gstPct > 0 ? convertTaxBasisPaiseClient(postTotal, gstPct, 'inclusive', 'exclusive') : postTotal;
      postGst = postTotal - postTaxable;
    } else {
      const discTax = divideBigIntHalfAway(BigInt(origTaxable) * discPctScaled, 10000n);
      postTaxable = Math.max(0, origTaxable - discTax);
      postGst = divideBigIntHalfAway(BigInt(postTaxable) * BigInt(Math.round(gstPct * 100)), 10000n);
      postTotal = postTaxable + postGst;
    }
    productDiscountPaise = Math.max(0, origTotal - postTotal);
  } else if (mode === 'amount' && rawVal > 0) {
    const reqAmtPaise = Math.min(origTotal, Math.max(0, Math.round(rawVal * 100)));
    postTotal = Math.max(0, origTotal - reqAmtPaise);
    postTaxable = gstPct > 0 ? convertTaxBasisPaiseClient(postTotal, gstPct, 'inclusive', 'exclusive') : postTotal;
    postGst = postTotal - postTaxable;
    productDiscountPaise = reqAmtPaise;
  }

  return {
    baseQty,
    ratePaise: packageRatePaise,
    unitRatePaise,
    sellingTaxBasis,
    gstInclusive,
    originalTaxablePaise: origTaxable,
    originalGstPaise: origGst,
    originalTotalPaise: origTotal,
    productDiscountPaise,
    taxablePaise: postTaxable,
    gstPaise: postGst,
    totalPaise: postTotal,
  };
}

export interface StaffCartSummaryResult {
  billingMode: 'cash' | 'credit';
  originalSubtotalPaise: number;
  productDiscountTotalPaise: number;
  overallDiscountPaise: number;
  discountTotalPaise: number;
  additionalDiscountPercent: number;
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
  lines: Array<{
    productId: string;
    ratePaise: number;
    sellingTaxBasis: 'inclusive' | 'exclusive';
    originalTotalPaise: number;
    productDiscountPaise: number;
    allocatedBillDiscountPaise: number;
    totalDiscountPaise: number;
    finalUnitRatePaise: number;
    taxablePaise: number;
    gstPaise: number;
    totalPaise: number;
  }>;
  gstSlabs: Array<{
    gstPercent: number;
    taxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    gstPaise: number;
  }>;
}

export function computeStaffCartSummary(params: {
  billingMode: 'cash' | 'credit';
  items: BillingLineItem[];
  overallDiscountMode?: AdditionalDiscountMode;
  overallDiscountValue?: string;
}): StaffCartSummaryResult {
  const { billingMode, items, overallDiscountMode = 'none', overallDiscountValue = '' } = params;
  const staged = items.map((item) => ({
    item,
    est: previewLineEstimatePaise(item, billingMode),
  }));

  const originalSubtotalPaise = staged.reduce((s, r) => s + r.est.originalTotalPaise, 0);
  const postProdTotalPaise = staged.reduce((s, r) => s + r.est.totalPaise, 0);
  const rawOverall = Math.max(0, Number(overallDiscountValue || 0));

  let overallDiscountPaise = 0;
  if (overallDiscountMode === 'percent' && rawOverall > 0) {
    const pct = Math.min(100, rawOverall);
    overallDiscountPaise = divideBigIntHalfAway(BigInt(postProdTotalPaise) * BigInt(Math.round(pct * 100)), 10000n);
  } else if (overallDiscountMode === 'amount' && rawOverall > 0) {
    overallDiscountPaise = Math.min(postProdTotalPaise, Math.round(rawOverall * 100));
  }

  const shares = allocateProRataPaiseClient(
    overallDiscountPaise,
    staged.map((r) => r.est.totalPaise)
  );

  const slabMap = new Map<number, { gstPercent: number; taxablePaise: number; cgstPaise: number; sgstPaise: number; gstPaise: number }>();

  const lines = staged.map(({ item, est }, idx) => {
    const gstPct = Number(item.product.gstRate || 0);
    const share = shares[idx] || 0;
    const totalPaise = Math.max(0, est.totalPaise - share);
    const taxablePaise = gstPct > 0 ? convertTaxBasisPaiseClient(totalPaise, gstPct, 'inclusive', 'exclusive') : totalPaise;
    const gstPaise = totalPaise - taxablePaise;
    const qty = Math.max(0, Number(item.quantity) || 0);
    const finalUnitRatePaise =
      qty > 0 ? divideBigIntHalfAway(BigInt(totalPaise) * 1_000_000n, BigInt(Math.round(qty * 1_000_000))) : est.unitRatePaise;
    const totalDiscountPaise = est.productDiscountPaise + share;

    const slab = slabMap.get(gstPct) || { gstPercent: gstPct, taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, gstPaise: 0 };
    const half = Math.floor(gstPaise / 2);
    slab.taxablePaise += taxablePaise;
    slab.gstPaise += gstPaise;
    slab.cgstPaise += half;
    slab.sgstPaise += gstPaise - half;
    slabMap.set(gstPct, slab);

    return {
      productId: item.product._id,
      ratePaise: est.ratePaise,
      sellingTaxBasis: est.sellingTaxBasis,
      originalTotalPaise: est.originalTotalPaise,
      productDiscountPaise: est.productDiscountPaise,
      allocatedBillDiscountPaise: share,
      totalDiscountPaise,
      finalUnitRatePaise,
      taxablePaise,
      gstPaise,
      totalPaise,
    };
  });

  const productDiscountTotalPaise = lines.reduce((s, l) => s + l.productDiscountPaise, 0);
  const discountTotalPaise = productDiscountTotalPaise + overallDiscountPaise;
  const taxablePaise = lines.reduce((s, l) => s + l.taxablePaise, 0);
  const gstPaise = lines.reduce((s, l) => s + l.gstPaise, 0);
  const totalPaise = lines.reduce((s, l) => s + l.totalPaise, 0);

  return {
    billingMode,
    originalSubtotalPaise,
    productDiscountTotalPaise,
    overallDiscountPaise,
    discountTotalPaise,
    additionalDiscountPercent:
      originalSubtotalPaise > 0 ? Math.round((discountTotalPaise / originalSubtotalPaise) * 10000) / 100 : 0,
    taxablePaise,
    gstPaise,
    totalPaise,
    lines,
    gstSlabs: [...slabMap.values()].sort((a, b) => a.gstPercent - b.gstPercent),
  };
}

/** Customer-facing discount only; missing historical snapshots stay blank. */
export function formatMrpRateDiscountPercent(value: unknown): string {
  if (value == null) return '—';
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? `${n}%` : '—';
}

export interface ReceiptDisplayLine {
  item: any;
  mrpRateDiscountPercent?: number | null;
  productDiscPaise: number;
  billAllocPaise: number;
  displayTotalPaise: number;
  displayGstPaise: number;
}

export interface ReceiptDisplaySummary {
  lines: ReceiptDisplayLine[];
  hasAnyProductDiscount: boolean;
  itemsSubtotalPaise: number;
  productDiscountTotalPaise: number;
  billDiscountPaise: number;
  totalDiscountPaise: number;
}

/**
 * Separates per-product discounts from pro-rata Overall Bill Discount allocations
 * so invoice tables only discount products that actually received a product discount,
 * while overall bill discounts are deducted once at the bill summary level.
 */
export function computeReceiptDisplaySummary(
  invoice: any,
  discountSummary?: {
    originalSubtotalPaise?: number;
    productDiscountTotalPaise?: number;
    overallDiscountPaise?: number;
    discountTotalPaise?: number;
  } | null
): ReceiptDisplaySummary {
  const items: any[] = Array.isArray(invoice?.items) ? invoice.items : [];
  const dSum = discountSummary || {};
  const totalDiscPaise = Number(invoice?.discountTotalPaise ?? dSum.discountTotalPaise ?? 0);
  const explicitProdTotal = invoice?.productDiscountTotalPaise ?? dSum.productDiscountTotalPaise;
  const explicitOverall = invoice?.overallDiscountPaise ?? dSum.overallDiscountPaise;

  const productDiscTotal = explicitProdTotal != null ? Number(explicitProdTotal) : 0;
  const overallDisc =
    explicitOverall != null
      ? Number(explicitOverall)
      : productDiscTotal === 0 && totalDiscPaise > 0
        ? totalDiscPaise
        : 0;

  const lines: ReceiptDisplayLine[] = items.map((it) => {
    const rawLineDisc = Math.max(0, Number(it.discountAmountPaise ?? 0));
    const rawLineTotal = Number(
      it.totalPaise != null ? it.totalPaise : Math.round((Number(it.total) || 0) * 100)
    );
    const gstPct = Number(it.gstPercent ?? 0);

    let productDiscPaise = 0;
    let billAllocPaise = 0;

    if (it.productDiscountPaise != null || it.allocatedBillDiscountPaise != null) {
      productDiscPaise = Math.max(
        0,
        Number(it.productDiscountPaise ?? Math.max(0, rawLineDisc - Number(it.allocatedBillDiscountPaise || 0)))
      );
      billAllocPaise = Math.max(
        0,
        Number(it.allocatedBillDiscountPaise ?? Math.max(0, rawLineDisc - productDiscPaise))
      );
    } else if (productDiscTotal === 0) {
      productDiscPaise = 0;
      billAllocPaise = rawLineDisc;
    } else if (overallDisc === 0) {
      productDiscPaise = rawLineDisc;
      billAllocPaise = 0;
    } else {
      const baseLineTotal = Number(it.originalTotalPaise ?? rawLineTotal + rawLineDisc);
      if (it.discountMode === 'amount' && Number(it.discountAmount || 0) > 0) {
        productDiscPaise = Math.min(rawLineDisc, Math.round(Number(it.discountAmount) * 100));
      } else if (it.discountMode === 'percent' && Number(it.discountPercent || 0) > 0) {
        const pctScaled = BigInt(Math.round(Math.min(100, Number(it.discountPercent)) * 100));
        productDiscPaise = Math.min(
          rawLineDisc,
          divideBigIntHalfAway(BigInt(baseLineTotal) * pctScaled, 10000n)
        );
      } else if (
        it.discountMode === 'none' ||
        (!it.discountMode && !(Number(it.discountPercent || 0) > 0) && !(Number(it.discountAmount || 0) > 0))
      ) {
        productDiscPaise = 0;
      } else {
        productDiscPaise = rawLineDisc;
      }
      billAllocPaise = Math.max(0, rawLineDisc - productDiscPaise);
    }

    const displayTotalPaise =
      it.originalTotalPaise != null && productDiscPaise === 0
        ? Number(it.originalTotalPaise)
        : rawLineTotal + billAllocPaise;

    const displayGstPaise =
      billAllocPaise > 0
        ? gstPct > 0
          ? displayTotalPaise - convertTaxBasisPaiseClient(displayTotalPaise, gstPct, 'inclusive', 'exclusive')
          : 0
        : Number(it.gstAmountPaise ?? 0);

    return {
      item: it,
      mrpRateDiscountPercent: it.mrpRateDiscountPercent ?? null,
      productDiscPaise,
      billAllocPaise,
      displayTotalPaise,
      displayGstPaise,
    };
  });

  const itemsSubtotalPaise = lines.reduce((s, l) => s + l.displayTotalPaise, 0);
  const computedProdTotal = lines.reduce((s, l) => s + l.productDiscPaise, 0);
  const hasAnyProductDiscount = computedProdTotal > 0;

  return {
    lines,
    hasAnyProductDiscount,
    itemsSubtotalPaise,
    productDiscountTotalPaise: explicitProdTotal != null ? productDiscTotal : computedProdTotal,
    billDiscountPaise: overallDisc,
    totalDiscountPaise: totalDiscPaise,
  };
}

export function generateIdempotencyKey(prefix = 'staff-bill'): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rnd}`;
}

export interface WhatsAppDeliveryUiMeta {
  label: string;
  badgeClass: string;
  canSend: boolean;
  canRetry: boolean;
  isAmbiguousLocked: boolean;
  isTerminalDelivered: boolean;
}

/** Classifies WhatsApp delivery status and duplicate/ambiguous retry locks for Staff UI. */
export function getWhatsAppDeliveryUiMeta(
  delivery?: {
    status?: string;
    logId?: string;
    ambiguousFailure?: boolean;
    canRetrySafely?: boolean;
  } | null
): WhatsAppDeliveryUiMeta {
  const status = String(delivery?.status || 'ready_manual');
  const isTerminalDelivered = status === 'sent' || status === 'delivered' || status === 'read';
  const isInFlight = status === 'queued' || status === 'dispatching';
  // Retry safety and an uncertain send outcome are distinct. Accepted/in-flight
  // messages are intentionally locked against duplicates, not marked as timeouts.
  const isAmbiguousLocked =
    !isTerminalDelivered &&
    !isInFlight &&
    Boolean(delivery?.ambiguousFailure || status === 'ambiguous_review_required');
  const isRetryLocked = delivery?.canRetrySafely === false || isAmbiguousLocked;

  const statusMap: Record<string, { label: string; badgeClass: string }> = {
    sent:                      { label: 'Sent to Meta',                 badgeClass: 'bg-blue-500/20 text-blue-300' },
    delivered:                 { label: 'Delivered',                    badgeClass: 'bg-emerald-500/20 text-emerald-300' },
    read:                      { label: 'Read by Customer',             badgeClass: 'bg-teal-500/20 text-teal-300' },
    queued:                    { label: 'Queued',                       badgeClass: 'bg-zinc-600/40 text-zinc-200' },
    dispatching:               { label: 'Sending PDF…',                 badgeClass: 'bg-sky-500/20 text-sky-300' },
    failed:                    { label: 'Send Failed',                  badgeClass: 'bg-red-500/20 text-red-300' },
    ambiguous_review_required: { label: 'Ambiguous — Review Required',  badgeClass: 'bg-amber-500/20 text-amber-300' },
    disabled_by_admin:         { label: 'Auto-Send Disabled (Admin)',   badgeClass: 'bg-zinc-700 text-zinc-300' },
    skipped_not_opted_in:      { label: 'Customer Not Opted In',        badgeClass: 'bg-zinc-700 text-zinc-300' },
    skipped:                   { label: 'Skipped',                      badgeClass: 'bg-zinc-700 text-zinc-300' },
    pending:                   { label: 'Pending',                      badgeClass: 'bg-zinc-700 text-zinc-300' },
    ready_manual:              { label: 'Ready (Manual Fallback)',      badgeClass: 'bg-zinc-700 text-zinc-300' },
  };
  const matched = statusMap[status] || {
    label: status,
    badgeClass: 'bg-zinc-700 text-zinc-300',
  };

  return {
    label: matched.label,
    badgeClass: matched.badgeClass,
    canSend: !isTerminalDelivered && !isInFlight && !isRetryLocked,
    canRetry:
      Boolean(delivery?.logId) &&
      !isTerminalDelivered &&
      !isInFlight &&
      !isRetryLocked &&
      (status === 'failed' || status === 'skipped' || status === 'pending'),
    isAmbiguousLocked,
    isTerminalDelivered,
  };
}
