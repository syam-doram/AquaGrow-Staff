import React, { useEffect, useState } from 'react';
import { AlertCircle, FileText, Loader2, Search, X } from 'lucide-react';
import api from '../services/api';
import { extractApiError, fmtIstDate, fmtRs } from '../utils/billingHelpers';

interface ShopFarmer {
  _id: string;
  farmerCode?: string;
  name: string;
  phoneNumber: string;
  village?: string;
}

interface LedgerRow {
  type: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export default function Statement() {
  const [farmerSearch, setFarmerSearch] = useState('');
  const [farmers, setFarmers] = useState<ShopFarmer[]>([]);
  const [farmersLoading, setFarmersLoading] = useState(false);
  const [selectedFarmer, setSelectedFarmer] = useState<ShopFarmer | null>(null);
  const [showDrop, setShowDrop] = useState(false);

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [activeTab, setActiveTab] = useState<'ledger' | 'purchases'>('ledger');

  const [ledger, setLedger] = useState<{
    ledger: LedgerRow[];
    totalDebit: number;
    totalCredit: number;
    outstanding: number;
  } | null>(null);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = farmerSearch.trim();
    if (q.length < 1) {
      setFarmers([]);
      return;
    }
    const timer = setTimeout(async () => {
      setFarmersLoading(true);
      try {
        const res = await api.get('/shop/farmers', { params: { q, limit: 25 } });
        const list = Array.isArray(res.data) ? res.data : res.data?.farmers || [];
        setFarmers(list);
        setShowDrop(true);
      } catch {
        setFarmers([]);
      } finally {
        setFarmersLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [farmerSearch]);

  const fetchStatement = async () => {
    if (!selectedFarmer) {
      setError('Select a farmer / customer first');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (from) params.from = from;
      if (to) params.to = to;

      const [ledgerRes, purchaseRes] = await Promise.all([
        api.get(`/shop/farmers/${selectedFarmer._id}/ledger`, { params }),
        api.get(`/shop/farmers/${selectedFarmer._id}/purchases`, { params }),
      ]);
      setLedger(ledgerRes.data);
      setPurchases(purchaseRes.data?.invoices || purchaseRes.data?.purchases || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load statement'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <FileText size={24} className="text-zinc-300" /> Customer Ledger &amp; Statement
        </h1>
        <p className="text-zinc-500 text-sm mt-0.5">
          View date-wise purchases, receipts, and running credit balance (paise-verified ledger).
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="bg-white/4 border border-white/8 rounded-2xl p-4 space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Customer / Farmer *</label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={farmerSearch}
              onChange={(e) => {
                setFarmerSearch(e.target.value);
                if (selectedFarmer) setSelectedFarmer(null);
              }}
              onFocus={() => {
                if (farmers.length > 0) setShowDrop(true);
              }}
              placeholder="Search by name, mobile, or FRM code…"
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-emerald-500/60 transition"
            />
            {farmersLoading && (
              <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 animate-spin" />
            )}
          </div>
          {showDrop && farmers.length > 0 && (
            <div className="mt-1 bg-zinc-800 border border-white/10 rounded-xl shadow-xl max-h-48 overflow-y-auto">
              {farmers.map((f) => (
                <button
                  key={f._id}
                  type="button"
                  onClick={() => {
                    setSelectedFarmer(f);
                    setFarmerSearch(`${f.name} (${f.farmerCode || f.phoneNumber})`);
                    setShowDrop(false);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-white/8 text-sm flex items-center justify-between"
                >
                  <span className="text-white font-medium">{f.name}</span>
                  <span className="text-zinc-400 text-xs">
                    {f.farmerCode || ''} · {f.phoneNumber}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">From (IST)</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/60 transition"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">To (IST)</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/60 transition"
            />
          </div>
        </div>

        <button
          onClick={fetchStatement}
          disabled={loading || !selectedFarmer}
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-zinc-950 font-semibold rounded-xl text-sm transition"
        >
          {loading && <Loader2 size={15} className="animate-spin" />}
          {loading ? 'Loading…' : 'View Statement & Purchases'}
        </button>
      </div>

      {ledger && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white/4 border border-white/8 rounded-2xl p-4 text-center">
              <p className="text-xs text-zinc-500 mb-1">Total Billed</p>
              <p className="text-lg font-bold text-blue-400">{fmtRs(ledger.totalDebit)}</p>
            </div>
            <div className="bg-white/4 border border-white/8 rounded-2xl p-4 text-center">
              <p className="text-xs text-zinc-500 mb-1">Total Paid</p>
              <p className="text-lg font-bold text-emerald-400">{fmtRs(ledger.totalCredit)}</p>
            </div>
            <div
              className={`border rounded-2xl p-4 text-center ${
                ledger.outstanding > 0
                  ? 'bg-red-500/10 border-red-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/20'
              }`}
            >
              <p className="text-xs text-zinc-500 mb-1">Outstanding</p>
              <p
                className={`text-lg font-bold ${
                  ledger.outstanding > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {fmtRs(ledger.outstanding)}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                activeTab === 'ledger'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/5 text-zinc-400 border-white/10'
              }`}
            >
              Ledger Entries ({ledger.ledger?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('purchases')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                activeTab === 'purchases'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/5 text-zinc-400 border-white/10'
              }`}
            >
              Purchase History ({purchases.length})
            </button>
          </div>

          {activeTab === 'ledger' ? (
            !ledger.ledger || ledger.ledger.length === 0 ? (
              <p className="text-center text-zinc-500 py-8 text-sm">No ledger entries in this period.</p>
            ) : (
              <div className="bg-white/4 border border-white/8 rounded-2xl overflow-hidden">
                <div className="grid grid-cols-5 px-4 py-3 bg-white/4 text-xs font-semibold text-zinc-500 uppercase tracking-widest border-b border-white/8">
                  <span className="col-span-2">Description</span>
                  <span className="text-right">Debit</span>
                  <span className="text-right">Credit</span>
                  <span className="text-right">Balance</span>
                </div>
                {ledger.ledger.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-5 items-center px-4 py-3 border-b border-white/5 hover:bg-white/4 text-sm"
                  >
                    <div className="col-span-2">
                      <p className="text-white font-medium text-xs">{row.description}</p>
                      <p className="text-zinc-500 text-[10px]">{fmtIstDate(row.date)}</p>
                    </div>
                    <span className="text-right text-xs text-blue-400">
                      {row.debit > 0 ? fmtRs(row.debit) : '—'}
                    </span>
                    <span className="text-right text-xs text-emerald-400">
                      {row.credit > 0 ? fmtRs(row.credit) : '—'}
                    </span>
                    <span
                      className={`text-right text-xs font-semibold ${
                        row.balance > 0 ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {fmtRs(row.balance)}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : purchases.length === 0 ? (
            <p className="text-center text-zinc-500 py-8 text-sm">No purchase invoices in this period.</p>
          ) : (
            <div className="space-y-2">
              {purchases.map((inv: any) => (
                <div
                  key={inv._id}
                  className="bg-white/4 border border-white/8 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-400">{inv.invoiceNumber}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                        {inv.paymentMode}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {fmtIstDate(inv.createdAt)} · {(inv.items || []).map((it: any) => `${it.productName} x${it.quantity}`).join(', ')}
                    </p>
                  </div>
                  <div className="text-sm font-bold text-white">{fmtRs(inv.totalAmount)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
