import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle, FileText, Loader2, MapPin, Phone, Plus, Search, Users, X } from 'lucide-react';
import api from '../services/api';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { FarmerCashAdvancePanel } from '../components/FarmerCashAdvancePanel';
import { FarmerPurchaseHistoryPanel } from '../components/FarmerPurchaseHistoryPanel';
import { extractApiError } from '../utils/billingHelpers';

interface ShopFarmerItem {
  _id: string;
  farmerCode?: string;
  name: string;
  phoneNumber: string;
  village?: string;
  address?: string;
  customerCategory?: string;
  creditStatus?: string;
  whatsappOptIn?: boolean;
  createdAt?: string;
}

export default function FarmerRegister() {
  const { user } = useAuth();
  const canRegister = hasStaffPermission(user, 'farmers:create');
  const [farmers, setFarmers] = useState<ShopFarmerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Registration form
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [customerCategory, setCustomerCategory] = useState<'shop_farmer' | 'cash_customer'>('shop_farmer');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [historyFarmer, setHistoryFarmer] = useState<ShopFarmerItem | null>(null);
  const [advanceFarmer, setAdvanceFarmer] = useState<ShopFarmerItem | null>(null);

  const showSuccess = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const { data } = await api.get<ShopFarmerItem[]>('/shop/farmers', {
        params: q ? { q, limit: 200 } : { limit: 200 },
      });
      setFarmers(Array.isArray(data) ? data : (data as any)?.farmers || []);
    } catch {
      // ProtectedRoute handles auth
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = setTimeout(() => load(search.trim() || undefined), 280);
    return () => clearTimeout(timer);
  }, [search, load]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRegister) return;
    setFormErr('');
    if (!name.trim()) {
      setFormErr('Name is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phoneNumber.trim())) {
      setFormErr('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<ShopFarmerItem>('/shop/farmers', {
        name: name.trim(),
        phoneNumber: phoneNumber.trim(),
        village: village.trim() || undefined,
        address: address.trim() || undefined,
        customerCategory,
        whatsappOptIn,
        whatsappLifecycleOptIn: whatsappOptIn,
      });
      setFarmers((prev) => [res.data, ...prev]);
      setShowModal(false);
      setName('');
      setPhoneNumber('');
      setVillage('');
      setAddress('');
      setWhatsappOptIn(false);
      showSuccess(`${res.data.name} (${res.data.farmerCode || res.data.phoneNumber}) registered.`);
    } catch (err) {
      setFormErr(extractApiError(err, 'Failed to register farmer/customer'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl text-sm font-semibold text-white bg-emerald-600">
          <CheckCircle size={15} /> {toast}
        </div>
      )}

      {canRegister && showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-white/15 rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-bold text-base">Register Farmer / Customer</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-zinc-400 hover:text-white">
                <X size={16} />
              </button>
            </div>
            {formErr && (
              <div className="bg-red-500/10 border border-red-500/25 text-red-300 rounded-xl px-3 py-2 text-xs">
                {formErr}
              </div>
            )}
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Full Name *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Mobile Number *</label>
                <input
                  value={phoneNumber}
                  onChange={(e) => { setPhoneNumber(e.target.value); setWhatsappOptIn(false); }}
                  maxLength={10}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Village</label>
                  <input
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Category</label>
                  <select
                    value={customerCategory}
                    onChange={(e) => setCustomerCategory(e.target.value as any)}
                    className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="shop_farmer">Shop Farmer</option>
                    <option value="cash_customer">Cash Customer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Address (Optional)</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="accent-emerald-500"
                />
                Customer agrees to WhatsApp account, culture agreement, bills &amp; service updates
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 text-xs text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  {saving && <Loader2 size={13} className="animate-spin" />}
                  Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users size={22} className="text-emerald-400" /> Farmer &amp; Customer Register
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">{farmers.length} registered Shop ERP accounts</p>
        </div>
        {canRegister && <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition shadow-lg shadow-emerald-500/20"
        >
          <Plus size={16} /> Register Customer / Farmer
        </button>}
      </div>

      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-600 outline-none focus:border-emerald-500/50 transition"
          placeholder="Search by name, mobile number, or FRM code…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="bg-white/4 border border-white/8 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-emerald-400" />
          </div>
        ) : farmers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-zinc-600">
            <Users size={36} className="mb-3 opacity-30" />
            <p className="text-sm">No registered customers or farmers match your search</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {farmers.map((f) => (
              <div key={f._id} className="flex items-center gap-4 px-4 py-3.5 hover:bg-white/3 transition">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
                  {f.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-white text-sm truncate">{f.name}</p>
                    {f.farmerCode && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
                        {f.farmerCode}
                      </span>
                    )}
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded uppercase ${
                        f.creditStatus === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-zinc-700/60 text-zinc-300'
                      }`}
                    >
                      {f.creditStatus === 'approved' ? 'Credit Approved' : f.customerCategory === 'cash_customer' ? 'Cash' : f.creditStatus || 'None'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-0.5 text-xs text-zinc-500 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Phone size={10} />
                      {f.phoneNumber}
                    </span>
                    {(f.village || f.address) && (
                      <span className="flex items-center gap-1">
                        <MapPin size={10} />
                        {f.village || f.address}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHistoryFarmer(f)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-emerald-500/20 border border-white/10 text-xs text-zinc-200 hover:text-emerald-300 transition"
                  >
                    <FileText size={12} /> Purchases
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvanceFarmer(f)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-amber-500/20 border border-white/10 text-xs text-zinc-200 hover:text-amber-300 transition"
                  >
                    <Banknote size={12} /> Advances
                  </button>
                  <div className="text-xs text-zinc-600 hidden sm:block">
                    {f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-IN') : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {historyFarmer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h2 className="text-white font-bold text-base">
                  {historyFarmer.name} ({historyFarmer.farmerCode || historyFarmer.phoneNumber})
                </h2>
                <p className="text-xs text-zinc-400">{historyFarmer.village || 'Registered Customer / Farmer'}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryFarmer(null)}
                className="text-zinc-400 hover:text-white p-1"
                aria-label="Close purchase history"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">
              <FarmerPurchaseHistoryPanel farmerId={historyFarmer._id} farmerName={historyFarmer.name} />
            </div>
          </div>
        </div>
      )}
      {advanceFarmer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h2 className="text-white font-bold text-base">
                  Cash Advances — {advanceFarmer.name} ({advanceFarmer.farmerCode || advanceFarmer.phoneNumber})
                </h2>
                <p className="text-xs text-zinc-400">Request working cash advance for Financial Admin approval</p>
              </div>
              <button
                type="button"
                onClick={() => setAdvanceFarmer(null)}
                className="text-zinc-400 hover:text-white p-1"
                aria-label="Close cash advances"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">
              <FarmerCashAdvancePanel farmerId={advanceFarmer._id} farmerName={advanceFarmer.name} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
