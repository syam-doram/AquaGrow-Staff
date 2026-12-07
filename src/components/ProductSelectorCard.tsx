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
  BillingLineItem,
  StaffProduct,
  computeBaseQtyFromUnit,
  fmtPaise,
  fmtRs,
  getCompatibleBillingUnits,
  getDefaultPackageUnit,
  getPackageAndUnitRatesPaise,
  getSellableStock,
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
  onRemoveItem: (idx: number) => void;
}

export const ProductSelectorCard: React.FC<Props> = ({
  products,
  items,
  billingMode = 'cash',
  onAddProduct,
  onUpdateQty,
  onUpdateUnit,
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
          {billingMode === 'credit' ? 'Approved Credit Selling Rate (GST Incl.)' : 'Approved Cash Selling Rate (GST Incl.)'} · Server-verified FEFO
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
                const sellable = getSellableStock(p);
                const expired = Number(p.expiredStockQuantity || 0);
                const blocked = p.billingEligible === false;
                const noValidStock = sellable <= 0;
                const disabled = blocked || noValidStock;
                const { packageRatePaise, baseUnitRatePaise, packageUnit, factor } = getPackageAndUnitRatesPaise(p, billingMode);
                const pkgsAvail = factor > 0 ? Math.round((sellable / factor) * 100) / 100 : sellable;

                return (
                  <button
                    key={p._id}
                    type="button"
                    data-testid={`product-option-${p.code}`}
                    disabled={disabled}
                    onClick={() => handleSelect(p)}
                    className={`w-full text-left px-4 py-3 border-b border-white/5 last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                      disabled ? 'opacity-50 cursor-not-allowed bg-white/[0.02]' : 'hover:bg-white/8'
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
                        <span>
                          Pack: {packageUnit} ({p.packSize || 1} {p.unit || p.baseStockUnit})
                        </span>
                        <span className={noValidStock ? 'text-red-400 font-medium' : 'text-emerald-400'}>
                          Stock: {pkgsAvail} {packageUnit} ({sellable} {p.baseStockUnit})
                        </span>
                        {expired > 0 && (
                          <span className="text-amber-400">
                            Expired excluded: {expired} {p.baseStockUnit}
                          </span>
                        )}
                        <span>GST {p.gstRate ?? 0}% ({p.gstInclusive !== false ? 'Incl.' : 'Excl.'})</span>
                      </div>
                      {blocked && (
                        <p className="text-[11px] text-amber-400 mt-1 flex items-center gap-1">
                          <AlertTriangle size={11} /> Owner pricing/tax review required before billing
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-emerald-400 font-semibold text-sm">
                        {packageRatePaise > 0 ? `${fmtPaise(packageRatePaise)}/${packageUnit}` : 'Unpriced'}
                      </span>
                      {p.allowLooseSale && packageRatePaise > 0 && factor > 0 && (
                        <span className="block text-[10px] text-sky-300">
                          {fmtPaise(baseUnitRatePaise)}/{p.baseStockUnit} loose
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

      {/* Selected Line Items */}
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
          Search and add products above. Default billing unit is sealed package (Qty = 1).
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const p = item.product;
            const sellable = getSellableStock(p);
            const packageUnit = getDefaultPackageUnit(p);
            const unitOptions = getCompatibleBillingUnits(p);
            const { packageRatePaise } = getPackageAndUnitRatesPaise(p, billingMode);
            const est = previewLineEstimatePaise(item, billingMode);
            const err = validateLineItemInput(item);
            const qtyNum = Number(item.quantity) || 0;
            const baseEquivalent = computeBaseQtyFromUnit(p, qtyNum, item.unit);
            const hasUsage = Boolean(
              p.usageInstructions &&
                (p.usageInstructions.dosage ||
                  p.usageInstructions.timing ||
                  p.usageInstructions.applicationMethod ||
                  p.usageInstructions.precautions)
            );

            return (
              <div
                key={p._id}
                data-testid={`line-item-${p.code}`}
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  err ? 'bg-red-500/5 border-red-500/30' : 'bg-white/4 border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white">{p.name}</span>
                      <span className="text-[11px] text-zinc-400">
                        ({p.brand || p.company})
                      </span>
                      {hasUsage && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 size={10} /> Usage Guide
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Pkg Rate: {fmtPaise(packageRatePaise)}/{packageUnit} ({p.packSize || 1} {p.unit || p.baseStockUnit}) · Avail: {sellable} {p.baseStockUnit} · GST {p.gstRate ?? 0}% · HSN {p.hsnCode || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition"
                    aria-label={`Remove ${p.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] text-zinc-400 uppercase mb-1">
                      Quantity {p.allowLooseSale ? '(Loose OK)' : '(Whole Pkgs)'}
                    </label>
                    <input
                      type="number"
                      min={p.allowLooseSale ? '0.01' : '1'}
                      step={p.allowLooseSale ? 'any' : '1'}
                      value={item.quantity}
                      onChange={(e) => onUpdateQty(idx, e.target.value)}
                      data-testid={`qty-input-${p.code}`}
                      className="w-full bg-white/8 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-zinc-400 uppercase mb-1">Unit</label>
                    <select
                      value={item.unit}
                      onChange={(e) => onUpdateUnit(idx, e.target.value)}
                      data-testid={`unit-select-${p.code}`}
                      className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                    >
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-zinc-400">
                    <span className="block text-[10px] uppercase text-zinc-500">Stock Deducted</span>
                    <span className="text-zinc-200 font-medium">
                      {baseEquivalent} {p.baseStockUnit}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="block text-[10px] uppercase text-zinc-500">Line Est.</span>
                    <span className="text-sm font-bold text-emerald-400">
                      {fmtRs(est.totalPaise / 100)}
                    </span>
                  </div>
                </div>

                {err && (
                  <p data-testid={`line-error-${p.code}`} className="text-xs text-red-400 flex items-center gap-1.5">
                    <AlertTriangle size={12} className="shrink-0" /> {err}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
