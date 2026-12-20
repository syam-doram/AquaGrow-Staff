import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AdditionalDiscountMode,
  BillingLineItem,
  StaffCartSummaryResult,
  StaffProduct,
  computeBaseQtyFromUnit,
  fmtPaise,
  fmtRs,
  formatAvailableStockDisplay,
  formatExpiredStockDisplay,
  formatPackDescriptor,
  formatPackageLabel,
  formatQtyNumber,
  getCompatibleBillingUnits,
  getDefaultPackageUnit,
  getLineSellingTaxBasis,
  getPackageAndUnitRatesPaise,
  getProductBillingStatus,
  isLooseMeasurementUnit,
  isPackageUnitClient,
  isValidStockUnit,
  normalizeDisplayUnit,
  previewLineEstimatePaise,
  validateLineItemInput,
} from '../utils/billingHelpers';
import { useStaffI18n } from '../i18n/staffLabels';

interface Props {
  products: StaffProduct[];
  items: BillingLineItem[];
  billingMode?: 'cash' | 'credit';
  onAddProduct: (product: StaffProduct) => void;
  onUpdateQty: (idx: number, qty: string) => void;
  onUpdateUnit: (idx: number, unit: string) => void;
  onUpdateDiscount?: (idx: number, mode: AdditionalDiscountMode, value: string) => void;
  summaryLines?: StaffCartSummaryResult['lines'];
  onRemoveItem: (idx: number) => void;
}

export const ProductSelectorCard: React.FC<Props> = ({
  products,
  items,
  billingMode = 'cash',
  onAddProduct,
  onUpdateQty,
  onUpdateUnit,
  onUpdateDiscount,
  summaryLines,
  onRemoveItem,
}) => {
  const { t } = useStaffI18n();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.company || '').toLowerCase().includes(q)
    );
  }, [products, search]);

  const handleSelect = (p: StaffProduct) => {
    onAddProduct(p);
    setSearch('');
    setOpen(false);
  };

  return (
    <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest flex items-center gap-1.5">
          <Package size={13} className="text-emerald-400" />
          {t('productsSection')}
        </label>
        <span className="text-[11px] text-zinc-500">
          {billingMode === 'credit' ? 'Approved Credit Selling Rate' : 'Approved Cash Selling Rate'} · Server-verified FEFO
        </span>
      </div>

      {/* Product search dropdown */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t('searchProductPlaceholder')}
          data-testid="product-search-input"
          className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-emerald-500/60 transition"
        />

        {open && (
          <div className="absolute z-30 w-full mt-1 bg-zinc-900 border border-white/15 rounded-xl shadow-2xl max-h-72 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-zinc-500">No matching products found</div>
            ) : (
              filtered.slice(0, 25).map((p) => {
                const status = getProductBillingStatus(p, billingMode);
                const stockDisplay = formatAvailableStockDisplay(p);
                const packDesc = formatPackDescriptor(p);
                const expiredDisplay = formatExpiredStockDisplay(p);
                const disabled = !status.enabled;
                const { packageRatePaise, baseUnitRatePaise, packageUnit, factor } = status;
                const cleanBaseUnit = normalizeDisplayUnit(p.baseStockUnit);

                return (
                  <button
                    key={p._id}
                    type="button"
                    data-testid={`product-option-${p.code}`}
                    disabled={disabled}
                    onClick={() => handleSelect(p)}
                    className={`w-full text-left px-4 py-3 border-b border-white/5 last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                      disabled ? 'opacity-65 cursor-not-allowed bg-white/[0.02]' : 'hover:bg-white/8'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-white font-semibold text-sm">{p.name}</span>
                        <span className="text-[11px] font-mono text-zinc-500">{p.code}</span>
                        {(p.brand || p.company) && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/6 text-zinc-300">
                            {p.brand || p.company}
                          </span>
                        )}
                        {p.allowLooseSale ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/20">
                            Loose Allowed
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-700/60 text-zinc-400">
                            Sealed {packageUnit}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Pack: {packDesc}</span>
                        <span
                          className={
                            status.sellable <= 0
                              ? 'text-red-400 font-medium'
                              : stockDisplay.hasInvalidUnit
                                ? 'text-amber-300 font-medium'
                                : 'text-emerald-400'
                          }
                        >
                          Stock: {stockDisplay.displayText}
                        </span>
                        {expiredDisplay && (
                          <span className="text-amber-400">
                            Expired excluded: {expiredDisplay}
                          </span>
                        )}
                        <span>
                          GST {p.gstRate ?? 0}% ({getLineSellingTaxBasis(p, billingMode) === 'exclusive' ? 'Excl.' : 'Incl.'})
                        </span>
                        {p.mrp != null && <span>MRP: {fmtRs(p.mrp)}</span>}
                      </div>
                      {disabled && status.reasons.length > 0 && (
                        <div
                          data-testid={`product-disabled-reasons-${p.code}`}
                          className="mt-1.5 flex items-center gap-1.5 flex-wrap"
                        >
                          {status.reasons.map((reason) => (
                            <span
                              key={reason}
                              title={reason === 'Invalid Product Configuration' && status.configInvalidReason ? status.configInvalidReason : undefined}
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                reason === 'Invalid Product Configuration'
                                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                  : reason === 'Expired Stock' || reason === 'Out of Stock'
                                    ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              <AlertTriangle size={10} />{' '}
                              {reason === 'Invalid Product Configuration' && status.configInvalidReason
                                ? `Invalid Config: ${status.configInvalidReason}`
                                : reason}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-semibold text-sm ${
                          packageRatePaise > 0 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {packageRatePaise > 0
                          ? `${fmtPaise(packageRatePaise)}/${packageUnit}`
                          : billingMode === 'credit'
                            ? 'Credit Rate Not Approved'
                            : 'Cash Rate Not Approved'}
                      </span>
                      {p.allowLooseSale &&
                        packageRatePaise > 0 &&
                        factor > 0 &&
                        cleanBaseUnit &&
                        isLooseMeasurementUnit(cleanBaseUnit) && (
                          <span className="block text-[10px] text-sky-300">
                            {fmtPaise(baseUnitRatePaise)}/{cleanBaseUnit} loose
                          </span>
                        )}
                      {!disabled && (
                        <span className="block text-[10px] text-zinc-500 mt-0.5">
                          <Plus size={10} className="inline" /> Add to bill
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Selected Line Items Responsive Table */}
      {items.length === 0 ? (
        <div className="staff-empty-state rounded-xl border border-dashed border-white/10 text-center text-zinc-500">
          <Package size={32} className="mx-auto mb-3 text-zinc-400" />
          <p className="font-semibold text-base text-white">No products added</p>
          <p className="mt-1 text-sm">Search above to add products to this bill. Default quantity: 1 package.</p>
        </div>
      ) : (
        <div className="border border-white/10 rounded-xl overflow-x-auto">
          <table className="staff-cart-table w-full text-xs text-left min-w-[780px]">
            <thead className="bg-white/5 text-zinc-400 uppercase text-[10px]">
              <tr>
                <th className="px-2.5 py-2">Product / Pack</th>
                <th className="px-2 py-2">Stock</th>
                <th className="px-2 py-2 text-right">MRP</th>
                <th className="px-2 py-2 text-right">Approved Rate</th>
                <th className="px-2 py-2">Qty &amp; Unit</th>
                <th className="px-2 py-2">Addl Disc</th>
                <th className="px-2 py-2 text-right">Final Rate</th>
                <th className="px-2 py-2 text-right">GST %</th>
                <th className="px-2 py-2 text-right">Line Total</th>
                <th className="px-2 py-2 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {items.map((item, idx) => {
                const p = item.product;
                const stockDisplay = formatAvailableStockDisplay(p);
                const packDesc = formatPackDescriptor(p);
                const packageUnit = getDefaultPackageUnit(p);
                const unitOptions = getCompatibleBillingUnits(p);
                const { packageRatePaise } = getPackageAndUnitRatesPaise(p, billingMode);
                const est = previewLineEstimatePaise(item, billingMode);
                void summaryLines;
                const finalRatePaise = est.unitRatePaise;
                const finalLineTotalPaise = est.totalPaise;
                const totalDiscLinePaise = est.productDiscountPaise;
                const err = validateLineItemInput(item, billingMode);
                const qtyNum = Number(item.quantity) || 0;
                const baseEquivalent = computeBaseQtyFromUnit(p, qtyNum, item.unit);
                const cleanBaseUnit = normalizeDisplayUnit(p.baseStockUnit);
                const showLooseDeduction =
                  isValidStockUnit(p.baseStockUnit) &&
                  cleanBaseUnit !== null &&
                  isLooseMeasurementUnit(cleanBaseUnit) &&
                  (Boolean(p.allowLooseSale) || !isPackageUnitClient(item.unit, p.packageType));
                const taxBasisLabel = getLineSellingTaxBasis(p, billingMode) === 'exclusive' ? 'Excl. GST' : 'Incl. GST';
                const discMode = item.discountMode || 'none';
                const discVal = item.discountValue || '';

                return (
                  <React.Fragment key={p._id}>
                    <tr
                      data-testid={`line-item-${p.code}`}
                      className={err ? 'bg-red-500/8' : 'hover:bg-white/[0.02]'}
                    >
                      <td data-label="Product / Pack" className="px-2.5 py-2.5 align-top">
                        <div className="font-semibold text-white">{p.name}</div>
                        <div className="text-[10px] text-zinc-400">
                          {p.code} · {packDesc}
                          {p.hsnCode ? ` · HSN ${p.hsnCode}` : ''}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          Deduct: {showLooseDeduction
                            ? `${formatQtyNumber(baseEquivalent)} ${cleanBaseUnit}`
                            : `${formatQtyNumber(qtyNum)} ${formatPackageLabel(packageUnit, qtyNum)}`}
                        </div>
                      </td>
                      <td data-label="Available stock" className="px-2 py-2.5 align-top text-zinc-300 whitespace-nowrap">
                        {stockDisplay.displayText}
                      </td>
                      <td data-label="MRP" className="px-2 py-2.5 align-top text-right text-zinc-400 whitespace-nowrap">
                        {p.mrpPerPackagePaise ? fmtPaise(p.mrpPerPackagePaise) : p.mrp != null ? fmtRs(p.mrp) : '—'}
                      </td>
                      <td data-label="Approved rate" className="px-2 py-2.5 align-top text-right whitespace-nowrap">
                        <div className="text-zinc-100 font-medium">
                          {fmtPaise(packageRatePaise)}/{packageUnit}
                        </div>
                        <div className="text-[10px] text-zinc-500">{taxBasisLabel}</div>
                      </td>
                      <td data-label="Quantity & unit" className="px-2 py-2.5 align-top">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={p.allowLooseSale ? '0.01' : '1'}
                            step={p.allowLooseSale ? 'any' : '1'}
                            value={item.quantity}
                            onChange={(e) => onUpdateQty(idx, e.target.value)}
                            data-testid={`qty-input-${p.code}`}
                            className="w-16 bg-white/8 border border-white/15 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-emerald-500"
                          />
                          <select
                            value={item.unit}
                            onChange={(e) => onUpdateUnit(idx, e.target.value)}
                            data-testid={`unit-select-${p.code}`}
                            className="bg-zinc-900 border border-white/15 rounded-lg px-1.5 py-1 text-xs text-white outline-none focus:border-emerald-500"
                          >
                            {unitOptions.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td data-label="Additional discount" className="px-2 py-2.5 align-top">
                        {onUpdateDiscount ? (
                          <div className="flex items-center gap-1">
                            <select
                              value={discMode}
                              onChange={(e) => {
                                const m = e.target.value as AdditionalDiscountMode;
                                onUpdateDiscount(idx, m, m === 'none' ? '' : discVal);
                              }}
                              data-testid={`disc-mode-${p.code}`}
                              className="bg-zinc-900 border border-white/15 rounded-lg px-1.5 py-1 text-[11px] text-white outline-none focus:border-amber-500"
                            >
                              <option value="none">—</option>
                              <option value="percent">%</option>
                              <option value="amount">₹</option>
                            </select>
                            <input
                              type="number"
                              min="0"
                              max={discMode === 'percent' ? '100' : undefined}
                              step="0.01"
                              disabled={discMode === 'none'}
                              value={discVal}
                              onChange={(e) => onUpdateDiscount(idx, discMode, e.target.value)}
                              placeholder="0"
                              data-testid={`disc-val-${p.code}`}
                              className="w-16 bg-white/8 border border-white/15 rounded-lg px-1.5 py-1 text-xs text-white disabled:opacity-35 outline-none focus:border-amber-500"
                            />
                          </div>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                        {totalDiscLinePaise > 0 && (
                          <div className="text-[10px] text-amber-300 mt-0.5">-{fmtPaise(totalDiscLinePaise)}</div>
                        )}
                      </td>
                      <td data-label="Final rate" className="px-2 py-2.5 align-top text-right text-zinc-200 whitespace-nowrap">
                        {fmtPaise(finalRatePaise)}
                      </td>
                      <td data-label="GST" className="px-2 py-2.5 align-top text-right text-zinc-400 whitespace-nowrap">
                        {p.gstRate ?? 0}%
                      </td>
                      <td data-label="Line total"
                        data-testid={`line-total-${p.code}`}
                        className="px-2 py-2.5 align-top text-right font-bold text-emerald-400 whitespace-nowrap"
                      >
                        {fmtPaise(finalLineTotalPaise)}
                      </td>
                      <td data-label="Remove item" className="px-2 py-2.5 align-top text-center">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(idx)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition"
                          aria-label={`Remove ${p.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                    {err && (
                      <tr>
                        <td colSpan={10} className="px-2.5 py-1.5 bg-red-500/10 text-red-400 text-xs">
                          <span data-testid={`line-error-${p.code}`} className="inline-flex items-center gap-1.5">
                            <AlertTriangle size={12} /> {err}
                          </span>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
