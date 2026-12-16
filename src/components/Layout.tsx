import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth, canStock, canBill, canClose, isManager, canOperateHarvests, canAccessBuyerPayments } from '../context/AuthContext';
import {
  LayoutDashboard, PackagePlus, Package,
  CreditCard, ClipboardCheck, Sprout, FileText, LogOut, UserCheck,
  Fish, Menu, X, ChevronRight, Users, ReceiptText, IndianRupee, Banknote, Languages, Wallet,
} from 'lucide-react';
import { StaffLabelKey, useStaffI18n } from '../i18n/staffLabels';

interface NavItem {
  path: string;
  labelKey: StaffLabelKey;
  icon: React.FC<any>;
  show: (role: string, user?: any) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/',               labelKey: 'navDashboard',        icon: LayoutDashboard, show: () => true },
  { path: '/invoice/cash',   labelKey: 'navCashBilling',      icon: Banknote,        show: canBill },
  { path: '/invoice/credit', labelKey: 'navCreditBilling',    icon: CreditCard,      show: canBill },
  { path: '/sales-bills',    labelKey: 'navSalesBills',       icon: ReceiptText,     show: canBill },
  { path: '/stock-inward',   labelKey: 'navStockInward',      icon: PackagePlus,     show: canStock },
  { path: '/products',       labelKey: 'navProducts',         icon: Package,         show: () => true },
  { path: '/cultures',       labelKey: 'navCultures',         icon: Sprout,          show: () => true },
  { path: '/credit',         labelKey: 'navCreditCollection', icon: IndianRupee,     show: canBill },
  { path: '/payments',       labelKey: 'navPayments',         icon: CreditCard,      show: canBill },
  { path: '/farmers',        labelKey: 'navFarmers',          icon: Users,           show: () => true },
  { path: '/buyers',         labelKey: 'navBuyers',           icon: UserCheck,       show: () => true },
  { path: '/day-close',      labelKey: 'navDayClose',         icon: ClipboardCheck,  show: canClose },
  { path: '/harvests',       labelKey: 'navHarvestManagement', icon: Sprout,         show: (_r, u) => canOperateHarvests(u) },
  { path: '/buyer-payments', labelKey: 'navBuyerPayments',     icon: Wallet,         show: (_r, u) => canAccessBuyerPayments(u) },
  { path: '/statement',      labelKey: 'navStatement',        icon: FileText,        show: isManager },
];

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useStaffI18n();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role || '';
  const visibleItems = NAV_ITEMS.filter(item => item.show(role, user));
  const initials = (user?.name ?? 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  const NavLinks = ({ onClick }: { onClick?: () => void }) => (
    <nav className="flex flex-col gap-0.5">
      {visibleItems.map(({ path, labelKey, icon: Icon }) => {
        const active = location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
        return (
          <Link
            key={path}
            to={path}
            onClick={onClick}
            data-testid={`nav-link-${path.replace(/[^a-z0-9]/gi, '-').replace(/^-|-$/g, '') || 'dashboard'}`}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
              active
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                : 'text-zinc-400 hover:text-white hover:bg-white/8'
            }`}
          >
            <Icon size={17} className="shrink-0" />
            <span className="truncate">{t(labelKey)}</span>
            {active && <ChevronRight size={14} className="ml-auto shrink-0" />}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-white/8 bg-zinc-900 staff-no-print">
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/8">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-md">
            <Fish size={16} className="text-white" />
          </div>
          <div>
            <p className="font-bold text-xs text-white leading-tight">{t('brandName')}</p>
            <p className="text-[9px] text-emerald-400 uppercase tracking-widest mt-0.5">{t('brandSub')}</p>
          </div>
        </div>

        {/* Nav */}
        <div className="flex-1 px-3 py-4 overflow-y-auto">
          <NavLinks />
        </div>

        {/* User card */}
        <div className="p-3 border-t border-white/8">
          <div className="flex items-center gap-2.5 px-3 py-2.5 bg-white/4 rounded-xl mb-1">
            <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
              <p className="text-[10px] text-zinc-500 truncate capitalize">{user?.role?.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <div className="flex gap-1.5 mb-2">
            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 font-medium transition"
            >
              <Languages size={13} className="text-emerald-400" />
              {lang === 'en' ? 'EN · తెలుగుకు మార్చండి' : 'TE · Switch to English'}
            </button>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition font-medium"
          >
            <LogOut size={15} />
            {t('signOut')}
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3 bg-zinc-900 border-b border-white/8 staff-no-print">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center">
            <Fish size={14} className="text-white" />
          </div>
          <span className="font-bold text-white text-xs truncate max-w-[190px]">{t('brandName')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="mobile-lang-toggle-btn"
            onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
            className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-zinc-200 font-semibold"
          >
            {lang === 'en' ? 'తెలుగు' : 'EN'}
          </button>
          <button onClick={() => setMobileOpen(o => !o)} className="p-1.5 text-zinc-400 hover:text-white">
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex staff-no-print">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 bg-zinc-900 h-full flex flex-col pt-14 shadow-2xl">
            <div className="flex-1 px-3 py-4 overflow-y-auto">
              <NavLinks onClick={() => setMobileOpen(false)} />
            </div>
            <div className="p-3 border-t border-white/8">
              <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center text-white text-xs font-bold">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
                  <p className="text-[10px] text-zinc-500 capitalize">{user?.role?.replace(/_/g, ' ')}</p>
                </div>
              </div>
              <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition">
                <LogOut size={15} /> {t('signOut')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto lg:pt-0 pt-14">
        <div className="max-w-5xl mx-auto p-4 lg:p-6">
          {children}
        </div>
      </main>
    </div>
  );
};

export default Layout;
