import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { formatDateDMY, getIstDateKey } from '../utils/stockInwardHelpers';
import { formatUnitForDisplay } from '../utils/billingHelpers';
import { poLineProgress } from '../utils/poReceivingWorkspace';
import './PoReceivingChecklist.css';

const qty = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
const PRODUCTS_PER_PAGE = 3;
const columns = ['Batch / lot number', 'MFG date', 'Expiry date', 'Received packs', 'Free packs', 'Damaged packs', 'Rejected packs', 'MRP / pack (₹)', 'Remarks'];
type Props = { po: any; supplier: string; onClose: () => void };

export default function PoReceivingChecklist({ po, supplier, onClose }: Props) {
  const pages = checklistPages(po);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const existingOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = existingOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div className="po-receiving-print-dialog" role="dialog" aria-modal="true" aria-label="Warehouse receiving checklist">
      <div className="po-receiving-print-toolbar">
        <div><strong>Warehouse receiving checklist</strong><small>A4 landscape · {pages.length} page{pages.length === 1 ? '' : 's'} · handwriting-ready</small></div>
        <div className="po-receiving-print-actions">
          <button type="button" onClick={onClose}><X size={17}/> Close</button>
          <button type="button" onClick={() => window.print()} className="po-receiving-print-primary"><Printer size={17}/> Print / Save PDF</button>
        </div>
      </div>
      <div className="po-receiving-print-scroll">
        <PoReceivingChecklistPages po={po} supplier={supplier} />
      </div>
    </div>, document.body);
}

function checklistPages(po: any): any[][] {
  const items: any[] = Array.isArray(po.items) ? po.items : [];
  return Array.from({ length: Math.max(1, Math.ceil(items.length / PRODUCTS_PER_PAGE)) }, (_, index) =>
    items.slice(index * PRODUCTS_PER_PAGE, (index + 1) * PRODUCTS_PER_PAGE));
}

/** The document body is independent of receiving form and staged batch values. */
export function PoReceivingChecklistPages({ po, supplier }: Pick<Props, 'po' | 'supplier'>) {
  const pages = checklistPages(po);
  const historical = ['RECEIVED', 'CLOSED', 'CANCELLED'].includes(String(po.status).toUpperCase());
  return <>
      {pages.map((page, pageIndex) => (
        <section key={pageIndex} className="po-receiving-print-page">
          <header className="po-receiving-print-heading">
            <div><h1>KAKATIYA AQUA NEEDS</h1><h2>Purchase Order · Godown Receiving Checklist</h2></div>
            <div><strong>{po.poNumber || 'PO'}</strong><span>PO date: {formatDateDMY(po.orderDate || po.createdAt)}</span><span>Printed: {formatDateDMY(getIstDateKey())}</span></div>
          </header>
          <div className="po-receiving-print-meta">
            <div><b>Supplier:</b> {supplier}</div>
            <div><b>Company / brand:</b> {po.companyName || po.companyId?.name || '—'}</div>
            <div><b>Status:</b> {String(po.status || '—').replaceAll('_', ' ')}</div>
            <div><b>Delivery vehicle no.:</b> <i/></div>
            <div><b>Driver / phone:</b> <i/></div>
            <div><b>Supplier invoice / LR no.:</b> <i/></div>
            <div><b>Actual received date:</b> <i/></div>
            <div><b>Delivery / godown:</b> <i/></div>
            <div><b>Recorded vehicle:</b> {po.vehicleDetails?.vehicleNumber || 'Not recorded'}</div>
          </div>
          <p className="po-receiving-print-instructions">{historical ? 'Historical PO — reference only. Do not receive stock against a closed order. ' : ''}Count in packages. Write one line per physical batch, including MFG and expiry from the pack. Extra batches: print another copy of this page. Enter received (good paid), free, damaged and rejected packs separately. Do not count the same pack twice.</p>
          {page.map((item, index) => {
            const counts = poLineProgress(item);
            return <article className="po-receiving-print-product" key={item._id || `${item.productId}-${index}`}>
              <div className="po-receiving-print-product-head">
                <div><b>{pageIndex * PRODUCTS_PER_PAGE + index + 1}. {item.productName || 'Product'}</b><span>{[item.productCode, item.brandName, item.packageType ? `${item.packageType} (${item.packSize ?? '—'} ${item.measurementUnit ? formatUnitForDisplay(item.measurementUnit) : ''})` : ''].filter(Boolean).join(' · ')}</span></div>
                <div className="po-receiving-print-counts"><span>Ordered <b>{qty(counts.ordered)}</b></span><span>Posted <b>{qty(counts.posted)}</b></span><span>In review <b>{qty(counts.inReview)}</b></span><span>Due <b>{qty(counts.toReceive)}</b></span></div>
              </div>
              <div className="po-receiving-print-tax"><span>HSN: <i/></span><span>GST % (if applicable): <i/></span><span>Condition / seal: <i/></span></div>
              <table>
                <colgroup>{[18,12,12,9,8,9,9,10,13].map((width,i) => <col key={i} style={{width: width+'%'}}/>)}</colgroup>
                <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
                <tbody>{[0,1].map(row => <tr key={row}>{columns.map(column => <td key={column} aria-label={column}>&nbsp;</td>)}</tr>)}</tbody>
              </table>
            </article>;
          })}
          {!page.length && <p>No products on this purchase order.</p>}
          <footer className="po-receiving-print-footer">
            <div>Verified by / signature <i/></div><div>Checked date / time <i/></div><div>Supervisor / notes <i/></div>
            <strong>Page {pageIndex + 1} of {pages.length}</strong>
          </footer>
        </section>
      ))}
    </>;
}
