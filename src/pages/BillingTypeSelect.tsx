import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, ShieldCheck, Smartphone, CreditCard } from 'lucide-react';
import { useStaffI18n } from '../i18n/staffLabels';

export default function BillingTypeSelect() {
  const { t } = useStaffI18n();

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-white">{t('selectBillingTitle')}</h1>
        <p className="text-xs text-zinc-400 mt-1">{t('selectBillingSub')}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to="/invoice/cash"
          data-testid="select-cash-billing-card"
          className="group bg-white/4 hover:bg-emerald-500/8 border border-white/10 hover:border-emerald-500/40 rounded-2xl p-6 flex flex-col justify-between gap-5 transition"
        >
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Banknote size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-white">{t('cashCardTitle')}</h2>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                  Cash · UPI · Bank
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">{t('cashCardDesc')}</p>
            </div>
            <div className="flex items-center gap-3 pt-1 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1"><Smartphone size={12} /> Walk-in &amp; New Customer</span>
              <span>· Zero Credit Impact</span>
            </div>
          </div>

          <div className="inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm group-hover:bg-emerald-400 transition">
            <span>{t('openCashBilling')}</span>
            <ArrowRight size={16} />
          </div>
        </Link>

        <Link
          to="/invoice/credit"
          data-testid="select-credit-billing-card"
          className="group bg-white/4 hover:bg-amber-500/8 border border-white/10 hover:border-amber-500/40 rounded-2xl p-6 flex flex-col justify-between gap-5 transition"
        >
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <CreditCard size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-white">{t('creditCardTitle')}</h2>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
                  Approved Farmers Only
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">{t('creditCardDesc')}</p>
            </div>
            <div className="flex items-center gap-3 pt-1 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1"><ShieldCheck size={12} /> Agreement + Active Culture</span>
              <span>· Credit Limit Guard</span>
            </div>
          </div>

          <div className="inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm group-hover:bg-amber-400 transition">
            <span>{t('openCreditBilling')}</span>
            <ArrowRight size={16} />
          </div>
        </Link>
      </div>
    </div>
  );
}
