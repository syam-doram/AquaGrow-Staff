import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, Loader2, RefreshCw, Search, X } from 'lucide-react';
import {
  BuyerSelectOption,
  filterBuyerOptions,
  mergePreservedBuyerOptions,
} from '../utils/buyerSelectionHelpers';

interface SearchableBuyerSelectProps {
  buyers: BuyerSelectOption[];
  value: string;
  onChange: (buyerId: string, buyer?: BuyerSelectOption) => void;
  historicalBuyer?: BuyerSelectOption | null;
  includeInactive?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  placeholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  disabled?: boolean;
  testId?: string;
}

export const SearchableBuyerSelect: React.FC<SearchableBuyerSelectProps> = ({
  buyers,
  value,
  onChange,
  historicalBuyer,
  includeInactive = false,
  loading = false,
  error = null,
  onRetry,
  placeholder = 'Search & select registered buyer...',
  emptyText = 'No active registered buyers found in Buyer Master.',
  allowClear = false,
  disabled = false,
  testId = 'searchable-buyer-select',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const mergedBuyers = useMemo(
    () => mergePreservedBuyerOptions(buyers, historicalBuyer, includeInactive),
    [buyers, historicalBuyer, includeInactive]
  );

  const selectedBuyer = useMemo(
    () => mergedBuyers.find((b) => b._id === String(value || '')) || null,
    [mergedBuyers, value]
  );

  const filteredBuyers = useMemo(
    () => filterBuyerOptions(mergedBuyers, query),
    [mergedBuyers, query]
  );

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const formatLabel = (b: BuyerSelectOption) =>
    `${b.buyerCode ? `${b.buyerCode} — ` : ''}${b.buyerName}${b.companyName ? ` (${b.companyName})` : ''}${b.location || b.mobileNumber ? ` · ${b.location || b.mobileNumber}` : ''}`;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          data-testid={testId}
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className="flex-1 min-w-0 flex items-center justify-between gap-2 bg-zinc-950 border border-white/15 hover:border-emerald-500/50 rounded-xl px-3 py-2 text-left text-sm text-white transition disabled:opacity-50"
        >
          <span className={`truncate ${selectedBuyer ? 'text-white' : 'text-zinc-500'}`}>
            {loading && mergedBuyers.length === 0
              ? 'Loading registered buyers...'
              : selectedBuyer
                ? formatLabel(selectedBuyer)
                : placeholder}
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {selectedBuyer && selectedBuyer.isActive === false && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px]">
                Inactive
              </span>
            )}
            {loading ? (
              <Loader2 size={14} className="text-emerald-400 animate-spin" />
            ) : (
              <ChevronDown size={14} className={`text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            )}
          </span>
        </button>

        {allowClear && value && !disabled && (
          <button
            type="button"
            data-testid={`${testId}-clear`}
            onClick={() => {
              onChange('', undefined);
              setQuery('');
              setOpen(false);
            }}
            title="Clear buyer selection"
            className="px-2.5 rounded-xl bg-zinc-950 border border-white/15 text-zinc-400 hover:text-white hover:border-white/30"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {error && (
        <div
          data-testid={`${testId}-error`}
          className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-red-500/10 border border-red-500/30 px-2.5 py-1.5 text-xs text-red-300"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle size={13} className="shrink-0" />
            <span>Failed to load registered buyers: {error}</span>
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/30 text-red-200 font-semibold shrink-0"
            >
              <RefreshCw size={11} /> Retry
            </button>
          )}
        </div>
      )}

      {!loading && !error && mergedBuyers.length === 0 && (
        <p data-testid={`${testId}-empty`} className="mt-1 text-[11px] text-amber-300">
          {emptyText}
        </p>
      )}

      {open && !disabled && (
        <div className="absolute z-50 left-0 right-0 mt-1 rounded-xl bg-zinc-900 border border-white/15 shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-white/10 bg-zinc-950/80">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
              <input
                type="text"
                autoFocus
                data-testid={`${testId}-search`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search buyer code, name, company, mobile, location..."
                className="w-full bg-zinc-900 border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div role="listbox" className="max-h-60 overflow-y-auto divide-y divide-white/5">
            {allowClear && (
              <button
                type="button"
                role="option"
                aria-selected={!value}
                onClick={() => {
                  onChange('', undefined);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-zinc-400 hover:bg-white/5"
              >
                -- None / Unassigned --
              </button>
            )}

            {loading && mergedBuyers.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-emerald-400" /> Loading registered buyers...
              </div>
            ) : filteredBuyers.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-zinc-400">
                {mergedBuyers.length === 0
                  ? emptyText
                  : `No registered buyers match "${query.trim()}".`}
              </div>
            ) : (
              filteredBuyers.map((b) => {
                const isSelected = String(value || '') === b._id;
                return (
                  <button
                    key={b._id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-testid={`${testId}-option-${b._id}`}
                    onClick={() => {
                      onChange(b._id, b);
                      setQuery('');
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition ${
                      isSelected ? 'bg-emerald-500/15 text-emerald-200' : 'text-zinc-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {b.buyerCode && (
                          <span className="font-mono text-[11px] font-semibold text-emerald-400">{b.buyerCode}</span>
                        )}
                        <span className="font-semibold text-white">{b.buyerName}</span>
                        {b.companyName && <span className="text-zinc-400">({b.companyName})</span>}
                        {b.isActive === false && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                            Inactive (Saved)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                        {b.mobileNumber || 'No mobile'}{b.location ? ` · ${b.location}` : ''}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="text-[10px] font-semibold text-emerald-400 shrink-0">Selected</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
