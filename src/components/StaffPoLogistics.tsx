import React, { useEffect, useState } from 'react';
import { CheckCircle2, Truck } from 'lucide-react';
import api from '../services/api';
import { useStaffI18n } from '../i18n/staffLabels';

const stages = ['awaiting_loading', 'loaded_at_supplier', 'dispatched', 'arrived_at_shop', 'unloaded'] as const;
const stageLabel: Record<string, string> = {
  awaiting_loading: 'Awaiting loading', loaded_at_supplier: 'Loaded at supplier', dispatched: 'Dispatched',
  arrived_at_shop: 'Arrived at godown', unloaded: 'Unloaded', grn_completed: 'GRN completed',
};
const costs = [
  ['freight', 'Vehicle freight (Baduga)', 'వాహన బాడుగ'],
  ['own_vehicle_fuel', 'Own vehicle fuel', 'సొంత వాహనం ఇంధనం'],
  ['loading', 'Loading labour', 'లోడింగ్ కూలీ'],
  ['unloading', 'Unloading labour', 'అన్‌లోడింగ్ కూలీ'],
  ['other', 'Other transport cost', 'ఇతర రవాణా ఖర్చు'],
] as const;
const money = (v: number) => (v / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
const inputClass = 'w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white disabled:opacity-70';

export default function StaffPoLogistics({ poId, canEdit, canAddVehicle = false, onSaved, onDirtyChange, onBusyChange, refreshKey = 0 }: { poId: string; canEdit: boolean; canAddVehicle?: boolean; onSaved: () => void; onDirtyChange?: (dirty: boolean) => void; onBusyChange?: (busy: boolean) => void; refreshKey?: number }) {
  const { lang } = useStaffI18n();
  const [data, setData] = useState<any>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reload, setReload] = useState(0);
  const [initial, setInitial] = useState<{ values: Record<string,string>; amounts: Record<string,string> } | null>(null);
  const shipments: any[] = data?.shipments || [];
  const active = shipments.find(s => s.logisticsStatus !== 'grn_completed');
  const report = active?.staffCostReport;
  const vehicleSource = active || (!shipments.length ? data?.vehicleDetails : undefined);
  const missingVehicle = Boolean(data && !String(vehicleSource?.vehicleNumber || '').trim());
  const addOnly = !canEdit && canAddVehicle && missingVehicle;
  const disabled = (!canEdit && !addOnly) || busy || !data;
  const costDisabled = !canEdit || disabled || report?.status === 'RECORDED';
  const canResubmit = canEdit && report?.status === 'REJECTED';
  const dirty = Boolean((canEdit || addOnly) && initial && (JSON.stringify(values) !== JSON.stringify(initial.values) || JSON.stringify(amounts) !== JSON.stringify(initial.amounts)));
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const restore = () => { if (initial) { setValues(initial.values); setAmounts(initial.amounts); setError(''); } };
  const display = active || (canEdit || addOnly ? vehicleSource : shipments[0] || vehicleSource) || {};
  const currentStage = display.logisticsStatus || ((canEdit || addOnly) && !active && shipments.length ? 'awaiting_loading' : data?.logisticsStatus) || 'awaiting_loading';
  const reportTotal = costs.reduce((sum, [key]) => sum + (Number(amounts[key]) || 0), 0);
  const recordedTotal = (data?.recordedTransportCosts || []).reduce((n: number, c: any) => n + Number(c.amountPaise || 0), 0);
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setInitial(null);
    setError('');
    api.get('/shop/stock-inward/pos/' + encodeURIComponent(poId) + '/logistics').then(({ data: result }) => {
      if (cancelled) return;
      setData(result);
      const list = result.shipments || [];
      const open = list.find((s: any) => s.logisticsStatus !== 'grn_completed');
      const v = open || (!list.length ? result.vehicleDetails || {} : {});
      const initialStage = open?.logisticsStatus || (!list.length ? result.logisticsStatus : '') || 'awaiting_loading';
      const initialValues = {
        logisticsStatus: stages.includes(initialStage) ? initialStage : 'awaiting_loading',
        ownership: v.ownership || 'hired', vehicleType: v.vehicleType || 'lorry',
        vehicleNumber: v.vehicleNumber || '', driverName: v.driverName || '', driverPhone: v.driverPhone || '',
        supplierLoadingLocation: v.supplierLoadingLocation || (!list.length ? result.supplierLoadingLocation || '' : ''),
        shopUnloadingLocation: v.shopUnloadingLocation || result.shopUnloadingLocation || 'Kakatiya Aqua Needs Main Godown',
        notes: v.notes || '', costNotes: open?.staffCostReport?.notes || '',
      };
      const initialAmounts = Object.fromEntries(costs.map(([key]) => [key, open?.staffCostReport?.amountsPaise?.[key] ? String(open.staffCostReport.amountsPaise[key] / 100) : '']));
      setValues(initialValues); setAmounts(initialAmounts); setInitial({ values: initialValues, amounts: initialAmounts });
    }).catch(err => { if (!cancelled) setError(err?.response?.data?.error || 'Unable to load PO logistics.'); });
    return () => { cancelled = true; };
  }, [poId, reload, refreshKey]);

  const save = async () => {
    if (disabled || (!dirty && !canResubmit)) return;
    setError(''); setSuccess('');
    if (addOnly) {
      const vehicleNumber = (values.vehicleNumber || '').trim().toUpperCase();
      if (!vehicleNumber || !/^[A-Z0-9][A-Z0-9 -]*$/.test(vehicleNumber)) {
        setError('Enter the actual vehicle registration number.'); return;
      }
      setBusy(true);
      try {
        await api.put('/shop/stock-inward/pos/' + encodeURIComponent(poId) + '/vehicle', {
          vehicleNumber, ownership: values.ownership, vehicleType: values.vehicleType,
          driverName: values.driverName, driverPhone: values.driverPhone,
        });
        setSuccess('Vehicle added to this PO.');
        setInitial({ values, amounts });
        setReload(n => n + 1);
        onSaved();
      } catch (err: any) {
        setError(err?.response?.data?.error || 'Unable to add vehicle details.');
      } finally { setBusy(false); }
      return;
    }
    const parsed: Record<string, number> = {};
    for (const [key] of costs) {
      const value = (amounts[key] || '').trim();
      if (value && !/^\d+(\.\d{1,2})?$/.test(value)) { setError('Enter a valid non-negative rupee amount (up to 2 decimals).'); return; }
      const paise = Math.round(Number(value || 0) * 100);
      if (!Number.isSafeInteger(paise) || paise > 10000000000) { setError('Amount is too large.'); return; }
      if (paise > 0) parsed[key] = paise;
    }
    const changed = report?.status !== 'RECORDED' && (
      costs.some(([key]) => (parsed[key] || 0) !== (report?.amountsPaise?.[key] || 0)) ||
      (values.costNotes || '') !== (report?.notes || '') || report?.status === 'REJECTED'
    );
    if (changed && !Object.keys(parsed).length) { setError('Enter at least one positive cost to submit a report.'); return; }
    setBusy(true);
    try {
      await api.put('/shop/stock-inward/pos/' + encodeURIComponent(poId) + '/logistics', {
        ...values, shipmentId: active?._id,
        ...(changed ? { reportedCostsPaise: parsed, expectedCostRevision: report?.revision || '' } : {}),
      });
      setSuccess(changed ? 'Vehicle details saved. Costs submitted for Admin review.' : 'Vehicle details saved.');
      setInitial({ values, amounts });
      setReload(n => n + 1);
      onSaved();
    } catch (err: any) { setError(err?.response?.data?.error || 'Unable to save vehicle details.'); }
    finally { setBusy(false); }
  };
  const field = (key: string, label: string, lock = false, placeholder = "") => <label className="text-xs text-zinc-400 space-y-1">{label}
    <input className={inputClass} disabled={disabled || lock} placeholder={placeholder} maxLength={key === "vehicleNumber" ? 40 : key === "driverPhone" ? 30 : key === "notes" ? 500 : 160} value={values[key] || ''} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} />
  </label>;
  return <section className="po-surface po-logistics">
    <div className="po-section-header"><div><h2 className="flex items-center gap-2"><Truck size={20} /> {lang === 'te' ? 'వాహనం & రవాణా ఖర్చులు' : 'Vehicle & transport costs'}</h2><p>Delivery details and transport expense reporting for this PO.</p></div>{data && <span className="po-status">{stageLabel[currentStage] || currentStage}</span>}</div>
    {error && <p role="alert" className="text-sm text-rose-300">{error} <button type="button" onClick={() => { if (!dirty || window.confirm('Discard unsaved vehicle and cost changes?')) setReload(n => n + 1); }} className="underline">Reload</button></p>}
    {success && <p role="status" className="text-xs text-emerald-300">{success}</p>}
    {!data ? (!error && <p className="text-xs text-zinc-400">Loading vehicle details...</p>) : <>
      <div className="po-logistics-summary">
        <div><span>Shipment</span><strong>{display.shipmentNumber || 'Not created'}</strong></div>
        <div><span>Vehicle number</span><strong>{display.vehicleNumber || 'Not added'}</strong></div>
        <div><span>Driver / mobile</span><strong>{display.driverName || '—'}</strong><small>{display.driverPhone || ''}</small></div>
        <div><span>Recorded expenses</span><strong className="po-posted">{money(recordedTotal)}</strong></div>
      </div>
      <div className="po-delivery-track" aria-label="Delivery progress">{stages.map((stage, i) => {
        const position = currentStage === 'grn_completed' ? stages.length : stages.indexOf(currentStage);
        return <div key={stage} className={position >= i ? 'is-complete' : ''}><span>{position >= i ? <CheckCircle2 size={15}/> : <i/>}</span>{stageLabel[stage]}</div>;
      })}</div>
      {canEdit ? <>
        <div className="po-subheading">{missingVehicle ? 'Add vehicle details' : 'Vehicle & delivery information'}</div>
        {missingVehicle && <p className="po-warning">No vehicle recorded for this delivery. Enter the actual registration number and driver details from the godown.</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="text-xs text-zinc-400 space-y-1">Delivery stage<select className={inputClass} disabled={disabled} value={values.logisticsStatus}
            onChange={e => setValues(v => ({ ...v, logisticsStatus: e.target.value }))}>
            {stages.filter(s => !active || stages.indexOf(s) >= stages.indexOf(active.logisticsStatus)).map(s => <option key={s} value={s}>{stageLabel[s]}</option>)}
          </select></label>
          <label className="text-xs text-zinc-400 space-y-1">Vehicle ownership<select className={inputClass} disabled={disabled} value={values.ownership} onChange={e => setValues(v => ({ ...v, ownership: e.target.value }))}><option value="hired">Hired</option><option value="own">Own</option></select></label>
          <label className="text-xs text-zinc-400 space-y-1">Vehicle type<select className={inputClass} disabled={disabled} value={values.vehicleType} onChange={e => setValues(v => ({ ...v, vehicleType: e.target.value }))}>{['auto','mini_lorry','lorry','truck','pickup','other'].map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}</select></label>
          {field('vehicleNumber','Vehicle number', false, 'e.g. AP26 AB 1234')}{field('driverName','Driver name')}{field('driverPhone','Driver mobile')}
          {field('supplierLoadingLocation','Loading location')}{field('shopUnloadingLocation','Unloading location')}{field('notes','Delivery notes')}
        </div>
        <div className="border-t border-white/10 pt-3 space-y-3">
          <div className="flex items-center justify-between"><h3 className="text-xs font-bold text-zinc-200">Transport / labour amounts (₹)</h3>{report && <span className="text-xs text-amber-300">{report.status.replaceAll('_',' ')}</span>}</div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{costs.map(([key, label, te]) => <label key={key} className="text-xs text-zinc-400 space-y-1">{lang === 'te' ? te : label}<input inputMode="decimal" placeholder="0.00" className={inputClass} disabled={costDisabled} value={amounts[key] || ''} onChange={e => setAmounts(a => ({ ...a, [key]: e.target.value }))}/></label>)}</div>
          <div className="po-cost-total"><span>Staff-reported total (not payment)</span><strong>{money(Math.round(reportTotal * 100))}</strong></div>
          <label className="text-xs text-zinc-400 block">Cost notes<input className={inputClass} disabled={costDisabled} value={values.costNotes || ''} onChange={e => setValues(v => ({ ...v, costNotes: e.target.value }))}/></label>
          <p className="text-xs text-zinc-400">Staff amounts are reported to Admin. No expense payment or stock increase is made by saving here.</p>
          <div className="po-panel-actions">
            {dirty && <button type="button" disabled={busy} className="po-button po-secondary" onClick={restore}>Discard changes</button>}
            <button type="button" disabled={disabled || (!dirty && !canResubmit)} onClick={save} className="po-button">{busy ? 'Saving...' : canResubmit && !dirty ? 'Resubmit costs' : missingVehicle ? 'Add vehicle / save costs' : 'Save vehicle & costs'}</button>
          </div>
        </div>
      </> : addOnly ? <>
        <div className="po-subheading">Add missing vehicle</div>
        <p className="po-warning">No vehicle number was entered for this delivery. Receiving staff can add it now. Existing details, logistics status and expenses cannot be changed here.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {field('vehicleNumber', 'Vehicle registration number *', false, 'e.g. AP26 AB 1234')}
          {field('driverName', 'Driver name', Boolean(vehicleSource?.driverName))}
          {field('driverPhone', 'Driver mobile', Boolean(vehicleSource?.driverPhone))}
          <label className="text-xs text-zinc-400 space-y-1">Vehicle ownership
            <select className={inputClass} disabled={disabled || Boolean(vehicleSource?.ownership)} value={values.ownership} onChange={e => setValues(v => ({ ...v, ownership: e.target.value }))}><option value="hired">Hired</option><option value="own">Own</option></select>
          </label>
          <label className="text-xs text-zinc-400 space-y-1">Vehicle type
            <select className={inputClass} disabled={disabled || Boolean(vehicleSource?.vehicleType)} value={values.vehicleType} onChange={e => setValues(v => ({ ...v, vehicleType: e.target.value }))}>{['auto','mini_lorry','lorry','truck','pickup','other'].map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}</select>
          </label>
        </div>
        <div className="po-panel-actions">
          {dirty && <button type="button" disabled={busy} className="po-button po-secondary" onClick={restore}>Discard changes</button>}
          <button type="button" disabled={disabled || !values.vehicleNumber?.trim()} onClick={save} className="po-button">{busy ? 'Saving...' : 'Add vehicle'}</button>
        </div>
      </> : <p className="po-muted">Read-only shipment details. Editing existing vehicle details, stages or costs requires logistics permission on an open PO.</p>}
      {shipments.length === 0 && !canEdit && !addOnly && <p className="text-xs text-zinc-400">No shipment records.</p>}
      {!!data.recordedTransportCosts?.length && <div className="po-logistics-record">
        <div className="flex justify-between items-center text-xs"><strong>Admin-recorded transport expenses</strong><b className="text-emerald-300">{money(data.recordedTransportCosts.reduce((n: number, c: any) => n + Number(c.amountPaise || 0), 0))}</b></div>
        {data.recordedTransportCosts.map((c: any) => <div key={c._id} className="flex justify-between text-xs text-zinc-300"><span>{String(c.category).replaceAll('_', ' ')} {shipments.find(s => String(s._id) === String(c.shipmentId))?.shipmentNumber || ''}</span><span>{money(Number(c.amountPaise || 0))}</span></div>)}
        <p className="text-[11px] text-zinc-500">Read-only existing expenses; do not report the same expense twice.</p>
      </div>}
      {shipments.map(s => <div key={s._id} className="po-logistics-record">
        <div className="flex justify-between text-xs"><b>{s.shipmentNumber}</b><span className="text-emerald-300">{stageLabel[s.logisticsStatus] || s.logisticsStatus}</span></div>
        <p className="text-xs text-zinc-400">{s.vehicleNumber || 'No vehicle number'} · {s.driverName || 'No driver'} {s.driverPhone || ''}</p>
        <div className="po-muted">{s.supplierLoadingLocation || '—'} → {s.shopUnloadingLocation || '—'}{s.notes ? ' · ' + s.notes : ''}</div>
        {s.staffCostReport && <div className="text-xs text-zinc-300 space-y-1"><b>Cost report: {s.staffCostReport.status.replaceAll('_',' ')}</b>{costs.filter(([key]) => s.staffCostReport.amountsPaise?.[key]).map(([key,label]) => <div key={key}>{label}: {money(s.staffCostReport.amountsPaise[key])}</div>)}{s.staffCostReport.reviewReason && <p className="text-amber-300">{s.staffCostReport.reviewReason}</p>}</div>}
      </div>)}
    </>}
  </section>;
}
