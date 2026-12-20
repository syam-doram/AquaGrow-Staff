import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Package, Search, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import {
  fmtPaise,
  formatAvailableStockDisplay,
  formatExpiredStockDisplay,
  formatPackDescriptor,
  getPackageAndUnitRatesPaise,
  getProductBillingStatus,
  isLooseMeasurementUnit,
  normalizeDisplayUnit,
} from '../utils/billingHelpers';

interface Product {
  _id: string;
  name: string;
  code: string;
  company: string;
  category: string;
  baseStockUnit: string;
  packSize?: number;
  mrp?: number;
  approvedSellingRate?: number;
  sellingDiscountPercent?: number;
  isActive: boolean;
}

const CATEGORIES = ['All', 'Feed', 'Medicine', 'Minerals', 'Chemical', 'Equipment', 'Packaging', 'Other'];

const ProductList: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const load = () => {
    setLoading(true);
    setError(null);
    api.get<Product[]>('/products')
      .then(r => setProducts(r.data))
      .catch(() => setError('Failed to load products'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = products.filter(p => {
    const matchesSearch = !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.company.toLowerCase().includes(search.toLowerCase());
    const matchesCat = category === 'All' || p.category === category;
    return matchesSearch && matchesCat;
  });

  const fmtRs = (v?: number) => v ? `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Package size={24} className="text-blue-400" /> Products
          </h1>
          <p className="text-zinc-500 text-sm mt-0.5">Approved selling rates set by owner</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 px-4 py-2 border border-white/10 bg-white/4 text-zinc-500 hover:text-white hover:bg-white/8 rounded-xl transition">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="staff-product-filters bg-white/4 border border-white/8 rounded-2xl p-4">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, code, company…"
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-emerald-500/60 transition"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                category === cat
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white/5 text-zinc-400 hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="animate-spin text-emerald-400" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="staff-empty-state bg-white/4 border border-white/8 rounded-2xl">
          <Package size={36} className="mx-auto text-zinc-400 mb-3" />
          <h2 className="text-lg font-semibold text-white">{products.length ? 'No matching products' : 'No products available yet'}</h2>
          <p className="text-sm text-zinc-500 mt-1">{products.length ? 'Try another search or category.' : 'Products and approved selling rates will appear after the owner adds them.'}</p>
          {products.length > 0 && <button type="button" onClick={() => { setSearch(''); setCategory('All'); }} className="mt-4 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm font-medium">Clear filters</button>}
        </div>
      ) : (
        <div className="staff-product-grid">
          {filtered.map((p: any) => {
            const stockDisplay = formatAvailableStockDisplay(p);
            const expiredDisplay = formatExpiredStockDisplay(p);
            const packDesc = formatPackDescriptor(p);
            const cashStatus = getProductBillingStatus(p, 'cash');
            const creditStatus = getProductBillingStatus(p, 'credit');
            const { packageRatePaise: cashPkgPaise, baseUnitRatePaise: cashUnitPaise, packageUnit, factor } = getPackageAndUnitRatesPaise(p, 'cash');
            const { packageRatePaise: creditPkgPaise, baseUnitRatePaise: creditUnitPaise } = getPackageAndUnitRatesPaise(p, 'credit');
            const cleanBaseUnit = normalizeDisplayUnit(p.baseStockUnit);
            const showLooseRates = Boolean(
              p.allowLooseSale &&
                (cashPkgPaise > 0 || creditPkgPaise > 0) &&
                factor > 0 &&
                cleanBaseUnit &&
                isLooseMeasurementUnit(cleanBaseUnit)
            );
            return (
            <div key={p._id} className="bg-white/4 border border-white/8 rounded-2xl p-4 hover:border-white/16 transition">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-white text-sm truncate">{p.name}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">{p.brand || p.company} · {p.code}</p>
                </div>
                <span className={`shrink-0 ml-2 px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                  p.category === 'Feed'     ? 'bg-orange-500/20 text-orange-400' :
                  p.category === 'Medicine' ? 'bg-red-500/20 text-red-400' :
                  p.category === 'Minerals' ? 'bg-blue-500/20 text-blue-400' :
                  p.category === 'Chemical' ? 'bg-purple-500/20 text-purple-400' :
                  'bg-zinc-500/20 text-zinc-400'
                }`}>
                  {p.category}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                  stockDisplay.sellable > 0
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                    : 'bg-red-500/15 text-red-300 border-red-500/25'
                }`}>
                  Stock: {stockDisplay.displayText}
                </span>
                {expiredDisplay && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
                    Expired excl: {expiredDisplay}
                  </span>
                )}
                <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                  p.allowLooseSale
                    ? 'bg-blue-500/15 text-blue-300 border-blue-500/25'
                    : 'bg-white/5 text-zinc-400 border-white/10'
                }`}>
                  {p.allowLooseSale ? 'Loose Sale OK' : 'Sealed Only'}
                </span>
                {(cashStatus.reasons.includes('Invalid Product Configuration') || creditStatus.reasons.includes('Invalid Product Configuration')) && (
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25"
                    title={cashStatus.configInvalidReason || creditStatus.configInvalidReason || undefined}
                  >
                    Invalid Product Configuration{cashStatus.configInvalidReason ? ` — ${cashStatus.configInvalidReason}` : ''}
                  </span>
                )}
              </div>

              <div className="border-t border-white/6 pt-3 mt-2 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-500">Pack</span>
                  <span className="text-xs text-zinc-300">{packDesc}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-500">
                    Cash Rate / {packageUnit} ({p.sellingTaxBasis === 'exclusive' || (p.cashSellingRatePaise == null && p.gstInclusive === false) ? 'GST Excl.' : 'GST Incl.'})
                  </span>
                  {cashPkgPaise > 0
                    ? <span className="text-sm font-bold text-emerald-400">{fmtPaise(cashPkgPaise)} / {packageUnit}</span>
                    : <span className="text-xs text-amber-400 font-medium">Cash Rate Not Approved</span>
                  }
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-500">
                    Credit Rate / {packageUnit} ({p.sellingTaxBasis === 'exclusive' || (p.creditSellingRatePaise == null && p.gstInclusive === false) ? 'GST Excl.' : 'GST Incl.'})
                  </span>
                  {creditPkgPaise > 0
                    ? <span className="text-sm font-bold text-amber-300">{fmtPaise(creditPkgPaise)} / {packageUnit}</span>
                    : <span className="text-xs text-amber-400 font-medium">Credit Rate Not Approved</span>
                  }
                </div>
                {showLooseRates && cleanBaseUnit && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-zinc-500">Loose / {cleanBaseUnit}</span>
                    <span className="text-xs font-semibold text-sky-300">
                      Cash {fmtPaise(cashUnitPaise)} · Credit {fmtPaise(creditUnitPaise)}
                    </span>
                  </div>
                )}
                {p.hsnCode && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-zinc-500">HSN / GST</span>
                    <span className="text-xs text-zinc-400">{p.hsnCode} · {p.gstRate ?? 0}%</span>
                  </div>
                )}
                {p.mrp && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-zinc-500">MRP</span>
                    <span className="text-xs text-zinc-400">{fmtRs(p.mrp)}</span>
                  </div>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-zinc-600 text-center pt-2">
        {filtered.length} of {products.length} products shown · Purchase costs, discounts, profit and margins are confidential
      </p>
    </div>
  );
};

export default ProductList;
