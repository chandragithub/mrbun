import React, { useEffect, useMemo, useState } from 'react';
import { IndianRupee, Plus, Trash2, Edit2, TrendingUp, TrendingDown, Download, Landmark, ChevronDown, ChevronUp } from 'lucide-react';
import { RightSideDrawer } from './RightSideDrawer';
import { ViewToggle } from './ViewToggle';

interface FinanceEntry {
  id: string;
  entry_type: 'expenditure' | 'tax' | 'credit';
  category: string;
  description?: string;
  amount: number;
  entry_date: string;
}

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

export const AdminBalanceSheetTab: React.FC = () => {
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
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
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'credited' | 'debited'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'table'>('list');
  const [showDashboard, setShowDashboard] = useState(true);
  const [showLedger, setShowLedger] = useState(true);
  const [visibleCount, setVisibleCount] = useState(15);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('mrbun_token') || '';
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  const loadEntries = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/finance-entries', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && Array.isArray(data.entries)) {
        setEntries(data.entries);
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    loadEntries();
    fetch('/api/mart-vendors', { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.vendors)) setVendors(d.vendors);
      })
      .catch(() => {});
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
    const url = editingId ? `/api/finance-entries/${editingId}` : '/api/finance-entries';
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
    await loadEntries();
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
    await fetch(`/api/finance-entries/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    await loadEntries();
  };

  const summary = useMemo(() => {
    const totalCredits = entries.filter((e) => e.entry_type === 'credit').reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalExpenditures = entries.filter((e) => e.entry_type === 'expenditure').reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalTaxes = entries.filter((e) => e.entry_type === 'tax').reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = totalCredits - totalExpenditures - totalTaxes;
    const maxVal = Math.max(totalCredits, totalExpenditures, totalTaxes, Math.abs(netProfit), 1);

    const byCategory: Record<string, { type: string; total: number }> = {};
    entries.forEach((e) => {
      const key = `${e.entry_type}:${e.category}`;
      if (!byCategory[key]) byCategory[key] = { type: e.entry_type, total: 0 };
      byCategory[key].total += Number(e.amount || 0);
    });

    return { totalCredits, totalExpenditures, totalTaxes, netProfit, maxVal, byCategory };
  }, [entries]);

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
        await fetch(`/api/finance-entries/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
      } catch {}
    }
    setSelectedIds({});
    await loadEntries();
  };

  const handleLedgerScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40 && visibleCount < filteredEntries.length) {
      setVisibleCount((c) => c + 15);
    }
  };

  const exportCsv = () => {
    const headers = ['Date', 'Type', 'Category', 'Description', 'Amount'];
    const rows = entries.map((e) => [
      e.entry_date,
      e.entry_type,
      `"${e.category}"`,
      `"${(e.description || '').replace(/"/g, '""')}"`,
      e.amount,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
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
            Track raw materials, packaging, setup &amp; compliance costs, GST/UTGST taxes, and Zomato/Swiggy/Cash/Bulk credits.
          </p>
        </div>
        <div className="flex items-center gap-2">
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Business Credits
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{summary.totalCredits.toLocaleString('en-IN')}</p>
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
        </div>
      </div>

      {/* Overall Revenue & Balance Sheet Dashboard (Collapsible) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <button
          type="button"
          onClick={() => setShowDashboard((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <h3 className="text-sm font-black text-slate-900">Overall Revenue &amp; Balance Sheet Dashboard</h3>
          {showDashboard ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>
        {showDashboard && (
        <div className="space-y-3 pt-1">
          {[
            { label: 'Money Credited (Zomato, Swiggy, Cash, Bulk)', val: summary.totalCredits, color: 'bg-emerald-500' },
            { label: 'Expenditures (Raw Materials, Packaging, Setup, Maintenance)', val: summary.totalExpenditures, color: 'bg-red-500' },
            { label: 'Taxes Paid (GST, CGST, SGST / UTGST)', val: summary.totalTaxes, color: 'bg-amber-500' },
            { label: 'Net Profit', val: Math.max(summary.netProfit, 0), color: 'bg-blue-600' },
          ].map((bar) => {
            const pct = Math.round((bar.val / summary.maxVal) * 100);
            return (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-700">{bar.label}</span>
                  <span className="text-slate-900">₹{bar.val.toLocaleString('en-IN')}</span>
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

      {/* Ledger Entries (Collapsible + Credited/Debited Tabs + List/Table View) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="flex items-center gap-2 text-left"
          >
            <h3 className="text-sm font-black text-slate-900">Balance Sheet Ledger ({filteredEntries.length})</h3>
            {showLedger ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              {([
                { id: 'all', label: 'All' },
                { id: 'credited', label: 'Credited' },
                { id: 'debited', label: 'Debited' },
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
            <ViewToggle viewMode={viewMode} onChange={setViewMode} />
            {selectedCount > 0 && (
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
