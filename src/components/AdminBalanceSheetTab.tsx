import React, { useEffect, useMemo, useState } from 'react';
import {
  IndianRupee,
  Plus,
  Trash2,
  Edit2,
  TrendingUp,
  TrendingDown,
  Download,
  Landmark,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  UtensilsCrossed,
  RefreshCw,
} from 'lucide-react';
import { RightSideDrawer } from './RightSideDrawer';
import { ViewToggle } from './ViewToggle';
import { dbService } from '../services/db';
import { Order, PartyOrderBooking } from '../types';
import { resolveApiUrl } from '../utils/gpsLocation';

interface FinanceEntry {
  id: string;
  entry_type: 'expenditure' | 'tax' | 'credit';
  category: string;
  description?: string;
  amount: number;
  entry_date: string;
}

const DEFAULT_MART_CATEGORIES = new Set(['bakery-buns', 'cool-drinks', 'frozen', 'grocery']);

const EXPENDITURE_CATEGORIES = [
  'Raw Materials',
  'Packaging',
  'Instruments & Equipment',
  'FSSAI / GST Registration',
  'Swiggy / Zomato Registration',
  'Website Maintenance',
  'Pest Control',
  'Cleaning & Hygiene',
  'Rent & Utilities',
  'Staff & Other',
];

const TAX_CATEGORIES = ['GST', 'CGST', 'SGST / UTGST', 'TDS / Other Tax'];

const CREDIT_CATEGORIES = [
  'Zomato Payout',
  'Swiggy Payout',
  'Cash / Dine-In',
  'Bulk / Party Order',
  'Online (UPI / Cashfree)',
  'Mart / Grocery Sales',
];

interface LiveOrderBudgetRow {
  id: string;
  kind: 'cafe' | 'mart' | 'mixed' | 'party';
  customerName: string;
  statusLabel: string;
  paymentStatus: string;
  paymentMethod: string;
  totalAmount: number;
  cafeShare: number;
  martShare: number;
  martUnits: number;
  excluded: boolean;
  isPaid: boolean;
  createdAt: string;
}

export const AdminBalanceSheetTab: React.FC = () => {
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [parties, setParties] = useState<PartyOrderBooking[]>([]);
  const [martProductIds, setMartProductIds] = useState<Set<string>>(new Set());
  const [martCategoryIds, setMartCategoryIds] = useState<Set<string>>(new Set(DEFAULT_MART_CATEGORIES));

  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [entryType, setEntryType] = useState<'expenditure' | 'tax' | 'credit'>('expenditure');
  const [category, setCategory] = useState(EXPENDITURE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [vendors, setVendors] = useState<Array<{ id: string; name: string; phone: string }>>([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'credited' | 'debited' | 'live_orders'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'table'>('list');
  const [showDashboard, setShowDashboard] = useState(true);
  const [showLiveOrderRevenue, setShowLiveOrderRevenue] = useState(true);
  const [showLiveMartRevenue, setShowLiveMartRevenue] = useState(true);
  const [showLedger, setShowLedger] = useState(true);
  const [visibleCount, setVisibleCount] = useState(15);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const getAuthHeaders = (): HeadersInit => {
    const token =
      localStorage.getItem('mrbun_auth_token_v1') ||
      localStorage.getItem('mrbun_token') ||
      localStorage.getItem('mrbun_auth_token') ||
      '';
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  const loadAllFinanceData = async () => {
    setLoading(true);
    try {
      const [finRes, vendorRes, allOrders, allParties, gProdRes, gCatRes] = await Promise.all([
        fetch(resolveApiUrl('/api/finance-entries'), { headers: getAuthHeaders() })
          .then((r) => r.json())
          .catch(() => null),
        fetch(resolveApiUrl('/api/mart-vendors'), { headers: getAuthHeaders() })
          .then((r) => r.json())
          .catch(() => null),
        dbService.getAllOrders().catch(() => [] as Order[]),
        dbService.getAllPartyOrders().catch(() => [] as PartyOrderBooking[]),
        fetch(resolveApiUrl('/api/grocery-products')).then((r) => r.json()).catch(() => null),
        fetch(resolveApiUrl('/api/grocery-categories')).then((r) => r.json()).catch(() => null),
      ]);

      if (finRes?.success && Array.isArray(finRes.entries)) {
        setEntries(finRes.entries);
      }
      if (vendorRes?.success && Array.isArray(vendorRes.vendors)) {
        setVendors(vendorRes.vendors);
      }
      setOrders(Array.isArray(allOrders) ? allOrders : []);
      setParties(Array.isArray(allParties) ? allParties : []);

      if (gProdRes?.success && Array.isArray(gProdRes.products)) {
        setMartProductIds(new Set(gProdRes.products.map((p: any) => String(p.id))));
      }
      if (gCatRes?.success && Array.isArray(gCatRes.categories)) {
        setMartCategoryIds(
          new Set([
            ...DEFAULT_MART_CATEGORIES,
            ...gCatRes.categories.map((c: any) => String(c.id)),
          ])
        );
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    loadAllFinanceData();
    const handleSync = () => {
      loadAllFinanceData();
    };
    window.addEventListener('mrbun-orders-updated', handleSync);
    window.addEventListener('mrbun-customer-order-status', handleSync);
    window.addEventListener('mrbun-customer-order-placed', handleSync);
    return () => {
      window.removeEventListener('mrbun-orders-updated', handleSync);
      window.removeEventListener('mrbun-customer-order-status', handleSync);
      window.removeEventListener('mrbun-customer-order-placed', handleSync);
    };
  }, []);

  const handleTypeChange = (t: 'expenditure' | 'tax' | 'credit') => {
    setEntryType(t);
    if (t === 'expenditure') setCategory(EXPENDITURE_CATEGORIES[0]);
    else if (t === 'tax') setCategory(TAX_CATEGORIES[0]);
    else setCategory(CREDIT_CATEGORIES[0]);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number.isNaN(Number(amount))) return;
    const vendorObj = vendors.find((v) => v.id === selectedVendor);
    const fullDesc = [vendorObj ? `Vendor: ${vendorObj.name} (${vendorObj.phone})` : '', description.trim()]
      .filter(Boolean)
      .join(' • ');
    const url = editingId
      ? resolveApiUrl(`/api/finance-entries/${editingId}`)
      : resolveApiUrl('/api/finance-entries');
    const method = editingId ? 'PUT' : 'POST';
    await fetch(url, {
      method,
      headers: getAuthHeaders(),
      body: JSON.stringify({
        entry_type: entryType,
        category,
        amount: Number(amount),
        description: fullDesc,
        entry_date: entryDate,
      }),
    });
    setEditingId(null);
    setAmount('');
    setDescription('');
    setSelectedVendor('');
    setIsDrawerOpen(false);
    await loadAllFinanceData();
  };

  const startEdit = (e: FinanceEntry) => {
    setEditingId(e.id);
    setEntryType(e.entry_type);
    setCategory(e.category);
    setAmount(String(e.amount));
    setDescription(e.description || '');
    setEntryDate(e.entry_date);
    setIsDrawerOpen(true);
  };

  const handleDelete = async (id: string) => {
    await fetch(resolveApiUrl(`/api/finance-entries/${id}`), { method: 'DELETE', headers: getAuthHeaders() });
    await loadAllFinanceData();
  };

  // Classify every order & party booking accurately into Live Cafe vs Live Mart vs Excluded (Rejected / Refunded)
  const liveMetrics = useMemo(() => {
    const orderRows: LiveOrderBudgetRow[] = [];

    let paidCafeRevenue = 0;
    let paidPartyRevenue = 0;
    let paidMartRevenue = 0;

    let pendingCafeRevenue = 0;
    let pendingPartyRevenue = 0;
    let pendingMartRevenue = 0;

    let excludedOrderBudget = 0;
    let excludedOrderCount = 0;
    let excludedMartRevenue = 0;
    let excludedMartCount = 0;

    let paidCafeCount = 0;
    let paidPartyCount = 0;
    let paidMartOrdersCount = 0;
    let totalMartUnitsSold = 0;

    const martCategoryTotals: Record<string, { label: string; revenue: number; units: number }> = {};

    orders.forEach((ord) => {
      const orderStatus = String(ord.orderStatus || 'pending').toLowerCase();
      const paymentStatus = String(ord.paymentStatus || 'pending').toLowerCase();
      const totalAmount = Number(ord.totalAmount || 0);

      // Rejected / Cancelled / Refunded / Refund-Pending must be excluded cleanly from live budget & revenue
      const isExcluded =
        orderStatus === 'cancelled' ||
        orderStatus === 'rejected' ||
        paymentStatus === 'refunded' ||
        paymentStatus === 'refund_pending';
      const isPaid = !isExcluded && paymentStatus === 'paid';

      const items = Array.isArray(ord.items) ? ord.items : [];
      let martRawSubtotal = 0;
      let allItemsSubtotal = 0;
      let martUnits = 0;

      const ordMartByCat: Record<string, { rev: number; units: number }> = {};

      items.forEach((it) => {
        const pid = String(it.product?.id || '');
        const cat = String(it.product?.category || '');
        const itemTotal = Number(it.totalPrice ?? (it.unitPrice || it.product?.price || 0) * (it.quantity || 1));
        const qty = Number(it.quantity || 1);

        allItemsSubtotal += itemTotal;
        const isMartItem = martProductIds.has(pid) || martCategoryIds.has(cat);
        if (isMartItem) {
          martRawSubtotal += itemTotal;
          martUnits += qty;
          if (!ordMartByCat[cat]) ordMartByCat[cat] = { rev: 0, units: 0 };
          ordMartByCat[cat].rev += itemTotal;
          ordMartByCat[cat].units += qty;
        }
      });

      const martRatio = allItemsSubtotal > 0 ? martRawSubtotal / allItemsSubtotal : 0;
      const martShare = Number((totalAmount * martRatio).toFixed(2));
      const cafeShare = Number((totalAmount - martShare).toFixed(2));

      const kind: LiveOrderBudgetRow['kind'] =
        martShare > 0 && cafeShare > 0.01 ? 'mixed' : martShare > 0 ? 'mart' : 'cafe';

      orderRows.push({
        id: ord.id,
        kind,
        customerName: ord.customerName || 'Customer',
        statusLabel: ord.orderStatus,
        paymentStatus: ord.paymentStatus || 'pending',
        paymentMethod: ord.paymentMethod || 'upi',
        totalAmount,
        cafeShare,
        martShare,
        martUnits,
        excluded: isExcluded,
        isPaid,
        createdAt: ord.createdAt,
      });

      if (isExcluded) {
        excludedOrderBudget += totalAmount;
        excludedOrderCount += 1;
        if (martShare > 0) {
          excludedMartRevenue += martShare;
          excludedMartCount += 1;
        }
        return;
      }

      if (isPaid) {
        if (cafeShare > 0) {
          paidCafeRevenue += cafeShare;
          paidCafeCount += 1;
        }
        if (martShare > 0) {
          paidMartRevenue += martShare;
          paidMartOrdersCount += 1;
          totalMartUnitsSold += martUnits;
          Object.entries(ordMartByCat).forEach(([catKey, stats]) => {
            const scaledRev =
              martRawSubtotal > 0 ? (stats.rev / martRawSubtotal) * martShare : 0;
            if (!martCategoryTotals[catKey]) {
              martCategoryTotals[catKey] = {
                label: catKey.replace(/-/g, ' '),
                revenue: 0,
                units: 0,
              };
            }
            martCategoryTotals[catKey].revenue += scaledRev;
            martCategoryTotals[catKey].units += stats.units;
          });
        }
      } else {
        if (cafeShare > 0) pendingCafeRevenue += cafeShare;
        if (martShare > 0) pendingMartRevenue += martShare;
      }
    });

    parties.forEach((pt) => {
      const st = String(pt.status || 'pending').toLowerCase();
      const paySt = String(pt.paymentStatus || 'pending').toLowerCase();
      const budget = Number(pt.budgetEstimate || 0);

      const isExcluded =
        st === 'rejected' ||
        st === 'cancelled' ||
        paySt === 'refunded' ||
        paySt === 'refund_pending';
      const isPaid = !isExcluded && paySt === 'paid';

      orderRows.push({
        id: pt.id,
        kind: 'party',
        customerName: pt.fullName || 'Party Host',
        statusLabel: pt.status,
        paymentStatus: pt.paymentStatus || 'pending',
        paymentMethod: pt.paymentMethod || 'online',
        totalAmount: budget,
        cafeShare: budget,
        martShare: 0,
        martUnits: 0,
        excluded: isExcluded,
        isPaid,
        createdAt: pt.createdAt,
      });

      if (isExcluded) {
        excludedOrderBudget += budget;
        excludedOrderCount += 1;
      } else if (isPaid) {
        paidPartyRevenue += budget;
        paidPartyCount += 1;
      } else {
        pendingPartyRevenue += budget;
      }
    });

    orderRows.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    const paidLiveOrderRevenue = Number((paidCafeRevenue + paidPartyRevenue).toFixed(2));
    const paidLiveMartRevenue = Number(paidMartRevenue.toFixed(2));
    const totalPaidLiveBudget = Number((paidLiveOrderRevenue + paidLiveMartRevenue).toFixed(2));
    const pendingLiveOrderRevenue = Number((pendingCafeRevenue + pendingPartyRevenue).toFixed(2));
    const pendingLiveMartRevenue = Number(pendingMartRevenue.toFixed(2));

    return {
      orderRows,
      cafeAndPartyRows: orderRows.filter((r) => r.cafeShare > 0 || r.kind === 'party'),
      martRows: orderRows.filter((r) => r.martShare > 0),
      paidCafeRevenue: Number(paidCafeRevenue.toFixed(2)),
      paidPartyRevenue: Number(paidPartyRevenue.toFixed(2)),
      paidLiveOrderRevenue,
      paidLiveMartRevenue,
      totalPaidLiveBudget,
      pendingLiveOrderRevenue,
      pendingLiveMartRevenue,
      excludedOrderBudget: Number(excludedOrderBudget.toFixed(2)),
      excludedOrderCount,
      excludedMartRevenue: Number(excludedMartRevenue.toFixed(2)),
      excludedMartCount,
      paidCafeCount,
      paidPartyCount,
      paidMartOrdersCount,
      totalMartUnitsSold,
      martCategories: Object.values(martCategoryTotals).sort((a, b) => b.revenue - a.revenue),
    };
  }, [orders, parties, martProductIds, martCategoryIds]);

  const summary = useMemo(() => {
    const manualCredits = entries
      .filter((e) => e.entry_type === 'credit')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalCredits = Number((manualCredits + liveMetrics.totalPaidLiveBudget).toFixed(2));
    const totalExpenditures = entries
      .filter((e) => e.entry_type === 'expenditure')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalTaxes = entries
      .filter((e) => e.entry_type === 'tax')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = Number((totalCredits - totalExpenditures - totalTaxes).toFixed(2));
    const maxVal = Math.max(
      totalCredits,
      liveMetrics.paidLiveOrderRevenue,
      liveMetrics.paidLiveMartRevenue,
      totalExpenditures,
      totalTaxes,
      Math.abs(netProfit),
      1
    );

    return {
      manualCredits: Number(manualCredits.toFixed(2)),
      totalCredits,
      totalExpenditures: Number(totalExpenditures.toFixed(2)),
      totalTaxes: Number(totalTaxes.toFixed(2)),
      netProfit,
      maxVal,
    };
  }, [entries, liveMetrics]);

  const filteredEntries = useMemo(() => {
    if (ledgerFilter === 'credited') return entries.filter((e) => e.entry_type === 'credit');
    if (ledgerFilter === 'debited') return entries.filter((e) => e.entry_type === 'expenditure' || e.entry_type === 'tax');
    return entries;
  }, [entries, ledgerFilter]);

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, visibleCount),
    [filteredEntries, visibleCount]
  );

  const selectedCount = filteredEntries.filter((e) => selectedIds[e.id]).length;

  const toggleSelectAll = () => {
    if (selectedCount === filteredEntries.length && filteredEntries.length > 0) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredEntries.forEach((e) => { next[e.id] = true; });
      setSelectedIds(next);
    }
  };

  const handleBulkDelete = async () => {
    const ids = filteredEntries.filter((e) => selectedIds[e.id]).map((e) => e.id);
    if (ids.length === 0) return;
    for (const id of ids) {
      try {
        await fetch(resolveApiUrl(`/api/finance-entries/${id}`), {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
      } catch {}
    }
    setSelectedIds({});
    await loadAllFinanceData();
  };

  const handleLedgerScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40 && visibleCount < filteredEntries.length) {
      setVisibleCount((c) => c + 15);
    }
  };

  const exportCsv = () => {
    const headers = ['Date', 'Type', 'Category', 'Description', 'Amount'];
    const manualRows = entries.map((e) => [
      e.entry_date,
      e.entry_type,
      `"${e.category}"`,
      `"${(e.description || '').replace(/"/g, '""')}"`,
      e.amount,
    ]);
    const liveRows = liveMetrics.orderRows
      .filter((r) => r.isPaid)
      .map((r) => [
        String(r.createdAt || '').slice(0, 10),
        'live_paid_order',
        r.kind === 'mart' ? 'Live Mart Revenue' : 'Live Order Revenue',
        `"${r.id} • ${r.customerName} (${r.paymentMethod.toUpperCase()})"`,
        r.totalAmount,
      ]);
    const csv = [headers.join(','), ...liveRows.map((r) => r.join(',')), ...manualRows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrbun-balance-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryOptions =
    entryType === 'expenditure'
      ? EXPENDITURE_CATEGORIES
      : entryType === 'tax'
      ? TAX_CATEGORIES
      : CREDIT_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-600" />
            <span>Finance Manager &amp; Balance Sheet</span>
          </h2>
          <p className="text-xs text-slate-500">
            Live order budgets (auto-excluding rejected/refunded orders), Live Order Revenue, Live Mart Revenue, expenditures &amp; taxes.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadAllFinanceData}
            className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Live Revenue</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => { setEditingId(null); setAmount(''); setDescription(''); setSelectedVendor(''); setIsDrawerOpen(true); }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Entry</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Total Credits (Incl. Live Paid)
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{summary.totalCredits.toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-slate-500 mt-1">
            Manual: ₹{summary.manualCredits.toLocaleString('en-IN')} + Live Paid: ₹{liveMetrics.totalPaidLiveBudget.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-red-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-red-700 flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" /> Expenditures
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{summary.totalExpenditures.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-amber-700 flex items-center gap-1">
            <IndianRupee className="w-3.5 h-3.5" /> Taxes Paid (GST/UTGST)
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{summary.totalTaxes.toLocaleString('en-IN')}</p>
        </div>
        <div className={`rounded-2xl border p-4 shadow-sm ${summary.netProfit >= 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-red-50 border-red-300'}`}>
          <p className="text-xs font-bold text-slate-700">Net Profit / Loss</p>
          <p className={`text-2xl font-black mt-1 ${summary.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {summary.netProfit >= 0 ? '+' : '-'}₹{Math.abs(summary.netProfit).toLocaleString('en-IN')}
          </p>
          {liveMetrics.excludedOrderBudget > 0 && (
            <p className="text-[10px] font-semibold text-red-700 mt-1">
              Excluded Rejected/Refunded: -₹{liveMetrics.excludedOrderBudget.toLocaleString('en-IN')}
            </p>
          )}
        </div>
      </div>

      {/* Overall Revenue & Balance Sheet Dashboard (Includes Live Order & Mart Budget, minus Rejected/Refunded) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <button
          type="button"
          onClick={() => setShowDashboard((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h3 className="text-sm font-black text-slate-900">Overall Revenue &amp; Balance Sheet Dashboard</h3>
            <p className="text-[11px] text-slate-500">
              Automatically adds Paid Orders &amp; Mart Revenue and removes Rejected / Refunded orders.
            </p>
          </div>
          {showDashboard ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>
        {showDashboard && (
          <div className="space-y-3 pt-1">
            {[
              {
                label: 'Money Credited (Manual + Live Paid Orders & Mart)',
                val: summary.totalCredits,
                color: 'bg-emerald-500',
              },
              {
                label: 'Live Paid Order Budget (Café & Party Orders)',
                val: liveMetrics.paidLiveOrderRevenue,
                color: 'bg-amber-500',
              },
              {
                label: 'Live Paid Mart Revenue (Bakery, Cool Drinks, Grocery)',
                val: liveMetrics.paidLiveMartRevenue,
                color: 'bg-teal-500',
              },
              {
                label: 'Expenditures (Raw Materials, Packaging, Setup, Maintenance)',
                val: summary.totalExpenditures,
                color: 'bg-red-500',
              },
              {
                label: 'Taxes Paid (GST, CGST, SGST / UTGST)',
                val: summary.totalTaxes,
                color: 'bg-orange-400',
              },
              {
                label: 'Net Profit',
                val: Math.max(summary.netProfit, 0),
                color: 'bg-blue-600',
              },
            ].map((bar) => {
              const pct = Math.min(100, Math.round((bar.val / summary.maxVal) * 100));
              return (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-bold gap-2">
                    <span className="text-slate-700">{bar.label}</span>
                    <span className="text-slate-900 shrink-0">₹{bar.val.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${bar.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: Live Order Revenue (Café & Party Orders) */}
      <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-4 shadow-sm">
        <button
          type="button"
          onClick={() => setShowLiveOrderRevenue((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-black text-slate-900">Live Order Revenue</h3>
              <p className="text-[11px] text-slate-500">
                Real-time Café Food Orders &amp; Party Bookings (Rejected &amp; Refunded orders excluded automatically).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
              Paid: ₹{liveMetrics.paidLiveOrderRevenue.toLocaleString('en-IN')}
            </span>
            {showLiveOrderRevenue ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </div>
        </button>

        {showLiveOrderRevenue && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-emerald-800">Paid Café Orders ({liveMetrics.paidCafeCount})</p>
                <p className="text-lg font-black text-emerald-950 mt-0.5">₹{liveMetrics.paidCafeRevenue.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-purple-800">Paid Party Bookings ({liveMetrics.paidPartyCount})</p>
                <p className="text-lg font-black text-purple-950 mt-0.5">₹{liveMetrics.paidPartyRevenue.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-amber-800">Pending / COD Collection</p>
                <p className="text-lg font-black text-amber-950 mt-0.5">₹{liveMetrics.pendingLiveOrderRevenue.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-red-700">Removed (Rejected/Refunded)</p>
                <p className="text-lg font-black text-red-900 mt-0.5">-₹{liveMetrics.excludedOrderBudget.toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-red-600">{liveMetrics.excludedOrderCount} order(s) excluded</p>
              </div>
            </div>

            {liveMetrics.cafeAndPartyRows.length === 0 ? (
              <p className="text-xs text-slate-500">No live food or party orders recorded yet.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {liveMetrics.cafeAndPartyRows.slice(0, 20).map((row) => (
                  <div key={`${row.kind}-${row.id}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 truncate">
                        <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded mr-1.5">{row.id}</span>
                        {row.customerName}
                        {row.kind === 'party' && (
                          <span className="ml-1.5 text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-bold">PARTY</span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Status: <strong className="uppercase">{row.statusLabel.replace(/_/g, ' ')}</strong> •{' '}
                        {row.paymentMethod.toUpperCase()} •{' '}
                        <span className={row.excluded ? 'text-red-600 font-bold' : row.isPaid ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                          {row.excluded
                            ? `REMOVED (${row.paymentStatus.replace(/_/g, ' ').toUpperCase()})`
                            : row.isPaid
                            ? 'PAID (INCLUDED IN BUDGET)'
                            : 'PENDING PAYMENT'}
                        </span>
                      </p>
                    </div>
                    <span className={`font-black shrink-0 ${
                      row.excluded
                        ? 'text-red-500 line-through'
                        : row.isPaid
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}>
                      {row.excluded ? `₹${row.cafeShare.toLocaleString('en-IN')}` : row.isPaid ? `+₹${row.cafeShare.toLocaleString('en-IN')}` : `₹${row.cafeShare.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 3: Live Mart Revenue */}
      <div className="bg-white rounded-2xl border border-teal-200 p-5 space-y-4 shadow-sm">
        <button
          type="button"
          onClick={() => setShowLiveMartRevenue((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-teal-600" />
            <div>
              <h3 className="text-sm font-black text-slate-900">Live Mart Revenue</h3>
              <p className="text-[11px] text-slate-500">
                Tracks revenue from Mart &amp; Essentials orders (Fresh Buns, Cool Drinks, Frozen, Grocery) separately from kitchen menu.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-black bg-teal-100 text-teal-800 px-2.5 py-1 rounded-full">
              Paid Mart: ₹{liveMetrics.paidLiveMartRevenue.toLocaleString('en-IN')}
            </span>
            {showLiveMartRevenue ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </div>
        </button>

        {showLiveMartRevenue && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-teal-50 border border-teal-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-teal-800">Paid Mart Revenue</p>
                <p className="text-lg font-black text-teal-950 mt-0.5">₹{liveMetrics.paidLiveMartRevenue.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-slate-700">Paid Mart Orders / Units</p>
                <p className="text-lg font-black text-slate-900 mt-0.5">
                  {liveMetrics.paidMartOrdersCount} orders ({liveMetrics.totalMartUnitsSold} items)
                </p>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-amber-800">Pending / COD Mart</p>
                <p className="text-lg font-black text-amber-950 mt-0.5">₹{liveMetrics.pendingLiveMartRevenue.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                <p className="text-[11px] font-bold text-red-700">Removed (Rejected/Refunded)</p>
                <p className="text-lg font-black text-red-900 mt-0.5">-₹{liveMetrics.excludedMartRevenue.toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-red-600">{liveMetrics.excludedMartCount} mart order(s) removed</p>
              </div>
            </div>

            {liveMetrics.martCategories.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {liveMetrics.martCategories.map((cat) => (
                  <span
                    key={cat.label}
                    className="text-[11px] font-bold bg-teal-50 text-teal-900 border border-teal-200 px-3 py-1 rounded-full capitalize"
                  >
                    {cat.label}: ₹{cat.revenue.toFixed(0)} ({cat.units} pcs)
                  </span>
                ))}
              </div>
            )}

            {liveMetrics.martRows.length === 0 ? (
              <p className="text-xs text-slate-500">No Mart orders placed yet. Mart purchases appear here automatically once ordered.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {liveMetrics.martRows.slice(0, 20).map((row) => (
                  <div key={`mart-${row.id}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 truncate">
                        <span className="font-mono text-[11px] bg-teal-50 text-teal-800 px-1.5 py-0.5 rounded mr-1.5">{row.id}</span>
                        {row.customerName} • {row.martUnits} Mart item(s)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Status: <strong className="uppercase">{row.statusLabel.replace(/_/g, ' ')}</strong> •{' '}
                        <span className={row.excluded ? 'text-red-600 font-bold' : row.isPaid ? 'text-teal-700 font-bold' : 'text-amber-700 font-bold'}>
                          {row.excluded
                            ? `REMOVED (${row.paymentStatus.replace(/_/g, ' ').toUpperCase()})`
                            : row.isPaid
                            ? 'PAID MART REVENUE'
                            : 'PENDING PAYMENT'}
                        </span>
                      </p>
                    </div>
                    <span className={`font-black shrink-0 ${
                      row.excluded
                        ? 'text-red-500 line-through'
                        : row.isPaid
                        ? 'text-teal-700'
                        : 'text-amber-700'
                    }`}>
                      {row.excluded ? `₹${row.martShare.toLocaleString('en-IN')}` : row.isPaid ? `+₹${row.martShare.toLocaleString('en-IN')}` : `₹${row.martShare.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ledger Entries (Collapsible + Credited/Debited/Live Orders Tabs + List/Table View) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="flex items-center gap-2 text-left"
          >
            <h3 className="text-sm font-black text-slate-900">
              Balance Sheet Ledger ({ledgerFilter === 'live_orders' ? liveMetrics.orderRows.length : filteredEntries.length})
            </h3>
            {showLedger ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              {([
                { id: 'all', label: 'All' },
                { id: 'credited', label: 'Credited' },
                { id: 'debited', label: 'Debited' },
                { id: 'live_orders', label: 'Live Orders' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1 rounded-lg transition ${
                    ledgerFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {ledgerFilter !== 'live_orders' && <ViewToggle viewMode={viewMode} onChange={setViewMode} />}
            {ledgerFilter !== 'live_orders' && selectedCount > 0 && (
              <button
                type="button"
                onClick={handleBulkDelete}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ({selectedCount})</span>
              </button>
            )}
          </div>
        </div>

        {!showLedger ? null : loading ? (
          <p className="text-xs text-slate-500">Loading ledger...</p>
        ) : ledgerFilter === 'live_orders' ? (
          liveMetrics.orderRows.length === 0 ? (
            <p className="text-xs text-slate-500">No live orders recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {liveMetrics.orderRows.map((row) => (
                <div key={`ledger-${row.kind}-${row.id}`} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                  <div>
                    <p className="font-black text-slate-900">
                      <span className={`uppercase mr-2 px-2 py-0.5 rounded-md text-[10px] ${
                        row.excluded
                          ? 'bg-red-100 text-red-800'
                          : row.isPaid
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {row.excluded ? 'EXCLUDED' : row.isPaid ? 'CREDITED' : 'PENDING'}
                      </span>
                      {row.id} • {row.customerName}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {String(row.createdAt || '').slice(0, 10)} • Status: {row.statusLabel.replace(/_/g, ' ')} • Payment: {row.paymentStatus.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <span className={`font-black shrink-0 ${
                    row.excluded ? 'text-red-600 line-through' : row.isPaid ? 'text-emerald-700' : 'text-amber-700'
                  }`}>
                    {row.excluded ? `₹${row.totalAmount.toLocaleString('en-IN')}` : row.isPaid ? `+₹${row.totalAmount.toLocaleString('en-IN')}` : `₹${row.totalAmount.toLocaleString('en-IN')}`}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : filteredEntries.length === 0 ? (
          <p className="text-xs text-slate-500">No entries found for this filter.</p>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto" onScroll={handleLedgerScroll}>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 w-6">
                    <input
                      type="checkbox"
                      checked={selectedCount === filteredEntries.length && filteredEntries.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEntries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-2">
                      <input
                        type="checkbox"
                        checked={!!selectedIds[e.id]}
                        onChange={(ev) => setSelectedIds((prev) => ({ ...prev, [e.id]: ev.target.checked }))}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{e.entry_date}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`uppercase px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        e.entry_type === 'credit' ? 'bg-emerald-100 text-emerald-800' : e.entry_type === 'tax' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                      }`}>{e.entry_type}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{e.category}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{e.description || '-'}</td>
                    <td className={`py-2.5 pr-3 text-right font-black whitespace-nowrap ${e.entry_type === 'credit' ? 'text-emerald-700' : 'text-red-700'}`}>
                      {e.entry_type === 'credit' ? '+' : '-'}₹{Number(e.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      <button type="button" onClick={() => startEdit(e)} className="p-1 text-slate-400 hover:text-amber-600" title="Edit"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleDelete(e.id)} className="p-1 text-slate-400 hover:text-red-600" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-2 max-h-[520px] overflow-y-auto" onScroll={handleLedgerScroll}>
            {visibleEntries.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={!!selectedIds[e.id]}
                    onChange={(ev) => setSelectedIds((prev) => ({ ...prev, [e.id]: ev.target.checked }))}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <div>
                    <p className="font-black text-slate-900">
                      <span className={`uppercase mr-2 px-2 py-0.5 rounded-md text-[10px] ${
                        e.entry_type === 'credit'
                          ? 'bg-emerald-100 text-emerald-800'
                          : e.entry_type === 'tax'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {e.entry_type}
                      </span>
                      {e.category}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {e.entry_date} {e.description ? `• ${e.description}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-black ${e.entry_type === 'credit' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {e.entry_type === 'credit' ? '+' : '-'}₹{Number(e.amount).toLocaleString('en-IN')}
                  </span>
                  <button type="button" onClick={() => startEdit(e)} className="p-1 text-slate-400 hover:text-amber-600" title="Edit">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => handleDelete(e.id)} className="p-1 text-slate-400 hover:text-red-600" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Side Drawer for Adding Entry */}
      <RightSideDrawer isOpen={isDrawerOpen} title={editingId ? 'Edit Balance Sheet Entry' : 'Add Balance Sheet Entry'} onClose={() => { setIsDrawerOpen(false); setEditingId(null); }}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Entry Type *</label>
            <select
              value={entryType}
              onChange={(e) => handleTypeChange(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="expenditure">Expenditure (Raw Materials, Setup, Maintenance)</option>
              <option value="tax">Tax Paid (GST, CGST, SGST / UTGST)</option>
              <option value="credit">Money Credited (Zomato, Swiggy, Cash, Bulk)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Vendor (Optional)</label>
            <select
              value={selectedVendor}
              onChange={(e) => setSelectedVendor(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Select Vendor (Optional) --</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (+91 {v.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 2500"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description / Reference</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Invoice #, vendor name, or payout reference"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            {editingId ? 'Update Entry' : 'Save Entry'}
          </button>
        </form>
      </RightSideDrawer>
    </div>
  );
};
