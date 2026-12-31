import React, { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { Package, Search, Loader2, RefreshCw, Download, Printer, ChevronDown, AlertCircle } from 'lucide-react';
import {
  brandName, buildManualPriceList, buildManualPricePrintHtml, filterProducts, groupProducts,
  isCurrentStock, isPrintableRate, money, packageLabel, productRates, quantity, type BatchPriceRow,
} from '../utils/productPriceList';
import './ProductList.css';

const date = (d?: string | null) => d && Number.isFinite(Date.parse(d))
  ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
const percent = (n?: number | null) => typeof n === 'number' && Number.isFinite(n) ? n + '%' : '—';
const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' }));
const text = (v: unknown) => v == null || v === '' ? '—' : String(v);

function ProductCard({ rows }: { rows: BatchPriceRow[] }) {
  const p = rows[0];
  const stock = rows.filter(r => isCurrentStock(r));
  const rates = productRates(rows);
  const waiting = stock.filter(r => !isPrintableRate(r)).length;
  const packages = stock.reduce((sum, r) => sum + (r.availablePackages ?? r.availableQuantity! / (r.baseUnitsPerPackage || 1)), 0);
  const stockText = p.productActive === false ? 'Inactive' : stock.length ? quantity(packages) + ' packs in stock' : 'Out of stock';
  return <article className="price-card">
    <div className="price-card-header">
      <div className="price-card-icon"><Package size={21}/></div>
      <div className="price-card-heading">
        <h2>{p.productName}</h2>
        <p>{brandName(p)}{p.category ? ' · ' + p.category : ''}</p>
      </div>
      <span className={'price-stock-badge ' + (stock.length ? 'price-stock-ok' : 'price-stock-empty')}>{stockText}</span>
    </div>
    <div className="price-pack-line"><span>{packageLabel(p)}</span><span>{p.code || ''}</span></div>
    <div className="price-current">
      {rates.length ? rates.map((rate, index) => <div className="price-rate-variant" key={rate.batches.join('|') + index}>
        {rate.showBatches && <div className="price-batch-label">Batch: {rate.batches.join(', ')}</div>}
        <div className="price-tax-line"><span>MRP <strong>{money(rate.mrp)}</strong></span><span>GST <strong>{percent(rate.gst)}</strong></span></div>
        <div className="price-two-rates">
          <div className="price-cash"><span>Cash price</span><strong>{money(rate.cash)}</strong></div>
          <div className="price-credit"><span>Credit price</span><strong>{money(rate.credit)}</strong></div>
        </div>
      </div>) : <div className="price-no-rate">
        <strong>{stock.length ? 'No approved current rate' : 'No current stock'}</strong>
        <span>Batch rates are available in the details below.</span>
      </div>}
      {!!waiting && <div className="price-review"><AlertCircle size={14}/> {waiting} current {waiting === 1 ? 'batch requires' : 'batches require'} price review; excluded from print.</div>}
    </div>
    <details className="price-batch-details">
      <summary><span>{rows.filter(r => r.batchId).length} batch records</span><span>View details <ChevronDown size={16}/></span></summary>
      <div className="price-batch-list">{rows.map(r => <div key={r.batchId || r.productId} className="price-batch-record">
        <div className="price-batch-top"><strong>{r.batchNumber || 'No batch'}</strong><span className={r.pricingStatus === 'approved' ? 'price-approved' : 'price-review-text'}>{r.pricingStatus === 'approved' ? 'Approved' : 'Review required'}</span></div>
        {r.manufacturerBatchNumber && r.manufacturerBatchNumber !== r.batchNumber && <small>Manufacturer batch: {r.manufacturerBatchNumber}</small>}
        <dl>
          <div><dt>MRP / GST</dt><dd>{money(r.sellingMrpPaise)} / {percent(r.saleGstRate)}</dd></div>
          <div><dt>Cash</dt><dd>{money(r.cashSellingRatePaise)} · {percent(r.cashSellingDiscountPercent)} off</dd></div>
          <div><dt>Credit</dt><dd>{money(r.creditSellingRatePaise)} · {percent(r.creditSellingDiscountPercent)} off</dd></div>
          <div><dt>HSN</dt><dd>{text(r.hsnCode)}</dd></div>
          <div><dt>Available</dt><dd>{quantity(r.availablePackages)} packs</dd></div>
          <div><dt>Received / sold / returned (base)</dt><dd>{quantity(r.receivedQuantity)} / {quantity(r.soldQuantity)} / {quantity(r.returnedQuantity)} {r.baseStockUnit}</dd></div>
          <div><dt>Manufactured</dt><dd>{date(r.manufactureDate)}</dd></div>
          <div><dt>Expiry</dt><dd>{date(r.expiryDate)}</dd></div>
          <div><dt>Received</dt><dd>{date(r.receivedDate)}</dd></div>
          <div><dt>Status</dt><dd>{text(r.stockStatus)} · {text(r.ownershipType)}</dd></div>
        </dl>
      </div>)}</div>
      {p.usageInstructions && Object.entries(p.usageInstructions).some(([,v]) => v) &&
        <div className="price-usage"><h3>Usage instructions</h3>{Object.entries(p.usageInstructions).filter(([,v]) => v).map(([k,v]) => <p key={k}><b>{k}: </b>{String(v)}</p>)}</div>}
    </details>
  </article>;
}

const ProductList: React.FC = () => {
  const [rows, setRows] = useState<BatchPriceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [inStock, setInStock] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const load = async () => {
    setLoading(true); setError('');
    try {
      const { data } = await api.get('/shop/inventory/batch-price-list');
      if (!Array.isArray(data)) throw new Error('Invalid price list');
      setRows(data); setLoadedAt(new Date());
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Could not load batch price list. Refresh and try again.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const brands = useMemo(() => options(rows.map(brandName)), [rows]);
  const categories = useMemo(() => options(rows.map(r => r.category || '')), [rows]);
  const filtered = filterProducts(rows, { search, brand, category, inStock });
  // Match by batch if searched for a batch, but keep the whole product visible so
  // other active selling price variants cannot be hidden by a search.
  const matchingIds = new Set(filtered.map(r => r.productId));
  const cards = groupProducts(rows.filter(r => matchingIds.has(r.productId)));
  const totalProducts = new Set(rows.map(r => r.productId)).size;
  const saleableProducts = new Set(rows.filter(r => isPrintableRate(r)).map(r => r.productId)).size;

  const print = async () => {
    // Open synchronously in the user gesture to avoid popup blockers. Always fetch fresh rates.
    const w = window.open('', '_blank', 'width=980,height=850');
    if (!w) { setError('Allow pop-ups to open the printable price list.'); return; }
    w.opener = null;
    w.document.title = 'Preparing price list';
    w.document.body.textContent = 'Checking current approved prices…';
    setPrinting(true); setError('');
    try {
      const { data } = await api.get('/shop/inventory/batch-price-list');
      if (!Array.isArray(data)) throw new Error('Invalid price list response');
      const checkedAt = new Date();
      if (data.some((r: BatchPriceRow) => typeof r.productActive !== 'boolean')) throw new Error('Update the Live API before printing the price list.');
      if (!buildManualPriceList(data, checkedAt).length) throw new Error('No approved in-stock rates are available to print.');
      setRows(data); setLoadedAt(checkedAt);
      if (w.closed) return;
      w.document.open();
      w.document.write(buildManualPricePrintHtml(data, checkedAt));
      w.document.close();
      w.document.getElementById('manual-rate-print')?.addEventListener('click', () => w.print());
      w.focus();
    } catch (e: any) {
      if (!w.closed) w.close();
      setError(e?.response?.data?.error || (e instanceof Error ? e.message : 'Could not check current selling rates. Please try again.'));
    } finally { setPrinting(false); }
  };

  const download = async () => {
    setDownloading(true); setError('');
    try {
      const { data } = await api.get('/shop/inventory/batch-price-list', {
        params: { format: 'pdf', category: category || 'All', brand, search, inStock }, responseType: 'blob',
      });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a'); a.href = url; a.download = 'Kakatiya-Batch-Details.pdf';
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Could not download batch details PDF. Please try again.'); }
    finally { setDownloading(false); }
  };

  return <main className="price-catalogue">
    <header className="price-page-header">
      <div><h1><Package size={27}/> Products & Prices</h1><p>Approved GST-inclusive selling rates, by product and batch.</p></div>
      <div className="price-actions">
        <button type="button" onClick={load} disabled={loading} className="price-btn"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> Refresh</button>
        <button type="button" onClick={download} disabled={loading || downloading} className="price-btn"><Download size={16}/>{downloading ? 'Downloading…' : 'Batch details PDF'}</button>
        <button type="button" onClick={print} disabled={printing || loading} className="price-btn price-btn-primary"><Printer size={17}/>{printing ? 'Checking rates…' : 'Print all rates'}</button>
      </div>
    </header>
    {!loading && <section className="price-overview" aria-label="Product catalogue summary">
      <div><span>Products</span><strong>{totalProducts}</strong></div>
      <div><span>Brands</span><strong>{brands.length}</strong></div>
      <div><span>Ready to sell</span><strong>{saleableProducts}</strong></div>
      <p><Printer size={20}/><span><b>Manual billing price list</b>Print all current rates in A4 format before a power cut. Save as PDF from the print window.</span></p>
    </section>}
    <section className="price-toolbar" aria-label="Filter products">
      <label className="price-search"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search product, brand, SKU or batch" aria-label="Search products"/></label>
      <select value={brand} onChange={e => setBrand(e.target.value)} aria-label="Filter by brand"><option value="">All brands</option>{brands.map(v => <option key={v} value={v}>{v}</option>)}</select>
      <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Filter by category"><option value="">All categories</option>{categories.map(v => <option key={v} value={v}>{v}</option>)}</select>
      <label className="price-stock-filter"><input type="checkbox" checked={inStock} onChange={e => setInStock(e.target.checked)}/> In-stock only</label>
    </section>
    {error && <div className="price-error" role="alert"><AlertCircle size={18}/>{error}</div>}
    {loading ? <div className="price-empty"><Loader2 className="animate-spin" size={22}/> Loading products…</div> : <>
      <div className="price-results"><span>{cards.length} of {totalProducts} products</span>{loadedAt && <span>Updated {loadedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST</span>}</div>
      {cards.length ? <div className="price-product-grid">{cards.map(group => <ProductCard key={group[0].productId} rows={group}/>)}</div> : <div className="price-empty"><Package size={30}/><b>No matching products</b><span>Try another brand, category or search term.</span><button type="button" className="price-btn" onClick={() => { setSearch(''); setBrand(''); setCategory(''); setInStock(false); }}>Clear filters</button></div>}
    </>}
  </main>;
};
export default ProductList;
