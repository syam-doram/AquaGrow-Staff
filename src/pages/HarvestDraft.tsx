import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Loader2,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sprout,
  Trash2,
  Truck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth, hasStaffPermission } from '../context/AuthContext';
import { useStaffI18n } from '../i18n/staffLabels';
import { SearchableBuyerSelect } from '../components/SearchableBuyerSelect';
import api from '../services/api';
import { normalizeBuyerOptionsResponse } from '../utils/buyerSelectionHelpers';

type StatusTab =
  | 'upcoming'
  | 'in_progress'
  | 'pending_review'
  | 'correction_required'
  | 'completed'
  | 'cancelled'
  | 'all';

interface Farmer {
  _id: string;
  name: string;
  farmerCode?: string;
  phoneNumber?: string;
  village?: string;
}

interface CultureOption {
  _id: string;
  cultureId: string;
  cropType?: string;
  status: string;
}

interface BuyerOption {
  _id: string;
  buyerCode: string;
  buyerName: string;
  companyName?: string;
  mobileNumber: string;
  location?: string;
}

interface CountRowDraft {
  lineId: string;
  countPerKg: string;
  grossWeightKg?: string;
  tareWeightKg?: string;
  netWeightKg?: string;
  rejectedWeightKg?: string;
  acceptedWeightKg: string;
  ratePerKg: string;
  notes?: string;
  showWeightDetails?: boolean;
}

interface BuyerAllocationDraft {
  allocationId: string;
  harvestArrangementType: 'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED';
  buyerMode: 'registered' | 'external';
  buyerId: string;
  externalBuyerName: string;
  externalBuyerMobile: string;
  externalBuyerCompany: string;
  externalBuyerLocation: string;
  paymentArrangement: 'FULL_VIA_KAKATIYA' | 'CREDIT_RECOVERY_ONLY' | 'DIRECT_TO_FARMER';
  countLines: CountRowDraft[];
  notes?: string;
}

interface SharedSplitDraft {
  party: 'KAKATIYA' | 'FARMER' | 'BUYER';
  percent: string;
  buyerAllocationId?: string;
}

interface VehicleBuyerMapDraft {
  allocationId: string;
  countLineIds: string[];
  allocatedWeightKg: string;
}

interface VehicleAllocationDraft {
  vehicleAllocationId: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  transporterName: string;
  vehicleOwnership: 'OWN' | 'HIRED';
  loadingLocation: string;
  deliveryDestination: string;
  dispatchTime: string;
  deliveryTime: string;
  freightCharges: string;
  expenseResponsibleParty: 'KAKATIYA' | 'FARMER' | 'BUYER' | 'SHARED';
  sharedAllocations: SharedSplitDraft[];
  buyerAllocations: VehicleBuyerMapDraft[];
}

interface ExpenseRowDraft {
  scope: 'HARVEST' | 'BUYER' | 'VEHICLE';
  scopeId?: string;
  category: string;
  description: string;
  amount: string;
  responsibleParty: 'KAKATIYA' | 'FARMER' | 'BUYER' | 'SHARED';
  sharedAllocations: SharedSplitDraft[];
  notes?: string;
}

interface DocRowDraft {
  docType: string;
  title: string;
  referenceNumber: string;
  fileUrl: string;
  notes?: string;
}

function emptyCountRow(allocId: string, idx: number): CountRowDraft {
  return {
    lineId: `${allocId}-CL-${String(idx + 1).padStart(2, '0')}`,
    countPerKg: '',
    acceptedWeightKg: '',
    ratePerKg: '',
  };
}

function emptyBuyerAlloc(idx: number, arr: 'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED' = 'KAKATIYA_ARRANGED'): BuyerAllocationDraft {
  const allocationId = `BAL-${String(idx + 1).padStart(2, '0')}`;
  return {
    allocationId,
    harvestArrangementType: arr,
    buyerMode: arr === 'KAKATIYA_ARRANGED' ? 'registered' : 'external',
    buyerId: '',
    externalBuyerName: '',
    externalBuyerMobile: '',
    externalBuyerCompany: '',
    externalBuyerLocation: '',
    paymentArrangement: arr === 'KAKATIYA_ARRANGED' ? 'FULL_VIA_KAKATIYA' : 'DIRECT_TO_FARMER',
    countLines: [emptyCountRow(allocationId, 0)],
  };
}

function emptyVehicleAlloc(idx: number, loadingLoc = ''): VehicleAllocationDraft {
  return {
    vehicleAllocationId: `VEH-${String(idx + 1).padStart(2, '0')}`,
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    transporterName: '',
    vehicleOwnership: 'HIRED',
    loadingLocation: loadingLoc,
    deliveryDestination: '',
    dispatchTime: '',
    deliveryTime: '',
    freightCharges: '',
    expenseResponsibleParty: 'KAKATIYA',
    sharedAllocations: [
      { party: 'KAKATIYA', percent: '50' },
      { party: 'BUYER', percent: '50' },
    ],
    buyerAllocations: [],
  };
}

function fmtDateDMY(val?: string | Date): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function fmtDateTimeIST(val?: string | Date): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function fmtINRFromPaise(paise?: number, rupeesFallback?: number): string {
  const num = paise != null ? Number(paise) / 100 : Number(rupeesFallback || 0);
  return '₹' + Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toInputDate(val?: string | Date): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function toInputDateTimeLocal(val?: string | Date): string {
  const d = val ? new Date(val) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  const offsetMs = 5.5 * 60 * 60 * 1000;
  return new Date(d.getTime() + offsetMs).toISOString().slice(0, 16);
}

const OP_STATUS_META: Record<string, { label: string; cls: string }> = {
  CREATED: { label: 'Upcoming (Created)', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  SUBMITTED_FOR_REVIEW: { label: 'Pending Review', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
  CORRECTION_REQUIRED: { label: 'Correction Required', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  APPROVED: { label: 'Completed / Approved', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-zinc-700/50 text-zinc-400 border-zinc-600/40' },
};

const HarvestDraft: React.FC = () => {
  const { user } = useAuth();
  const { t } = useStaffI18n();

  const canCreate = hasStaffPermission(user, 'harvests:create') || hasStaffPermission(user, 'harvests:submit');
  const canUpdate = hasStaffPermission(user, 'harvests:update');
  const canSubmit = hasStaffPermission(user, 'harvests:submit') || canUpdate;
  const canAssign = hasStaffPermission(user, 'harvests:assign');
  const canReview = hasStaffPermission(user, 'harvests:review') || hasStaffPermission(user, 'harvests:approve');
  const canApproveOp = hasStaffPermission(user, 'harvests:approve');
  const canCancelOp = hasStaffPermission(user, 'harvests:cancel');

  // Queue state & filters
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [items, setItems] = useState<any[]>([]);
  const [kpis, setKpis] = useState<any>({
    total: 0,
    upcoming: 0,
    inProgress: 0,
    pendingReview: 0,
    correctionRequired: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [filterFarmerId, setFilterFarmerId] = useState('');
  const [filterCultureId, setFilterCultureId] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStaffId, setFilterStaffId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Reference lists
  const [allFarmers, setAllFarmers] = useState<Farmer[]>([]);
  const [filterCultures, setFilterCultures] = useState<CultureOption[]>([]);
  const [buyers, setBuyers] = useState<BuyerOption[]>([]);
  const [buyersLoading, setBuyersLoading] = useState(false);
  const [buyersError, setBuyersError] = useState<string | null>(null);
  const [staffOptions, setStaffOptions] = useState<Array<{ _id: string; name: string; role: string }>>([]);

  // Initial Harvest Entry Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [initSaving, setInitSaving] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [initFarmerType, setInitFarmerType] = useState<'SHOP_FARMER' | 'OUTSIDE_FARMER'>('SHOP_FARMER');
  const [outsideCustomers, setOutsideCustomers] = useState<any[]>([]);
  const [initExternalFarmerId, setInitExternalFarmerId] = useState('');
  const [initExtFarmerName, setInitExtFarmerName] = useState('');
  const [initExtFarmerMobile, setInitExtFarmerMobile] = useState('');
  const [initExtFarmerVillage, setInitExtFarmerVillage] = useState('');
  const [farmerQuery, setFarmerQuery] = useState('');
  const [farmersSearch, setFarmersSearch] = useState<Farmer[]>([]);
  const [farmersLoading, setFarmersLoading] = useState(false);
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [initCultures, setInitCultures] = useState<CultureOption[]>([]);
  const [initCultureId, setInitCultureId] = useState('');
  const [initType, setInitType] = useState<'partial' | 'final'>('partial');
  const [initPlannedDate, setInitPlannedDate] = useState(toInputDate());
  const [initLocation, setInitLocation] = useState('');
  const [initArrangement, setInitArrangement] = useState<'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED'>('KAKATIYA_ARRANGED');
  const [initBuyerMode, setInitBuyerMode] = useState<'registered' | 'external'>('registered');
  const [initBuyerId, setInitBuyerId] = useState('');
  const [initExtName, setInitExtName] = useState('');
  const [initExtMobile, setInitExtMobile] = useState('');
  const [initExtCompany, setInitExtCompany] = useState('');
  const [initExtLocation, setInitExtLocation] = useState('');
  const [initExpectedWt, setInitExpectedWt] = useState('');
  const [initExpectedCount, setInitExpectedCount] = useState('');
  const [initAssignedStaffId, setInitAssignedStaffId] = useState('');
  const [initContactPerson, setInitContactPerson] = useState('');
  const [initContactPhone, setInitContactPhone] = useState('');
  const [initNotes, setInitNotes] = useState('');

  // Reopen / Stage 2 Workspace Modal state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeHarvest, setActiveHarvest] = useState<any>(null);
  const [activeAudits, setActiveAudits] = useState<any[]>([]);
  const [opSaving, setOpSaving] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);

  // Stage 2 editable multi-buyer & multi-vehicle fields
  const [opArrangement, setOpArrangement] = useState<'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED'>('KAKATIYA_ARRANGED');
  const [opActualDate, setOpActualDate] = useState(toInputDate());
  const [opCompletedAt, setOpCompletedAt] = useState(toInputDateTimeLocal());
  const [opLocation, setOpLocation] = useState('');
  const [opCompletionNotes, setOpCompletionNotes] = useState('');
  const [buyerAllocs, setBuyerAllocs] = useState<BuyerAllocationDraft[]>([emptyBuyerAlloc(0)]);
  const [vehicleAllocs, setVehicleAllocs] = useState<VehicleAllocationDraft[]>([emptyVehicleAlloc(0)]);
  const [expenses, setExpenses] = useState<ExpenseRowDraft[]>([]);
  const [docs, setDocs] = useState<DocRowDraft[]>([]);

  // Start / Reassign / Review / Cancel auxiliary states
  const [startTimeInput, setStartTimeInput] = useState(toInputDateTimeLocal());
  const [reassignId, setReassignId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadBuyers = useCallback(async () => {
    setBuyersLoading(true);
    setBuyersError(null);
    try {
      const res = await api.get('/shop/buyers', { params: { isActive: 'true', limit: 200 } });
      setBuyers(normalizeBuyerOptionsResponse(res.data) as BuyerOption[]);
    } catch (err: any) {
      setBuyersError(err?.response?.data?.error || err?.message || 'Unable to load registered buyers');
    } finally {
      setBuyersLoading(false);
    }
  }, []);

  // Initial reference loads
  useEffect(() => {
    void loadBuyers();
    api.get('/shop/farmers', { params: { limit: 200 } })
      .then((res) => setAllFarmers(Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : []))
      .catch(() => setAllFarmers([]));
    api.get('/harvests/operations/assignable-staff')
      .then((res) => setStaffOptions(Array.isArray(res.data?.staff) ? res.data.staff : []))
      .catch(() => setStaffOptions([]));
  }, []);

  // Cascading filter cultures when filterFarmerId changes
  useEffect(() => {
    if (!filterFarmerId) {
      setFilterCultures([]);
      setFilterCultureId('');
      return;
    }
    api.get('/shop/cultures', { params: { farmerId: filterFarmerId, limit: 100 } })
      .then((res) => setFilterCultures(Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : []))
      .catch(() => setFilterCultures([]));
  }, [filterFarmerId]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/harvests/operations', {
        params: {
          statusGroup: statusTab,
          ...(filterFarmerId ? { farmerId: filterFarmerId } : {}),
          ...(filterCultureId ? { cultureId: filterCultureId } : {}),
          ...(filterType ? { settlementType: filterType } : {}),
          ...(filterStaffId ? { assignedStaffId: filterStaffId } : {}),
          ...(fromDate ? { from: fromDate } : {}),
          ...(toDate ? { to: toDate } : {}),
          ...(q.trim() ? { q: q.trim() } : {}),
        },
      });
      setItems(Array.isArray(data?.items) ? data.items : []);
      if (data?.kpis) setKpis(data.kpis);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load harvests.');
    } finally {
      setLoading(false);
    }
  }, [statusTab, filterFarmerId, filterCultureId, filterType, filterStaffId, fromDate, toDate, q]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // Initial form dropdown helpers
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!selectedFarmer?._id) {
      setInitCultures([]);
      setInitCultureId('');
      return;
    }
    api.get('/shop/cultures', { params: { farmerId: selectedFarmer._id, status: 'active', limit: 100 } })
      .then((res) => setInitCultures(Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : []))
      .catch(() => setInitCultures([]));
  }, [selectedFarmer]);

  useEffect(() => {
    if (farmerQuery.length < 2) { setFarmersSearch([]); return; }
    const timer = setTimeout(async () => {
      setFarmersLoading(true);
      try {
        const { data } = await api.get('/shop/farmers', { params: { q: farmerQuery } });
        setFarmersSearch(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []);
        setShowDropdown(true);
      } catch {
        setFarmersSearch([]);
      } finally {
        setFarmersLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [farmerQuery]);

  const resetCreateForm = () => {
    setInitFarmerType('SHOP_FARMER');
    setInitExternalFarmerId('');
    setInitExtFarmerName('');
    setInitExtFarmerMobile('');
    setInitExtFarmerVillage('');
    setSelectedFarmer(null);
    setFarmerQuery('');
    setInitCultureId('');
    setInitType('partial');
    setInitPlannedDate(toInputDate());
    setInitLocation('');
    setInitArrangement('KAKATIYA_ARRANGED');
    setInitBuyerMode('registered');
    setInitBuyerId('');
    setInitExtName('');
    setInitExtMobile('');
    setInitExtCompany('');
    setInitExtLocation('');
    setInitExpectedWt('');
    setInitExpectedCount('');
    setInitAssignedStaffId(user?._id || '');
    setInitContactPerson('');
    setInitContactPhone('');
    setInitNotes('');
    setInitError(null);
  };

  useEffect(() => {
    if (!createOpen || initFarmerType !== 'OUTSIDE_FARMER') return;
    api
      .get('/harvests/outside-customers', { params: { limit: 100 } })
      .then((res) => setOutsideCustomers(Array.isArray(res.data?.items) ? res.data.items : []))
      .catch(() => setOutsideCustomers([]));
  }, [createOpen, initFarmerType]);

  const handleCreateInitial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (initFarmerType === 'SHOP_FARMER') {
      if (!selectedFarmer) { setInitError('Please search and select a Shop Farmer.'); return; }
      if (initCultures.length > 0 && !initCultureId) { setInitError('Please select an Active Culture cycle.'); return; }
    } else {
      if (!initExternalFarmerId && (!initExtFarmerName.trim() || !initExtFarmerMobile.trim() || !initExtFarmerVillage.trim())) {
        setInitError('Enter outside farmer name, valid 10-digit mobile number, and village/location.');
        return;
      }
    }
    const resolvedLocation =
      initLocation.trim() ||
      (initFarmerType === 'OUTSIDE_FARMER' ? initExtFarmerVillage.trim() : '');
    if (!resolvedLocation) { setInitError('Harvest location is required.'); return; }

    setInitSaving(true);
    setInitError(null);
    try {
      const useRegistered = initBuyerMode === 'registered' && initBuyerId;
      const { data } = await api.post('/harvests/operations', {
        farmerType: initFarmerType,
        ...(initFarmerType === 'SHOP_FARMER'
          ? {
              farmerId: selectedFarmer!._id,
              ...(initCultureId ? { cultureId: initCultureId } : { allowWithoutCulture: true }),
            }
          : {
              ...(initExternalFarmerId ? { externalFarmerId: initExternalFarmerId } : {}),
              externalFarmerName: initExtFarmerName.trim(),
              externalFarmerMobile: initExtFarmerMobile.trim(),
              externalFarmerVillage: initExtFarmerVillage.trim(),
            }),
        settlementType: initType,
        plannedHarvestDate: initPlannedDate,
        harvestLocation: resolvedLocation,
        harvestArrangementType: initArrangement,
        ...(useRegistered ? { buyerId: initBuyerId } : {}),
        ...(!useRegistered && initExtName.trim()
          ? {
              externalBuyerName: initExtName.trim(),
              ...(initExtMobile.trim() ? { externalBuyerMobile: initExtMobile.trim() } : {}),
              ...(initExtCompany.trim() ? { externalBuyerCompany: initExtCompany.trim() } : {}),
              ...(initExtLocation.trim() ? { externalBuyerLocation: initExtLocation.trim() } : {}),
            }
          : {}),
        ...(initExpectedWt ? { expectedWeightKg: Number(initExpectedWt) } : {}),
        ...(initExpectedCount ? { expectedCountPerKg: Number(initExpectedCount) } : {}),
        ...(initAssignedStaffId ? { assignedStaffId: initAssignedStaffId } : {}),
        ...(initContactPerson.trim() ? { contactPerson: initContactPerson.trim() } : {}),
        ...(initContactPhone.trim() ? { contactPhone: initContactPhone.trim() } : {}),
        notes: initNotes.trim(),
      });
      setCreateOpen(false);
      showToast(`Created ${data.harvestReference} (${data.operationalStatus})`);
      await loadQueue();
    } catch (err: any) {
      setInitError(err.response?.data?.error || 'Failed to create harvest entry.');
    } finally {
      setInitSaving(false);
    }
  };

  const hydrateDetailModal = (h: any, audits: any[]) => {
    setActiveHarvest(h);
    setActiveAudits(audits || []);
    setOpError(null);
    const arr = h.harvestArrangementType === 'FARMER_ARRANGED' ? 'FARMER_ARRANGED' : 'KAKATIYA_ARRANGED';
    setOpArrangement(arr);
    setOpActualDate(toInputDate(h.actualHarvestDate || h.plannedHarvestDate || h.date));
    setOpCompletedAt(toInputDateTimeLocal(h.completedAt));
    setOpLocation(h.harvestLocation || '');
    setOpCompletionNotes(h.completionNotes || '');

    if (Array.isArray(h.buyerAllocations) && h.buyerAllocations.length > 0) {
      setBuyerAllocs(
        h.buyerAllocations.map((a: any, aIdx: number) => {
          const allocId = a.allocationId || `BAL-${String(aIdx + 1).padStart(2, '0')}`;
          const bId = a.buyerId?._id ? String(a.buyerId._id) : a.buyerId ? String(a.buyerId) : '';
          const aArr = a.harvestArrangementType === 'FARMER_ARRANGED' ? 'FARMER_ARRANGED' : 'KAKATIYA_ARRANGED';
          const lines =
            Array.isArray(a.countLines) && a.countLines.length > 0
              ? a.countLines.map((cl: any, cIdx: number) => ({
                  lineId: cl.lineId || `${allocId}-CL-${String(cIdx + 1).padStart(2, '0')}`,
                  countPerKg: String(cl.countPerKg ?? ''),
                  grossWeightKg: cl.grossWeightKg != null ? String(cl.grossWeightKg) : '',
                  tareWeightKg: cl.tareWeightKg != null ? String(cl.tareWeightKg) : '',
                  netWeightKg: cl.netWeightKg != null ? String(cl.netWeightKg) : '',
                  rejectedWeightKg: cl.rejectedWeightKg != null && Number(cl.rejectedWeightKg) > 0 ? String(cl.rejectedWeightKg) : '',
                  acceptedWeightKg: String(cl.acceptedWeightKg ?? ''),
                  ratePerKg: String(cl.ratePerKgPaise != null ? Number(cl.ratePerKgPaise) / 100 : cl.ratePerKg ?? ''),
                  notes: cl.notes || '',
                  showWeightDetails: cl.grossWeightKg != null || Number(cl.rejectedWeightKg || 0) > 0,
                }))
              : [emptyCountRow(allocId, 0)];
          return {
            allocationId: allocId,
            harvestArrangementType: aArr,
            buyerMode: bId ? 'registered' : aArr === 'KAKATIYA_ARRANGED' ? 'registered' : 'external',
            buyerId: bId,
            externalBuyerName: a.externalBuyerName || (!bId ? a.buyerName || '' : ''),
            externalBuyerMobile: a.externalBuyerMobile || (!bId ? a.buyerPhone || '' : ''),
            externalBuyerCompany: a.externalBuyerCompany || (!bId ? a.buyerCompanyNameSnapshot || '' : ''),
            externalBuyerLocation: a.externalBuyerLocation || (!bId ? a.buyerLocationSnapshot || '' : ''),
            paymentArrangement: a.paymentArrangement || (aArr === 'KAKATIYA_ARRANGED' ? 'FULL_VIA_KAKATIYA' : 'DIRECT_TO_FARMER'),
            countLines: lines,
            notes: a.notes || '',
          };
        })
      );
    } else {
      const bId = h.buyerId?._id ? String(h.buyerId._id) : h.buyerId ? String(h.buyerId) : '';
      const hasActualWt = Number(h.actualWeightKg ?? 0) > 0;
      const isPreWeighment = ['CREATED', 'IN_PROGRESS'].includes(String(h.operationalStatus || '')) && !hasActualWt;
      const wt = isPreWeighment ? 0 : Number(h.actualWeightKg ?? h.acceptedWeightKg ?? h.weightKg ?? 0);
      const rt =
        h.confirmedRatePerKgPaise != null
          ? Number(h.confirmedRatePerKgPaise) / 100
          : h.ratePerKgPaise != null
            ? Number(h.ratePerKgPaise) / 100
            : 0;
      const fallbackLines: CountRowDraft[] =
        Array.isArray(h.countLines) && h.countLines.length > 0
          ? h.countLines.map((cl: any, cIdx: number) => ({
              lineId: cl.lineId || `BAL-01-CL-${String(cIdx + 1).padStart(2, '0')}`,
              countPerKg: String(cl.countPerKg ?? ''),
              grossWeightKg: cl.grossWeightKg != null ? String(cl.grossWeightKg) : '',
              tareWeightKg: cl.tareWeightKg != null ? String(cl.tareWeightKg) : '',
              netWeightKg: cl.netWeightKg != null ? String(cl.netWeightKg) : '',
              rejectedWeightKg: cl.rejectedWeightKg != null && Number(cl.rejectedWeightKg) > 0 ? String(cl.rejectedWeightKg) : '',
              acceptedWeightKg: String(cl.acceptedWeightKg ?? ''),
              ratePerKg: String(cl.ratePerKgPaise != null ? Number(cl.ratePerKgPaise) / 100 : cl.ratePerKg ?? ''),
              notes: cl.notes || '',
              showWeightDetails: cl.grossWeightKg != null || Number(cl.rejectedWeightKg || 0) > 0,
            }))
          : [
              {
                lineId: 'BAL-01-CL-01',
                countPerKg: h.countPerKg != null ? String(h.countPerKg) : '',
                acceptedWeightKg: wt > 0 ? String(wt) : '',
                ratePerKg: rt > 0 ? String(rt) : '',
              },
            ];
      setBuyerAllocs([
        {
          allocationId: 'BAL-01',
          harvestArrangementType: arr,
          buyerMode: bId ? 'registered' : arr === 'KAKATIYA_ARRANGED' ? 'registered' : 'external',
          buyerId: bId,
          externalBuyerName: !bId ? h.externalBuyerName || h.buyerName || '' : '',
          externalBuyerMobile: !bId ? h.externalBuyerMobile || h.buyerPhone || '' : '',
          externalBuyerCompany: !bId ? h.externalBuyerCompany || h.buyerCompanyNameSnapshot || '' : '',
          externalBuyerLocation: !bId ? h.externalBuyerLocation || h.buyerLocationSnapshot || '' : '',
          paymentArrangement: h.paymentArrangement || (arr === 'KAKATIYA_ARRANGED' ? 'FULL_VIA_KAKATIYA' : 'DIRECT_TO_FARMER'),
          countLines: fallbackLines,
        },
      ]);
    }

    if (Array.isArray(h.vehicleAllocations) && h.vehicleAllocations.length > 0) {
      setVehicleAllocs(
        h.vehicleAllocations.map((v: any, vIdx: number) => ({
          vehicleAllocationId: v.vehicleAllocationId || `VEH-${String(vIdx + 1).padStart(2, '0')}`,
          vehicleNumber: v.vehicleNumber || '',
          driverName: v.driverName || '',
          driverPhone: v.driverPhone || '',
          transporterName: v.transporterName || '',
          vehicleOwnership: v.vehicleOwnership === 'OWN' ? 'OWN' : 'HIRED',
          loadingLocation: v.loadingLocation || h.harvestLocation || '',
          deliveryDestination: v.deliveryDestination || '',
          dispatchTime: v.dispatchTime ? toInputDateTimeLocal(v.dispatchTime) : '',
          deliveryTime: v.deliveryTime ? toInputDateTimeLocal(v.deliveryTime) : '',
          freightCharges: v.freightChargesPaise != null ? String(Number(v.freightChargesPaise) / 100) : String(v.freightCharges ?? ''),
          expenseResponsibleParty: v.expenseResponsibleParty || 'KAKATIYA',
          sharedAllocations:
            Array.isArray(v.sharedAllocations) && v.sharedAllocations.length > 0
              ? v.sharedAllocations.map((s: any) => ({
                  party: s.party || 'KAKATIYA',
                  percent: String(s.percent ?? ''),
                  buyerAllocationId: s.buyerAllocationId || '',
                }))
              : [
                  { party: 'KAKATIYA', percent: '50' },
                  { party: 'BUYER', percent: '50' },
                ],
          buyerAllocations: Array.isArray(v.buyerAllocations)
            ? v.buyerAllocations.map((vb: any) => ({
                allocationId: vb.allocationId || 'BAL-01',
                countLineIds: Array.isArray(vb.countLineIds) ? vb.countLineIds : [],
                allocatedWeightKg: String(vb.allocatedWeightKg ?? ''),
              }))
            : [],
        }))
      );
    } else if (h.vehicleDetails?.vehicleNumber) {
      setVehicleAllocs([
        {
          ...emptyVehicleAlloc(0, h.harvestLocation || ''),
          vehicleNumber: h.vehicleDetails.vehicleNumber || '',
          driverName: h.vehicleDetails.driverName || '',
          driverPhone: h.vehicleDetails.driverPhone || '',
          transporterName: h.vehicleDetails.transporterName || '',
          deliveryDestination: h.vehicleDetails.deliveryDestination || '',
        },
      ]);
    } else {
      setVehicleAllocs([emptyVehicleAlloc(0, h.harvestLocation || '')]);
    }

    setExpenses(
      Array.isArray(h.operationalExpenses)
        ? h.operationalExpenses.map((ex: any) => ({
            scope: ex.scope || 'HARVEST',
            scopeId: ex.scopeId || '',
            category: ex.category || 'other',
            description: ex.description || '',
            amount: String(ex.amountPaise != null ? Number(ex.amountPaise) / 100 : ex.amount ?? 0),
            responsibleParty: ex.responsibleParty || 'KAKATIYA',
            sharedAllocations:
              Array.isArray(ex.sharedAllocations) && ex.sharedAllocations.length > 0
                ? ex.sharedAllocations.map((s: any) => ({
                    party: s.party || 'KAKATIYA',
                    percent: String(s.percent ?? ''),
                    buyerAllocationId: s.buyerAllocationId || '',
                  }))
                : [
                    { party: 'KAKATIYA', percent: '50' },
                    { party: 'FARMER', percent: '50' },
                  ],
            notes: ex.notes || '',
          }))
        : []
    );
    setDocs(
      Array.isArray(h.supportingDocuments)
        ? h.supportingDocuments.map((d: any) => ({
            docType: d.docType || 'weight_slip',
            title: d.title || '',
            referenceNumber: d.referenceNumber || '',
            fileUrl: d.fileUrl || '',
            notes: d.notes || '',
          }))
        : []
    );
    setStartTimeInput(toInputDateTimeLocal(h.startedAt));
    setReassignId(h.assignedStaffId || '');
    setReassignReason('');
    setCancelOpen(false);
    setCancelReason('');
    setCorrectionOpen(false);
    setCorrectionReason('');
    setApprovalNotes('');
  };

  const openHarvestDetail = async (id: string) => {
    setActiveId(id);
    setDetailLoading(true);
    setOpError(null);
    try {
      const { data } = await api.get(`/harvests/operations/${id}`);
      hydrateDetailModal(data.harvest, data.audits);
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to load harvest details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const buildProgressPayload = (requireComplete = false) => {
    const normalizedBuyerAllocs = buyerAllocs.map((alloc) => {
      const validLines = alloc.countLines
        .filter((r) =>
          requireComplete
            ? Number(r.countPerKg) > 0 || Number(r.acceptedWeightKg) > 0 || Number(r.netWeightKg) > 0
            : Number(r.countPerKg) > 0 && (Number(r.acceptedWeightKg) > 0 || Number(r.netWeightKg) > 0)
        )
        .map((r) => ({
          lineId: r.lineId,
          countPerKg: Number(r.countPerKg || 0),
          ...(r.grossWeightKg !== undefined && r.grossWeightKg !== '' ? { grossWeightKg: Number(r.grossWeightKg) } : {}),
          ...(r.tareWeightKg !== undefined && r.tareWeightKg !== '' ? { tareWeightKg: Number(r.tareWeightKg) } : {}),
          ...(r.netWeightKg !== undefined && r.netWeightKg !== '' ? { netWeightKg: Number(r.netWeightKg) } : {}),
          ...(r.rejectedWeightKg !== undefined && r.rejectedWeightKg !== '' ? { rejectedWeightKg: Number(r.rejectedWeightKg) } : {}),
          acceptedWeightKg: Number(r.acceptedWeightKg || 0),
          ratePerKg: Number(r.ratePerKg || 0),
          ...(r.notes?.trim() ? { notes: r.notes.trim() } : {}),
        }));
      const useReg = alloc.harvestArrangementType === 'KAKATIYA_ARRANGED' || alloc.buyerMode === 'registered';
      return {
        allocationId: alloc.allocationId,
        harvestArrangementType: alloc.harvestArrangementType,
        ...(useReg
          ? { buyerId: alloc.buyerId || undefined }
          : {
              buyerId: null,
              externalBuyerName: alloc.externalBuyerName.trim(),
              externalBuyerMobile: alloc.externalBuyerMobile.trim(),
              externalBuyerCompany: alloc.externalBuyerCompany.trim(),
              externalBuyerLocation: alloc.externalBuyerLocation.trim(),
            }),
        paymentArrangement: alloc.paymentArrangement,
        countLines: validLines,
        ...(alloc.notes?.trim() ? { notes: alloc.notes.trim() } : {}),
      };
    });

    const validVehicles = vehicleAllocs
      .filter((v) => v.vehicleNumber.trim() || v.driverName.trim() || v.buyerAllocations.some((b) => Number(b.allocatedWeightKg) > 0))
      .map((v) => ({
        vehicleAllocationId: v.vehicleAllocationId,
        vehicleNumber: v.vehicleNumber.trim().toUpperCase(),
        driverName: v.driverName.trim(),
        driverPhone: v.driverPhone.trim(),
        transporterName: v.transporterName.trim(),
        vehicleOwnership: v.vehicleOwnership,
        loadingLocation: (v.loadingLocation || opLocation).trim(),
        deliveryDestination: v.deliveryDestination.trim(),
        ...(v.dispatchTime ? { dispatchTime: new Date(v.dispatchTime).toISOString() } : {}),
        ...(v.deliveryTime ? { deliveryTime: new Date(v.deliveryTime).toISOString() } : {}),
        freightCharges: Number(v.freightCharges || 0),
        expenseResponsibleParty: v.expenseResponsibleParty,
        ...(v.expenseResponsibleParty === 'SHARED' && Number(v.freightCharges || 0) > 0
          ? {
              sharedAllocations: v.sharedAllocations
                .filter((s) => Number(s.percent || 0) > 0)
                .map((s) => ({
                  party: s.party,
                  percent: Number(s.percent),
                  ...(s.party === 'BUYER' && s.buyerAllocationId ? { buyerAllocationId: s.buyerAllocationId } : {}),
                })),
            }
          : {}),
        buyerAllocations: v.buyerAllocations
          .filter((vb) => vb.allocationId && (Number(vb.allocatedWeightKg || 0) > 0 || vb.countLineIds.length > 0))
          .map((vb) => ({
            allocationId: vb.allocationId,
            countLineIds: vb.countLineIds,
            allocatedWeightKg: Number(vb.allocatedWeightKg || 0),
          })),
      }));

    return {
      harvestArrangementType: buyerAllocs[0]?.harvestArrangementType || opArrangement,
      actualHarvestDate: opActualDate,
      completedAt: opCompletedAt ? new Date(opCompletedAt).toISOString() : undefined,
      harvestLocation: opLocation.trim(),
      buyerAllocations: normalizedBuyerAllocs,
      vehicleAllocations: validVehicles,
      operationalExpenses: expenses
        .filter((e) => e.description.trim() || Number(e.amount) > 0)
        .map((e) => ({
          scope: e.scope,
          ...(e.scope !== 'HARVEST' && e.scopeId ? { scopeId: e.scopeId } : {}),
          category: e.category,
          description: e.description.trim() || 'Operational Expense',
          amount: Number(e.amount || 0),
          responsibleParty: e.responsibleParty,
          ...(e.responsibleParty === 'SHARED'
            ? {
                sharedAllocations: e.sharedAllocations
                  .filter((s) => Number(s.percent || 0) > 0)
                  .map((s) => ({
                    party: s.party,
                    percent: Number(s.percent),
                    ...(s.party === 'BUYER' && s.buyerAllocationId ? { buyerAllocationId: s.buyerAllocationId } : {}),
                  })),
              }
            : {}),
          ...(e.notes?.trim() ? { notes: e.notes.trim() } : {}),
        })),
      supportingDocuments: docs
        .filter((d) => d.title.trim())
        .map((d) => ({
          docType: d.docType,
          title: d.title.trim(),
          referenceNumber: d.referenceNumber.trim(),
          fileUrl: d.fileUrl.trim(),
          notes: d.notes?.trim(),
        })),
      completionNotes: opCompletionNotes.trim(),
    };
  };

  const handleStartHarvest = async () => {
    if (!activeId || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/start`, {
        actualStartDateTime: startTimeInput ? new Date(startTimeInput).toISOString() : undefined,
        harvestLocation: opLocation.trim() || undefined,
      });
      showToast('Harvest started (In Progress).');
      await openHarvestDetail(activeId);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to start harvest.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleReassignStaff = async () => {
    if (!activeId || !reassignId || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/assign`, {
        assignedStaffId: reassignId,
        reason: reassignReason.trim() || 'Reassigned via Staff portal',
      });
      showToast('Assigned staff updated with audit log.');
      await openHarvestDetail(activeId);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to reassign staff.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleSaveProgress = async () => {
    if (!activeId || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.put(`/harvests/operations/${activeId}/progress`, buildProgressPayload(false));
      showToast('Operational progress saved. You can return anytime before submitting.');
      await openHarvestDetail(activeId);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to save progress.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!activeId || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/submit`, {
        ...buildProgressPayload(true),
        forceUpdate: true,
      });
      showToast('Harvest submitted for Admin/Manager review.');
      setActiveId(null);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Validation failed on submit.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleCancelHarvest = async () => {
    if (!activeId || !cancelReason.trim() || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/cancel`, { reason: cancelReason.trim() });
      showToast('Harvest cancelled with mandatory audit reason.');
      setCancelOpen(false);
      setActiveId(null);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to cancel harvest.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleManagerRequestCorrection = async () => {
    if (!activeId || !correctionReason.trim() || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/request-correction`, { reason: correctionReason.trim() });
      showToast('Returned to Staff as Correction Required.');
      setCorrectionOpen(false);
      setActiveId(null);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to request correction.');
    } finally {
      setOpSaving(false);
    }
  };

  const handleManagerApproveOperational = async () => {
    if (!activeId || opSaving) return;
    setOpSaving(true);
    setOpError(null);
    try {
      await api.post(`/harvests/operations/${activeId}/approve`, {
        approvalNotes: approvalNotes.trim() || undefined,
      });
      showToast('Operational harvest approved (financial settlement stays separate/pending).');
      setActiveId(null);
      await loadQueue();
    } catch (err: any) {
      setOpError(err.response?.data?.error || 'Failed to approve operational harvest.');
    } finally {
      setOpSaving(false);
    }
  };

  const previewTotals = buyerAllocs.reduce(
    (acc, alloc) => {
      for (const row of alloc.countLines) {
        const wt = Math.max(0, Number(row.acceptedWeightKg || 0));
        const rateP = Math.round(Math.max(0, Number(row.ratePerKg || 0)) * 100);
        const lineP = Math.round(wt * rateP);
        acc.weight = Math.round((acc.weight + wt) * 1000) / 1000;
        acc.paise += lineP;
      }
      return acc;
    },
    { weight: 0, paise: 0 }
  );
  const previewVehicleAllocatedKg = vehicleAllocs.reduce(
    (sum, v) =>
      Math.round(
        (sum + v.buyerAllocations.reduce((s2, vb) => s2 + Math.max(0, Number(vb.allocatedWeightKg || 0)), 0)) * 1000
      ) / 1000,
    0
  );
  const previewUnallocatedKg = Math.round((previewTotals.weight - previewVehicleAllocatedKg) * 1000) / 1000;
  const previewExpTotal =
    expenses.reduce((s, e) => s + Math.max(0, Number(e.amount || 0)), 0) +
    vehicleAllocs.reduce((s, v) => s + Math.max(0, Number(v.freightCharges || 0)), 0);

  const TABS: Array<{ key: StatusTab; label: string; count: number }> = [
    { key: 'upcoming', label: t('upcomingHarvests'), count: kpis.upcoming ?? 0 },
    { key: 'in_progress', label: t('inProgressHarvests'), count: kpis.inProgress ?? 0 },
    { key: 'pending_review', label: t('pendingReviewHarvests'), count: kpis.pendingReview ?? 0 },
    { key: 'correction_required', label: t('correctionRequiredHarvests'), count: kpis.correctionRequired ?? 0 },
    { key: 'completed', label: t('completedHarvests'), count: kpis.completed ?? 0 },
    { key: 'cancelled', label: t('cancelledHarvests'), count: kpis.cancelled ?? 0 },
    { key: 'all', label: t('filterAll'), count: kpis.total ?? 0 },
  ];

  const activeEditable =
    activeHarvest &&
    ['CREATED', 'IN_PROGRESS', 'CORRECTION_REQUIRED'].includes(activeHarvest.operationalStatus) &&
    canUpdate;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <Sprout size={24} className="text-lime-400" /> {t('harvestMgmtTitle')}
          </h1>
          <p className="text-zinc-400 text-xs sm:text-sm mt-0.5">{t('harvestMgmtSub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 flex items-center gap-1.5"
          >
            <RefreshCw size={13} /> Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              data-testid="staff-new-harvest-btn"
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
            >
              <Plus size={15} /> {t('newHarvestEntry')}
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="fixed top-4 right-4 z-[60] max-w-md shadow-xl flex items-center gap-2 p-3.5 rounded-xl bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm">
          <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs sm:text-sm">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Database KPI Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
        {[
          { label: 'Total', val: kpis.total ?? 0, tone: 'border-white/10 text-white' },
          { label: 'Upcoming', val: kpis.upcoming ?? 0, tone: 'border-sky-500/30 text-sky-300' },
          { label: 'In Progress', val: kpis.inProgress ?? 0, tone: 'border-amber-500/30 text-amber-300' },
          { label: 'Pending Review', val: kpis.pendingReview ?? 0, tone: 'border-violet-500/30 text-violet-300' },
          { label: 'Correction Req', val: kpis.correctionRequired ?? 0, tone: 'border-rose-500/30 text-rose-300' },
          { label: 'Approved', val: kpis.completed ?? 0, tone: 'border-emerald-500/30 text-emerald-300' },
          { label: 'Cancelled', val: kpis.cancelled ?? 0, tone: 'border-zinc-700 text-zinc-400' },
        ].map((card) => (
          <div key={card.label} className={`bg-zinc-900 border rounded-xl p-2.5 ${card.tone}`}>
            <p className="text-[11px] text-zinc-400">{card.label}</p>
            <p className="text-lg font-extrabold mt-0.5">{card.val}</p>
          </div>
        ))}
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 pb-1 border-b border-white/10">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            type="button"
            data-testid={`harvest-tab-${tb.key}`}
            onClick={() => setStatusTab(tb.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              statusTab === tb.key
                ? 'bg-emerald-600 text-white'
                : 'bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span>{tb.label}</span>
            <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px]">{tb.count}</span>
          </button>
        ))}
      </div>

      {/* Multi-Criteria Filters */}
      <div className="bg-zinc-900 border border-white/10 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="harvest-search-input"
            placeholder="Search HARV ref, farmer, culture, location..."
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500/60"
          />
        </div>
        <select
          value={filterFarmerId}
          onChange={(e) => setFilterFarmerId(e.target.value)}
          className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white"
        >
          <option value="">All Farmers</option>
          {allFarmers.map((f) => (
            <option key={f._id} value={f._id}>{f.name} ({f.farmerCode || f.phoneNumber})</option>
          ))}
        </select>
        <select
          value={filterCultureId}
          onChange={(e) => setFilterCultureId(e.target.value)}
          disabled={!filterFarmerId}
          className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white disabled:opacity-40"
        >
          <option value="">All Cultures</option>
          {filterCultures.map((c) => (
            <option key={c._id} value={c._id}>{c.cultureId} ({c.status})</option>
          ))}
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white"
        >
          <option value="">All Harvest Types</option>
          <option value="partial">Parcel Harvest</option>
          <option value="final">Final Harvest</option>
        </select>
        <select
          value={filterStaffId}
          onChange={(e) => setFilterStaffId(e.target.value)}
          className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white"
        >
          <option value="">All Assigned Staff</option>
          {staffOptions.map((s) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-2 lg:col-span-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
          {(q || filterFarmerId || filterCultureId || filterType || filterStaffId || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setFilterFarmerId('');
                setFilterCultureId('');
                setFilterType('');
                setFilterStaffId('');
                setFromDate('');
                setToDate('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-300"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Harvest Queue */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-zinc-400 text-sm gap-2">
          <Loader2 size={18} className="animate-spin text-emerald-400" /> Loading harvests...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-zinc-900 border border-white/10 rounded-2xl p-8 text-center text-sm text-zinc-400">
          No harvest records match the selected status or filters.
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {items.map((h) => {
              const meta = OP_STATUS_META[h.operationalStatus] || OP_STATUS_META.CREATED;
              const fName = h.farmerId && typeof h.farmerId === 'object' ? h.farmerId.name : h.farmerName;
              const cCode = h.cultureId && typeof h.cultureId === 'object' ? h.cultureId.cultureId : '';
              return (
                <div key={h._id || h.canonicalId} className="bg-zinc-900 border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-lime-400">{h.harvestReference}</p>
                      <p className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                        {fName || h.externalFarmerName || 'Farmer'}
                        {h.farmerType === 'OUTSIDE_FARMER' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                            Outside Farmer
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {cCode || h.externalFarmerCode || (h.farmerType === 'OUTSIDE_FARMER' ? h.externalFarmerVillage || 'Harvest Service' : 'No Culture / Cash Farmer')} · {h.settlementType === 'final' ? 'Final Harvest' : 'Parcel Harvest'}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.cls}`}>{meta.label}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300 bg-white/4 rounded-xl p-2.5">
                    <div><span className="text-zinc-500 block">Date</span>{fmtDateDMY(h.actualHarvestDate || h.plannedHarvestDate || h.harvestDate)}</div>
                    <div><span className="text-zinc-500 block">Staff</span>{h.assignedStaffName || 'Unassigned'}</div>
                    <div><span className="text-zinc-500 block">Location</span>{h.harvestLocation || '—'}</div>
                    <div><span className="text-zinc-500 block">Weight</span>{Number(h.acceptedWeightKg ?? h.expectedWeightKg ?? 0) > 0 ? `${h.acceptedWeightKg ?? h.expectedWeightKg} kg` : 'Pending weighment'}</div>
                  </div>
                  {h.operationalStatus === 'CORRECTION_REQUIRED' && h.correctionReason && (
                    <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
                      Correction Needed: {h.correctionReason}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void openHarvestDetail(String(h.harvestDraftId || h._id))}
                    className="w-full py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
                  >
                    Open / Manage {h.harvestReference}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-zinc-900 border border-white/10 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 bg-white/4">
                  <th className="p-3">Reference &amp; Type</th>
                  <th className="p-3">Farmer &amp; Culture</th>
                  <th className="p-3">Planned / Actual Date</th>
                  <th className="p-3">Location &amp; Buyer</th>
                  <th className="p-3">Assigned Staff</th>
                  <th className="p-3 text-right">Weight / Value</th>
                  <th className="p-3">Operational Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.map((h) => {
                  const meta = OP_STATUS_META[h.operationalStatus] || OP_STATUS_META.CREATED;
                  const fName = h.farmerId && typeof h.farmerId === 'object' ? h.farmerId.name : h.farmerName;
                  const cCode = h.cultureId && typeof h.cultureId === 'object' ? h.cultureId.cultureId : '';
                  const buyerName = h.buyerName || h.externalBuyerName || h.buyerId?.buyerName;
                  const wt = Number(h.acceptedWeightKg ?? 0);
                  const expWt = Number(h.expectedWeightKg ?? 0);
                  return (
                    <tr key={h._id || h.canonicalId} className="hover:bg-white/4">
                      <td className="p-3">
                        <p className="font-mono font-bold text-lime-400">{h.harvestReference}</p>
                        <p className="text-[11px] text-zinc-400">{h.settlementType === 'final' ? 'Final Harvest' : 'Parcel Harvest'}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-semibold text-white flex items-center gap-1.5 flex-wrap">
                          {fName || h.externalFarmerName || 'Farmer'}
                          {h.farmerType === 'OUTSIDE_FARMER' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                              Outside
                            </span>
                          )}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-400">
                          {cCode || h.externalFarmerCode || (h.farmerType === 'OUTSIDE_FARMER' ? `${h.externalFarmerMobile || ''} · ${h.externalFarmerVillage || ''}` : 'Standalone Farmer')}
                        </p>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <p className="text-zinc-200">{fmtDateDMY(h.actualHarvestDate || h.plannedHarvestDate || h.harvestDate)}</p>
                        {h.actualHarvestDate && h.plannedHarvestDate && (
                          <p className="text-[10px] text-zinc-500">Plan: {fmtDateDMY(h.plannedHarvestDate)}</p>
                        )}
                      </td>
                      <td className="p-3">
                        <p className="text-zinc-200">{h.harvestLocation || '—'}</p>
                        <p className="text-[11px] text-zinc-400">
                          {Array.isArray(h.buyerAllocations) && h.buyerAllocations.length > 1
                            ? `${h.buyerAllocations.length} Buyers (${h.buyerAllocations.map((b: any) => b.buyerName || b.externalBuyerName).filter(Boolean).slice(0, 2).join(', ')})`
                            : buyerName || (h.harvestArrangementType === 'FARMER_ARRANGED' ? 'Farmer Arranged' : 'Kakatiya Arranged')}
                        </p>
                        {Array.isArray(h.vehicleAllocations) && h.vehicleAllocations.length > 0 && (
                          <p className="text-[10px] text-sky-400">{h.vehicleAllocations.length} Vehicle(s)</p>
                        )}
                      </td>
                      <td className="p-3 text-zinc-300">{h.assignedStaffName || 'Unassigned'}</td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {wt > 0 ? (
                          <>
                            <p className="font-semibold text-white">{wt.toLocaleString('en-IN')} kg</p>
                            <p className="text-[11px] text-emerald-400">{fmtINRFromPaise(h.grossValuePaise, h.grossValue)}</p>
                          </>
                        ) : expWt > 0 ? (
                          <p className="text-zinc-400">Est. {expWt} kg</p>
                        ) : (
                          <span className="text-zinc-500">Initial</span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.cls}`}>{meta.label}</span>
                        {h.operationalStatus === 'CORRECTION_REQUIRED' && h.correctionReason && (
                          <p className="text-[10px] text-rose-400 mt-0.5 max-w-[180px] truncate" title={h.correctionReason}>{h.correctionReason}</p>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          data-testid={`open-harvest-${h.harvestReference}`}
                          onClick={() => void openHarvestDetail(String(h.harvestDraftId || h._id))}
                          className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-emerald-600/30 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1"
                        >
                          <Eye size={12} /> Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── STAGE 1 MODAL: INITIAL HARVEST ENTRY ────────────────────────────── */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-zinc-900 border border-white/15 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Sprout size={18} className="text-lime-400" /> Initial Harvest Entry (Stage 1)
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Creates a unique server reference (HARV-...). Actual count, confirmed rate, and vehicle details are entered after harvest.
                </p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-zinc-400 hover:text-white"><X size={18} /></button>
            </div>

            {initError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{initError}</div>
            )}

            <form onSubmit={handleCreateInitial} className="space-y-4 text-xs">
              {/* Farmer Type Switch (Shop Farmer vs Outside Harvest-Only Farmer) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="init-farmer-type-shop"
                  onClick={() => setInitFarmerType('SHOP_FARMER')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                    initFarmerType === 'SHOP_FARMER'
                      ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-zinc-950 border-white/10 text-zinc-400'
                  }`}
                >
                  Shop Farmer (Existing / Cash or Credit)
                </button>
                <button
                  type="button"
                  data-testid="init-farmer-type-outside"
                  onClick={() => setInitFarmerType('OUTSIDE_FARMER')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                    initFarmerType === 'OUTSIDE_FARMER'
                      ? 'bg-amber-600/20 border-amber-500/50 text-amber-300'
                      : 'bg-zinc-950 border-white/10 text-zinc-400'
                  }`}
                >
                  Outside Farmer (Harvest Only · No Credit)
                </button>
              </div>

              {initFarmerType === 'SHOP_FARMER' ? (
                <>
                  {/* Shop Farmer Picker */}
                  <div ref={dropdownRef} className="relative">
                    <label className="block text-zinc-300 font-semibold mb-1">Shop Farmer *</label>
                    {selectedFarmer ? (
                      <div className="flex items-center justify-between bg-white/5 border border-emerald-500/40 rounded-xl px-3 py-2">
                        <span className="text-white font-semibold">{selectedFarmer.name} ({selectedFarmer.farmerCode || selectedFarmer.phoneNumber})</span>
                        <button type="button" onClick={() => { setSelectedFarmer(null); setFarmerQuery(''); }} className="text-zinc-400 hover:text-rose-400"><X size={14} /></button>
                      </div>
                    ) : (
                      <>
                        <input
                          value={farmerQuery}
                          onChange={(e) => setFarmerQuery(e.target.value)}
                          data-testid="init-farmer-search"
                          placeholder="Search farmer name, phone or FRM code..."
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                        {farmersLoading && <Loader2 size={14} className="animate-spin text-zinc-400 mt-1" />}
                        {showDropdown && farmersSearch.length > 0 && (
                          <div className="absolute z-30 w-full mt-1 bg-zinc-800 border border-white/10 rounded-xl shadow-xl max-h-48 overflow-y-auto">
                            {farmersSearch.map((f) => (
                              <button
                                key={f._id}
                                type="button"
                                onClick={() => {
                                  setSelectedFarmer(f);
                                  setInitLocation(f.village || '');
                                  setShowDropdown(false);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-white/10 flex justify-between text-xs text-white"
                              >
                                <span>{f.name}</span>
                                <span className="text-zinc-400">{f.farmerCode || f.phoneNumber}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">
                      Active Culture {initCultures.length > 0 ? '*' : '(Optional for non-credit farmer)'}
                    </label>
                    <select
                      value={initCultureId}
                      onChange={(e) => setInitCultureId(e.target.value)}
                      disabled={!selectedFarmer || initCultures.length === 0}
                      data-testid="init-culture-select"
                      className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-white disabled:opacity-60"
                      required={initCultures.length > 0}
                    >
                      <option value="">
                        {!selectedFarmer
                          ? '-- Select Shop Farmer First --'
                          : initCultures.length === 0
                            ? 'No active culture — Standalone Harvest (Cash / No-Credit)'
                            : '-- Select Active Culture --'}
                      </option>
                      {initCultures.map((c) => (
                        <option key={c._id} value={c._id}>{c.cultureId} ({c.cropType || 'Vannamei'})</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-300 uppercase">
                      Outside Farmer Identity (No Credit Account or Culture Required)
                    </span>
                    {outsideCustomers.length > 0 && (
                      <select
                        value={initExternalFarmerId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setInitExternalFarmerId(id);
                          const hit = outsideCustomers.find((c) => String(c._id) === id);
                          if (hit) {
                            setInitExtFarmerName(hit.name || '');
                            setInitExtFarmerMobile(hit.mobileNumber || '');
                            setInitExtFarmerVillage(hit.village || '');
                            if (!initLocation.trim() && hit.village) setInitLocation(hit.village);
                          }
                        }}
                        data-testid="init-outside-existing-select"
                        className="bg-zinc-950 border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
                      >
                        <option value="">+ New Outside Farmer (or select existing)</option>
                        {outsideCustomers.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.customerCode} — {c.name} ({c.mobileNumber} · {c.village})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      data-testid="init-outside-name"
                      value={initExtFarmerName}
                      onChange={(e) => { setInitExtFarmerName(e.target.value); if (initExternalFarmerId) setInitExternalFarmerId(''); }}
                      placeholder="Outside Farmer Name *"
                      className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-white"
                      required={initFarmerType === 'OUTSIDE_FARMER'}
                    />
                    <input
                      data-testid="init-outside-mobile"
                      value={initExtFarmerMobile}
                      onChange={(e) => { setInitExtFarmerMobile(e.target.value); if (initExternalFarmerId) setInitExternalFarmerId(''); }}
                      placeholder="10-digit Mobile *"
                      className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-white"
                      required={initFarmerType === 'OUTSIDE_FARMER'}
                    />
                    <input
                      data-testid="init-outside-village"
                      value={initExtFarmerVillage}
                      onChange={(e) => {
                        setInitExtFarmerVillage(e.target.value);
                        if (!initLocation) setInitLocation(e.target.value);
                      }}
                      placeholder="Village / Location *"
                      className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-white"
                      required={initFarmerType === 'OUTSIDE_FARMER'}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {initFarmerType === 'OUTSIDE_FARMER' ? null : null}
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Harvest Type *</label>
                  <select
                    value={initType}
                    onChange={(e) => setInitType(e.target.value as 'partial' | 'final')}
                    data-testid="init-type-select"
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-white"
                  >
                    <option value="partial">Parcel Harvest</option>
                    <option value="final">Final Harvest</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Planned Harvest Date *</label>
                  <input
                    type="date"
                    required
                    value={initPlannedDate}
                    onChange={(e) => setInitPlannedDate(e.target.value)}
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Harvest Location *</label>
                  <input
                    required
                    value={initLocation}
                    onChange={(e) => setInitLocation(e.target.value)}
                    data-testid="init-location-input"
                    placeholder="e.g. Bhimavaram North Tank"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Arranged By *</label>
                  <select
                    value={initArrangement}
                    onChange={(e) => {
                      const val = e.target.value as 'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED';
                      setInitArrangement(val);
                      setInitBuyerMode(val === 'KAKATIYA_ARRANGED' ? 'registered' : 'external');
                    }}
                    data-testid="init-arrangement-select"
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-white"
                  >
                    <option value="KAKATIYA_ARRANGED">Kakatiya Arranged</option>
                    <option value="FARMER_ARRANGED">Farmer Arranged</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Assigned Staff (Optional)</label>
                  <select
                    value={initAssignedStaffId}
                    onChange={(e) => setInitAssignedStaffId(e.target.value)}
                    className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2.5 text-white"
                  >
                    <option value="">-- Self ({user?.name}) --</option>
                    {staffOptions.map((s) => (
                      <option key={s._id} value={s._id}>{s.name} ({s.role})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Optional Initial Buyer Details */}
              <div className="p-3 rounded-xl bg-white/4 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-300">Buyer Details (Optional at Initial Entry)</span>
                  {initArrangement === 'FARMER_ARRANGED' && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setInitBuyerMode('external')} className={`px-2 py-1 rounded text-[11px] ${initBuyerMode === 'external' ? 'bg-amber-600 text-white' : 'bg-white/5 text-zinc-400'}`}>External Buyer</button>
                      <button type="button" onClick={() => setInitBuyerMode('registered')} className={`px-2 py-1 rounded text-[11px] ${initBuyerMode === 'registered' ? 'bg-emerald-600 text-white' : 'bg-white/5 text-zinc-400'}`}>Registered Buyer</button>
                    </div>
                  )}
                </div>
                {initBuyerMode === 'registered' ? (
                  <SearchableBuyerSelect
                    buyers={buyers}
                    value={initBuyerId}
                    onChange={(id) => setInitBuyerId(id)}
                    loading={buyersLoading}
                    error={buyersError}
                    onRetry={loadBuyers}
                    allowClear
                    placeholder="-- Optional Registered Buyer (Search) --"
                    testId="init-buyer-select"
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input value={initExtName} onChange={(e) => setInitExtName(e.target.value)} placeholder="External Buyer Name (Optional)" className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    <input value={initExtMobile} onChange={(e) => setInitExtMobile(e.target.value)} placeholder="10-digit Mobile (Optional)" className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    <input value={initExtCompany} onChange={(e) => setInitExtCompany(e.target.value)} placeholder="Company (Optional)" className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    <input value={initExtLocation} onChange={(e) => setInitExtLocation(e.target.value)} placeholder="Location (Optional)" className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Expected Weight (kg)</label>
                  <input type="number" min="0" step="any" value={initExpectedWt} onChange={(e) => setInitExpectedWt(e.target.value)} placeholder="Optional" className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Expected Count (/kg)</label>
                  <input type="number" min="0" step="any" value={initExpectedCount} onChange={(e) => setInitExpectedCount(e.target.value)} placeholder="Optional" className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Field Contact Name</label>
                  <input value={initContactPerson} onChange={(e) => setInitContactPerson(e.target.value)} placeholder="Optional" className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Field Contact Phone</label>
                  <input value={initContactPhone} onChange={(e) => setInitContactPhone(e.target.value)} placeholder="10-digit (Optional)" className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Initial Planning Notes</label>
                <textarea rows={2} value={initNotes} onChange={(e) => setInitNotes(e.target.value)} placeholder="Optional notes..." className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white" />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl bg-white/5 text-zinc-300">Cancel</button>
                <button type="submit" disabled={initSaving} data-testid="submit-init-harvest-btn" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                  {initSaving ? 'Creating...' : 'Create Initial Harvest Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── STAGE 2 MODAL: REOPEN HARVEST / PROGRESS / COMPLETION / APPROVAL ─── */}
      {activeId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-white/15 rounded-2xl w-full max-w-4xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 space-y-5">
            {detailLoading || !activeHarvest ? (
              <div className="py-16 flex items-center justify-center gap-2 text-zinc-300 text-sm">
                <Loader2 size={18} className="animate-spin text-emerald-400" /> Loading harvest workspace...
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-base font-extrabold text-lime-400">{activeHarvest.harvestReference}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${(OP_STATUS_META[activeHarvest.operationalStatus] || OP_STATUS_META.CREATED).cls}`}>
                        {(OP_STATUS_META[activeHarvest.operationalStatus] || OP_STATUS_META.CREATED).label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-white/5 text-zinc-300 border border-white/10">
                        {activeHarvest.settlementType === 'final' ? 'Final Harvest' : 'Parcel Harvest'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 mt-1">
                      Farmer: <strong>{activeHarvest.farmerName || activeHarvest.farmer?.name}</strong> · Culture:{' '}
                      <strong className="font-mono">{activeHarvest.cultureId?.cultureId || '—'}</strong> · Planned:{' '}
                      {fmtDateDMY(activeHarvest.plannedHarvestDate)}
                      {activeHarvest.startedAt ? ` · Started: ${fmtDateTimeIST(activeHarvest.startedAt)}` : ''}
                    </p>
                  </div>
                  <button type="button" onClick={() => setActiveId(null)} className="text-zinc-400 hover:text-white"><X size={18} /></button>
                </div>

                {toast && (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2">
                    <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
                    <span>{toast}</span>
                  </div>
                )}
                {opError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{opError}</div>
                )}

                {activeHarvest.operationalStatus === 'CORRECTION_REQUIRED' && activeHarvest.correctionReason && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5"><AlertTriangle size={14} /> Manager Requested Corrections:</p>
                    <p>{activeHarvest.correctionReason}</p>
                    <p className="text-[11px] text-rose-300/80">Requested by {activeHarvest.correctionRequestedByName || 'Manager'} on {fmtDateTimeIST(activeHarvest.correctionRequestedAt)}. Update details below and click Resubmit for Review.</p>
                  </div>
                )}

                {/* Quick Lifecycle Controls: Start Harvest & Staff Assignment */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {(activeHarvest.operationalStatus === 'CREATED' || activeHarvest.operationalStatus === 'CORRECTION_REQUIRED') && canUpdate && (
                    <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 space-y-2">
                      <p className="font-bold text-sky-300 flex items-center gap-1.5"><Clock size={14} /> Field Start Controls</p>
                      <div className="flex items-center gap-2">
                        <input type="datetime-local" value={startTimeInput} onChange={(e) => setStartTimeInput(e.target.value)} className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white" />
                        <button type="button" disabled={opSaving} data-testid="start-harvest-btn" onClick={() => void handleStartHarvest()} className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1">
                          <Play size={12} /> Start Harvest
                        </button>
                      </div>
                    </div>
                  )}

                  {canAssign && activeHarvest.operationalStatus !== 'APPROVED' && activeHarvest.operationalStatus !== 'CANCELLED' && (
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                      <p className="font-bold text-zinc-200 flex items-center gap-1.5"><UserCheck size={14} /> Assigned Staff: {activeHarvest.assignedStaffName || 'Unassigned'}</p>
                      <div className="flex flex-wrap gap-2">
                        <select value={reassignId} onChange={(e) => setReassignId(e.target.value)} className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2 py-1.5 text-white">
                          <option value="">-- Select Staff --</option>
                          {staffOptions.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.role})</option>)}
                        </select>
                        <input value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} placeholder="Reassign reason..." className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2 py-1.5 text-white" />
                        <button type="button" disabled={opSaving || !reassignId} onClick={() => void handleReassignStaff()} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold">Reassign</button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Operational Details, Multi-Buyer Count-Wise Pricing & Multi-Vehicle Allocations */}
                <fieldset disabled={!activeEditable} className="space-y-4 text-xs disabled:opacity-75">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-zinc-400 mb-1">Actual Harvest Date</label>
                      <input type="date" value={opActualDate} onChange={(e) => setOpActualDate(e.target.value)} className="w-full bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">Completion Date &amp; Time</label>
                      <input type="datetime-local" value={opCompletedAt} onChange={(e) => setOpCompletedAt(e.target.value)} className="w-full bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">Harvest Location</label>
                      <input value={opLocation} onChange={(e) => setOpLocation(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white" />
                    </div>
                  </div>

                  {/* Multi-Buyer Allocations & Per-Buyer Count-Wise Pricing (Zero Confidential Commission Exposure) */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <User size={14} className="text-emerald-400" /> Buyer Allocations &amp; Count-Wise Pricing ({buyerAllocs.length} {buyerAllocs.length === 1 ? 'Buyer' : 'Buyers'})
                      </span>
                      {activeEditable && (
                        <button
                          type="button"
                          data-testid="add-buyer-allocation-btn"
                          onClick={() => setBuyerAllocs((prev) => [...prev, emptyBuyerAlloc(prev.length)])}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center gap-1"
                        >
                          <Plus size={12} /> Add Buyer
                        </button>
                      )}
                    </div>

                    {buyerAllocs.map((alloc, aIdx) => {
                      const buyerSubtotal = alloc.countLines.reduce(
                        (acc, r) => {
                          const wt = Math.max(0, Number(r.acceptedWeightKg || 0));
                          const lineP = Math.round(wt * Math.round(Math.max(0, Number(r.ratePerKg || 0)) * 100));
                          acc.wt = Math.round((acc.wt + wt) * 1000) / 1000;
                          acc.paise += lineP;
                          return acc;
                        },
                        { wt: 0, paise: 0 }
                      );

                      const updateAlloc = (patch: Partial<BuyerAllocationDraft>) =>
                        setBuyerAllocs((prev) => prev.map((x, i) => (i === aIdx ? { ...x, ...patch } : x)));

                      const updateCountRow = (cIdx: number, updater: (cur: CountRowDraft) => CountRowDraft) =>
                        setBuyerAllocs((prev) =>
                          prev.map((x, i) =>
                            i === aIdx ? { ...x, countLines: x.countLines.map((cl, j) => (j === cIdx ? updater(cl) : cl)) } : x
                          )
                        );

                      return (
                        <div key={alloc.allocationId} data-testid={`buyer-alloc-card-${aIdx}`} className="p-3.5 rounded-xl bg-white/4 border border-white/15 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                {alloc.allocationId}
                              </span>
                              <span className="font-bold text-white">Buyer #{aIdx + 1}</span>
                            </div>
                            <div className="flex items-center gap-3 text-[11px]">
                              <span className="text-zinc-300 font-semibold">{buyerSubtotal.wt.toLocaleString('en-IN')} kg · <strong className="text-lime-400">{fmtINRFromPaise(buyerSubtotal.paise)}</strong></span>
                              {activeEditable && buyerAllocs.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setBuyerAllocs((prev) => prev.filter((_, i) => i !== aIdx))}
                                  className="text-rose-400 hover:text-rose-300 font-semibold inline-flex items-center gap-1"
                                >
                                  <Trash2 size={12} /> Remove Buyer
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">Arranged By</label>
                              <select
                                data-testid={`buyer-alloc-arrangement-${aIdx}`}
                                value={alloc.harvestArrangementType}
                                onChange={(e) => {
                                  const val = e.target.value as 'KAKATIYA_ARRANGED' | 'FARMER_ARRANGED';
                                  updateAlloc({
                                    harvestArrangementType: val,
                                    buyerMode: val === 'KAKATIYA_ARRANGED' ? 'registered' : alloc.buyerMode,
                                    paymentArrangement: val === 'KAKATIYA_ARRANGED' ? 'FULL_VIA_KAKATIYA' : 'DIRECT_TO_FARMER',
                                  });
                                }}
                                className="w-full bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-white"
                              >
                                <option value="KAKATIYA_ARRANGED">Kakatiya Arranged</option>
                                <option value="FARMER_ARRANGED">Farmer Arranged</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">Payment Arrangement</label>
                              <select
                                data-testid={`buyer-alloc-payment-${aIdx}`}
                                value={alloc.paymentArrangement}
                                onChange={(e) => updateAlloc({ paymentArrangement: e.target.value as any })}
                                className="w-full bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-white"
                              >
                                <option value="FULL_VIA_KAKATIYA">Full Via Kakatiya</option>
                                <option value="CREDIT_RECOVERY_ONLY">Credit Recovery Only</option>
                                <option value="DIRECT_TO_FARMER">Direct To Farmer</option>
                              </select>
                            </div>
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="text-[11px] text-zinc-400">Buyer Source</label>
                                {alloc.harvestArrangementType === 'FARMER_ARRANGED' && (
                                  <div className="flex gap-1">
                                    <button type="button" data-testid={`buyer-alloc-mode-external-${aIdx}`} onClick={() => updateAlloc({ buyerMode: 'external' })} className={`px-2 py-0.5 rounded text-[10px] ${alloc.buyerMode === 'external' ? 'bg-amber-600 text-white' : 'bg-white/5 text-zinc-400'}`}>External</button>
                                    <button type="button" data-testid={`buyer-alloc-mode-registered-${aIdx}`} onClick={() => updateAlloc({ buyerMode: 'registered' })} className={`px-2 py-0.5 rounded text-[10px] ${alloc.buyerMode === 'registered' ? 'bg-emerald-600 text-white' : 'bg-white/5 text-zinc-400'}`}>Registered</button>
                                  </div>
                                )}
                              </div>
                              {alloc.buyerMode === 'registered' ? (() => {
                                const savedAlloc = Array.isArray(activeHarvest?.buyerAllocations)
                                  ? activeHarvest.buyerAllocations.find(
                                      (x: any) => String(x?.allocationId || '') === String(alloc.allocationId || '')
                                    ) || activeHarvest.buyerAllocations[aIdx]
                                  : null;
                                const savedBuyerObj =
                                  savedAlloc?.buyerId && typeof savedAlloc.buyerId === 'object'
                                    ? savedAlloc.buyerId
                                    : null;
                                const historicalBuyer = alloc.buyerId
                                  ? {
                                      _id: String(alloc.buyerId),
                                      buyerCode: savedBuyerObj?.buyerCode || savedAlloc?.buyerCodeSnapshot,
                                      buyerName:
                                        savedBuyerObj?.buyerName ||
                                        savedAlloc?.buyerName ||
                                        'Saved Registered Buyer',
                                      companyName:
                                        savedBuyerObj?.companyName || savedAlloc?.buyerCompanyNameSnapshot,
                                      mobileNumber: savedBuyerObj?.mobileNumber || savedAlloc?.buyerPhone,
                                      location: savedBuyerObj?.location || savedAlloc?.buyerLocationSnapshot,
                                      isActive: savedBuyerObj?.isActive ?? false,
                                    }
                                  : null;
                                return (
                                  <SearchableBuyerSelect
                                    buyers={buyers}
                                    value={alloc.buyerId}
                                    onChange={(id) => updateAlloc({ buyerId: id })}
                                    historicalBuyer={historicalBuyer}
                                    loading={buyersLoading}
                                    error={buyersError}
                                    onRetry={loadBuyers}
                                    allowClear
                                    placeholder="-- Search Registered Buyer --"
                                    testId={`buyer-alloc-select-${aIdx}`}
                                  />
                                );
                              })() : (
                                <input
                                  data-testid={`buyer-alloc-ext-name-${aIdx}`}
                                  value={alloc.externalBuyerName}
                                  onChange={(e) => updateAlloc({ externalBuyerName: e.target.value })}
                                  placeholder="External Buyer Name *"
                                  className="w-full bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-2 text-white"
                                />
                              )}
                            </div>
                          </div>

                          {alloc.buyerMode === 'external' && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input data-testid={`buyer-alloc-ext-mobile-${aIdx}`} value={alloc.externalBuyerMobile} onChange={(e) => updateAlloc({ externalBuyerMobile: e.target.value })} placeholder="External Buyer Mobile (10-digit)" className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white" />
                              <input data-testid={`buyer-alloc-ext-company-${aIdx}`} value={alloc.externalBuyerCompany} onChange={(e) => updateAlloc({ externalBuyerCompany: e.target.value })} placeholder="Company / Plant Name" className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white" />
                              <input data-testid={`buyer-alloc-ext-location-${aIdx}`} value={alloc.externalBuyerLocation} onChange={(e) => updateAlloc({ externalBuyerLocation: e.target.value })} placeholder="Location" className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white" />
                            </div>
                          )}

                          {/* Per-Buyer Count-Wise Rows */}
                          <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-zinc-300">Count-Wise Pricing Rows ({alloc.countLines.length})</span>
                              {activeEditable && (
                                <button
                                  type="button"
                                  data-testid={aIdx === 0 ? 'add-count-row-btn' : `buyer-alloc-${aIdx}-add-count-btn`}
                                  onClick={() => updateAlloc({ countLines: [...alloc.countLines, emptyCountRow(alloc.allocationId, alloc.countLines.length)] })}
                                  className="px-2 py-1 rounded bg-emerald-600/20 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Plus size={11} /> Add Count Row
                                </button>
                              )}
                            </div>

                            {alloc.countLines.map((row, cIdx) => {
                              const rowVal = Math.round(Math.max(0, Number(row.acceptedWeightKg || 0)) * Math.round(Math.max(0, Number(row.ratePerKg || 0)) * 100));
                              return (
                                <div key={row.lineId} className="p-2 rounded-lg bg-zinc-950/70 border border-white/10 space-y-2">
                                  <div className="grid grid-cols-12 gap-2 items-center">
                                    <div className="col-span-3">
                                      <input
                                        type="number"
                                        step="any"
                                        min="0.1"
                                        placeholder="Count / kg"
                                        data-testid={aIdx === 0 ? `count-row-count-${cIdx}` : `buyer-${aIdx}-count-${cIdx}`}
                                        value={row.countPerKg}
                                        onChange={(e) => updateCountRow(cIdx, (x) => ({ ...x, countPerKg: e.target.value }))}
                                        className="w-full bg-zinc-900 border border-white/10 rounded px-2 py-1.5 text-white"
                                      />
                                    </div>
                                    <div className="col-span-3">
                                      <input
                                        type="number"
                                        step="any"
                                        min="0.01"
                                        placeholder="Accepted (kg)"
                                        data-testid={aIdx === 0 ? `count-row-weight-${cIdx}` : `buyer-${aIdx}-weight-${cIdx}`}
                                        value={row.acceptedWeightKg}
                                        onChange={(e) => updateCountRow(cIdx, (x) => ({ ...x, acceptedWeightKg: e.target.value }))}
                                        className="w-full bg-zinc-900 border border-white/10 rounded px-2 py-1.5 text-white"
                                      />
                                    </div>
                                    <div className="col-span-3">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="Rate / kg (₹)"
                                        data-testid={aIdx === 0 ? `count-row-rate-${cIdx}` : `buyer-${aIdx}-rate-${cIdx}`}
                                        value={row.ratePerKg}
                                        onChange={(e) => updateCountRow(cIdx, (x) => ({ ...x, ratePerKg: e.target.value }))}
                                        className="w-full bg-zinc-900 border border-white/10 rounded px-2 py-1.5 text-white"
                                      />
                                    </div>
                                    <div className="col-span-2 text-right font-mono text-emerald-300 font-semibold">
                                      {fmtINRFromPaise(rowVal)}
                                    </div>
                                    <div className="col-span-1 flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        title="Gross / Tare / Net / Rejected breakdown"
                                        onClick={() => updateCountRow(cIdx, (x) => ({ ...x, showWeightDetails: !x.showWeightDetails }))}
                                        className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 hover:text-white"
                                      >
                                        G/T
                                      </button>
                                      {activeEditable && alloc.countLines.length > 1 && (
                                        <button type="button" onClick={() => updateAlloc({ countLines: alloc.countLines.filter((_, j) => j !== cIdx) })} className="text-zinc-500 hover:text-rose-400">
                                          <Trash2 size={13} />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {row.showWeightDetails && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-white/5 text-[11px]">
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="Gross (kg)"
                                        value={row.grossWeightKg ?? ''}
                                        onChange={(e) => {
                                          const g = e.target.value;
                                          updateCountRow(cIdx, (x) => {
                                            const gNum = Number(g || 0);
                                            const tNum = Number(x.tareWeightKg || 0);
                                            const rNum = Number(x.rejectedWeightKg || 0);
                                            const net = g ? Math.max(0, Math.round((gNum - tNum) * 1000) / 1000) : 0;
                                            const acc = g ? Math.max(0, Math.round((net - rNum) * 1000) / 1000) : Number(x.acceptedWeightKg || 0);
                                            return {
                                              ...x,
                                              grossWeightKg: g,
                                              ...(g ? { netWeightKg: String(net), acceptedWeightKg: String(acc) } : {}),
                                            };
                                          });
                                        }}
                                        className="bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                      />
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="Tare / Crate (kg)"
                                        value={row.tareWeightKg ?? ''}
                                        onChange={(e) => {
                                          const tVal = e.target.value;
                                          updateCountRow(cIdx, (x) => {
                                            const gNum = Number(x.grossWeightKg || 0);
                                            const tNum = Number(tVal || 0);
                                            const rNum = Number(x.rejectedWeightKg || 0);
                                            if (x.grossWeightKg) {
                                              const net = Math.max(0, Math.round((gNum - tNum) * 1000) / 1000);
                                              const acc = Math.max(0, Math.round((net - rNum) * 1000) / 1000);
                                              return { ...x, tareWeightKg: tVal, netWeightKg: String(net), acceptedWeightKg: String(acc) };
                                            }
                                            return { ...x, tareWeightKg: tVal };
                                          });
                                        }}
                                        className="bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                      />
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="Net (kg)"
                                        value={row.netWeightKg ?? ''}
                                        onChange={(e) => updateCountRow(cIdx, (x) => ({ ...x, netWeightKg: e.target.value }))}
                                        className="bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                      />
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="Rejected (kg)"
                                        value={row.rejectedWeightKg ?? ''}
                                        onChange={(e) => {
                                          const rVal = e.target.value;
                                          updateCountRow(cIdx, (x) => {
                                            const netNum = Number(x.netWeightKg || 0);
                                            const rNum = Number(rVal || 0);
                                            if (netNum > 0) {
                                              const acc = Math.max(0, Math.round((netNum - rNum) * 1000) / 1000);
                                              return { ...x, rejectedWeightKg: rVal, acceptedWeightKg: String(acc) };
                                            }
                                            return { ...x, rejectedWeightKg: rVal };
                                          });
                                        }}
                                        className="bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    <div data-testid="weight-reconciliation-banner" className={`flex flex-wrap justify-between items-center p-3 rounded-xl border text-xs ${
                      previewTotals.weight > 0 && Math.abs(previewUnallocatedKg) <= 0.01
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                        : previewUnallocatedKg < -0.01
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                          : 'bg-white/5 border-white/10 text-zinc-200'
                    }`}>
                      <span>
                        Preview Totals · Accepted: <strong>{previewTotals.weight.toLocaleString('en-IN')} kg</strong> · Vehicle Allocated:{' '}
                        <strong>{previewVehicleAllocatedKg.toLocaleString('en-IN')} kg</strong>
                        {previewVehicleAllocatedKg > 0 && (
                          previewUnallocatedKg < -0.01
                            ? ` (Over-allocated by ${Math.abs(previewUnallocatedKg)} kg!)`
                            : previewUnallocatedKg > 0.01
                              ? ` (Unallocated: ${previewUnallocatedKg} kg)`
                              : ' (Weight Reconciled ✓)'
                        )}
                      </span>
                      <span className="font-bold text-lime-400">Farmer Harvest Value: {fmtINRFromPaise(previewTotals.paise)}</span>
                    </div>
                  </div>

                  {/* Multi-Vehicle & Batch Dispatch Allocations */}
                  <div className="p-3.5 rounded-xl bg-white/4 border border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Truck size={14} className="text-sky-400" /> Vehicle &amp; Dispatch Allocations ({vehicleAllocs.length})
                      </span>
                      {activeEditable && (
                        <button
                          type="button"
                          data-testid="add-vehicle-allocation-btn"
                          onClick={() => setVehicleAllocs((prev) => [...prev, emptyVehicleAlloc(prev.length, opLocation)])}
                          className="px-2.5 py-1 rounded-lg bg-sky-600/25 border border-sky-500/40 text-sky-300 font-semibold inline-flex items-center gap-1"
                        >
                          <Plus size={12} /> Add Vehicle
                        </button>
                      )}
                    </div>

                    {vehicleAllocs.map((veh, vIdx) => {
                      const updateVeh = (patch: Partial<VehicleAllocationDraft>) =>
                        setVehicleAllocs((prev) => prev.map((x, i) => (i === vIdx ? { ...x, ...patch } : x)));
                      return (
                        <div key={veh.vehicleAllocationId} data-testid={`vehicle-alloc-card-${vIdx}`} className="p-3 rounded-xl bg-zinc-950/60 border border-white/10 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px] font-bold text-sky-300">{veh.vehicleAllocationId} · {veh.vehicleOwnership}</span>
                            {activeEditable && vehicleAllocs.length > 1 && (
                              <button type="button" onClick={() => setVehicleAllocs((prev) => prev.filter((_, i) => i !== vIdx))} className="text-rose-400 hover:text-rose-300 text-[11px] inline-flex items-center gap-1">
                                <Trash2 size={12} /> Remove
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                              value={veh.vehicleNumber}
                              onChange={(e) => updateVeh({ vehicleNumber: e.target.value })}
                              data-testid={vIdx === 0 ? 'vehicle-number-input' : `vehicle-alloc-number-${vIdx}`}
                              placeholder="Vehicle Reg # (e.g. AP37TW4455)"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white uppercase"
                            />
                            <input
                              value={veh.driverName}
                              onChange={(e) => updateVeh({ driverName: e.target.value })}
                              data-testid={vIdx === 0 ? 'driver-name-input' : `vehicle-alloc-driver-${vIdx}`}
                              placeholder="Driver Name"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                            />
                            <input
                              value={veh.driverPhone}
                              onChange={(e) => updateVeh({ driverPhone: e.target.value })}
                              placeholder="Driver Mobile"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                            />
                            <input
                              value={veh.deliveryDestination}
                              onChange={(e) => updateVeh({ deliveryDestination: e.target.value })}
                              data-testid={vIdx === 0 ? 'delivery-destination-input' : `vehicle-alloc-dest-${vIdx}`}
                              placeholder="Delivery Destination"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <select
                              data-testid={`vehicle-alloc-ownership-${vIdx}`}
                              value={veh.vehicleOwnership}
                              onChange={(e) => updateVeh({ vehicleOwnership: e.target.value as 'OWN' | 'HIRED' })}
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="HIRED">Hired Vehicle</option>
                              <option value="OWN">Own Vehicle</option>
                            </select>
                            <input
                              value={veh.transporterName}
                              onChange={(e) => updateVeh({ transporterName: e.target.value })}
                              placeholder="Transporter Name"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1.5 text-white"
                            />
                            <input
                              type="number"
                              min="0"
                              data-testid={`vehicle-alloc-freight-${vIdx}`}
                              value={veh.freightCharges}
                              onChange={(e) => updateVeh({ freightCharges: e.target.value })}
                              placeholder="Freight Charges (₹)"
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1.5 text-white"
                            />
                            <select
                              data-testid={`vehicle-alloc-party-${vIdx}`}
                              value={veh.expenseResponsibleParty}
                              onChange={(e) => updateVeh({ expenseResponsibleParty: e.target.value as any })}
                              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="KAKATIYA">Freight: Kakatiya</option>
                              <option value="BUYER">Freight: Buyer</option>
                              <option value="FARMER">Freight: Farmer</option>
                              <option value="SHARED">Freight: Shared</option>
                            </select>
                          </div>

                          {/* Vehicle Batch Allocations (Buyer + Count Line + Allocated Kg) */}
                          <div className="pt-1 border-t border-white/5 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-zinc-400 font-semibold">Carried Buyer Lots &amp; Weights (prevents double-counting)</span>
                              {activeEditable && (
                                <button
                                  type="button"
                                  data-testid={`vehicle-alloc-add-batch-${vIdx}`}
                                  onClick={() =>
                                    updateVeh({
                                      buyerAllocations: [
                                        ...veh.buyerAllocations,
                                        {
                                          allocationId: buyerAllocs[0]?.allocationId || 'BAL-01',
                                          countLineIds: buyerAllocs[0]?.countLines[0]?.lineId ? [buyerAllocs[0].countLines[0].lineId] : [],
                                          allocatedWeightKg: '',
                                        },
                                      ],
                                    })
                                  }
                                  className="text-[11px] text-sky-300 font-semibold"
                                >
                                  + Link Buyer Lot
                                </button>
                              )}
                            </div>
                            {veh.buyerAllocations.map((vb, bIdx) => {
                              const targetBuyer = buyerAllocs.find((b) => b.allocationId === vb.allocationId);
                              return (
                                <div key={bIdx} className="grid grid-cols-12 gap-1.5 items-center">
                                  <select
                                    data-testid={`veh-${vIdx}-batch-buyer-${bIdx}`}
                                    value={vb.allocationId}
                                    onChange={(e) => {
                                      const nextId = e.target.value;
                                      const bObj = buyerAllocs.find((b) => b.allocationId === nextId);
                                      updateVeh({
                                        buyerAllocations: veh.buyerAllocations.map((item, k) =>
                                          k === bIdx ? { ...item, allocationId: nextId, countLineIds: bObj?.countLines[0]?.lineId ? [bObj.countLines[0].lineId] : [] } : item
                                        ),
                                      });
                                    }}
                                    className="col-span-4 bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                  >
                                    {buyerAllocs.map((b) => {
                                      const regName = b.buyerId ? buyers.find((x) => x._id === b.buyerId)?.buyerName : b.externalBuyerName;
                                      return <option key={b.allocationId} value={b.allocationId}>{b.allocationId} {regName ? `(${regName})` : ''}</option>;
                                    })}
                                  </select>
                                  <select
                                    data-testid={`veh-${vIdx}-batch-line-${bIdx}`}
                                    value={vb.countLineIds[0] || ''}
                                    onChange={(e) =>
                                      updateVeh({
                                        buyerAllocations: veh.buyerAllocations.map((item, k) =>
                                          k === bIdx ? { ...item, countLineIds: e.target.value ? [e.target.value] : [] } : item
                                        ),
                                      })
                                    }
                                    className="col-span-4 bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                  >
                                    <option value="">All Buyer Lots</option>
                                    {(targetBuyer?.countLines || []).map((cl) => (
                                      <option key={cl.lineId} value={cl.lineId}>
                                        {cl.countPerKg || '?'}/kg ({cl.acceptedWeightKg || 0} kg)
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    data-testid={`veh-${vIdx}-batch-weight-${bIdx}`}
                                    value={vb.allocatedWeightKg}
                                    onChange={(e) =>
                                      updateVeh({
                                        buyerAllocations: veh.buyerAllocations.map((item, k) =>
                                          k === bIdx ? { ...item, allocatedWeightKg: e.target.value } : item
                                        ),
                                      })
                                    }
                                    placeholder="Alloc kg"
                                    className="col-span-3 bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white"
                                  />
                                  {activeEditable && (
                                    <button
                                      type="button"
                                      onClick={() => updateVeh({ buyerAllocations: veh.buyerAllocations.filter((_, k) => k !== bIdx) })}
                                      className="col-span-1 text-zinc-500 hover:text-rose-400"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Supporting Documents & Scoped Shared Operational Expenses */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-white/4 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white flex items-center gap-1.5"><FileText size={14} /> Weight Slips &amp; Docs ({docs.length})</span>
                        {activeEditable && (
                          <button type="button" onClick={() => setDocs((d) => [...d, { docType: 'weight_slip', title: '', referenceNumber: '', fileUrl: '' }])} className="text-[11px] text-emerald-300 font-semibold">+ Add Doc</button>
                        )}
                      </div>
                      {docs.map((d, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                          <select value={d.docType} onChange={(e) => setDocs((ls) => ls.map((x, i) => i === idx ? { ...x, docType: e.target.value } : x))} className="col-span-4 bg-zinc-950 border border-white/10 rounded px-1.5 py-1 text-white">
                            <option value="weight_slip">Weight Slip</option>
                            <option value="grade_sheet">Grade Sheet</option>
                            <option value="vehicle_challan">Challan</option>
                            <option value="other">Other</option>
                          </select>
                          <input value={d.title} onChange={(e) => setDocs((ls) => ls.map((x, i) => i === idx ? { ...x, title: e.target.value } : x))} placeholder="Title *" className="col-span-4 bg-zinc-950 border border-white/10 rounded px-2 py-1 text-white" />
                          <input value={d.referenceNumber} onChange={(e) => setDocs((ls) => ls.map((x, i) => i === idx ? { ...x, referenceNumber: e.target.value } : x))} placeholder="Slip #" className="col-span-3 bg-zinc-950 border border-white/10 rounded px-2 py-1 text-white" />
                          {activeEditable && <button type="button" onClick={() => setDocs((ls) => ls.filter((_, i) => i !== idx))} className="col-span-1 text-zinc-500 hover:text-rose-400"><Trash2 size={12} /></button>}
                        </div>
                      ))}
                    </div>

                    <div className="p-3 rounded-xl bg-white/4 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white flex items-center gap-1.5"><ClipboardList size={14} /> Operational &amp; Freight Expenses (₹{previewExpTotal.toLocaleString('en-IN')})</span>
                        {activeEditable && (
                          <button
                            type="button"
                            data-testid="add-expense-btn"
                            onClick={() =>
                              setExpenses((ex) => [
                                ...ex,
                                {
                                  scope: 'HARVEST',
                                  category: 'ice',
                                  description: '',
                                  amount: '',
                                  responsibleParty: 'KAKATIYA',
                                  sharedAllocations: [
                                    { party: 'KAKATIYA', percent: '50' },
                                    { party: 'BUYER', percent: '50' },
                                  ],
                                },
                              ])
                            }
                            className="text-[11px] text-emerald-300 font-semibold"
                          >
                            + Add Expense
                          </button>
                        )}
                      </div>
                      {expenses.map((ex, idx) => (
                        <div key={idx} className="p-2 rounded-lg bg-zinc-950/60 border border-white/10 space-y-1.5">
                          <div className="grid grid-cols-12 gap-1.5 items-center">
                            <select value={ex.scope} onChange={(e) => setExpenses((ls) => ls.map((x, i) => i === idx ? { ...x, scope: e.target.value as any } : x))} className="col-span-3 bg-zinc-900 border border-white/10 rounded px-1.5 py-1 text-white">
                              <option value="HARVEST">Harvest</option>
                              <option value="BUYER">Buyer</option>
                              <option value="VEHICLE">Vehicle</option>
                            </select>
                            <input data-testid={`expense-desc-${idx}`} value={ex.description} onChange={(e) => setExpenses((ls) => ls.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} placeholder="Item (Ice/Labour)" className="col-span-3 bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white" />
                            <input data-testid={`expense-amount-${idx}`} type="number" min="0" value={ex.amount} onChange={(e) => setExpenses((ls) => ls.map((x, i) => i === idx ? { ...x, amount: e.target.value } : x))} placeholder="₹ Amt" className="col-span-2 bg-zinc-900 border border-white/10 rounded px-2 py-1 text-white" />
                            <select data-testid={`expense-party-${idx}`} value={ex.responsibleParty} onChange={(e) => setExpenses((ls) => ls.map((x, i) => i === idx ? { ...x, responsibleParty: e.target.value as any } : x))} className="col-span-3 bg-zinc-900 border border-white/10 rounded px-1.5 py-1 text-white">
                              <option value="KAKATIYA">Kakatiya</option>
                              <option value="FARMER">Farmer</option>
                              <option value="BUYER">Buyer</option>
                              <option value="SHARED">Shared</option>
                            </select>
                            {activeEditable && <button type="button" onClick={() => setExpenses((ls) => ls.filter((_, i) => i !== idx))} className="col-span-1 text-zinc-500 hover:text-rose-400"><Trash2 size={12} /></button>}
                          </div>
                          {ex.responsibleParty === 'SHARED' && (
                            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/5 text-[11px]">
                              {ex.sharedAllocations.map((s, sIdx) => (
                                <div key={sIdx} className="flex gap-1 items-center">
                                  <select
                                    value={s.party}
                                    onChange={(e) =>
                                      setExpenses((ls) =>
                                        ls.map((x, i) =>
                                          i === idx
                                            ? {
                                                ...x,
                                                sharedAllocations: x.sharedAllocations.map((sp, j) => (j === sIdx ? { ...sp, party: e.target.value as any } : sp)),
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    className="bg-zinc-900 border border-white/10 rounded px-1.5 py-0.5 text-white"
                                  >
                                    <option value="KAKATIYA">Kakatiya</option>
                                    <option value="BUYER">Buyer</option>
                                    <option value="FARMER">Farmer</option>
                                  </select>
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    data-testid={`expense-${idx}-share-pct-${sIdx}`}
                                    value={s.percent}
                                    onChange={(e) =>
                                      setExpenses((ls) =>
                                        ls.map((x, i) =>
                                          i === idx
                                            ? {
                                                ...x,
                                                sharedAllocations: x.sharedAllocations.map((sp, j) => (j === sIdx ? { ...sp, percent: e.target.value } : sp)),
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    placeholder="%"
                                    className="w-16 bg-zinc-900 border border-white/10 rounded px-1.5 py-0.5 text-white"
                                  />
                                  <span className="text-zinc-400">%</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">Completion / Resubmission Notes</label>
                    <textarea rows={2} value={opCompletionNotes} onChange={(e) => setOpCompletionNotes(e.target.value)} placeholder="Notes about weighing, grading or resubmission..." className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white" />
                  </div>
                </fieldset>

                {/* Primary Staff Actions */}
                {activeEditable && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                    <div>
                      {canCancelOp && (
                        <button type="button" onClick={() => setCancelOpen((v) => !v)} className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                          Cancel Harvest
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={opSaving}
                        data-testid="save-progress-btn"
                        onClick={() => void handleSaveProgress()}
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold"
                      >
                        Save Progress
                      </button>
                      {canSubmit && (
                        <button
                          type="button"
                          disabled={opSaving}
                          data-testid="submit-review-btn"
                          onClick={() => void handleSubmitForReview()}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Send size={13} /> {activeHarvest.operationalStatus === 'CORRECTION_REQUIRED' ? 'Resubmit for Review' : 'Submit for Review'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {cancelOpen && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2 text-xs">
                    <label className="font-bold text-rose-300 block">Mandatory Cancellation Reason *</label>
                    <div className="flex gap-2">
                      <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Why is this harvest being cancelled?" className="flex-1 bg-zinc-950 border border-rose-500/30 rounded-lg px-2.5 py-1.5 text-white" />
                      <button type="button" disabled={opSaving || !cancelReason.trim()} onClick={() => void handleCancelHarvest()} className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-bold">Confirm Cancel</button>
                    </div>
                  </div>
                )}

                {/* Delegated Authorized Manager Review Panel (Zero Commission Exposure) */}
                {canReview && activeHarvest.operationalStatus === 'SUBMITTED_FOR_REVIEW' && (
                  <div className="p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 space-y-3 text-xs">
                    <p className="font-bold text-violet-300 flex items-center gap-1.5"><ShieldCheck size={15} /> Authorized Operational Review (Non-Financial)</p>
                    <div className="flex flex-wrap gap-2 items-center">
                      <input value={approvalNotes} onChange={(e) => setApprovalNotes(e.target.value)} placeholder="Optional approval verification notes..." className="flex-1 bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white" />
                      <button type="button" onClick={() => setCorrectionOpen((v) => !v)} className="px-3 py-1.5 rounded-lg bg-amber-600/20 border border-amber-500/40 text-amber-300 font-bold">Request Correction</button>
                      {canApproveOp && (
                        <button type="button" disabled={opSaving} data-testid="staff-delegated-approve-btn" onClick={() => void handleManagerApproveOperational()} className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                          Approve Operational Details
                        </button>
                      )}
                    </div>
                    {correctionOpen && (
                      <div className="flex gap-2">
                        <input value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} placeholder="Mandatory correction reason *" className="flex-1 bg-zinc-950 border border-amber-500/30 rounded-lg px-2.5 py-1.5 text-white" />
                        <button type="button" disabled={opSaving || !correctionReason.trim()} onClick={() => void handleManagerRequestCorrection()} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold">Send Back</button>
                      </div>
                    )}
                  </div>
                )}

                {/* Status Transition Audit Trail */}
                {Array.isArray(activeHarvest.statusHistory) && activeHarvest.statusHistory.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px]">
                    <p className="font-bold uppercase text-zinc-400">Operational Status Timeline</p>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {activeHarvest.statusHistory.slice().reverse().map((ev: any, idx: number) => (
                        <div key={idx} className="flex justify-between gap-2 bg-white/4 rounded-lg px-2.5 py-1.5">
                          <span>
                            <strong className="text-white">{ev.action}</strong> → <span className="text-lime-400">{ev.toStatus}</span>
                            {ev.reason ? ` (${ev.reason})` : ev.notes ? ` — ${ev.notes}` : ''} · by {ev.actorName || ev.actorId}
                          </span>
                          <span className="text-zinc-500 whitespace-nowrap">{fmtDateTimeIST(ev.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default HarvestDraft;
