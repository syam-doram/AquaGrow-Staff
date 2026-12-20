import React, { useState } from 'react';
import { Download, Eye, FileText, Loader2 } from 'lucide-react';
import api from '../services/api';
import { extractApiError } from '../utils/billingHelpers';

interface Props {
  cultureId: string;
  cultureCode?: string;
}

export const CultureFinalStatementButton: React.FC<Props> = ({ cultureId, cultureCode }) => {
  const [includeCash, setIncludeCash] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleFetchPdf = async (mode: 'preview' | 'download') => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.get(`/shop/cultures/${cultureId}/final-statement/pdf`, {
        params: {
          variant: 'farmer',
          includeCash: includeCash ? 'true' : 'false',
          ...(mode === 'download' ? { download: 'true' } : {}),
        },
        responseType: 'blob',
      });
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      if (mode === 'download') {
        const a = document.createElement('a');
        a.href = url;
        const safeCode = (cultureCode || cultureId).replace(/[^a-zA-Z0-9_-]/g, '');
        a.download = `culture-statement-${safeCode}-farmer.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setErrMsg(extractApiError(err, 'Unable to generate culture statement PDF'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
          <FileText size={14} className="text-cyan-400" />
          <span>Farmer Culture Statement PDF (A4)</span>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeCash}
            onChange={(e) => setIncludeCash(e.target.checked)}
            className="rounded border-slate-600 bg-slate-900 text-cyan-500"
          />
          <span>Include Cash Bills</span>
        </label>
      </div>

      {errMsg && <p className="text-xs text-rose-400">{errMsg}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleFetchPdf('preview')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-medium disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />}
          Open / Print PDF
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleFetchPdf('download')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
          Download Farmer Statement PDF
        </button>
      </div>
    </div>
  );
};
