import api from '../services/api';

export async function previewBatchBilling(payload: any) {
  const { data } = await api.post('/shop/sales/preview', payload);
  return data;
}
export function confirmBatchBilling(preview: any) {
  if (!preview.draftFingerprint || !Array.isArray(preview.lines)) throw new Error('Server billing preview is incomplete.');
  const lines = preview.lines.map((l: any) => `${l.productName} | Batch ${l.batchNumber || '—'} | ${l.quantity} ${l.unit} | rate ₹${(l.finalUnitPricePaise / 100).toFixed(2)} | ₹${(l.totalPaise / 100).toFixed(2)}`);
  return window.confirm('Confirm actual batch prices (GST included in total)\n' + lines.join('\n') + '\nTotal ₹' + (preview.totalAmountPaise/100).toFixed(2));
}
