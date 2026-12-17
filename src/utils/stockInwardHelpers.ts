export function getIstDateKey(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function formatDateDMY(raw?: string | Date | null): string {
  if (!raw) return '—';
  const dt = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export interface CascadeBrandOption {
  id: string;
  name: string;
  recordType?: string;
}

export interface CascadeProductItem {
  _id: string;
  name: string;
  code: string;
  company?: string;
  companyId?: string;
  brand?: string;
  brandId?: string;
  category: string;
  packageType?: string;
  packSize?: number;
  unit?: string;
  baseStockUnit: string;
  mrp?: number;
  hsnCode?: string;
  gstRate?: number;
  rateTaxBasis?: 'inclusive' | 'exclusive';
}

export interface StagedInvoiceLine {
  tempId: string;
  companyId?: string;
  brandName: string;
  category: string;
  productId: string;
  productCode: string;
  productName: string;
  packageType: string;
  packSize: number;
  measurementUnit: string;
  orderedPackages: number;
  previouslyReceivedPackages: number;
  pendingPackages: number;
  isOnSelectedPo: boolean;
  receivedPackages: number;
  freeQtyPackages: number;
  damagedQtyPackages: number;
  rejectedQtyPackages: number;
  batchNumber: string;
  manufactureDate?: string;
  expiryDate?: string;
  printedMrpPerPackage?: number;
  wholesaleRatePerPackage?: number;
  hsnCode?: string;
  gstPercent: number;
  taxBasis: 'inclusive' | 'exclusive';
  discountPercent: number;
  discountAmount: number;
  staffFlaggedRateMismatch?: boolean;
  staffCommercialNote?: string;
  remarks?: string;
}

const FINANCIAL_STAFF_ROLES = new Set([
  'owner',
  'super_admin',
  'admin',
  'finance_admin',
  'accountant',
  'finance',
]);

/** Returns true ONLY for Owner/Super Admin/Finance roles permitted to view or edit wholesale rates & discounts. */
export function isFinancialStaffRole(role?: string): boolean {
  return Boolean(role && FINANCIAL_STAFF_ROLES.has(role));
}

/** Filters Admin Product Master items cleanly by selected Company/Brand and Category. */
export function filterCatalogByBrandAndCategory(
  products: CascadeProductItem[],
  companies: Array<{ _id: string; name: string }>,
  selectedCompanyId: string,
  selectedCategory: string
): CascadeProductItem[] {
  const selectedComp = companies.find((c) => String(c._id) === String(selectedCompanyId));
  return products.filter((p) => {
    if (selectedCompanyId) {
      const matchesId =
        String(p.companyId || '') === String(selectedCompanyId) ||
        String(p.brandId || '') === String(selectedCompanyId);
      const matchesName =
        selectedComp?.name &&
        (String(p.company || '').trim().toLowerCase() === selectedComp.name.trim().toLowerCase() ||
          String(p.brand || '').trim().toLowerCase() === selectedComp.name.trim().toLowerCase());
      if (!matchesId && !matchesName) return false;
    }
    if (selectedCategory && String(p.category || '') !== selectedCategory) {
      return false;
    }
    return true;
  });
}

/** Collects distinct categories available under a selected Company/Brand from Admin Product Master. */
export function getCategoriesForBrand(
  products: CascadeProductItem[],
  companies: Array<{ _id: string; name: string }>,
  selectedCompanyId: string
): string[] {
  const brandProducts = filterCatalogByBrandAndCategory(products, companies, selectedCompanyId, '');
  return [...new Set(brandProducts.map((p) => p.category).filter(Boolean))].sort();
}

/** Computes real-time UI difference hints vs Product Master & PO without silently mutating either. */
export function computeLineDifferenceWarnings(params: {
  line: {
    receivedPackages: number;
    freeQtyPackages: number;
    damagedQtyPackages: number;
    rejectedQtyPackages: number;
    printedMrpPerPackage?: number;
    wholesaleRatePerPackage?: number;
    hsnCode?: string;
    gstPercent: number;
    taxBasis: 'inclusive' | 'exclusive';
    staffFlaggedRateMismatch?: boolean;
  };
  product?: CascadeProductItem | null;
  poItem?: {
    orderedPackages?: number;
    receivedPackages?: number;
    pendingPackages?: number;
    inReviewPackages?: number;
    ratePerPackage?: number;
    gstPercent?: number;
    taxBasis?: string;
    mrp?: number;
  } | null;
  cumulativeSubmittedForProduct?: number;
  isFinancial?: boolean;
}): string[] {
  const { line, product, poItem, cumulativeSubmittedForProduct, isFinancial = true } = params;
  const warnings: string[] = [];

  if (!poItem) {
    warnings.push('UNEXPECTED PRODUCT: Not on selected PO (Admin review required)');
  } else {
    const pending = Number(poItem.pendingPackages ?? Math.max(0, (poItem.orderedPackages || 0) - (poItem.receivedPackages || 0)));
    const totalThisProduct = cumulativeSubmittedForProduct ?? line.receivedPackages;
    if (totalThisProduct > pending + 0.0001) {
      warnings.push(`EXCESS QTY: Cumulative ${totalThisProduct} exceeds remaining pending ${pending}`);
    }
    if (
      isFinancial &&
      poItem.ratePerPackage != null &&
      line.wholesaleRatePerPackage != null &&
      Math.round(line.wholesaleRatePerPackage * 100) !== Math.round(poItem.ratePerPackage * 100)
    ) {
      warnings.push(`RATE MISMATCH vs PO (₹${poItem.ratePerPackage} vs ₹${line.wholesaleRatePerPackage})`);
    }
    if (
      isFinancial &&
      poItem.gstPercent != null &&
      Number(line.gstPercent) !== Number(poItem.gstPercent)
    ) {
      warnings.push(`GST % MISMATCH (${line.gstPercent}% vs PO ${poItem.gstPercent}%)`);
    }
    if (isFinancial && poItem.taxBasis && line.taxBasis !== poItem.taxBasis) {
      warnings.push(`TAX BASIS MISMATCH (${line.taxBasis} vs PO ${poItem.taxBasis})`);
    }
  }

  if (line.staffFlaggedRateMismatch) {
    warnings.push('COMMERCIAL FLAG: Marked for Admin rate/bill verification');
  }

  if (product) {
    if (
      product.mrp != null &&
      product.mrp > 0 &&
      line.printedMrpPerPackage != null &&
      line.printedMrpPerPackage > 0 &&
      Math.round(line.printedMrpPerPackage * 100) !== Math.round(product.mrp * 100)
    ) {
      warnings.push(`MRP DIFFERS from Master ₹${product.mrp}`);
    }
    if (
      product.hsnCode &&
      line.hsnCode &&
      product.hsnCode.trim().toUpperCase() !== line.hsnCode.trim().toUpperCase()
    ) {
      warnings.push(`HSN DIFFERS from Master ${product.hsnCode}`);
    }
  }

  if (line.damagedQtyPackages > 0 || line.rejectedQtyPackages > 0) {
    warnings.push(`DAMAGED/REJECTED (${line.damagedQtyPackages}/${line.rejectedQtyPackages})`);
  }

  return warnings;
}
