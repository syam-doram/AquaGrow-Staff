import React, { useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import api from '../services/api';
import type { PreviousReceivingBatch } from '../utils/previousReceivingBatch';

export default function PreviousReceivingBatchPicker({ poId, productId, lang, disabled, onChoose }: {
  poId: string;
  productId: string;
  lang: string;
  disabled?: boolean;
  onChoose: (batch: PreviousReceivingBatch) => void;
}) {
  const [rows, setRows] = useState<PreviousReceivingBatch[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const tx = (en: string, te: string) => lang === 'te' ? te : en;

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setStatus('loading');
    setRows([]);
    api.get(`/shop/stock-inward/pos/${encodeURIComponent(poId)}/products/${encodeURIComponent(productId)}/previous-batches`, {
      signal: controller.signal,
    }).then(({ data }) => {
      if (!current) return;
      if (!Array.isArray(data)) throw new Error('Invalid batch history');
      setRows(data);
      setStatus('ready');
    }).catch(() => {
      if (current) setStatus('error');
    });
    return () => { current = false; controller.abort(); };
  }, [poId, productId, retry]);

  return (
    <div className="mb-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2" aria-busy={status === 'loading'}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="inward-previous-batch" className="flex items-center gap-2 text-sm font-semibold">
          <History size={16} className="text-emerald-500" />
          {tx('Previous batch numbers', 'పాత బ్యాచ్ నంబర్లు')}
        </label>
        <button type="button" onClick={() => setRetry(n => n + 1)} disabled={status === 'loading' || disabled}
          title={tx('Refresh previous batches', 'పాత బ్యాచ్‌లు రిఫ్రెష్ చేయండి')}
          aria-label={tx('Refresh previous batches', 'పాత బ్యాచ్‌లు రిఫ్రెష్ చేయండి')}
          className="po-button po-button-small po-secondary">
          <RefreshCw size={14} className={status === 'loading' ? 'animate-spin' : ''} />
        </button>
      </div>
      <select id="inward-previous-batch" data-testid="inward-previous-batch"
        value="" disabled={status !== 'ready' || rows.length === 0 || disabled}
        onChange={event => {
          if (event.target.value === '') return;
          const chosen = rows[Number(event.target.value)];
          if (chosen) onChoose(chosen);
        }}
        className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white text-sm disabled:opacity-60">
        <option value="">
          {status === 'loading' ? tx('Loading previous batches…', 'పాత బ్యాచ్‌లు లోడ్ అవుతున్నాయి…')
            : status === 'error' ? tx('Batch history unavailable', 'పాత బ్యాచ్‌లు అందుబాటులో లేవు')
            : rows.length === 0 ? tx('No previous batches', 'పాత బ్యాచ్‌లు లేవు')
            : tx(`Select previous batch (${rows.length})`, `పాత బ్యాచ్ ఎంచుకోండి (${rows.length})`)}
        </option>
        {rows.map((row, i) => (
          <option key={JSON.stringify([row.batchNumber, row.manufactureDate, row.expiryDate])} value={i}>
            {row.batchNumber}
            {row.manufactureDate ? ` · Mfg ${row.manufactureDate}` : ''}
            {row.expiryDate ? ` · Exp ${row.expiryDate}` : ''}
            {row.expired ? ' · EXPIRED' : row.status === 'quarantined' ? ' · QUARANTINED' : row.status === 'depleted' ? ' · No stock' : ''}
          </option>
        ))}
      </select>
      <p role="status" className="text-xs po-muted">
        {status === 'error'
          ? tx('Retry using refresh, or type the actual batch number below. Receipt entry is still available.',
              'రిఫ్రెష్ చేయండి లేదా కింద అసలు బ్యాచ్ నంబర్ నమోదు చేయండి.')
          : tx('Select only if the printed batch matches the goods. Verify the prefilled dates against the package; prices and quantities are not copied. New batch? Type it below.',
              'సరుకుపై ఉన్న బ్యాచ్ నంబర్ సరిపోతే మాత్రమే ఎంచుకోండి. తేదీలు ప్యాకెట్‌తో సరిపోల్చండి. ధరలు, పరిమాణాలు మారవు. కొత్త బ్యాచ్ అయితే కింద నమోదు చేయండి.')}
      </p>
    </div>
  );
}
