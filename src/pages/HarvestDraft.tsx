import React, { useState, useEffect, useRef } from 'react';
import { Sprout, AlertCircle, Loader2, CheckCircle2, X, Search, User } from 'lucide-react';
import api from '../services/api';

interface Farmer {
  _id: string;
  name: string;
  phoneNumber?: string;
}

interface CultureOption {
  _id: string;
  cultureId: string;
  cropType?: string;
  status: string;
}

interface BuyerOption {
  _id: string;
  buyerCode: string;
  buyerName: string;
  companyName?: string;
  mobileNumber: string;
  location?: string;
}

interface SubmittedDraft {
  _id: string;
  farmerId: string;
  farmerName?: string;
  cultureId?: string;
  pondId?: string;
  settlementType?: 'partial' | 'final';
  harvestArrangementType?: 'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED';
  paymentArrangement?: 'FULL_VIA_KAKATIYA' | 'CREDIT_RECOVERY_ONLY' | 'DIRECT_TO_FARMER';
  buyerCodeSnapshot?: string;
  buyerName?: string;
  externalBuyerName?: string;
  externalBuyerMobile?: string;
  externalBuyerCompany?: string;
  externalBuyerLocation?: string;
  weightKg: number;
  date: string;
  notes?: string;
  status: string;
}

const HarvestDraft: React.FC = () => {
  // Farmer search
  const [farmerQuery, setFarmerQuery] = useState('');
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [farmersLoading, setFarmersLoading] = useState(false);
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Culture, Arrangement, Conditional Buyer & Form fields (pondId strictly optional)
  const [cultures, setCultures] = useState<CultureOption[]>([]);
  const [cultureId, setCultureId] = useState('');
  const [buyers, setBuyers] = useState<BuyerOption[]>([]);
  const [harvestArrangementType, setHarvestArrangementType] = useState<'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED'>('KAKATIYA_ARRANGED');
  const [farmerBuyerMode, setFarmerBuyerMode] = useState<'external' | 'registered'>('external');
  const [buyerId, setBuyerId] = useState('');
  const [externalBuyerName, setExternalBuyerName] = useState('');
  const [externalBuyerMobile, setExternalBuyerMobile] = useState('');
  const [externalBuyerCompany, setExternalBuyerCompany] = useState('');
  const [externalBuyerLocation, setExternalBuyerLocation] = useState('');
  const [paymentArrangement, setPaymentArrangement] = useState<'FULL_VIA_KAKATIYA' | 'CREDIT_RECOVERY_ONLY' | 'DIRECT_TO_FARMER'>('FULL_VIA_KAKATIYA');
  const [settlementType, setSettlementType] = useState<'partial' | 'final'>('partial');
  const [pondId, setPondId] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // Status
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedDraft | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Load active registered buyers (permitted operational fields only)
  useEffect(() => {
    api
      .get('/shop/buyers', { params: { isActive: 'true', limit: 200 } })
      .then((res) => {
        const list = Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : [];
        setBuyers(list);
      })
      .catch(() => setBuyers([]));
  }, []);

  // Load eligible culture cycles when farmer changes
  useEffect(() => {
    if (!selectedFarmer?._id) {
      setCultures([]);
      setCultureId('');
      return;
    }
    api
      .get('/shop/cultures', { params: { farmerId: selectedFarmer._id, status: 'active', limit: 100 } })
      .then((res) => {
        const list = Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : [];
        setCultures(list);
      })
      .catch(() => setCultures([]));
  }, [selectedFarmer]);

  // Debounced farmer search
  useEffect(() => {
    if (farmerQuery.length < 2) { setFarmers([]); return; }
    const t = setTimeout(async () => {
      setFarmersLoading(true);
      try {
        const { data } = await api.get<Farmer[]>('/shop/farmers', { params: { q: farmerQuery } });
        setFarmers(Array.isArray(data) ? data : []);
        setShowDropdown(true);
      } catch {
        setFarmers([]);
      } finally {
        setFarmersLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [farmerQuery]);

  const selectFarmer = (f: Farmer) => {
    setSelectedFarmer(f);
    setFarmerQuery(f.name);
    setShowDropdown(false);
  };

  const clearFarmer = () => {
    setSelectedFarmer(null);
    setFarmerQuery('');
    setFarmers([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmer) { setError('Select a farmer from the search list'); return; }
    if (!weightKg || Number(weightKg) <= 0) { setError('Enter a valid weight in kg'); return; }
    const useRegistered = harvestArrangementType === 'KAKATIYA_ARRANGED' || farmerBuyerMode === 'registered';
    if (harvestArrangementType === 'KAKATIYA_ARRANGED' && !buyerId) {
      setError('Select an active registered buyer for Kakatiya-arranged harvest (or switch to Farmer Arranged)');
      return;
    }
    if (harvestArrangementType === 'FARMER_ARRANGED' && !useRegistered && !externalBuyerName.trim()) {
      setError('Enter the external buyer name or choose a registered buyer');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { data } = await api.post<SubmittedDraft>('/harvests', {
        farmerId:   selectedFarmer._id,
        farmerName: selectedFarmer.name,
        ...(cultureId ? { cultureId } : {}),
        harvestArrangementType,
        paymentArrangement,
        ...(useRegistered && buyerId ? { buyerId } : {}),
        ...(!useRegistered && externalBuyerName.trim()
          ? {
              externalBuyerName: externalBuyerName.trim(),
              ...(externalBuyerMobile.trim() ? { externalBuyerMobile: externalBuyerMobile.trim() } : {}),
              ...(externalBuyerCompany.trim() ? { externalBuyerCompany: externalBuyerCompany.trim() } : {}),
              ...(externalBuyerLocation.trim() ? { externalBuyerLocation: externalBuyerLocation.trim() } : {}),
            }
          : {}),
        settlementType,
        ...(pondId.trim() ? { pondId: pondId.trim() } : {}),
        weightKg:   Number(weightKg),
        date,
        notes: notes.trim(),
      });
      setSubmitted(data);
    } catch (err: any) {
      const msg = err.response?.data?.error ?? err.message ?? 'Submission failed';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setSubmitted(null);
    clearFarmer();
    setCultureId('');
    setHarvestArrangementType('KAKATIYA_ARRANGED');
    setFarmerBuyerMode('external');
    setBuyerId('');
    setExternalBuyerName('');
    setExternalBuyerMobile('');
    setExternalBuyerCompany('');
    setExternalBuyerLocation('');
    setPaymentArrangement('FULL_VIA_KAKATIYA');
    setSettlementType('partial');
    setPondId('');
    setWeightKg('');
    setDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setError(null);
  };

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Sprout size={24} className="text-lime-400" /> Harvest Draft
        </h1>
        <p className="text-zinc-500 text-sm mt-0.5">
          Record a harvest. Owner will review and finalize settlement.
        </p>
      </div>

      {/* Success */}
      {submitted && (
        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 space-y-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} />
            <p className="font-bold">Harvest draft submitted!</p>
          </div>
          <div className="text-xs text-emerald-300 space-y-0.5">
            <p><span className="text-zinc-500">Farmer:</span> {submitted.farmerName ?? submitted.farmerId}</p>
            <p><span className="text-zinc-500">Harvest Type:</span> {submitted.settlementType === 'final' ? 'Final Harvest' : 'Parcel Harvest'}</p>
            {submitted.harvestArrangementType && (
              <p><span className="text-zinc-500">Arrangement:</span> {submitted.harvestArrangementType === 'FARMER_ARRANGED' ? 'Farmer Arranged' : 'Kakatiya Arranged'}</p>
            )}
            {(submitted.buyerName || submitted.externalBuyerName) && (
              <p><span className="text-zinc-500">Buyer:</span> {submitted.buyerCodeSnapshot ? `${submitted.buyerCodeSnapshot} — ` : ''}{submitted.buyerName || submitted.externalBuyerName}</p>
            )}
            {submitted.pondId && <p><span className="text-zinc-500">Pond Ref:</span> {submitted.pondId}</p>}
            <p><span className="text-zinc-500">Weight:</span> {submitted.weightKg} kg</p>
            <p><span className="text-zinc-500">Date:</span> {new Date(submitted.date).toLocaleDateString('en-IN')}</p>
            <p><span className="text-zinc-500">Status:</span> {submitted.status}</p>
          </div>
          <button
            onClick={reset}
            className="mt-2 text-xs underline text-emerald-400 hover:text-emerald-300"
          >
            Submit another
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}><X size={14} /></button>
        </div>
      )}

      {!submitted && (
        <form onSubmit={handleSubmit} className="bg-white/4 border border-white/8 rounded-2xl p-5 space-y-4">

          {/* Farmer search */}
          <div ref={dropdownRef} className="relative">
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Farmer *
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                value={farmerQuery}
                onChange={e => { setFarmerQuery(e.target.value); if (selectedFarmer) setSelectedFarmer(null); }}
                onFocus={() => farmers.length > 0 && setShowDropdown(true)}
                placeholder="Type farmer name or phone…"
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-8 pr-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60 transition"
              />
              {farmersLoading && (
                <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 animate-spin" />
              )}
              {selectedFarmer && !farmersLoading && (
                <button
                  type="button"
                  onClick={clearFarmer}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {showDropdown && farmers.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-zinc-900 border border-white/10 rounded-xl shadow-xl z-20 max-h-48 overflow-y-auto">
                {farmers.map(f => (
                  <button
                    key={f._id}
                    type="button"
                    onClick={() => selectFarmer(f)}
                    className="w-full text-left px-3 py-2.5 hover:bg-white/5 transition flex items-center gap-2"
                  >
                    <User size={13} className="text-zinc-500 shrink-0" />
                    <div>
                      <p className="text-sm text-zinc-200 font-medium">{f.name}</p>
                      {f.phoneNumber && <p className="text-xs text-zinc-500">{f.phoneNumber}</p>}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {selectedFarmer && (
              <p className="mt-1 text-xs text-lime-400 flex items-center gap-1">
                <CheckCircle2 size={11} /> {selectedFarmer.name} selected
              </p>
            )}
          </div>

          {/* Culture Cycle & Harvest Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Culture Cycle</label>
              <select
                value={cultureId}
                onChange={(e) => setCultureId(e.target.value)}
                disabled={!selectedFarmer}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition disabled:opacity-50"
              >
                <option value="">{selectedFarmer ? 'Select active cycle (if applicable)' : 'Select farmer first'}</option>
                {cultures.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.cultureId} {c.cropType ? `— ${c.cropType}` : ''} ({c.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Harvest Type *</label>
              <select
                value={settlementType}
                onChange={(e) => setSettlementType(e.target.value === 'final' ? 'final' : 'partial')}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition"
              >
                <option value="partial">Parcel Harvest</option>
                <option value="final">Final Harvest</option>
              </select>
            </div>
          </div>

          {/* Arrangement Type & Payment Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Harvest Arrangement *</label>
              <select
                value={harvestArrangementType}
                onChange={(e) => {
                  const next = e.target.value === 'FARMER_ARRANGED' ? 'FARMER_ARRANGED' : 'KAKATIYA_ARRANGED';
                  setHarvestArrangementType(next);
                  setPaymentArrangement(next === 'FARMER_ARRANGED' ? 'CREDIT_RECOVERY_ONLY' : 'FULL_VIA_KAKATIYA');
                }}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition"
              >
                <option value="KAKATIYA_ARRANGED">Kakatiya Arranged (Registered Buyer)</option>
                <option value="FARMER_ARRANGED">Farmer Arranged (External or Registered)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Payment Arrangement</label>
              <select
                value={paymentArrangement}
                onChange={(e) => setPaymentArrangement(e.target.value as any)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition"
              >
                <option value="FULL_VIA_KAKATIYA">Full via Kakatiya</option>
                <option value="CREDIT_RECOVERY_ONLY">Credit Recovery Only</option>
                <option value="DIRECT_TO_FARMER">Direct to Farmer</option>
              </select>
            </div>
          </div>

          {harvestArrangementType === 'FARMER_ARRANGED' && (
            <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="staffBuyerMode"
                  checked={farmerBuyerMode === 'external'}
                  onChange={() => { setFarmerBuyerMode('external'); setBuyerId(''); }}
                />
                External Buyer (Snapshot only)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="staffBuyerMode"
                  checked={farmerBuyerMode === 'registered'}
                  onChange={() => setFarmerBuyerMode('registered')}
                />
                Registered Buyer
              </label>
            </div>
          )}

          {/* Conditional Buyer Input (Active Buyers or External Snapshot, zero commission/bank exposed) */}
          {harvestArrangementType === 'KAKATIYA_ARRANGED' || farmerBuyerMode === 'registered' ? (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Registered Buyer *</label>
              <select
                value={buyerId}
                onChange={(e) => setBuyerId(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition"
              >
                <option value="">Select active registered buyer ({buyers.length} available)</option>
                {buyers.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.buyerCode} — {b.buyerName}{b.location ? ` (${b.location})` : ''} · {b.mobileNumber}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">External Buyer Name *</label>
                <input
                  value={externalBuyerName}
                  onChange={(e) => setExternalBuyerName(e.target.value)}
                  placeholder="Buyer / Trader Name"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">External Buyer Mobile</label>
                <input
                  value={externalBuyerMobile}
                  onChange={(e) => setExternalBuyerMobile(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Company (Optional)</label>
                <input
                  value={externalBuyerCompany}
                  onChange={(e) => setExternalBuyerCompany(e.target.value)}
                  placeholder="Optional company"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Location (Optional)</label>
                <input
                  value={externalBuyerLocation}
                  onChange={(e) => setExternalBuyerLocation(e.target.value)}
                  placeholder="Village / Town"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60"
                />
              </div>
            </div>
          )}

          {/* Pond Reference (Optional — not mandatory for Shop ERP) */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Pond Reference (Optional)</label>
            <input
              value={pondId}
              onChange={e => setPondId(e.target.value)}
              placeholder="Optional pond label (e.g. P1)"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60 transition"
            />
          </div>

          {/* Weight + Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Weight (kg) *</label>
              <input
                type="number" min="0.1" step="any"
                value={weightKg}
                onChange={e => setWeightKg(e.target.value)}
                placeholder="0.0"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Date *</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-lime-500/60 transition"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Any additional notes about this harvest…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-lime-500/60 transition resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-lime-600 hover:bg-lime-500 disabled:opacity-60 text-white font-bold rounded-xl text-sm transition"
          >
            {submitting && <Loader2 size={15} className="animate-spin" />}
            {submitting ? 'Submitting…' : 'Submit Harvest Draft'}
          </button>
        </form>
      )}
    </div>
  );
};

export default HarvestDraft;
