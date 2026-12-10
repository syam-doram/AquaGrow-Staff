import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Loader2, MapPin, Phone, RefreshCw, Search, Shield, UserCheck } from 'lucide-react';
import api from '../services/api';
import { extractApiError } from '../utils/billingHelpers';
import { useStaffI18n } from '../i18n/staffLabels';

interface PermittedBuyer {
  _id: string;
  buyerCode: string;
  buyerName: string;
  companyName?: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  contactPerson?: string;
  location?: string;
  officeAddress?: string;
  factoryAddress?: string;
  isActive: boolean;
}

const Buyers: React.FC = () => {
  const { t } = useStaffI18n();
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'true' | 'all' | 'false'>('true');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [buyers, setBuyers] = useState<PermittedBuyer[]>([]);
  const [selected, setSelected] = useState<PermittedBuyer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBuyers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/shop/buyers', {
        params: {
          q: q.trim() || undefined,
          isActive: statusFilter,
          page,
          limit: 20,
        },
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : [];
      setBuyers(items);
      setTotal(res.data?.total ?? items.length);
      setTotalPages(res.data?.totalPages ?? 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load buyers'));
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, page]);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  const inspectBuyer = async (id: string) => {
    try {
      const res = await api.get(`/shop/buyers/${id}`);
      setSelected(res.data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load buyer details'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <UserCheck size={20} className="text-emerald-400" />
            {t('buyersDirectoryTitle')}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">{t('buyersDirectorySub')}</p>
        </div>
        <button
          type="button"
          onClick={loadBuyers}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-medium text-zinc-200 transition"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
        <Shield size={14} className="shrink-0 text-amber-400" />
        <span>{t('buyersConfidentialNotice')}</span>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search by buyer name, code, phone, company or location..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-zinc-900 border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'true' | 'all' | 'false');
            setPage(1);
          }}
          className="px-3 py-2.5 rounded-xl bg-zinc-900 border border-white/10 text-sm text-zinc-200 focus:outline-none focus:border-emerald-500"
        >
          <option value="true">Active Buyers</option>
          <option value="all">All Statuses</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 size={24} className="animate-spin text-emerald-400" />
        </div>
      ) : buyers.length === 0 ? (
        <div className="py-12 text-center rounded-2xl bg-zinc-900 border border-white/8 text-xs text-zinc-400">
          No registered buyers match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {buyers.map((b) => (
            <div
              key={b._id}
              onClick={() => inspectBuyer(b._id)}
              className={`rounded-2xl border p-4 cursor-pointer transition ${
                selected?._id === b._id
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-zinc-900 border-white/8 hover:border-white/20'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono text-emerald-400">{b.buyerCode}</span>
                  <h3 className="text-sm font-semibold text-white">{b.buyerName}</h3>
                  {b.companyName && (
                    <p className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5">
                      <Building2 size={12} /> {b.companyName}
                    </p>
                  )}
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    b.isActive !== false ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {b.isActive !== false ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="mt-3 pt-2.5 border-t border-white/6 grid grid-cols-2 gap-2 text-xs text-zinc-300">
                <p className="flex items-center gap-1 font-mono">
                  <Phone size={12} className="text-zinc-500" /> {b.mobileNumber}
                </p>
                <p className="flex items-center gap-1 truncate">
                  <MapPin size={12} className="text-zinc-500 shrink-0" /> {b.location || '—'}
                </p>
              </div>
              {selected?._id === b._id && (
                <div className="mt-3 pt-2.5 border-t border-white/10 text-xs text-zinc-300 space-y-1">
                  {selected.contactPerson && <p>Contact Person: <strong className="text-white">{selected.contactPerson}</strong></p>}
                  {selected.alternateMobileNumber && <p>Alternate Mobile: <span className="font-mono">{selected.alternateMobileNumber}</span></p>}
                  {selected.officeAddress && <p>Office Address: {selected.officeAddress}</p>}
                  {selected.factoryAddress && <p>Factory Address: {selected.factoryAddress}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-zinc-400 pt-2">
          <span>Page {page} of {totalPages} ({total} buyers)</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Buyers;
