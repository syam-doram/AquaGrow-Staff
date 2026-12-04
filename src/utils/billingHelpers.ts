export interface StaffProduct {
  _id: string;
  name: string;
  code: string;
  company: string;
  brand?: string;
  category?: string;
  hsnCode?: string;
  baseStockUnit: string;
  unit?: string;
  packSize?: number;
  mrp?: number;
  approvedSellingRate?: number;
  approvedSellingRatePaise?: number;
  sellingDiscountPercent?: number;
  gstRate?: number;
  gstInclusive?: boolean;
  allowLooseSale?: boolean;
  taxClassificationStatus?: string;
  taxVerified?: boolean;
  billingEligible?: boolean;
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

export function computeBaseQtyFromUnit(product: StaffProduct, qty: number, selectedUnit: string): number {
  const base = (product.baseStockUnit || '').trim().toLowerCase();
  const unit = (selectedUnit || base).trim().toLowerCase();
  if (!unit || unit === base) return qty;
  if (base === 'kg' && ['g', 'gram', 'grams'].includes(unit)) return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (base === 'l' && unit === 'ml') return Math.round(qty * 0.001 * 1_000_000) / 1_000_000;
  if (product.packSize && product.packSize > 0) return Math.round(qty * product.packSize * 1_000_000) / 1_000_000;
  return qty;
}

export function validateLineItemInput(item: BillingLineItem): string | null {
  const qty = Number(item.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return `Enter a valid positive quantity for ${item.product.name}.`;
  }
  if (!item.product.allowLooseSale && !Number.isInteger(qty)) {
    return `"${item.product.name}" is sealed-pack only; fractional quantities require loose-sale approval.`;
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

/** Preview line amount in paise (server remains source of truth). */
export function previewLineEstimatePaise(item: BillingLineItem): {
  baseQty: number;
  ratePaise: number;
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
} {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const baseQty = computeBaseQtyFromUnit(item.product, qty, item.unit);
  const ratePaise =
    item.product.approvedSellingRatePaise != null
      ? Number(item.product.approvedSellingRatePaise)
      : Math.round((item.product.approvedSellingRate || 0) * 100);
  const grossPaise = Math.round(ratePaise * baseQty);
  const gstPct = Number(item.product.gstRate || 0);
  if (item.product.gstInclusive !== false) {
    const taxablePaise = gstPct > 0 ? Math.round((grossPaise * 100) / (100 + gstPct)) : grossPaise;
    const gstPaise = grossPaise - taxablePaise;
    return { baseQty, ratePaise, taxablePaise, gstPaise, totalPaise: grossPaise };
  }
  const gstPaise = Math.round((grossPaise * gstPct) / 100);
  return { baseQty, ratePaise, taxablePaise: grossPaise, gstPaise, totalPaise: grossPaise + gstPaise };
}

export function generateIdempotencyKey(prefix = 'staff-bill'): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rnd}`;
}
