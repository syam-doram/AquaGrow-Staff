export interface BuyerSelectOption {
  _id: string;
  buyerCode?: string;
  buyerName: string;
  companyName?: string;
  mobileNumber?: string;
  location?: string;
  isActive?: boolean;
}

export function normalizeBuyerOptionsResponse(payload: any): BuyerSelectOption[] {
  const rawList = Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.buyers)
      ? payload.buyers
      : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
          ? payload
          : [];

  return rawList
    .filter((b: any) => b && (b._id || b.id))
    .map((b: any) => ({
      _id: String(b._id || b.id),
      buyerCode: b.buyerCode ? String(b.buyerCode) : undefined,
      buyerName: String(b.buyerName || b.name || 'Unnamed Buyer'),
      companyName: b.companyName ? String(b.companyName) : undefined,
      mobileNumber: b.mobileNumber ? String(b.mobileNumber) : undefined,
      location: b.location ? String(b.location) : undefined,
      isActive: b.isActive !== false,
    }));
}

export function mergePreservedBuyerOptions(
  buyers: BuyerSelectOption[],
  historicalBuyer?: BuyerSelectOption | null,
  includeInactive = false
): BuyerSelectOption[] {
  const base = includeInactive ? buyers : buyers.filter((b) => b.isActive !== false);
  if (!historicalBuyer || !historicalBuyer._id) return base;
  if (base.some((b) => b._id === String(historicalBuyer._id))) return base;
  return [
    {
      ...historicalBuyer,
      _id: String(historicalBuyer._id),
      isActive: historicalBuyer.isActive ?? false,
    },
    ...base,
  ];
}

export function filterBuyerOptions(buyers: BuyerSelectOption[], query: string): BuyerSelectOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return buyers;
  return buyers.filter((b) =>
    [b.buyerCode, b.buyerName, b.companyName, b.mobileNumber, b.location]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  );
}

export function normalizeMobileDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function hasBuyerSelectionForTargets(params: {
  buyerMode: 'registered' | 'external';
  buyerId?: string;
  externalBuyerName?: string;
  externalBuyerMobile?: string;
}): boolean {
  if (params.buyerMode === 'registered') {
    return Boolean(String(params.buyerId || '').trim());
  }
  return Boolean(
    normalizeMobileDigits(params.externalBuyerMobile) || String(params.externalBuyerName || '').trim()
  );
}

export function filterReceivablesForBuyer<T extends Record<string, any>>(params: {
  receivables: T[];
  buyerMode: 'registered' | 'external';
  buyerId?: string;
  externalBuyerName?: string;
  externalBuyerMobile?: string;
}): T[] {
  const { receivables, buyerMode, buyerId, externalBuyerName, externalBuyerMobile } = params;
  if (buyerMode === 'registered') {
    const cleanId = String(buyerId || '').trim();
    if (!cleanId) return [];
    return receivables.filter((r) => String(r.buyerId || '') === cleanId);
  }

  const extMob = normalizeMobileDigits(externalBuyerMobile);
  const extName = String(externalBuyerName || '').trim().toLowerCase();
  if (!extMob && !extName) return [];

  return receivables.filter((r) => {
    if (r.buyerId) return false;
    const rMob = normalizeMobileDigits(r.buyerMobile || r.externalBuyerMobile);
    const rName = String(r.buyerName || r.externalBuyerName || '').trim().toLowerCase();
    if (extMob) {
      if (rMob && extMob.length >= 10 && rMob.length >= 10) return rMob === extMob;
      if (rMob) return rMob.includes(extMob) || extMob.includes(rMob);
      return Boolean(extName && rName.includes(extName));
    }
    return rName.includes(extName);
  });
}
