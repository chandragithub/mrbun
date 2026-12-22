import React, { useEffect, useState } from 'react';
import { Store, Plus, Trash2, Edit2, Check, Download, Upload, Search } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { AdminStockAndProcurement } from './AdminStockAndProcurement';
import { RightSideDrawer } from './RightSideDrawer';
import { ViewToggle } from './ViewToggle';

export interface MartVendor {
  id: string;
  name: string;
  contact_person?: string;
  phone: string;
  email?: string;
  gst_number?: string;
  discount_percent: number;
  total_orders: number;
  total_order_value: number;
  notes?: string;
}

export const AdminVendorsTab: React.FC = () => {
  const [vendors, setVendors] = useState<MartVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, message: '', onConfirm: () => {} });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [totalOrders, setTotalOrders] = useState('0');
  const [totalOrderValue, setTotalOrderValue] = useState('0');
  const [notes, setNotes] = useState('');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [subTab, setSubTab] = useState<'vendors' | 'stock' | 'raw'>('vendors');
  const [viewMode, setViewMode] = useState<'list' | 'table'>('list');
  const [vendorFilter, setVendorFilter] = useState<'all' | 'discount' | 'orders'>('all');

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('mrbun_token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const loadVendors = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/mart-vendors', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && Array.isArray(data.vendors)) {
        setVendors(data.vendors);
      }
    } catch (err) {
      console.error('Failed to load vendors:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setGstNumber('');
    setDiscountPercent('0');
    setTotalOrders('0');
    setTotalOrderValue('0');
    setNotes('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    try {
      const url = editingId ? `/api/mart-vendors/${editingId}` : '/api/mart-vendors';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: name.trim(),
          contact_person: contactPerson.trim(),
          phone: phone.trim(),
          email: email.trim(),
          gst_number: gstNumber.trim(),
          discount_percent: Number(discountPercent || 0),
          total_orders: Number(totalOrders || 0),
          total_order_value: Number(totalOrderValue || 0),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        flash(editingId ? 'Vendor updated!' : 'Vendor added!');
        resetForm();
        setIsDrawerOpen(false);
        await loadVendors();
      } else {
        flash(data.error || 'Failed to save vendor');
      }
    } catch {
      flash('Network error saving vendor');
    }
  };

  const startEdit = (v: MartVendor) => {
    setEditingId(v.id);
    setName(v.name);
    setContactPerson(v.contact_person || '');
    setPhone(v.phone);
    setEmail(v.email || '');
    setGstNumber(v.gst_number || '');
    setDiscountPercent(String(v.discount_percent ?? 0));
    setTotalOrders(String(v.total_orders ?? 0));
    setTotalOrderValue(String(v.total_order_value ?? 0));
    setNotes(v.notes || '');
    setIsDrawerOpen(true);
  };

  const handleDelete = (id: string) => {
    setModalState({
      isOpen: true,
      message: 'Delete this vendor?',
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/mart-vendors/${id}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          const data = await res.json();
          if (data.success) {
            flash('Vendor deleted');
            await loadVendors();
          }
        } catch {}
      },
    });
  };

  const handleBulkDelete = () => {
    const ids = Object.keys(selectedIds).filter((id) => selectedIds[id]);
    if (ids.length === 0) return;
    setModalState({
      isOpen: true,
      message: `Delete ${ids.length} selected vendor(s)?`,
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        for (const id of ids) {
          try {
            await fetch(`/api/mart-vendors/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
          } catch {}
        }
        setSelectedIds({});
        flash('Selected vendors deleted');
        await loadVendors();
      },
    });
  };

  const handleExportCsv = () => {
    const headers = ['Name', 'ContactPerson', 'Phone', 'Email', 'GST', 'DiscountPercent', 'TotalOrders', 'TotalOrderValue', 'Notes'];
    const rows = vendors.map((v) => [
      `"${(v.name || '').replace(/"/g, '""')}"`,
      `"${(v.contact_person || '').replace(/"/g, '""')}"`,
      `"${v.phone || ''}"`,
      `"${v.email || ''}"`,
      `"${v.gst_number || ''}"`,
      v.discount_percent ?? 0,
      v.total_orders ?? 0,
      v.total_order_value ?? 0,
      `"${(v.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrbun-mart-vendors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let imported = 0;
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      if (i === 0 && cols[0].toLowerCase() === 'name') continue;
      const [vName, vContact, vPhone, vEmail, vGst, vDisc, vOrders, vVal, vNotes] = cols;
      if (!vName || !vPhone) continue;
      try {
        const res = await fetch('/api/mart-vendors', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            name: vName,
            contact_person: vContact || '',
            phone: vPhone,
            email: vEmail || '',
            gst_number: vGst || '',
            discount_percent: Number(vDisc || 0),
            total_orders: Number(vOrders || 0),
            total_order_value: Number(vVal || 0),
            notes: vNotes || '',
          }),
        });
        const data = await res.json();
        if (data.success) imported++;
      } catch {}
    }
    flash(`Imported ${imported} vendor(s)!`);
    await loadVendors();
  };

  const filtered = vendors.filter((v) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.phone.includes(q) ||
      (v.contact_person || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (vendorFilter === 'discount') return (v.discount_percent || 0) > 0;
    if (vendorFilter === 'orders') return (v.total_orders || 0) > 0;
    return true;
  });

  const selectedCount = filtered.filter((v) => selectedIds[v.id]).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Store className="w-5 h-5 text-emerald-600" />
            <span>Mart Vendors &amp; Bulk Order Discounts</span>
          </h2>
          <p className="text-xs text-slate-500">
            Manage B2B/bulk grocery &amp; mart vendors, their order history, and custom bulk discount percentages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusMsg && (
            <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
              {statusMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => { resetForm(); setIsDrawerOpen(true); }}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Vendor</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
            <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
          </label>
        </div>
      </div>

      <RightSideDrawer
        isOpen={isDrawerOpen}
        title={editingId ? 'Edit Vendor' : 'Add New Mart Vendor'}
        onClose={() => setIsDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Vendor / Business Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Andaman Fresh Mart"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit phone"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email (optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vendor@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">GST Number (optional)</label>
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                placeholder="GSTIN"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Bulk Discount (%)</label>
              <input
                type="number"
                step="0.5"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Total Orders</label>
              <input
                type="number"
                value={totalOrders}
                onChange={(e) => setTotalOrders(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Order Value (₹)</label>
              <input
                type="number"
                step="0.01"
                value={totalOrderValue}
                onChange={(e) => setTotalOrderValue(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Bulk Terms</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Payment terms, delivery schedule..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{editingId ? "Update Vendor" : "Add Vendor"}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => { resetForm(); setIsDrawerOpen(false); }}
                className="px-4 py-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </RightSideDrawer>

      {/* 3 Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'vendors' as const, label: `Mart Vendors (${vendors.length})` },
          { id: 'stock' as const, label: 'Stock Inventory' },
          { id: 'raw' as const, label: 'Vendor Raw Products' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === t.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'vendors' && (
      <>
      {/* Search & Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendors..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white text-slate-700"
          >
            <option value="all">All Vendors</option>
            <option value="discount">With Discount (&gt;0%)</option>
            <option value="orders">With Orders (&gt;0)</option>
          </select>
          <ViewToggle viewMode={viewMode} onChange={setViewMode} />
          {selectedCount > 0 && (
          <button
            type="button"
            onClick={handleBulkDelete}
            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Selected ({selectedCount})</span>
          </button>
        )}
        </div>
      </div>

      {/* Vendor List / Table */}
      {viewMode === 'table' ? (
        <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-2 w-6"></th>
                <th className="py-2 pr-3">Vendor Name</th>
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Phone</th>
                <th className="py-2 pr-3">Discount</th>
                <th className="py-2 pr-3">Orders</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-2">
                    <input
                      type="checkbox"
                      checked={!!selectedIds[v.id]}
                      onChange={(e) => setSelectedIds((prev) => ({ ...prev, [v.id]: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                  </td>
                  <td className="py-2.5 pr-3 font-bold text-slate-900">{v.name}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{v.contact_person || '-'}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-600">+91 {v.phone}</td>
                  <td className="py-2.5 pr-3 font-bold text-emerald-700">{v.discount_percent}%</td>
                  <td className="py-2.5 pr-3">{v.total_orders} (₹{v.total_order_value})</td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                    <button type="button" onClick={() => startEdit(v)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleDelete(v.id)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {loading ? (
          <p className="text-xs text-slate-500">Loading vendors...</p>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-slate-500">No vendors found.</p>
        ) : (
          filtered.map((v) => (
            <div
              key={v.id}
              className="flex items-start justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={!!selectedIds[v.id]}
                  onChange={(e) => setSelectedIds((prev) => ({ ...prev, [v.id]: e.target.checked }))}
                  className="mt-1 rounded border-slate-300"
                />
                <div>
                  <p className="text-sm font-black text-slate-900">{v.name}</p>
                  <p className="text-xs text-slate-500">
                    {v.contact_person ? `${v.contact_person} • ` : ''}+91 {v.phone}
                  </p>
                  <p className="text-xs text-emerald-700 font-bold mt-1">
                    Bulk Discount: {v.discount_percent}% • {v.total_orders} orders (₹{v.total_order_value})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(v)}
                  className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 hover:text-amber-600"
                  title="Edit"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v.id)}
                  className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 hover:text-red-600"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      )}
      </>
      )}

      {subTab === 'stock' && <AdminStockAndProcurement vendors={vendors} section="stock" />}
      {subTab === 'raw' && <AdminStockAndProcurement vendors={vendors} section="raw" />}

      <ConfirmModal
        isOpen={modalState.isOpen}
        title="Confirm Delete"
        message={modalState.message}
        confirmLabel="Delete"
        onConfirm={modalState.onConfirm}
        onCancel={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
