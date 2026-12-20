import React, { useEffect, useState } from 'react';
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

const NAV_GROUPS = [
  { en: 'Workspace', te: 'కార్యస్థలం', paths: ['/'] },
  { en: 'Sales & billing', te: 'అమ్మకాలు & బిల్లింగ్', paths: ['/invoice/cash', '/invoice/credit', '/sales-bills', '/credit', '/payments', '/day-close'] },
  { en: 'Inventory', te: 'స్టాక్', paths: ['/products', '/stock-inward'] },
  { en: 'Farmers & cultures', te: 'రైతులు & కల్చర్లు', paths: ['/farmers', '/cultures', '/statement'] },
  { en: 'Harvest & buyers', te: 'హార్వెస్ట్ & బయ్యర్లు', paths: ['/harvests', '/buyers', '/buyer-payments'] },
];

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useStaffI18n();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role || '';
  const visibleItems = NAV_ITEMS.filter(item => item.show(role, user));
  const initials = (user?.name ?? 'S').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const activePath = (path: string) => location.pathname === path || (path !== '/' && location.pathname.startsWith(path + '/'));

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobileOpen]);

  const renderNav = () => (
    <nav className="staff-navigation" aria-label={lang === 'te' ? 'ప్రధాన మెనూ' : 'Main navigation'}>
      {NAV_GROUPS.map(group => {
        const items = group.paths.flatMap(path => visibleItems.filter(item => item.path === path));
        if (!items.length) return null;
        return (
          <div key={group.en} className="staff-nav-group">
            <p className="staff-nav-label">{lang === 'te' ? group.te : group.en}</p>
            {items.map(({path, labelKey, icon: Icon}) => {
              const active = activePath(path);
              return (
                <Link key={path} to={path} onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  data-testid={`nav-link-${path.replace(/[^a-z0-9]/gi, '-').replace(/^-|-$/g, '') || 'dashboard'}`}
                  className={`staff-nav-link${active ? ' is-active' : ''}`}>
                  <Icon size={19} className="shrink-0" />
                  <span>{t(labelKey)}</span>
                  {active && <ChevronRight size={15} className="ml-auto shrink-0" />}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const renderBrand = () => (
    <div className="staff-brand">
      <div className="staff-brand-icon"><Fish size={23} /></div>
      <div className="min-w-0">
        <p className="staff-brand-name">{t('brandName')}</p>
        <p className="staff-brand-sub">{t('brandSub')}</p>
      </div>
    </div>
  );

  return (
    <div className="staff-shell">
      <header className="staff-mobile-header staff-no-print">
        {renderBrand()}
        <div className="flex items-center gap-2">
          <button type="button" data-testid="mobile-lang-toggle-btn" className="staff-shell-button"
            onClick={() => setLang(lang === 'en' ? 'te' : 'en')}>{lang === 'en' ? 'తెలుగు' : 'EN'}</button>
          <button type="button" className="staff-shell-button" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen} aria-controls="staff-sidebar" onClick={() => setMobileOpen(o => !o)}>
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {mobileOpen && <button className="staff-mobile-backdrop staff-no-print" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside id="staff-sidebar" className={`staff-sidebar staff-no-print${mobileOpen ? ' is-open' : ''}`}>
        {renderBrand()}
        {renderNav()}
        <div className="staff-sidebar-footer">
          <div className="staff-user-card">
            <div className="staff-avatar">{initials}</div>
            <div className="min-w-0">
              <p className="font-semibold truncate">{user?.name}</p>
              <p className="staff-user-role capitalize truncate">{role.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <div className="staff-footer-actions">
            <button type="button" data-testid="lang-toggle-btn" className="staff-shell-button"
              onClick={() => setLang(lang === 'en' ? 'te' : 'en')}>
              <Languages size={16} /> {lang === 'en' ? 'తెలుగు' : 'English'}
            </button>
            <button type="button" className="staff-shell-button" onClick={logout}><LogOut size={16} /> {t('signOut')}</button>
          </div>
        </div>
      </aside>
      <main className="staff-workspace" id="staff-main">
        <div className="staff-content">{children}</div>
      </main>
    </div>
  );
};

export default Layout;
