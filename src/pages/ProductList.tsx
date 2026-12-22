import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Package, Search, Loader2, RefreshCw, Download } from 'lucide-react';

const ProductList: React.FC = () => {
  const [rows,setRows] = useState<any[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [search,setSearch] = useState('');
  const [category,setCategory] = useState('All');
  const [inStock,setInStock] = useState(false);
  const [downloading,setDownloading] = useState(false);
  const load = async () => {
    setLoading(true); setError('');
    try {const {data} = await api.get('/shop/inventory/batch-price-list');setRows(Array.isArray(data)?data:[]);}
    catch(e:any){setError(e?.response?.data?.error || 'Could not load batch price list.');}
    finally{setLoading(false);}
  };
  useEffect(()=>{load();},[]);
  const categories = ['All', ...Array.from(new Set(rows.map(r=>r.category).filter(Boolean))).sort()];
  const filtered = rows.filter(r=>(category==='All'||r.category===category)&&(!inStock||(r.availableQuantity>0&&r.stockStatus==='active'))&&(!search.trim()||[r.productName,r.code,r.company,r.batchNumber,r.manufacturerBatchNumber].some(v=>String(v||'').toLowerCase().includes(search.trim().toLowerCase()))));
  const money = (p:any) => p==null?'—':'₹'+(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const date = (d:any) => d?new Date(d).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}):'—';
  const download = async () => {
    setDownloading(true);setError('');
    try{
      const {data}=await api.get('/shop/inventory/batch-price-list',{params:{format:'pdf',category,search,inStock},responseType:'blob'});
      const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download='Kakatiya-Batch-Price-List.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch{setError('Could not download PDF. Please try again.');}finally{setDownloading(false);}
  };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-white flex items-center gap-2"><Package className="text-blue-400"/> Products & Batch Prices</h1><p className="text-zinc-400 text-sm">Current GST-inclusive package rates, stock, expiry and approved discounts by batch.</p></div>
      <div className="flex gap-2"><button onClick={load} className="px-4 py-2 rounded-xl border border-white/10 text-zinc-300 flex gap-2"><RefreshCw size={16}/> Refresh</button><button onClick={download} disabled={downloading||loading} className="px-4 py-2 rounded-xl bg-blue-600 text-white flex gap-2"><Download size={16}/>{downloading?'Downloading…':'Download PDF'}</button></div>
    </div>
    <div className="flex flex-wrap gap-3 p-4 rounded-xl border border-white/10 bg-white/5">
      <label className="flex items-center gap-2 text-zinc-300 flex-1"><Search size={16}/><input className="bg-transparent w-full outline-none" placeholder="Product, code, company or batch" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <select value={category} onChange={e=>setCategory(e.target.value)} className="bg-zinc-900 border border-white/10 rounded px-3 py-2 text-white">{categories.map(c=><option key={c}>{c}</option>)}</select>
      <label className="flex items-center gap-2 text-zinc-300 text-sm"><input type="checkbox" checked={inStock} onChange={e=>setInStock(e.target.checked)}/> In-stock only</label>
    </div>
    {error&&<div className="text-red-300 p-3 border border-red-500/20 rounded">{error}</div>}
    {loading?<div className="text-zinc-300 flex gap-2"><Loader2 className="animate-spin"/> Loading batches…</div>:<div className="space-y-3"><p className="text-zinc-400 text-sm">{filtered.length} matching batch/product records</p>
      {filtered.map(r=><article key={r.batchId||r.productId} className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 justify-between items-center"><div><h2 className="text-lg text-white font-bold">{r.productName}</h2><p className="text-zinc-400 text-xs">{r.company} · {r.category} · {r.code}</p></div><span className={r.pricingStatus==='approved'?'text-emerald-300':'text-amber-300'}>{r.pricingStatus==='approved'?'Approved':'Review required'}</span></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm text-zinc-300">
          <div>Batch<br/><strong className="text-white">{r.batchNumber||'No batch'}</strong>{r.manufacturerBatchNumber&&r.manufacturerBatchNumber!==r.batchNumber&&<small className="block">{r.manufacturerBatchNumber}</small>}</div>
          <div>Pack<br/><strong>{r.packageType} · {r.baseUnitsPerPackage} {r.baseStockUnit}</strong></div>
          <div>MRP<br/><strong>{money(r.sellingMrpPaise)}</strong></div><div>HSN / Sales GST<br/><strong>{r.hsnCode||'—'} / {r.saleGstRate??'—'}%</strong></div>
          <div>Cash rate<br/><strong className="text-emerald-300">{money(r.cashSellingRatePaise)}</strong><small className="block">{r.cashSellingDiscountPercent??'—'}% off</small></div>
          <div>Credit rate<br/><strong className="text-amber-300">{money(r.creditSellingRatePaise)}</strong><small className="block">{r.creditSellingDiscountPercent??'—'}% off</small></div>
          <div>Expiry / Manufactured<br/><strong>{date(r.expiryDate)} / {date(r.manufactureDate)}</strong></div><div>Received date<br/><strong>{date(r.receivedDate)}</strong></div>
          <div>Available<br/><strong>{r.availableQuantity} {r.baseStockUnit} ({r.availablePackages??'—'} packs)</strong></div><div>Received / Sold / Returned<br/><strong>{r.receivedQuantity??'—'} / {r.soldQuantity} / {r.returnedQuantity}</strong></div><div>Status<br/><strong>{r.stockStatus} · {r.ownershipType||'—'}</strong></div>
        </div>
        {r.usageInstructions&&Object.entries(r.usageInstructions).filter(([,v])=>v).map(([k,v])=><p key={k} className="text-xs text-zinc-400"><strong className="capitalize">{k}:</strong> {String(v)}</p>)}
      </article>)}
      {!filtered.length&&<p className="text-zinc-400">No matching products or batches.</p>}
    </div>}
  </div>;
};
export default ProductList;
