import React, { useMemo, useState } from 'react';
import { closingUnitLabel, closingVariance, countToBase, displayClosingQty, packageFactor, type ClosingQuantityUnit } from '../utils/dayCloseQuantity';

export interface DailyStockRow extends ClosingQuantityUnit {
  productId: string; productName: string; code: string; category: string; unit: string;
  openingQty: number; receivedQty: number; soldQty: number; returnedQty: number;
  supplierReturnQty: number; damagedQty: number; adjustmentQty: number; expectedQty: number;
  actualQty?: number; variance?: number;
}
const escapeHtml = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
const headings = ['Product / Package', 'Opening', 'Received', 'Sold', 'Returns in', 'Supplier returns', 'Damage / expiry', 'Other +/-', 'Remaining', 'Actual', 'Difference'];
export function printDailyStock(doc: {dateKey: string; status: string; rows: DailyStockRow[]; submittedByName?: string; stockVarianceReason?: string}) {
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) { alert('Allow pop-ups to print this report.'); return; }
  const rows = doc.rows.map(r => '<tr>' + [r.productName + ' · ' + closingUnitLabel(r), ...[r.openingQty,r.receivedQty,r.soldQty,r.returnedQty,r.supplierReturnQty,r.damagedQty,r.adjustmentQty,r.expectedQty,r.actualQty,r.variance].map(n => displayClosingQty(r, n))].map(v => '<td>'+escapeHtml(v)+'</td>').join('')+'</tr>').join('');
  w.document.write('<!doctype html><html><head><title>Daily Stock '+escapeHtml(doc.dateKey)+'</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial;color:#152724}h1{font-size:20px;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #a1b2ae;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}th{background:#e7f3ee}thead{display:table-header-group}tr{break-inside:avoid}</style></head><body><h1>KAKATIYA AQUA NEEDS</h1><h2>Daily stock closing — '+escapeHtml(doc.dateKey)+'</h2><p>Status: '+escapeHtml(doc.status)+' · '+escapeHtml(doc.submittedByName)+'</p><table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table><p>Difference reason: '+escapeHtml(doc.stockVarianceReason || '—')+'</p></body></html>');
  w.document.close(); w.focus(); w.print();
}

export function DayCloseStockTable({rows, counts, onCount}: {rows: DailyStockRow[]; counts?: Record<string,string>; onCount?: (id:string,value:string)=>void}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const categories = useMemo(() => [...new Set(rows.map(r => r.category).filter(Boolean))].sort(), [rows]);
  const filtered = rows.filter(r => (!category || r.category === category) && (r.productName+' '+r.code).toLowerCase().includes(search.toLowerCase()));
  const count = rows.filter(r => counts ? countToBase(r, counts[r.productId]) != null : r.actualQty != null).length;
  const differences = rows.filter(r => counts ? Math.abs(closingVariance(r, counts[r.productId]) ?? 0)>0.0000005 : Math.abs(r.variance || 0)>0.0000005).length;
  return <section className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
    <header className="p-4 space-y-3">
      <div className="flex items-center flex-wrap justify-between gap-2"><h2 className="text-white font-bold">Product-wise daily stock</h2><span className="text-sm text-teal-300">{count}/{rows.length} counted · {differences} differences</span></div>
      <p className="text-xs text-zinc-400">All quantities are package counts using the size shown beside each product (e.g. 4 bags of 25 kg). Enter the number of packages, including 0. For loose stock use the fractional package equivalent. Products or older records without verified package size retain their stock unit.</p>
      <div className="flex gap-2 flex-wrap"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product or SKU" className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white flex-1 min-w-40" /><select value={category} onChange={e=>setCategory(e.target.value)} className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
    </header>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1040px] text-xs text-right text-zinc-300">
        <thead className="bg-zinc-900 text-zinc-400"><tr>{headings.map((h,i)=><th key={h} className={'px-3 py-3 whitespace-nowrap '+(i===0?'text-left':'')}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/10">{filtered.map(r=>{
          const raw = counts ? counts[r.productId] : undefined;
          const diff = counts ? closingVariance(r, raw) : r.variance;
          return <tr key={r.productId}>
            <td className="text-left px-3 py-3"><div className="text-white font-semibold">{r.productName}</div><div className="text-zinc-500">{r.code} · {closingUnitLabel(r)}</div></td>
            {[r.openingQty,r.receivedQty,r.soldQty,r.returnedQty,r.supplierReturnQty,r.damagedQty,r.adjustmentQty].map((n,i)=><td key={i} className="px-3 py-2">{displayClosingQty(r, n)}</td>)}
            <td className="px-3 py-2 font-bold text-teal-300">{displayClosingQty(r, r.expectedQty)}</td>
            <td className="px-3 py-2">{onCount ? <input aria-label={'Count '+r.productName+' in '+closingUnitLabel(r)} type="number" min="0" step="any" placeholder={packageFactor(r) ? 'Packs' : r.unit} value={raw ?? ''} onChange={e=>onCount(r.productId,e.target.value)} className="w-24 bg-zinc-900 border border-white/15 rounded-lg p-2 text-white text-right" /> : displayClosingQty(r, r.actualQty)}</td>
            <td className={'px-3 py-2 font-bold '+(diff == null?'text-zinc-500':Math.abs(diff)>0.0000005?'text-amber-300':'text-emerald-300')}>{displayClosingQty(r, diff)}</td>
          </tr>;
        })}</tbody>
      </table>
      {!filtered.length && <p className="p-4 text-sm text-zinc-400">No matching products.</p>}
    </div>
  </section>;
}
