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
}

export type ProductDisableReason =
  | 'Out of Stock'
  | 'Expired Stock'
  | 'Cash Rate Not Approved'
  | 'Credit Rate Not Approved'
  | 'Invalid Product Configuration';

export interface BillingLineItem {
  product: StaffProduct;
  quantity: string;
  unit: string;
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

const CONTAINER_PKG_UNITS = new Set(['bag', 'bags', 'bottle', 'bottles', 'packet', 'packets', 'pkt', 'box', 'boxes', 'can', 'cans', 'piece', 'pieces', 'pcs', 'pc', 'unit', 'units', 'jar', 'tin', 'sachet']);

export function isPackageUnitClient(unit?: string | null, packageType?: string | null): boolean {
  const u = (unit || '').trim().toLowerCase();
  if (!u) return false;
  if (CONTAINER_PKG_UNITS.has(u)) return true;
  return Boolean(packageType && u === packageType.trim().toLowerCase());
}

export function getDefaultPackageUnit(product: Pick<StaffProduct, 'packageType' | 'unit' | 'baseStockUnit'>): string {
  if (product.packageType && product.packageType.trim()) return product.packageType.trim();
  return 'Bag';
}

export function computeBaseUnitsPerPackageClient(product: StaffProduct): number {
  if (product.baseUnitsPerPackage && Number(product.baseUnitsPerPackage) > 0) {
    return Number(product.baseUnitsPerPackage);
  }
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const packUnit = (product.unit || product.baseStockUnit || '').trim().toLowerCase();
  const size = Number(product.packSize ?? 1);
  const safeSize = Number.isFinite(size) && size > 0 ? size : 1;

  if (!base || CONTAINER_PKG_UNITS.has(base)) {
    if (['pcs', 'pc', 'piece', 'pieces'].includes(base) && ['pcs', 'pc', 'piece', 'pieces'].includes(packUnit)) {
      return safeSize;
    }
    return 1;
  }
  if (packUnit === base) return safeSize;
  if (base === 'kg' && ['g', 'gram', 'grams'].includes(packUnit)) return Math.round(safeSize * 0.001 * 1_000_000) / 1_000_000;
  if (base === 'g' && ['kg', 'kgs'].includes(packUnit)) return Math.round(safeSize * 1000 * 1_000_000) / 1_000_000;
  if (base === 'l' && packUnit === 'ml') return Math.round(safeSize * 0.001 * 1_000_000) / 1_000_000;
  if (base === 'ml' && ['l', 'ltr', 'litre', 'litres'].includes(packUnit)) return Math.round(safeSize * 1000 * 1_000_000) / 1_000_000;
  return safeSize;
}

export function getCompatibleBillingUnits(product: StaffProduct): string[] {
  const pkgUnit = getDefaultPackageUnit(product);
  if (!product.allowLooseSale) {
    return [pkgUnit];
  }
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const packU = (product.unit || '').trim().toLowerCase();
  if (['kg', 'kgs', 'g', 'gram', 'grams'].includes(base) || ['kg', 'g'].includes(packU)) {
    return Array.from(new Set([pkgUnit, 'kg', 'g']));
  }
  if (['l', 'ltr', 'litre', 'litres', 'ml'].includes(base) || ['l', 'ml'].includes(packU)) {
    return Array.from(new Set([pkgUnit, 'L', 'ml']));
  }
  return Array.from(new Set([pkgUnit, product.baseStockUnit].filter(Boolean)));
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

export function computeBaseQtyFromUnit(product: StaffProduct, qty: number, selectedUnit: string): number {
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const unit = (selectedUnit || base).trim().toLowerCase();
  if (isPackageUnitClient(unit, product.packageType)) {
    return Math.round(qty * computeBaseUnitsPerPackageClient(product) * 1_000_000) / 1_000_000;
  }
  if (!unit || unit === base) return qty;
  if (base === 'kg' && ['g', 'gram', 'grams'].includes(unit)) return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (base === 'g' && ['kg', 'kgs'].includes(unit)) return Math.round(qty * 1000 * 1_000_000) / 1_000_000;
  if (base === 'l' && unit === 'ml') return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (base === 'ml' && ['l', 'ltr', 'litre', 'litres'].includes(unit)) return Math.round(qty * 1000 * 1_000_000) / 1_000_000;
  if (product.packSize && product.packSize > 0) return Math.round(qty * computeBaseUnitsPerPackageClient(product) * 1_000_000) / 1_000_000;
  return qty;
}

export function validateLineItemInput(item: BillingLineItem): string | null {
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
        return `"${item.product.name}" is sealed-pack only; sell in whole ${getDefaultPackageUnit(item.product)}(s).`;
      }
    }
  }
  const baseQty = computeBaseQtyFromUnit(item.product, qty, item.unit);
  const avail = getSellableStock(item.product);
  if (avail <= 0 && (item.product.expiredStockQuantity ?? 0) > 0) {
    return `"${item.product.name}" has only expired stock and cannot be sold (FEFO).`;
  }
  if (baseQty > avail) {
    return `Insufficient non-expired stock for "${item.product.name}". Available: ${avail} ${item.product.baseStockUnit}.`;
  }
  if (item.product.billingEligible === false) {
    return `"${item.product.name}" requires Owner pricing/tax approval before billing.`;
  }
  return null;
}

/** Preview line amount in paise using package-based default & proportional loose conversion (server remains source of truth). */
export function previewLineEstimatePaise(
  item: BillingLineItem,
  billingMode: 'cash' | 'credit' = 'cash'
): {
  baseQty: number;
  ratePaise: number;
  unitRatePaise: number;
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const baseQty = computeBaseQtyFromUnit(item.product, qty, item.unit);
  const { packageRatePaise, factor } = getPackageAndUnitRatesPaise(item.product, billingMode);
  const pkgQty = factor > 0 ? baseQty / factor : qty;
  const grossPaise = Math.round(packageRatePaise * pkgQty);
  const unitRatePaise = qty > 0 ? Math.round(grossPaise / qty) : packageRatePaise;
  const gstPct = Number(item.product.gstRate || 0);
  const hasDualModeRate =
    billingMode === 'credit'
      ? item.product.creditSellingRatePerPackagePaise != null || item.product.creditSellingRatePaise != null
      : item.product.cashSellingRatePerPackagePaise != null || item.product.cashSellingRatePaise != null;
  if (hasDualModeRate || item.product.gstInclusive !== false) {
    const taxablePaise = gstPct > 0 ? Math.round((grossPaise * 100) / (100 + gstPct)) : grossPaise;
    const gstPaise = grossPaise - taxablePaise;
    return { baseQty, ratePaise: packageRatePaise, unitRatePaise, taxablePaise, gstPaise, totalPaise: grossPaise };
  }
  const gstPaise = Math.round((grossPaise * gstPct) / 100);
  return { baseQty, ratePaise: packageRatePaise, unitRatePaise, taxablePaise: grossPaise, gstPaise, totalPaise: grossPaise + gstPaise };
}

export function generateIdempotencyKey(prefix = 'staff-bill'): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rnd}`;
}
