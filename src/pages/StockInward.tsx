import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  FileText,
  History,
  Search,
  Truck,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileUp,
  Info,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import StaffPoLogistics from "../components/StaffPoLogistics";
import PreviousReceivingBatchPicker from '../components/PreviousReceivingBatchPicker';
import { applyPreviousReceivingBatch, editReceivingBatchNumber, type PreviousReceivingBatch } from '../utils/previousReceivingBatch';
import { canReceiveStock, hasStaffPermission } from '../utils/staffAccess';
import { useStaffI18n } from '../i18n/staffLabels';
import {
  computeLineDifferenceWarnings,
  formatDateDMY,
  getIstDateKey,
  isFinancialStaffRole,
  type CascadeProductItem,
  type StagedInvoiceLine,
} from '../utils/stockInwardHelpers';
import { formatPackDescriptor, formatUnitForDisplay } from '../utils/billingHelpers';
import { poLineProgress, poProgress, receivingQueueState, suggestedReceivedQuantity } from '../utils/poReceivingWorkspace';
import './StockInwardWorkspace.css';

interface LineDraft {
  receivedPackages: string;
  freeQtyPackages: string;
  damagedQtyPackages: string;
  rejectedQtyPackages: string;
  batchNumber: string;
  manufactureDate: string;
  expiryDate: string;
  printedMrpPerPackage: string;
  wholesaleRatePerPackage: string;
  hsnCode: string;
  gstPercent: string;
  taxBasis: 'inclusive' | 'exclusive';
  discountPercent: string;
  discountAmount: string;
  staffFlaggedRateMismatch: boolean;
  staffCommercialNote: string;
  remarks: string;
}

const emptyDraft = (): LineDraft => ({
  receivedPackages: '',
  freeQtyPackages: '0',
  damagedQtyPackages: '0',
  rejectedQtyPackages: '0',
  batchNumber: '',
  manufactureDate: '',
  expiryDate: '',
  printedMrpPerPackage: '',
  wholesaleRatePerPackage: '',
  hsnCode: '',
  gstPercent: '0',
  taxBasis: 'exclusive',
  discountPercent: '0',
  discountAmount: '0',
  staffFlaggedRateMismatch: false,
  staffCommercialNote: '',
  remarks: '',
});

const RECON_STYLES: Record<string, string> = {
  Pending: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  'Partially Received': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Matched: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Discrepancy: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Completed: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
};

type PoPanel = 'transport' | 'products' | 'submit' | 'receipts';
const formatQty = (amount: number) => amount.toLocaleString('en-IN', { maximumFractionDigits: 4 });
const readableStatus = (status: string) => String(status || 'Unknown').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

const StockInward: React.FC = () => {
  const { t, lang } = useStaffI18n();
  const { user } = useAuth();
  const isFinancialUser = isFinancialStaffRole(user?.role);
  const [tab, setTab] = useState<"present" | "history">("present");
  const [search, setSearch] = useState("");
  const [queueFilter, setQueueFilter] = useState('all');
  const [panel, setPanel] = useState<PoPanel>('transport');
  const [transportDirty, setTransportDirty] = useState(false);
  const [transportBusy, setTransportBusy] = useState(false);
  const [attachmentReading, setAttachmentReading] = useState(false);
  const [physicallyVerified, setPhysicallyVerified] = useState(false);
  const canReceive = canReceiveStock(user) && tab === "present";
  const canLogistics = hasStaffPermission(user, "purchases:logistics:manage") && tab === "present";

  // Master data from Admin (no free-text suppliers or duplicate product creation)
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [products, setProducts] = useState<CascadeProductItem[]>([]);
  const [pendingPos, setPendingPos] = useState<any[]>([]);
  const [historyPos, setHistoryPos] = useState<any[]>([]);
  const [submittedInvoices, setSubmittedInvoices] = useState<any[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [loadingPos, setLoadingPos] = useState(false);
  const [poRefresh, setPoRefresh] = useState(0);

  // PO-first selection; derive supplier and product context from the selected order.
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedPoId, setSelectedPoId] = useState('');
  const activeReader = React.useRef<FileReader | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const previousBatchChoice = React.useRef<{ key: string; choice: PreviousReceivingBatch } | null>(null);
  const previousBatchKey = `${selectedPoId}:${selectedProductId}`;
  useEffect(() => { previousBatchChoice.current = null; }, [previousBatchKey]);


  // Single supplier invoice header (entered once)
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(getIstDateKey());
  const [receivedDate, setReceivedDate] = useState(getIstDateKey());
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [staffFlaggedCommercialIssue, setStaffFlaggedCommercialIssue] = useState(false);
  const [staffCommercialIssueNote, setStaffCommercialIssueNote] = useState('');

  // Staged multi-product / multi-batch lines
  const [draft, setDraft] = useState<LineDraft>(emptyDraft);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [lines, setLines] = useState<StagedInvoiceLine[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<any>(null);
  const [inspectedInvoice, setInspectedInvoice] = useState<any>(null);
  const [checklistOpen, setChecklistOpen] = useState(false);

  useEffect(() => {
    if (!(lines.length || selectedProductId || invoiceNumber || invoiceNotes || attachmentUrl || attachmentReading || transportDirty || staffFlaggedCommercialIssue || staffCommercialIssueNote)) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [lines.length, selectedProductId, invoiceNumber, invoiceNotes, attachmentUrl, attachmentReading, transportDirty, staffFlaggedCommercialIssue, staffCommercialIssueNote]);

  const loadBootstrapAndQueue = useCallback(async () => {
    setLoadingBootstrap(true);
    setError('');
    try {
      const [bootRes, pendingRes, historyRes] = await Promise.all([
        api.get('/shop/stock-inward/bootstrap'),
        api.get('/shop/stock-inward/pending-pos'),
        api.get('/shop/stock-inward/history-pos'),
      ]);
      const boot = bootRes.data || {};
      setSuppliers(Array.isArray(boot.suppliers) ? boot.suppliers : []);
      setCompanies(Array.isArray(boot.companies) ? boot.companies : []);
      setProducts(Array.isArray(boot.products) ? boot.products : []);
      setPendingPos(Array.isArray(pendingRes.data) ? pendingRes.data : []);
      setHistoryPos(Array.isArray(historyRes.data) ? historyRes.data : []);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load supplier & catalog masters.');
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrapAndQueue();
  }, [loadBootstrapAndQueue]);

  useEffect(() => {
    setSubmittedInvoices([]);
    setInspectedInvoice(null);
    if (!selectedPoId) return;
    let cancelled = false;
    setLoadingPos(true);
    api.get('/shop/stock-inward/invoices', { params: { purchaseOrderId: selectedPoId } })
      .then(({ data }) => { if (!cancelled) {
        const invoices = Array.isArray(data) ? data : [];
        setSubmittedInvoices(invoices);
        setInspectedInvoice(invoices[0] || null);
      } })
      .catch(err => { if (!cancelled) setError(err?.response?.data?.error || 'Unable to load PO receipts.'); })
      .finally(() => { if (!cancelled) setLoadingPos(false); });
    return () => { cancelled = true; };
  }, [selectedPoId, poRefresh]);

  const currentPos = tab === 'present' ? pendingPos : historyPos;
  const selectedPo = currentPos.find(po => String(po._id) === selectedPoId) || null;
  const supplierName = (po: any) => po.supplierName || po.supplierId?.name ||
    suppliers.find(s => String(s._id) === String(po.supplierId?._id || po.supplierId))?.name || 'Supplier';
  const visiblePos = currentPos.filter(po =>
    [po.poNumber, supplierName(po), po.status, po.companyName, ...(po.items || []).map((i: any) => i.productName)].join(' ').toLowerCase().includes(search.trim().toLowerCase()) &&
    (queueFilter === 'all' || receivingQueueState(po.items || [], po.status) === queueFilter));
  const totals = poProgress(selectedPo?.items || [], lines);
  const queueReviewCount = pendingPos.filter(po => poProgress(po.items || []).inReview > 0).length;
  const queueReceiveCount = pendingPos.filter(po => poProgress(po.items || []).toReceive > 0).length;
  const text = (en: string, te: string) => lang === 'te' ? te : en;
  const sectionTabs: { id: PoPanel; title: string; icon: typeof Truck; detail: string }[] = [
    { id: 'transport', title: text('Vehicle & costs', 'వాహనం & ఖర్చులు'), icon: Truck, detail: text('Arrival and unloading', 'రవాణా & అన్‌లోడింగ్') },
    { id: 'products', title: text('Products & batches', 'ప్రొడక్ట్స్ & బ్యాచ్‌లు'), icon: Box, detail: text('Physical verification', 'స్టాక్ తనిఖీ') },
    ...(canReceive ? [{ id: 'submit' as const, title: text('Invoice & submit', 'ఇన్వాయిస్ & సబ్మిట్'), icon: FileText, detail: text('Send to Admin', 'అడ్మిన్‌కు పంపండి') }] : []),
    { id: 'receipts', title: text('Receipts & GRN', 'రిసీప్ట్స్ & GRN'), icon: History, detail: text('Review history', 'రివ్యూ చరిత్ర') },
  ];
  const goToPanel = (next: PoPanel) => {
    setPanel(next);
    setError('');
    requestAnimationFrame(() => document.getElementById('po-workspace-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const filteredProducts = products.filter(p => (selectedPo?.items || []).some((it: any) => String(it.productId) === String(p._id)));

  const selectedProduct = useMemo(
    () => products.find((p) => String(p._id) === String(selectedProductId)) || null,
    [products, selectedProductId]
  );

  const selectedPoItem = useMemo(() => {
    if (!selectedPo || !selectedProductId) return null;
    return (selectedPo.items || []).find((it: any) => String(it.productId) === String(selectedProductId)) || null;
  }, [selectedPo, selectedProductId]);

  // Auto-populate product master + PO defaults cleanly whenever product changes (unless editing existing line)
  const applyProductDefaults = useCallback(
    (prod: CascadeProductItem, poItem: any | null) => {
      const suggested = poItem ? suggestedReceivedQuantity(poItem, lines) : '';
      setDraft({
        receivedPackages: suggested,
        freeQtyPackages: '0',
        damagedQtyPackages: '0',
        rejectedQtyPackages: '0',
        batchNumber: '',
        manufactureDate: '',
        expiryDate: '',
        printedMrpPerPackage:
          poItem?.mrp != null
            ? String(poItem.mrp)
            : prod.mrp != null
              ? String(prod.mrp)
              : '',
        wholesaleRatePerPackage: isFinancialUser
          ? (poItem?.ratePerPackage != null
              ? String(poItem.ratePerPackage)
              : poItem?.rate != null
                ? String(poItem.rate)
                : '')
          : '',
        hsnCode: poItem?.hsnCode || prod.hsnCode || '',
        gstPercent: String(poItem?.gstPercent ?? prod.gstRate ?? 0),
        taxBasis: (poItem?.taxBasis || prod.rateTaxBasis || 'exclusive') as 'inclusive' | 'exclusive',
        discountPercent: isFinancialUser ? String(poItem?.discountPercent ?? 0) : '0',
        discountAmount: '0',
        staffFlaggedRateMismatch: false,
        staffCommercialNote: '',
        remarks: '',
      });
    },
    [isFinancialUser, lines]
  );

  const clearPo = () => {
    if (submitting || transportBusy) return false;
    if ((lines.length || selectedProductId || invoiceNumber || invoiceNotes || attachmentUrl || attachmentReading || transportDirty || staffFlaggedCommercialIssue || staffCommercialIssueNote) &&
      !window.confirm('Discard unsaved receipt details?')) return false;
    activeReader.current?.abort(); activeReader.current = null;
    setSelectedPoId(''); setSelectedSupplierId('');
    setSelectedCompanyId(''); setSelectedProductId('');
    setLines([]); setDraft(emptyDraft()); setEditingTempId(null); setPhysicallyVerified(false);
    setInvoiceNumber(''); setInvoiceDate(getIstDateKey()); setReceivedDate(getIstDateKey());
    setInvoiceNotes(''); setAttachmentUrl(''); setAttachmentName('');
    setStaffFlaggedCommercialIssue(false); setStaffCommercialIssueNote('');
    setSubmittedResult(null); setInspectedInvoice(null); setChecklistOpen(false);
    setSubmittedInvoices([]); setError(''); setLoadingPos(false);
    setPanel('transport'); setTransportDirty(false); setTransportBusy(false); setAttachmentReading(false);
    return true;
  };
  const handleSelectPo = (po: any) => {
    if (!clearPo()) return;
    setSelectedPoId(String(po._id));
    setPanel(tab === 'history' ? 'receipts' : 'transport');
    setSelectedSupplierId(String(po.supplierId?._id || po.supplierId || ''));
  };
  const switchTab = (next: 'present' | 'history') => {
    if (next !== tab && clearPo()) { setTab(next); setSearch(''); setQueueFilter('all'); }
  };

  const handleSelectProduct = (prodId: string) => {
    if (!canReceive || submitting) return;
    if (selectedProductId === prodId) return;
    if (selectedProductId && !window.confirm('Discard the current unsaved batch line?')) return;
    setSelectedProductId(prodId);
    setEditingTempId(null);
    const prod = products.find((p) => String(p._id) === String(prodId)) || null;
    if (!prod) {
      setDraft(emptyDraft());
      return;
    }
    const poItem = (selectedPo?.items || []).find((it: any) => String(it.productId) === String(prodId)) || null;
    setSelectedCompanyId(String(prod.companyId || poItem?.companyId || ""));
    applyProductDefaults(prod, poItem);
  };

  const handleFileAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (file.type && !allowedTypes.has(file.type.toLowerCase())) {
      setError('Invalid attachment file type. Only PDF, JPG, PNG, or WebP files are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Attachment file exceeds 2 MB limit. Compress the PDF/photo or paste an HTTPS link.');
      e.target.value = '';
      return;
    }
    setAttachmentName(file.name);
    activeReader.current?.abort();
    setAttachmentUrl(''); setAttachmentReading(true);
    const reader = new FileReader();
    activeReader.current = reader;
    reader.onload = () => {
      if (activeReader.current !== reader) return;
      setAttachmentReading(false);
      if (typeof reader.result === 'string') {
        setAttachmentUrl(reader.result);
      }
    };
    reader.onerror = () => { if (activeReader.current === reader) { setAttachmentReading(false); setAttachmentName(''); setError('Unable to read attachment. Please select it again.'); } };
    reader.readAsDataURL(file);
  };

  const currentCumulativeForProduct = useMemo(() => {
    if (!selectedProductId) return 0;
    const existingOtherLines = lines
      .filter((l) => l.productId === selectedProductId && l.tempId !== editingTempId)
      .reduce((s, l) => s + Number(l.receivedPackages || 0), 0);
    return existingOtherLines + (Number(draft.receivedPackages || 0) || 0);
  }, [lines, selectedProductId, editingTempId, draft.receivedPackages]);

  const liveWarnings = useMemo(() => {
    if (!selectedProduct) return [];
    return computeLineDifferenceWarnings({
      line: {
        receivedPackages: Number(draft.receivedPackages || 0),
        freeQtyPackages: Number(draft.freeQtyPackages || 0),
        damagedQtyPackages: Number(draft.damagedQtyPackages || 0),
        rejectedQtyPackages: Number(draft.rejectedQtyPackages || 0),
        printedMrpPerPackage: draft.printedMrpPerPackage ? Number(draft.printedMrpPerPackage) : undefined,
        wholesaleRatePerPackage: draft.wholesaleRatePerPackage ? Number(draft.wholesaleRatePerPackage) : undefined,
        hsnCode: draft.hsnCode,
        gstPercent: Number(draft.gstPercent || 0),
        taxBasis: draft.taxBasis,
      },
      product: selectedProduct,
      poItem: selectedPoItem ? { ...selectedPoItem, pendingPackages: poLineProgress(selectedPoItem).toReceive } : null,
      cumulativeSubmittedForProduct: currentCumulativeForProduct,
      isFinancial: isFinancialUser,
    });
  }, [selectedProduct, selectedPoItem, draft, currentCumulativeForProduct, isFinancialUser]);

  const handleAddOrUpdateLine = () => {
    if (!canReceive || submitting) return;
    setError('');
    if (!selectedPo) {
      setError('Please select a Supplier and Pending Purchase Order first.');
      return;
    }
    if (!selectedProduct) {
      setError('Select an existing product from the Admin Product Master.');
      return;
    }
    const recPkgs = Number(draft.receivedPackages || 0);
    const freePkgs = Number(draft.freeQtyPackages || 0);
    const dmgPkgs = Number(draft.damagedQtyPackages || 0);
    const rejPkgs = Number(draft.rejectedQtyPackages || 0);
    if ([recPkgs, freePkgs, dmgPkgs, rejPkgs].some(q => !Number.isFinite(q) || q < 0)) {
      setError('Enter valid non-negative package quantities.');
      return;
    }
    if (recPkgs + freePkgs + dmgPkgs + rejPkgs <= 0) {
      setError('Enter received, free, damaged, or rejected package quantity > 0.');
      return;
    }
    if (!draft.batchNumber.trim()) {
      setError('Batch number is required for every inward line.');
      return;
    }

    const nonnegative = [draft.printedMrpPerPackage, draft.gstPercent, ...(isFinancialUser ? [draft.wholesaleRatePerPackage, draft.discountPercent, draft.discountAmount] : [])];
    if (nonnegative.some(v => !Number.isFinite(Number(v)) || Number(v) < 0) || Number(draft.gstPercent) > 100 || (isFinancialUser && Number(draft.discountPercent) > 100)) {
      setError('Enter valid non-negative prices and tax/discount percentages between 0 and 100.'); return;
    }
    if (draft.manufactureDate && draft.expiryDate && draft.expiryDate < draft.manufactureDate) {
      setError('Expiry cannot be before manufacture date.'); return;
    }
    if (!selectedPoItem) { setError('Select a product belonging to this PO.'); return; }
    const progress = poLineProgress(selectedPoItem, lines, editingTempId);
    if (recPkgs > progress.toReceive + 0.0001 && !window.confirm('Quantity exceeds the amount not yet received or submitted for review. Record the actual excess for Admin review?')) return;
    const orderedPkgs = selectedPoItem ? Number(selectedPoItem.orderedPackages ?? selectedPoItem.orderedQty ?? 0) : 0;
    const prevPkgs = selectedPoItem ? Number(selectedPoItem.receivedPackages ?? selectedPoItem.receivedQty ?? 0) : 0;
    const pendPkgs = selectedPoItem ? Number(selectedPoItem.pendingPackages ?? Math.max(0, orderedPkgs - prevPkgs)) : 0;

    const lineObj: StagedInvoiceLine = {
      tempId: editingTempId || `ln-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: selectedCompanyId || selectedProduct.companyId,
      brandName:
        companies.find((c) => c._id === selectedCompanyId)?.name ||
        selectedProduct.brand ||
        selectedProduct.company ||
        '',
      category: selectedProduct.category,
      productId: selectedProduct._id,
      productCode: selectedProduct.code,
      productName: selectedProduct.name,
      packageType: selectedProduct.packageType || 'Bag',
      packSize: Number(selectedProduct.packSize || 1),
      measurementUnit: selectedProduct.unit || selectedProduct.baseStockUnit,
      orderedPackages: orderedPkgs,
      previouslyReceivedPackages: prevPkgs,
      pendingPackages: pendPkgs,
      isOnSelectedPo: Boolean(selectedPoItem),
      receivedPackages: recPkgs,
      freeQtyPackages: freePkgs,
      damagedQtyPackages: dmgPkgs,
      rejectedQtyPackages: rejPkgs,
      batchNumber: draft.batchNumber.trim(),
      manufactureDate: draft.manufactureDate || undefined,
      expiryDate: draft.expiryDate || undefined,
      printedMrpPerPackage: draft.printedMrpPerPackage !== '' ? Number(draft.printedMrpPerPackage) : undefined,
      wholesaleRatePerPackage:
        isFinancialUser && draft.wholesaleRatePerPackage !== '' ? Number(draft.wholesaleRatePerPackage) : undefined,
      hsnCode: draft.hsnCode.trim() || undefined,
      gstPercent: Number(draft.gstPercent || 0),
      taxBasis: draft.taxBasis,
      discountPercent: isFinancialUser ? Number(draft.discountPercent || 0) : 0,
      discountAmount: isFinancialUser ? Number(draft.discountAmount || 0) : 0,
      staffFlaggedRateMismatch: Boolean(draft.staffFlaggedRateMismatch),
      staffCommercialNote: draft.staffCommercialNote.trim() || undefined,
      remarks: draft.remarks.trim() || undefined,
    };

    setPhysicallyVerified(false);
    if (editingTempId) {
      setLines((prev) => prev.map((l) => (l.tempId === editingTempId ? lineObj : l)));
      setEditingTempId(null);
    } else {
      setLines((prev) => [...prev, lineObj]);
    }
    setDraft(emptyDraft());
    setSelectedProductId('');
  };

  const handleEditLine = (line: StagedInvoiceLine) => {
    if (!canReceive || submitting) return;
    if (selectedProductId && !window.confirm('Discard the current unsaved batch line?')) return;
    setPanel('products');
    setEditingTempId(line.tempId);
    requestAnimationFrame(() => document.getElementById('po-batch-entry')?.scrollIntoView({behavior:'smooth', block:'start'}));
    if (line.companyId) setSelectedCompanyId(String(line.companyId));
    setSelectedProductId(line.productId);
    setDraft({
      receivedPackages: String(line.receivedPackages),
      freeQtyPackages: String(line.freeQtyPackages),
      damagedQtyPackages: String(line.damagedQtyPackages),
      rejectedQtyPackages: String(line.rejectedQtyPackages),
      batchNumber: line.batchNumber,
      manufactureDate: line.manufactureDate || '',
      expiryDate: line.expiryDate || '',
      printedMrpPerPackage: line.printedMrpPerPackage != null ? String(line.printedMrpPerPackage) : '',
      wholesaleRatePerPackage: line.wholesaleRatePerPackage != null ? String(line.wholesaleRatePerPackage) : '',
      hsnCode: line.hsnCode || '',
      gstPercent: String(line.gstPercent),
      taxBasis: line.taxBasis,
      discountPercent: isFinancialUser ? String(line.discountPercent) : '0',
      discountAmount: isFinancialUser ? String(line.discountAmount) : '0',
      staffFlaggedRateMismatch: Boolean(line.staffFlaggedRateMismatch),
      staffCommercialNote: line.staffCommercialNote || '',
      remarks: line.remarks || '',
    });
  };

  const handleRemoveLine = (tempId: string) => {
    if (!canReceive || submitting) return;
    setPhysicallyVerified(false);
    setLines((prev) => prev.filter((l) => l.tempId !== tempId));
    if (editingTempId === tempId) {
      setEditingTempId(null);
      setSelectedProductId('');
      setDraft(emptyDraft());
    }
  };

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canReceive) return;
    if (submitting || panel !== 'submit') return;
    setError('');
    if (selectedProductId) { setError('Save or discard the unfinished batch before submitting.'); return; }
    if (transportDirty || transportBusy) { setError('Save or discard the unsaved vehicle/cost changes in Vehicle & costs first.'); return; }
    if (attachmentReading) { setError('Wait for the invoice attachment to finish loading.'); return; }
    if (!physicallyVerified) { setError('Confirm physical verification of the receipt before submission.'); return; }
    if (loadingPos || !selectedSupplierId || !selectedPo) {
      setError('Select an active Supplier and Pending Purchase Order before submitting.');
      return;
    }
    if (!invoiceNumber.trim()) {
      setError('Supplier Invoice Number is required.');
      return;
    }
    if (!lines.length) {
      setError('Add at least one product batch line to the supplier invoice.');
      return;
    }
    const cleanAttach = attachmentUrl.trim();
    if (
      cleanAttach &&
      !/^(https?:\/\/|data:(application\/pdf|image\/(jpeg|jpg|png|webp));base64,)/i.test(cleanAttach)
    ) {
      setError('Attachment must be a valid https:// / http:// URL or an uploaded PDF, JPG, PNG, or WebP file.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        supplierId: selectedSupplierId,
        purchaseOrderId: selectedPoId,
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate,
        receivedDate,
        attachmentUrl: attachmentUrl.trim() || undefined,
        attachmentName: attachmentName.trim() || undefined,
        invoiceNotes: invoiceNotes.trim() || undefined,
        staffFlaggedCommercialIssue: staffFlaggedCommercialIssue || lines.some((l) => l.staffFlaggedRateMismatch),
        staffCommercialIssueNote: staffCommercialIssueNote.trim() || undefined,
        items: lines.map((l) => ({
          companyId: l.companyId,
          brandName: l.brandName,
          category: l.category,
          productId: l.productId,
          receivedPackages: l.receivedPackages,
          freeQtyPackages: l.freeQtyPackages,
          damagedQtyPackages: l.damagedQtyPackages,
          rejectedQtyPackages: l.rejectedQtyPackages,
          batchNumber: l.batchNumber,
          manufactureDate: l.manufactureDate,
          expiryDate: l.expiryDate,
          printedMrpPerPackage: l.printedMrpPerPackage,
          ...(isFinancialUser
            ? {
                wholesaleRatePerPackage: l.wholesaleRatePerPackage,
                discountPercent: l.discountPercent,
                discountAmount: l.discountAmount,
              }
            : {}),
          hsnCode: l.hsnCode,
          gstPercent: l.gstPercent,
          taxBasis: l.taxBasis,
          staffFlaggedRateMismatch: Boolean(l.staffFlaggedRateMismatch),
          staffCommercialNote: l.staffCommercialNote,
          remarks: l.remarks,
        })),
      };

      const { data } = await api.post('/shop/stock-inward/invoices', payload);
      setSubmittedResult(data);
      setInspectedInvoice(data);
      setLines([]);
      setPhysicallyVerified(false);
      setDraft(emptyDraft()); setSelectedProductId(''); setEditingTempId(null);
      setInvoiceNumber('');
      setInvoiceNotes('');
      setStaffFlaggedCommercialIssue(false);
      setStaffCommercialIssueNote('');
      setAttachmentUrl('');
      setAttachmentName('');
      await loadBootstrapAndQueue();
      setPoRefresh(v => v + 1);
      setPanel('receipts');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to submit supplier invoice for review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="po-workspace">
      <div className="space-y-4">
      <div className={`space-y-4 ${checklistOpen ? 'staff-no-print' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <PackageCheck size={20} className="text-emerald-400" />
            {text('Purchase orders & receiving', 'పర్చేస్ ఆర్డర్లు & స్టాక్ రిసీవింగ్')}
          </h1>
          <p className="text-zinc-400 text-xs mt-1 max-w-3xl">{text('Track supplier deliveries, verify batches and submit receipts for GRN approval.', 'సరఫరాదారు డెలివరీ, బ్యాచ్ తనిఖీ మరియు GRN ఆమోదం కోసం రిసీప్ట్స్ పంపండి.')}</p>
        </div>
        <button
          type="button"
          disabled={submitting || transportBusy || loadingBootstrap}
          onClick={() => { if (transportDirty) { setError('Save or discard vehicle changes before refreshing.'); return; } void loadBootstrapAndQueue(); setPoRefresh(value => value + 1); }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition-colors"
        >
          <RefreshCw size={13} /> {text('Refresh', 'రిఫ్రెష్')}
        </button>
      </div>

      {tab === "present" && !canReceive && <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
        {lang === 'te' ? 'చూడటానికి మాత్రమే అనుమతి ఉంది. స్టాక్ రిసీవ్ చేయడానికి అడ్మిన్ అనుమతి అవసరం.' : 'Receipt submission requires purchases:receive. Vehicle updates have separate logistics permissions.'}
      </div>}

      {/* Review Gate Notice */}
      <div className="bg-blue-950/50 border border-blue-500/30 rounded-xl px-4 py-3 text-xs text-blue-200 flex items-center gap-2.5">
        <Info size={16} className="text-blue-400 shrink-0" />
        <span>{t('noStockUntilGrnNotice')}</span>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl px-4 py-3 flex items-start gap-2">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {submittedResult && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 size={17} />
              Submitted Invoice {submittedResult.invoiceNumber} ({submittedResult.submissionNumber}) for Admin Review
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                RECON_STYLES[submittedResult.reconciliationStatus] || RECON_STYLES.Pending
              }`}
            >
              Recon: {submittedResult.reconciliationStatus} · {submittedResult.reviewStatus}
            </span>
          </div>
          <p className="text-xs text-emerald-200/90">
            Reconciled {submittedResult.items?.length || 0} batch line(s) against PO{' '}
            <strong className="font-mono">{submittedResult.poNumber}</strong>. Inventory remains unchanged until Admin GRN posting.
          </p>
        </div>
      )}

      {selectedPoId && !selectedPo && !loadingBootstrap && <div className="po-warning">This PO is no longer in the selected list (it may have moved to History). Return to the list or refresh before submitting any receipt.</div>}
      {!selectedPo ? <>
        <div className="po-queue-metrics">
          {[
            { label: text('Open purchase orders', 'ప్రస్తుత పర్చేస్ ఆర్డర్లు'), value: pendingPos.length, icon: Box },
            { label: text('Orders to receive', 'రిసీవ్ చేయాల్సినవి'), value: queueReceiveCount, icon: Truck },
            { label: text('Orders with Admin review', 'అడ్మిన్ రివ్యూ ఉన్నవి'), value: queueReviewCount, icon: ClipboardCheck },
            { label: text('Historical orders', 'పాత ఆర్డర్లు'), value: historyPos.length, icon: History },
          ].map(({ label, value, icon: Icon }) => <div key={label} className="po-metric"><span className="po-metric-icon"><Icon size={19}/></span><div><span>{label}</span><strong>{value}</strong></div></div>)}
        </div>
        <section className="po-surface">
          <div className="po-queue-toolbar">
            <div className="po-tabs" aria-label="Purchase order list">
              {(['present', 'history'] as const).map(key => <button key={key} type="button" aria-pressed={tab === key} disabled={submitting || transportBusy}
                onClick={() => switchTab(key)} className={tab === key ? 'is-active' : ''}>
                {key === 'present' ? text('Present', 'ప్రస్తుతం') : text('History', 'చరిత్ర')} <span>{key === 'present' ? pendingPos.length : historyPos.length}</span>
              </button>)}
            </div>
            <div className="po-filters">
              <label className="po-search"><Search size={17}/><input aria-label="Search purchase orders" placeholder={text('Search PO, supplier or product', 'PO, సరఫరాదారు లేదా ప్రొడక్ట్ వెతకండి')} value={search} onChange={e => setSearch(e.target.value)}/></label>
              {tab === 'present' && <select aria-label="Filter purchase orders" value={queueFilter} onChange={e => setQueueFilter(e.target.value)}>
                <option value="all">All open orders</option><option value="receiving">To receive</option><option value="review">Fully submitted / in review</option><option value="no_balance">No receipt balance</option>
              </select>}
            </div>
          </div>
          {loadingBootstrap ? <div className="po-empty">Loading purchase orders...</div> : visiblePos.length === 0 ? <div className="po-empty"><Box size={32}/><strong>No matching {tab === 'present' ? 'open' : 'historical'} purchase orders</strong><span>{search || queueFilter !== 'all' ? 'Try another search or filter.' : 'New orders will appear here when available.'}</span></div> :
            <div className="po-table-scroll">
              <table className="po-table">
                <thead><tr><th>Purchase order</th><th>Supplier / Brand</th><th>Ordered date</th><th className="po-num">Products</th><th className="po-num">Ordered</th><th className="po-num">GRN posted</th><th className="po-num">In review</th><th className="po-num">To receive</th><th>Status</th><th/></tr></thead>
                <tbody>{visiblePos.map(po => {
                  const counts = poProgress(po.items || []);
                  const state = receivingQueueState(po.items || [], po.status);
                  return <tr key={po._id}>
                    <td><button className="po-link" type="button" onClick={() => handleSelectPo(po)}>{po.poNumber}</button></td>
                    <td><strong>{supplierName(po)}</strong><span className="po-muted">{po.companyName || po.companyId?.name || '—'}</span></td>
                    <td>{formatDateDMY(po.orderDate || po.createdAt)}</td><td className="po-num">{po.items?.length || 0}</td>
                    <td className="po-num">{formatQty(counts.ordered)}</td><td className="po-num po-posted">{formatQty(counts.posted)}</td><td className="po-num po-review">{formatQty(counts.inReview)}</td><td className="po-num po-pending">{formatQty(counts.toReceive)}</td>
                    <td><span className={`po-status ${state}`}>{state === 'review' ? 'Awaiting GRN' : readableStatus(po.status)}</span></td>
                    <td><button type="button" className="po-button po-button-small" onClick={() => handleSelectPo(po)}>{text('Open PO', 'PO తెరవండి')} <ArrowRight size={14}/></button></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>}
          <div className="po-table-footer">{visiblePos.length} of {currentPos.length} orders · quantities in packages</div>
        </section>
      </> : <>
        <section className="po-surface po-order-header">
          <div className="po-header-top">
            <button type="button" disabled={submitting || transportBusy} className="po-button po-secondary" onClick={clearPo}><ArrowLeft size={16}/> {tab === 'present' ? text('Present orders', 'ప్రస్తుత ఆర్డర్లు') : text('History', 'చరిత్ర')}</button>
            <div className="po-header-actions">
              <button type="button" data-testid="print-po-receiving-checklist-btn" onClick={() => setChecklistOpen(true)} className="po-button po-secondary"><Printer size={16}/> {text('Print checklist', 'చెక్‌లిస్ట్ ప్రింట్')}</button>
            </div>
          </div>
          <div className="po-header-title">
            <div><h2>{selectedPo.poNumber} <span className={`po-status ${receivingQueueState(selectedPo.items || [], selectedPo.status)}`}>{readableStatus(selectedPo.status)}</span></h2>
              <p>{supplierName(selectedPo)} <span>·</span> {selectedPo.companyName || selectedPo.companyId?.name || '—'} <span>·</span> {formatDateDMY(selectedPo.orderDate || selectedPo.createdAt)}</p></div>
            <div className="po-order-progress"><strong>{formatQty(totals.posted)} / {formatQty(totals.ordered)}</strong><span>packages posted to stock</span>
              <div className="po-progress-track"><i style={{ width: `${totals.ordered ? Math.min(100, totals.posted / totals.ordered * 100) : 0}%` }}/></div></div>
          </div>
          <div className="po-order-counts">
            {[
              ['Ordered', totals.ordered, ''], ['GRN posted', totals.posted, 'po-posted'], ['Admin review', totals.inReview, 'po-review'],
              ['Draft receipt', totals.draft, ''], ['Still to receive', totals.toReceive, 'po-pending'],
            ].map(([label, value, color]) => <div key={label}><span>{label}</span><strong className={String(color)}>{formatQty(Number(value))}</strong></div>)}
          </div>
          {totals.excess > 0 && <p className="po-warning">Excess quantity: {formatQty(totals.excess)} packages. Admin reconciliation required.</p>}
          {tab === 'history' && <p className="po-muted">Historical PO · read-only</p>}
        </section>
        <nav id="po-workspace-tabs" className="po-workflow" aria-label="PO workspace sections">
          {sectionTabs.map(({id, title, detail, icon: Icon}) => <button key={id} type="button" disabled={submitting} aria-current={panel === id ? 'step' : undefined} className={panel === id ? 'is-active' : ''} onClick={() => goToPanel(id)}>
            <Icon size={21}/><span><strong>{title}</strong><small>{detail}</small></span>
            {id === 'transport' && transportDirty && <span className="po-small-dot" title="Unsaved changes"/>}
            {id === 'products' && lines.length > 0 && <b>{lines.length}</b>}
            {id === 'receipts' && submittedInvoices.length > 0 && <b>{submittedInvoices.length}</b>}
          </button>)}
        </nav>
        <div hidden={panel !== 'transport'} className="po-panel">
          <StaffPoLogistics key={selectedPoId} poId={selectedPoId} canEdit={canLogistics} refreshKey={poRefresh} onDirtyChange={setTransportDirty} onBusyChange={setTransportBusy} onSaved={() => { void loadBootstrapAndQueue(); }} />
          <div className="po-panel-actions"><button type="button" className="po-button" onClick={() => goToPanel('products')}>{text('Go to products', 'ప్రొడక్ట్స్ చూడండి')} <ArrowRight size={16}/></button></div>
        </div>
        {(panel === 'products' || panel === 'submit') && <form onSubmit={handleSubmitInvoice} className="space-y-4" noValidate={panel !== 'submit'}>
          <fieldset disabled={submitting} className="space-y-4 min-w-0 border-0 p-0 m-0">
          {panel === 'products' && <section className="po-surface">
            <div className="po-section-header"><div><h2>{text('PO products', 'PO ప్రొడక్ట్స్')}</h2><p>{text('Choose a product to enter one or more physical batches.', 'బ్యాచ్ వివరాలు నమోదు చేయడానికి ప్రొడక్ట్ ఎంచుకోండి.')}</p></div><span className="po-status">{selectedPo.items?.length || 0} products</span></div>
            <div className="po-table-scroll"><table className="po-table">
              <thead><tr><th>Product / Pack</th><th className="po-num">Ordered</th><th className="po-num">GRN posted</th><th className="po-num">In review</th><th className="po-num">Draft</th><th className="po-num">To receive</th><th>{canReceive ? 'Action' : 'Status'}</th></tr></thead>
              <tbody>{(selectedPo.items || []).map((it: any, idx: number) => {
                const counts = poLineProgress(it, lines);
                const eligible = canReceive && filteredProducts.some(p => String(p._id) === String(it.productId));
                return <tr key={it._id || idx} className={String(it.productId) === selectedProductId ? 'po-row-selected' : ''}>
                  <td><strong>{it.productName}</strong><span className="po-muted">{it.productCode ? `${it.productCode} · ` : ''}{it.packageType} · {it.packSize} {formatUnitForDisplay(it.measurementUnit)}</span></td>
                  <td className="po-num">{formatQty(counts.ordered)}</td><td className="po-num po-posted">{formatQty(counts.posted)}</td><td className="po-num po-review">{formatQty(counts.inReview)}</td><td className="po-num">{formatQty(counts.draft)}</td><td className="po-num po-pending">{formatQty(counts.toReceive)}{counts.excess > 0 && <span className="po-muted po-warning">+{formatQty(counts.excess)} excess</span>}</td>
                  <td>{eligible ? <button type="button" disabled={submitting} className={`po-button po-button-small ${counts.toReceive === 0 ? 'po-secondary' : ''}`} onClick={() => { handleSelectProduct(String(it.productId)); requestAnimationFrame(() => document.getElementById('po-batch-entry')?.scrollIntoView({behavior:'smooth', block:'start'})); }}>{counts.toReceive > 0 ? 'Receive batch' : 'Add discrepancy'}</button> : <span className="po-muted">{canReceive ? 'Master unavailable' : 'Read-only'}</span>}</td>
                </tr>;
              })}</tbody>
            </table></div>
            <div className="po-table-footer">In review is submitted but not posted. Draft is unsaved. To receive excludes both.</div>
          </section>}
          {panel === 'submit' && <section className="po-surface po-invoice-form">
            <div className="po-section-header"><div><h2>{text('Supplier invoice details', 'సరఫరాదారు ఇన్వాయిస్ వివరాలు')}</h2><p>Enter invoice information once for the staged batches below.</p></div><span className="po-status">{lines.length} batches</span></div>
            {/* Invoice Header Fields */}
            {canReceive && <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Supplier Invoice No *</label>
                <input
                  required
                  data-testid="inward-invoice-number"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="e.g., SUP-INV-1042"
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Invoice Date *</label>
                <input
                  type="date"
                  required
                  data-testid="inward-invoice-date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Received Date *</label>
                <input
                  type="date"
                  required
                  data-testid="inward-received-date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Invoice PDF / Photo</label>
                <div className="flex items-center gap-2">
                  <input
                    value={attachmentUrl.startsWith('data:') ? attachmentName || 'File attached' : attachmentUrl}
                    onChange={(e) => {
                      activeReader.current?.abort(); activeReader.current = null; setAttachmentReading(false);
                      setAttachmentUrl(e.target.value);
                      setAttachmentName(e.target.value);
                    }}
                    placeholder="Paste URL or attach file"
                    className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                  <label className="shrink-0 cursor-pointer px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs flex items-center gap-1">
                    <FileUp size={13} />
                    <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={handleFileAttachment} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Invoice Remarks</label>
              <input
                value={invoiceNotes}
                onChange={(e) => setInvoiceNotes(e.target.value)}
                placeholder="Vehicle #, delivery notes, condition summary..."
                className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            {!isFinancialUser && (
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs text-amber-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="inward-flag-header-commercial"
                    checked={staffFlaggedCommercialIssue}
                    onChange={(e) => setStaffFlaggedCommercialIssue(e.target.checked)}
                    className="rounded border-amber-500/50 bg-zinc-950"
                  />
                  Flag Supplier Paper Bill Commercial / Rate Difference for Admin Review
                </label>
                {staffFlaggedCommercialIssue && (
                  <input
                    value={staffCommercialIssueNote}
                    onChange={(e) => setStaffCommercialIssueNote(e.target.value)}
                    placeholder="Optional note for Admin (e.g., supplier paper bill total/rate needs owner verification)..."
                    className="w-full bg-zinc-950 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                )}
              </div>
            )}
            </>}

          </section>}
          {/* Selected PO product -> Batch Entry */}
          {canReceive && <>
          {panel === 'products' && selectedProduct && <div id="po-batch-entry" className="bg-zinc-900 border border-white/8 rounded-2xl p-5 space-y-4 scroll-mt-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {editingTempId ? text('Edit batch', 'బ్యాచ్ మార్చండి') : text('Record batch', 'బ్యాచ్ నమోదు')}
            </h2>

            <div className="po-batch-title"><strong>{selectedProduct?.name}</strong><span>{selectedProduct?.code} · {formatPackDescriptor(selectedProduct!)}</span></div>

            {/* Auto-displayed Read-Only Package & PO Context */}
            {selectedProduct && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-zinc-950 border border-white/10 rounded-xl p-3 text-xs">
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Package Type (Read-Only)</span>
                  <span className="font-bold text-emerald-400 text-sm" data-testid="inward-readonly-package-type">
                    {selectedProduct.packageType || 'Bag'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Pack Size (Read-Only)</span>
                  <span className="font-bold text-white" data-testid="inward-readonly-pack-size">
                    {formatPackDescriptor(selectedProduct)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Ordered Pkgs</span>
                  <span className="font-mono font-bold text-zinc-200">
                    {selectedPoItem ? selectedPoItem.orderedPackages : 0} {selectedProduct.packageType || 'Bag'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Prev Received Pkgs</span>
                  <span className="font-mono font-bold text-zinc-300">
                    {selectedPoItem ? selectedPoItem.receivedPackages : 0} {selectedProduct.packageType || 'Bag'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Still to receive</span>
                  <span className="font-mono font-bold text-amber-300">
                    {selectedPoItem ? formatQty(poLineProgress(selectedPoItem, lines, editingTempId).toReceive) : 0} {selectedProduct.packageType || 'Bag'}
                  </span>
                </div>
              </div>
            )}

            {/* Live Variance / Discrepancy Alerts */}
            {liveWarnings.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200 space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-amber-300">
                  <AlertTriangle size={14} /> Flagged Variance / Discrepancy (Master Data Untouched)
                </p>
                {liveWarnings.map((w, i) => (
                  <p key={i} className="text-[11px]">• {w}</p>
                ))}
              </div>
            )}

            <PreviousReceivingBatchPicker
              key={previousBatchKey}
              poId={selectedPoId}
              productId={selectedProductId}
              lang={lang}
              disabled={submitting}
              onChoose={choice => {
                previousBatchChoice.current = { key: previousBatchKey, choice };
                setDraft(prev => applyPreviousReceivingBatch(prev, choice));
              }}
            />
            {previousBatchChoice.current?.key === previousBatchKey &&
              previousBatchChoice.current.choice.batchNumber === draft.batchNumber &&
              (previousBatchChoice.current.choice.expired || previousBatchChoice.current.choice.status === 'quarantined') && (
              <div role="alert" className="po-warning mb-3 flex items-center gap-2">
                <AlertTriangle size={16} />
                {text('Historical batch was expired or quarantined. Check the physical goods and dates; do not receive expired stock as sellable.',
                  'ఈ పాత బ్యాచ్ గడువు ముగిసింది లేదా క్వారంటైన్‌లో ఉంది. సరుకు తేదీలు తనిఖీ చేయండి; గడువు ముగిసిన స్టాక్‌ను అమ్మకానికి స్వీకరించవద్దు.')}
              </div>
            )}

            {/* Detailed Line & Batch Entry Grid (Default Qty in Packages) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">
                  Received Qty ({selectedProduct?.packageType || 'Packages'}) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  data-testid="inward-line-received-pkgs"
                  value={draft.receivedPackages}
                  onChange={(e) => setDraft({ ...draft, receivedPackages: e.target.value })}
                  placeholder="Packages"
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Batch Number *</label>
                <input
                  data-testid="inward-line-batch"
                  value={draft.batchNumber}
                  onChange={(e) => {
                    const choice = previousBatchChoice.current?.key === previousBatchKey ? previousBatchChoice.current.choice : null;
                    const value = e.target.value;
                    setDraft(prev => editReceivingBatchNumber(prev, value, choice));
                    if (choice && value.trim() !== choice.batchNumber) previousBatchChoice.current = null;
                  }}
                  placeholder={text("Enter new / printed batch number", "కొత్త బ్యాచ్ నంబర్ నమోదు చేయండి")}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Mfg Date</label>
                <input
                  type="date"
                  value={draft.manufactureDate}
                  onChange={(e) => setDraft({ ...draft, manufactureDate: e.target.value })}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Expiry Date</label>
                <input
                  type="date"
                  data-testid="inward-line-expiry"
                  value={draft.expiryDate}
                  onChange={(e) => setDraft({ ...draft, expiryDate: e.target.value })}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Printed MRP / Pkg (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  data-testid="inward-line-mrp"
                  value={draft.printedMrpPerPackage}
                  onChange={(e) => setDraft({ ...draft, printedMrpPerPackage: e.target.value })}
                  placeholder="₹ per pkg"
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              {isFinancialUser ? (
                <div>
                  <label className="block text-zinc-400 mb-1">Wholesale Rate / Pkg (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    data-testid="inward-line-rate"
                    value={draft.wholesaleRatePerPackage}
                    onChange={(e) => setDraft({ ...draft, wholesaleRatePerPackage: e.target.value })}
                    placeholder="Invoice rate"
                    className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              ) : (
                <div className="md:col-span-2 bg-zinc-950/70 border border-white/10 rounded-xl px-3 py-2 flex flex-col justify-center">
                  <label className="flex items-center gap-2 text-zinc-300 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="inward-line-flag-mismatch"
                      checked={draft.staffFlaggedRateMismatch}
                      onChange={(e) => setDraft({ ...draft, staffFlaggedRateMismatch: e.target.checked })}
                      className="rounded border-white/25 bg-zinc-900"
                    />
                    <span>Flag paper bill rate/discount difference for Admin</span>
                  </label>
                  <span className="text-[10px] text-zinc-500 mt-0.5">
                    Wholesale rates, discounts &amp; landed costs are confidential (Admin PO rate used automatically).
                  </span>
                </div>
              )}

              <div>
                <label className="block text-zinc-400 mb-1">HSN Code</label>
                <input
                  value={draft.hsnCode}
                  onChange={(e) => setDraft({ ...draft, hsnCode: e.target.value })}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">GST % &amp; Basis</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    data-testid="inward-line-gst"
                    value={draft.gstPercent}
                    onChange={(e) => setDraft({ ...draft, gstPercent: e.target.value })}
                    className="w-16 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                  />
                  <select
                    value={draft.taxBasis}
                    onChange={(e) => setDraft({ ...draft, taxBasis: e.target.value as 'inclusive' | 'exclusive' })}
                    className="flex-1 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white"
                  >
                    <option value="exclusive">Excl</option>
                    <option value="inclusive">Incl</option>
                  </select>
                </div>
              </div>
              {isFinancialUser && (
                <div>
                  <label className="block text-zinc-400 mb-1">Invoice Disc % / ₹</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={draft.discountPercent}
                      onChange={(e) => setDraft({ ...draft, discountPercent: e.target.value })}
                      placeholder="%"
                      className="w-1/2 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.discountAmount}
                      onChange={(e) => setDraft({ ...draft, discountAmount: e.target.value })}
                      placeholder="₹"
                      className="w-1/2 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-zinc-400 mb-1">Free Qty (Pkgs)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.freeQtyPackages}
                  onChange={(e) => setDraft({ ...draft, freeQtyPackages: e.target.value })}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Damaged / Rejected (Pkgs)</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.damagedQtyPackages}
                    onChange={(e) => setDraft({ ...draft, damagedQtyPackages: e.target.value })}
                    placeholder="Dmg"
                    className="w-1/2 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.rejectedQtyPackages}
                    onChange={(e) => setDraft({ ...draft, rejectedQtyPackages: e.target.value })}
                    placeholder="Rej"
                    className="w-1/2 bg-zinc-950 border border-white/15 rounded-xl px-2 py-2 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Line Remarks</label>
                <input
                  value={draft.remarks}
                  onChange={(e) => setDraft({ ...draft, remarks: e.target.value })}
                  placeholder="Optional line notes"
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                  type="button"
                  onClick={() => {
                    setEditingTempId(null);
                    setSelectedProductId('');
                    setDraft(emptyDraft());
                  }}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold"
                >
                  {text('Cancel batch', 'బ్యాచ్ రద్దు')}
                </button>
              <button
                type="button"
                data-testid="inward-add-line-btn"
                onClick={handleAddOrUpdateLine}
                disabled={!selectedProductId}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white text-xs font-bold transition-colors"
              >
                <Plus size={14} /> {editingTempId ? t('updateLineBtn') : t('addLineBtn')}
              </button>
            </div>
          </div>}
          </>}
          {/* Staged Multi-Product / Multi-Batch Invoice Lines Table */}
          {canReceive && lines.length > 0 && (
            <div className="bg-zinc-900 border border-white/8 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  {text('Draft receipt batches', 'డ్రాఫ్ట్ బ్యాచ్‌లు')} ({lines.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-zinc-500 border-b border-white/10">
                      <th className="py-2 pr-3">Product &amp; Package</th>
                      <th className="py-2 pr-3">Batch / Expiry</th>
                      <th className="py-2 pr-3 text-right">Received qty</th>
                      <th className="py-2 pr-3 text-right">Free / Dmg / Rej</th>
                      <th className="py-2 pr-3 text-right">{isFinancialUser ? 'MRP / Rate' : 'Printed MRP'}</th>
                      <th className="py-2 pr-3">Tax / HSN</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {lines.map((l) => (
                      <tr key={l.tempId}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-white">
                            {l.productName}{' '}
                            {!l.isOnSelectedPo && (
                              <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-rose-500/20 text-rose-300 font-bold">
                                UNEXPECTED
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {l.brandName} · {l.category} · <span className="text-emerald-400">{l.packageType}</span> ({l.packSize}{' '}
                            {formatUnitForDisplay(l.measurementUnit)})
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          <div className="text-white font-semibold">{l.batchNumber}</div>
                          <div className="text-zinc-500">{l.expiryDate || 'No expiry'}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          <strong className="text-emerald-300">{l.receivedPackages}</strong> {l.packageType}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-zinc-300">
                          {l.freeQtyPackages} / {l.damagedQtyPackages} / {l.rejectedQtyPackages}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          <div>MRP ₹{l.printedMrpPerPackage ?? '—'}</div>
                          {isFinancialUser ? (
                            <div className="text-zinc-400">
                              Rate {l.wholesaleRatePerPackage != null ? `₹${l.wholesaleRatePerPackage}` : 'PO Default'}
                            </div>
                          ) : l.staffFlaggedRateMismatch ? (
                            <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                              Admin Check Flagged
                            </span>
                          ) : (
                            <div className="text-[10px] text-zinc-500">Admin Rate Locked</div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-zinc-300">
                          {l.gstPercent}% ({l.taxBasis})
                          {l.hsnCode ? <div className="text-zinc-500 font-mono">{l.hsnCode}</div> : null}
                        </td>
                        <td className="py-2.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleEditLine(l)}
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-semibold"
                          >
                            <Edit3 size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(l.tempId)}
                            className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 font-semibold"
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {panel === 'submit' && <div className="po-confirm-receipt">
                <label className="flex items-start gap-2 text-sm font-medium cursor-pointer">
                  <input type="checkbox" checked={physicallyVerified} onChange={e => setPhysicallyVerified(e.target.checked)} />
                  <span>{text('I checked the physical received quantities, batches and damaged/rejected stock against this PO and supplier invoice.', 'ఈ PO మరియు సరఫరాదారు ఇన్వాయిస్‌తో వచ్చిన స్టాక్ పరిమాణం, బ్యాచ్‌లు మరియు దెబ్బతిన్న స్టాక్‌ను తనిఖీ చేశాను.')}</span>
                </label>
                <p>{text('This submits a receipt for Admin review. It does not add sellable stock or record payment.', 'అడ్మిన్ రివ్యూ కోసం రిసీప్ట్ పంపబడుతుంది. స్టాక్ లేదా పేమెంట్ వెంటనే నమోదు కాదు.')}</p>
                <button
                  type="submit"
                  disabled={submitting || loadingPos || !selectedPo || Boolean(selectedProductId) || transportDirty || transportBusy || attachmentReading || !physicallyVerified}
                  data-testid="inward-submit-invoice-btn"
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-sm font-bold transition-colors"
                >
                  {submitting ? 'Submitting for Review...' : t('submitForReviewBtn')}
                </button>
              </div>}
            </div>
          )}
          {panel === 'products' && canReceive && <div className="po-panel-actions">
            <button type="button" className="po-button po-secondary" onClick={() => goToPanel('transport')}><ArrowLeft size={16}/> Vehicle &amp; costs</button>
            <button type="button" className="po-button" disabled={!lines.length || Boolean(selectedProductId)} onClick={() => goToPanel('submit')}>Review receipt <ArrowRight size={16}/></button>
          </div>}
          {panel === 'submit' && <>
            {selectedProductId && <p className="po-warning">An unfinished batch is open. Return to Products and save or cancel it before submitting.</p>}
            {transportDirty && <p className="po-warning">Vehicle or cost changes are unsaved. Save or discard them in Vehicle & costs.</p>}
            {!lines.length && <div className="po-surface po-empty">No batch lines yet. Return to Products to enter a receipt.</div>}
            <div className="po-panel-actions"><button type="button" className="po-button po-secondary" onClick={() => goToPanel('products')}><ArrowLeft size={16}/> Back to products</button></div>
          </>}
          </fieldset>
        </form>}
      </>}

      {/* Automatic PO vs Received Invoice Reconciliation Status & Submitted History */}
      {selectedPo && panel === 'receipts' && <div className="bg-zinc-900 border border-white/8 rounded-2xl p-5 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <ClipboardCheck size={15} className="text-emerald-400" />
          {text('Supplier receipts & GRN history', 'సరఫరాదారు రిసీప్ట్స్ & GRN చరిత్ర')} ({submittedInvoices.length})
        </h2>

        {loadingPos ? <p className="text-xs text-zinc-500">Loading receipts...</p> : submittedInvoices.length === 0 ? (
          <p className="text-xs text-zinc-500">No supplier invoices submitted for this PO yet.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-2 max-h-96 overflow-y-auto pr-1">
              {submittedInvoices.map((inv) => (
                <button
                  key={inv._id}
                  type="button"
                  onClick={() => setInspectedInvoice(inv)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    inspectedInvoice?._id === inv._id
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-zinc-950 border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-white">Inv: {inv.invoiceNumber}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        RECON_STYLES[inv.reconciliationStatus] || RECON_STYLES.Pending
                      }`}
                    >
                      {inv.reconciliationStatus}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1">
                    {inv.supplierName} · PO <strong className="font-mono text-zinc-200">{inv.poNumber}</strong> ·{' '}
                    {formatDateDMY(inv.invoiceDate)}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    Review: <strong className="text-zinc-300">{inv.reviewStatus}</strong>
                    {inv.grnNumber ? ` · GRN ${inv.grnNumber}` : ''}
                  </p>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7 bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-3">
              {!inspectedInvoice ? (
                <p className="text-xs text-zinc-500">
                  Select any submitted invoice to inspect line-by-line PO vs Invoice reconciliation status.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5 text-xs">
                    <div>
                      <p className="font-mono font-bold text-white">
                        {inspectedInvoice.submissionNumber} · Inv {inspectedInvoice.invoiceNumber}
                      </p>
                      <p className="text-zinc-400 text-[11px]">
                        PO {inspectedInvoice.poNumber} · Review State: <strong>{inspectedInvoice.reviewStatus}</strong>
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        RECON_STYLES[inspectedInvoice.reconciliationStatus] || RECON_STYLES.Pending
                      }`}
                    >
                      {inspectedInvoice.reconciliationStatus}
                    </span>
                  </div>

                  <div className="po-receipt-meta">
                    <span>Invoice date <strong>{formatDateDMY(inspectedInvoice.invoiceDate)}</strong></span>
                    <span>Received date <strong>{formatDateDMY(inspectedInvoice.receivedDate)}</strong></span>
                    <span>GRN <strong>{inspectedInvoice.grnNumber || 'Not posted'}</strong></span>
                  </div>
                  {inspectedInvoice.discrepancySummary?.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 space-y-0.5">
                      <p className="font-bold text-amber-300">Discrepancies Flagged for Authorized Admin Review:</p>
                      {inspectedInvoice.discrepancySummary.map((msg: string, idx: number) => (
                        <p key={idx}>• {msg}</p>
                      ))}
                    </div>
                  )}

                  {inspectedInvoice.missingProductsSummary?.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/25 text-[11px] text-blue-200">
                      Pending on PO:{' '}
                      {inspectedInvoice.missingProductsSummary
                        .map((m: any) => `${m.productName} (${m.remainingPackages} ${m.packageType})`)
                        .join(', ')}
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="text-zinc-500 border-b border-white/10">
                          <th className="py-1.5 pr-2">Product / Batch</th>
                          <th className="py-1.5 pr-2 text-right">Ord</th>
                          <th className="py-1.5 pr-2 text-right">Recd</th>
                          <th className="py-1.5 pr-2 text-right">Pend / Exc</th>
                          <th className="py-1.5">Line Status &amp; Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {(inspectedInvoice.items || []).map((it: any) => (
                          <tr key={it._id || `${it.productId}-${it.batchNumber}`}>
                            <td className="py-2 pr-2">
                              <div className="font-semibold text-white">{it.productName}</div>
                              <div className="text-zinc-400">
                                {it.packageType} ({it.packSize} {formatUnitForDisplay(it.measurementUnit)}) · Batch{' '}
                                <span className="font-mono text-zinc-200">{it.batchNumber}</span>
                              </div>
                              <div className="text-zinc-400">Expiry: {formatDateDMY(it.expiryDate)} · MRP: {it.printedMrpPerPackage != null ? '₹' + it.printedMrpPerPackage : it.printedMrpPerPackagePaise != null ? '₹' + (Number(it.printedMrpPerPackagePaise) / 100).toFixed(2) : '—'}</div>
                              <div className="text-zinc-400">Free / damaged / rejected: {it.freeQtyPackages || 0} / {it.damagedQtyPackages || 0} / {it.rejectedQtyPackages || 0}</div>
                            </td>
                            <td className="py-2 pr-2 text-right font-mono text-zinc-300">{it.orderedPackages}</td>
                            <td className="py-2 pr-2 text-right font-mono font-bold text-white">{it.receivedPackages}</td>
                            <td className="py-2 pr-2 text-right font-mono">
                              <span className="text-zinc-300">{it.pendingPackagesAfter}</span>
                              {it.excessPackages > 0 && (
                                <span className="block text-rose-400 font-bold">+{it.excessPackages} exc</span>
                              )}
                            </td>
                            <td className="py-2">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  RECON_STYLES[it.lineStatus] || RECON_STYLES.Pending
                                }`}
                              >
                                {it.lineStatus}
                              </span>
                              {it.discrepancyFlags?.length > 0 && (
                                <div className="text-[10px] text-amber-300 mt-0.5">
                                  {it.discrepancyFlags.join(', ')}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>}

      </div>
      {/* Printable PO Receiving Checklist Modal */}
      {checklistOpen && selectedPo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 staff-print-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Printable PO Receiving Checklist"
        >
          <div className="bg-white text-slate-900 rounded-xl max-w-6xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl staff-print-sheet">
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-950">KAKATIYA AQUA NEEDS</h2>
                <p className="text-xs text-slate-600">Warehouse &amp; Shop Physical Receiving Verification Sheet</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-slate-950 uppercase">PO RECEIVING CHECKLIST</p>
                <p className="text-xs font-mono font-bold text-slate-800">{selectedPo.poNumber}</p>
                <p className="text-[11px] text-slate-600">
                  PO Date: {formatDateDMY(selectedPo.orderDate || selectedPo.createdAt)} · Printed: {formatDateDMY(getIstDateKey())}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 border border-slate-300 rounded-lg p-3">
              <div>
                <span className="text-slate-500 block">Supplier</span>
                <strong>{suppliers.find((s) => s._id === selectedSupplierId)?.name || selectedPo.supplierName || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Company / Brand</span>
                <strong>{selectedPo.companyName || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">PO Status</span>
                <strong>{selectedPo.status}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Supplier Inv # / Received Date</span>
                <strong className="font-mono">{invoiceNumber || '________________'}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-200 text-slate-900">
                    <th className="border border-slate-400 px-2 py-1.5">S.No</th>
                    <th className="border border-slate-400 px-2 py-1.5">Product &amp; Pack</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-right">Ordered</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-right">To receive</th>
                    <th className="border border-slate-400 px-2 py-1.5">Received Qty</th>
                    <th className="border border-slate-400 px-2 py-1.5">Manufacturer Batch #</th>
                    <th className="border border-slate-400 px-2 py-1.5">Expiry Date</th>
                    <th className="border border-slate-400 px-2 py-1.5">Printed MRP</th>
                    {isFinancialUser && <th className="border border-slate-400 px-2 py-1.5">Wholesale Rate</th>}
                    <th className="border border-slate-400 px-2 py-1.5">Damaged Qty</th>
                    <th className="border border-slate-400 px-2 py-1.5">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedPo.items || []).map((it: any, idx: number) => (
                    <tr key={it._id || idx}>
                      <td className="border border-slate-400 px-2 py-2">{idx + 1}</td>
                      <td className="border border-slate-400 px-2 py-2">
                        <strong>{it.productName}</strong>
                        <div className="text-[10px] text-slate-600">
                          {it.packageType} · {it.packSize} {formatUnitForDisplay(it.measurementUnit)}
                        </div>
                      </td>
                      <td className="border border-slate-400 px-2 py-2 text-right font-mono">{it.orderedPackages}</td>
                      <td className="border border-slate-400 px-2 py-2 text-right font-mono font-bold">{formatQty(poLineProgress(it).toReceive)}</td>
                      <td className="border border-slate-400 px-2 py-2 min-w-[75px]">&nbsp;</td>
                      <td className="border border-slate-400 px-2 py-2 min-w-[95px]">&nbsp;</td>
                      <td className="border border-slate-400 px-2 py-2 min-w-[80px]">&nbsp;</td>
                      <td className="border border-slate-400 px-2 py-2 min-w-[70px]">&nbsp;</td>
                      {isFinancialUser && <td className="border border-slate-400 px-2 py-2 min-w-[75px]">&nbsp;</td>}
                      <td className="border border-slate-400 px-2 py-2 min-w-[65px]">&nbsp;</td>
                      <td className="border border-slate-400 px-2 py-2 min-w-[100px]">&nbsp;</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 text-xs text-slate-800 border-t border-slate-300">
              <div>
                <p className="font-bold">Received &amp; Verified By (Staff)</p>
                <p className="mt-6 border-t border-slate-500 pt-1 text-[10px]">Name &amp; Signature</p>
              </div>
              <div>
                <p className="font-bold">Vehicle / Transporter Ref</p>
                <p className="mt-6 border-t border-slate-500 pt-1 text-[10px]">LR / Vehicle No.</p>
              </div>
              <div>
                <p className="font-bold">Admin / Accounts Verification</p>
                <p className="mt-6 border-t border-slate-500 pt-1 text-[10px]">Authorized Signature</p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 staff-no-print">
              <button
                type="button"
                onClick={() => setChecklistOpen(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
              >
                <X size={13} /> Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
              >
                <Printer size={13} /> Print / Save Checklist PDF
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default StockInward;
