import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  FileText,
  IndianRupee,
  Loader2,
  Package,
  PackagePlus,
  ReceiptText,
  Sprout,
  Users,
} from 'lucide-react';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { canAccessStaffPage } from '../utils/staffAccess';
import { useStaffI18n } from '../i18n/staffLabels';
import api from '../services/api';
import { fmtIstDateTime, fmtPaise, fmtRs, todayIstKey } from '../utils/billingHelpers';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = useStaffI18n();
  const role = user?.role || '';
  const canViewTodaySales = hasStaffPermission(user, 'sales:view');
  const canBill = canAccessStaffPage(user, '/invoice/cash');
  const canViewCultures = hasStaffPermission(user, 'cultures:manage');

  const [loadingStats, setLoadingStats] = useState(true);
  const [recentBills, setRecentBills] = useState<any[]>([]);
  const [todaySummary, setTodaySummary] = useState({
    count: 0,
    revenuePaise: 0,
    cashPaise: 0,
    creditPaise: 0,
  });
  const [dashExtra, setDashExtra] = useState({
    activeCultures: '—' as string | number,
    lowStockCount: '—' as string | number,
    outstandingCredit: '—',
  });

  useEffect(() => {
    if (!role) return;
    let active = true;
    const load = async () => {
      setLoadingStats(true);
      const todayKey = todayIstKey();
      const isAdminDash = ['owner', 'admin', 'super_admin', 'finance_admin', 'operations_admin'].includes(role);
      const [salesRes, dashRes, cultRes] = await Promise.allSettled([
        canViewTodaySales
          ? api.get('/shop/sales', { params: { from: todayKey, to: todayKey, limit: 20 } })
          : Promise.resolve({ data: [] }),
        api.get(isAdminDash ? '/shop/dashboard' : '/shop/dashboard/staff-summary'),
        canViewCultures ? api.get('/shop/cultures', { params: { status: 'active' } }) : Promise.resolve({ data: [] }),
      ]);

      if (!active) return;

      if (salesRes.status === 'fulfilled') {
        const list = Array.isArray(salesRes.value.data)
          ? salesRes.value.data
          : salesRes.value.data?.items || [];
        const nonCancelled = list.filter((i: any) => i.status !== 'cancelled');
        const revenuePaise = nonCancelled.reduce(
          (s: number, i: any) => s + Number(i.totalAmountPaise ?? Math.round((i.totalAmount || 0) * 100)),
          0
        );
        const cashPaise = nonCancelled
          .filter((i: any) => ['Cash', 'UPI', 'Bank'].includes(i.paymentMode))
          .reduce((s: number, i: any) => s + Number(i.totalAmountPaise ?? Math.round((i.totalAmount || 0) * 100)), 0);
        const creditPaise = nonCancelled
          .filter((i: any) => ['Credit', 'Mixed'].includes(i.paymentMode))
          .reduce((s: number, i: any) => s + Number(i.creditAmountPaise ?? Math.round((i.creditAmount || 0) * 100)), 0);

        setTodaySummary({
          count: nonCancelled.length,
          revenuePaise,
          cashPaise,
          creditPaise,
        });
        setRecentBills(list.slice(0, 6));
      }

      const cultList =
        cultRes.status === 'fulfilled'
          ? (Array.isArray(cultRes.value.data) ? cultRes.value.data : cultRes.value.data?.cultures || cultRes.value.data?.items || [])
          : [];

      if (dashRes.status === 'fulfilled') {
        const d = dashRes.value.data || {};
        setDashExtra({
          activeCultures: d.activeCulturesCount ?? d.activeCultures ?? (cultRes.status === 'fulfilled' ? cultList.length : '—'),
          lowStockCount: d.lowStockCount ?? d.lowStock?.length ?? '—',
          outstandingCredit:
            d.totalFarmerReceivables != null ? fmtRs(d.totalFarmerReceivables) : '—',
        });
      } else if (cultRes.status === 'fulfilled') {
        setDashExtra((prev) => ({ ...prev, activeCultures: cultList.length }));
      }

      setLoadingStats(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [role, canViewTodaySales, canViewCultures]);

  const quickLinks = [
    { path: '/invoice/cash', label: t('navCashBilling'), icon: <Banknote size={20} />, color: 'text-emerald-400' },
    { path: '/invoice/credit', label: t('navCreditBilling'), icon: <CreditCard size={20} />, color: 'text-amber-400' },
    { path: '/sales-bills', label: t('navSalesBills'), icon: <ReceiptText size={20} />, color: 'text-sky-400' },
    { path: '/credit', label: t('navCreditCollection'), icon: <IndianRupee size={20} />, color: 'text-purple-400' },
    { path: '/stock-inward', label: t('navStockInward'), icon: <PackagePlus size={20} />, color: 'text-orange-400' },
    { path: '/products', label: t('navProducts'), icon: <Package size={20} />, color: 'text-cyan-400' },
    { path: '/farmers', label: t('navFarmers'), icon: <Users size={20} />, color: 'text-indigo-400' },
    { path: '/cultures', label: t('navCultures'), icon: <Sprout size={20} />, color: 'text-lime-400' },
    { path: '/day-close', label: t('navDayClose'), icon: <ClipboardCheck size={20} />, color: 'text-teal-400' },
    { path: '/statement', label: t('navStatement'), icon: <BookOpen size={20} />, color: 'text-zinc-300' },
  ].filter(item => canAccessStaffPage(user, item.path));

  return (
    <div className="space-y-6 staff-dashboard">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>

          <h1 className="text-2xl font-bold text-white mt-0.5">
            {getGreeting()}, {user?.name?.split(' ')[0] ?? 'Staff'}
          </h1>
          <p className="text-zinc-500 text-xs mt-1 capitalize">
            {role.replace(/_/g, ' ')} · IST {todayIstKey()}
          </p>
        </div>

        {canBill && (
          <div className="flex gap-2">
            <Link
              to="/invoice/cash"
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition"
            >
              <Banknote size={15} /> {t('navCashBilling')}
            </Link>
            <Link
              to="/invoice/credit"
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition"
            >
              <CreditCard size={15} /> {t('navCreditBilling')}
            </Link>
          </div>
        )}
      </div>

      {/* Stats */}
      {canViewTodaySales && <div className="staff-stat-grid">
        {[
          { label: "Today's Bills (IST)", value: todaySummary.count, icon: <FileText size={18} />, bg: 'bg-blue-500/10', accent: 'text-blue-400' },
          { label: "Today's Total Sales", value: fmtPaise(todaySummary.revenuePaise), icon: <IndianRupee size={18} />, bg: 'bg-emerald-500/10', accent: 'text-emerald-400' },
          { label: 'Cash / UPI / Bank Today', value: fmtPaise(todaySummary.cashPaise), icon: <Banknote size={18} />, bg: 'bg-teal-500/10', accent: 'text-teal-400' },
          { label: 'Appu (Credit) Issued Today', value: fmtPaise(todaySummary.creditPaise), icon: <CreditCard size={18} />, bg: 'bg-amber-500/10', accent: 'text-amber-400' },
        ].map((card) => (
          <div key={card.label} className="bg-white/4 border border-white/8 rounded-2xl p-4">
            <div className={`w-9 h-9 rounded-xl ${card.bg} flex items-center justify-center mb-3`}>
              <span className={card.accent}>{card.icon}</span>
            </div>
            {loadingStats ? (
              <Loader2 size={16} className="animate-spin text-zinc-600 mb-1" />
            ) : (
              <p className="staff-stat-value text-white">{card.value}</p>
            )}
            <p className="text-xs text-zinc-500 mt-0.5">{card.label}</p>
          </div>
        ))}
      </div>}

      {/* Quick Actions */}
      <div>
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-3">Quick Actions</h2>
        <div className="staff-quick-grid">
          {quickLinks.map((q) => (
            <Link
              key={q.path}
              to={q.path}
              className="staff-quick-link bg-white/4 border border-white/8 rounded-2xl hover:border-emerald-500/40 transition group"
            >
              <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center group-hover:scale-105 transition-transform">
                <span className={q.color}>{q.icon}</span>
              </div>
              <span className="text-sm font-semibold text-white leading-tight flex-1">{q.label}</span>
              <ArrowRight size={17} className="text-zinc-400 shrink-0" />
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Bills Today */}
      {canViewTodaySales && <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">
            Today's Bills{canViewCultures && <> · {dashExtra.activeCultures} Active Cultures</>}
          </h2>
          {canViewTodaySales && <Link
            to="/sales-bills"
            className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            View all <ArrowRight size={12} />
          </Link>}
        </div>

        <div className="bg-white/4 border border-white/8 rounded-2xl overflow-hidden">
          {loadingStats ? (
            <div className="p-6 text-xs text-zinc-500 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Loading…
            </div>
          ) : recentBills.length === 0 ? (
            <div className="staff-empty-state text-center text-zinc-500">
              <ReceiptText size={36} className="mx-auto text-zinc-400 mb-3" />
              <p className="text-base font-semibold text-white">No bills created today</p>
              {canBill && <Link to="/invoice/cash" className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-xl bg-emerald-500 text-white font-semibold text-sm"> <Banknote size={16} /> {t('navCashBilling')}</Link>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="staff-recent-table w-full text-xs">
                <thead>
                  <tr className="border-b border-white/8 text-left text-zinc-500 uppercase">
                    <th className="px-4 py-3">Invoice#</th>
                    <th className="px-4 py-3">Customer / Farmer</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3 text-right">Total ₹</th>
                    <th className="px-4 py-3">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {recentBills.map((b) => (
                    <tr key={b._id} className="hover:bg-white/3">
                      <td data-label="Invoice" className="px-4 py-3 font-mono text-emerald-400 font-semibold">{b.invoiceNumber}</td>
                      <td data-label="Customer / farmer" className="px-4 py-3 text-white font-medium">
                        {b.farmerSummary?.name || b.walkInCustomer?.name || 'Walk-in'}
                      </td>
                      <td data-label="Time" className="px-4 py-3 text-zinc-400">{fmtIstDateTime(b.createdAt)}</td>
                      <td data-label="Total" className="px-4 py-3 text-right text-white font-semibold">{fmtRs(b.totalAmount)}</td>
                      <td data-label="Mode" className="px-4 py-3 text-zinc-300">{b.paymentMode || 'Cash'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>}
    </div>
  );
}
