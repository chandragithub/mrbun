import React, { useEffect, useMemo, useState } from 'react';
import { Users, Search, MessageCircle, RefreshCw, IndianRupee, ShoppingBag, AlertCircle, Download, Upload, Trash2, Mail, Send } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';

interface UserRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role?: string;
  created_at?: string;
}

interface OrderRecord {
  id: string;
  customerName?: string;
  customerPhone?: string;
  total: number;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  createdAt?: string;
}

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery']);

export const AdminCustomersTab: React.FC = () => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [liveSessions, setLiveSessions] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refundedIds, setRefundedIds] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [promoSubject, setPromoSubject] = useState('Special Offer from Mr Bun & Brew!');
  const [promoMessage, setPromoMessage] = useState('Hi! Enjoy fresh sourdough pizzas, brioche burgers & mart essentials with exclusive discounts today at Mr Bun & Brew!');
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    mode: 'confirm' | 'alert';
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, mode: 'confirm', message: '', onConfirm: () => {} });

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('mrbun_token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, oRes, sRes] = await Promise.all([
        fetch('/api/users', { headers: getAuthHeaders() }),
        fetch('/api/orders', { headers: getAuthHeaders() }),
        fetch('/api/cart-presence', { headers: getAuthHeaders() }),
      ]);
      const uData = await uRes.json();
      const oData = await oRes.json();
      const sData = await sRes.json().catch(() => ({}));
      if (uData.success && Array.isArray(uData.users)) setUsers(uData.users);
      if (oData.success && Array.isArray(oData.orders)) setOrders(oData.orders);
      if (sData.success && Array.isArray(sData.sessions)) setLiveSessions(sData.sessions);
    } catch (err) {
      console.error('Failed to load customers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const customerSummaries = useMemo(() => {
    const byPhone = new Map<string, { user: UserRecord; orders: OrderRecord[] }>();

    users.forEach((u) => {
      const phone = (u.phone || '').replace(/\D/g, '').slice(-10);
      if (phone) byPhone.set(phone, { user: u, orders: [] });
    });

    orders.forEach((o) => {
      const phone = (o.customerPhone || '').replace(/\D/g, '').slice(-10);
      if (!phone) return;
      if (!byPhone.has(phone)) {
        byPhone.set(phone, {
          user: { id: `guest-${phone}`, name: o.customerName || 'Guest Customer', phone },
          orders: [],
        });
      }
      byPhone.get(phone)!.orders.push(o);
    });

    const list = Array.from(byPhone.values()).map(({ user, orders: custOrders }) => {
      const totalValue = custOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + Number(o.total || 0), 0);
      const activeOrder = custOrders.find((o) => ACTIVE_STATUSES.has((o.status || '').toLowerCase()));
      const cancelledPaidOrder = custOrders.find(
        (o) =>
          (o.status || '').toLowerCase() === 'cancelled' &&
          (o.paymentStatus === 'paid' ||
            (o.paymentMethod || '').toLowerCase().includes('upi') ||
            (o.paymentMethod || '').toLowerCase().includes('cashfree'))
      );
      return {
        user,
        orderCount: custOrders.length,
        totalValue,
        activeOrder,
        cancelledPaidOrder,
      };
    });

    const q = search.trim().toLowerCase();
    return list
      .filter(
        (c) =>
          !q ||
          (c.user.name || '').toLowerCase().includes(q) ||
          (c.user.phone || '').includes(q) ||
          (c.user.email || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [users, orders, search]);

  const openWhatsApp = (phone: string, text: string) => {
    const clean = phone.replace(/\D/g, '').slice(-10);
    window.open(`https://wa.me/91${clean}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleInitiateRefundAndNotify = (order: OrderRecord, customerName: string, phone: string) => {
    setRefundedIds((prev) => ({ ...prev, [order.id]: true }));
    const msg = `Hi ${customerName}, your Mr Bun & Brew order #${order.id} (₹${order.total}) was cancelled. Since it was paid via ${order.paymentMethod || 'UPI/Cashfree'}, we have initiated your refund as per our Refund Policy. It will reflect in 3-5 business days.`;
    openWhatsApp(phone, msg);
  };

  const handleExportCsv = () => {
    const headers = ['Name', 'Phone', 'Email', 'Orders', 'TotalValue'];
    const rows = customerSummaries.map((c) => [
      `"${(c.user.name || '').replace(/"/g, '""')}"`,
      `"${c.user.phone || ''}"`,
      `"${c.user.email || ''}"`,
      c.orderCount,
      c.totalValue.toFixed(0),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrbun-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkUploadCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let imported = 0;
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      if (i === 0 && cols[0].toLowerCase() === 'name') continue;
      const [name, phone, email] = cols;
      if (!name || !phone) continue;
      try {
        const res = await fetch('/api/users/register', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ name, phone, email: email || '', password: `MrBun@${phone.slice(-4)}` }),
        });
        const data = await res.json();
        if (data.success) imported++;
      } catch {}
    }
    setModalState({
      isOpen: true,
      mode: 'alert',
      message: `Bulk upload complete: ${imported} customers imported.`,
      onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
    });
    await loadData();
  };

  const handleDeleteUser = (userId: string, name: string) => {
    if (userId.startsWith('guest-')) {
      setModalState({
        isOpen: true,
        mode: 'alert',
        message: 'Guest order records cannot be deleted here.',
        onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
      });
      return;
    }
    setModalState({
      isOpen: true,
      mode: 'confirm',
      message: `Delete customer "${name}"?`,
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/users/${userId}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          const data = await res.json();
          if (data.success) await loadData();
        } catch {}
      },
    });
  };

  const selectableIds = customerSummaries
    .map((c) => c.user.id)
    .filter((id) => !id.startsWith('guest-'));

  const selectedCount = selectableIds.filter((id) => selectedIds[id]).length;

  const toggleSelectAll = () => {
    if (selectedCount === selectableIds.length && selectableIds.length > 0) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      selectableIds.forEach((id) => {
        next[id] = true;
      });
      setSelectedIds(next);
    }
  };

  const handleBulkDelete = () => {
    const idsToDelete = selectableIds.filter((id) => selectedIds[id]);
    if (idsToDelete.length === 0) return;
    setModalState({
      isOpen: true,
      mode: 'confirm',
      message: `Delete ${idsToDelete.length} selected customer(s)?`,
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        for (const id of idsToDelete) {
          try {
            await fetch(`/api/users/${id}`, {
              method: 'DELETE',
              headers: getAuthHeaders(),
            });
          } catch {}
        }
        setSelectedIds({});
        await loadData();
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Bulk Promotional Campaign (Email & Phone/WhatsApp) */}
      <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-3 shadow-sm">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-amber-600" />
          <span>Bulk Promotional Message (Email &amp; Phone)</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={promoSubject}
            onChange={(e) => setPromoSubject(e.target.value)}
            placeholder="Email Subject"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPromoSubject('🍔 Café Special Offer at Mr Bun & Brew!');
                setPromoMessage('Hi! Order fresh sourdough pizzas, smash burgers & mocktails today at Mr Bun & Brew!');
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold"
            >
              Café Template
            </button>
            <button
              type="button"
              onClick={() => {
                setPromoSubject('🛒 Mart & Grocery Deals at Mr Bun!');
                setPromoMessage('Hi! Fresh buns, cool drinks, frozen items & groceries are now available on Mr Bun Mart!');
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
            >
              Mart Template
            </button>
          </div>
        </div>
        <textarea
          value={promoMessage}
          onChange={(e) => setPromoMessage(e.target.value)}
          rows={2}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
          placeholder="Write your promotional message..."
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const targets = selectedCount > 0
                ? customerSummaries.filter((c) => selectedIds[c.user.id])
                : customerSummaries;
              const emails = targets.map((c) => c.user.email).filter(Boolean);
              if (emails.length === 0) {
                setModalState({
                  isOpen: true,
                  mode: 'alert',
                  message: 'No customer email addresses found in the selected list.',
                  onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
                });
                return;
              }
              window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(promoSubject)}&body=${encodeURIComponent(promoMessage)}`;
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Send Bulk Email ({selectedCount > 0 ? `${selectedCount} selected` : 'All'})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const targets = selectedCount > 0
                ? customerSummaries.filter((c) => selectedIds[c.user.id])
                : customerSummaries;
              const phones = targets.map((c) => c.user.phone).filter(Boolean);
              if (phones.length === 0) return;
              navigator.clipboard?.writeText(phones.join(', '));
              openWhatsApp(phones[0], promoMessage);
              setModalState({
                isOpen: true,
                mode: 'alert',
                message: `Copied ${phones.length} phone number(s) to clipboard and opened WhatsApp for the first recipient.`,
                onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
              });
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Bulk WhatsApp / Copy Phones ({selectedCount > 0 ? `${selectedCount} selected` : 'All'})</span>
          </button>
        </div>
      </div>

      {/* Live Logged-In Users & Active Carts */}
      {liveSessions.length > 0 && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Logged-In Users &amp; Active Carts ({liveSessions.length})</span>
            </h3>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/cart-presence', { method: 'DELETE', headers: getAuthHeaders() });
                await loadData();
              }}
              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold"
            >
              Clear All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {liveSessions.map((s) => {
              let cartItems: any[] = [];
              try { cartItems = JSON.parse(s.cart_items_json || '[]'); } catch {}
              return (
                <div key={s.session_key} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">
                      {s.user_name || 'Guest'} {s.user_phone ? `(+91 ${s.user_phone})` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.is_logged_in ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {s.is_logged_in ? 'Logged In' : 'Guest'}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/cart-presence/${encodeURIComponent(s.session_key)}`, {
                            method: 'DELETE',
                            headers: getAuthHeaders(),
                          });
                          await loadData();
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {cartItems.length > 0 ? (
                    <div className="text-xs text-slate-600">
                      <span className="font-bold text-amber-700">Cart (₹{s.cart_total || 0}): </span>
                      {cartItems.map((ci, idx) => `${ci.name} ×${ci.quantity}`).join(', ')}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Cart is empty</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-600" />
            <span>Customers, Order Value &amp; Promotions</span>
          </h2>
          <p className="text-xs text-slate-500">
            View logged-in &amp; guest customers, lifetime order value, active orders, UPI/Cashfree refunds, and send Café/Mart promotions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            <span>Bulk Upload CSV</span>
            <input type="file" accept=".csv" onChange={handleBulkUploadCsv} className="hidden" />
          </label>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Bulk Promotional Campaign (Email & Phone/WhatsApp) */}
      <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-3 shadow-sm">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-amber-600" />
          <span>Bulk Promotional Message (Email &amp; Phone)</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={promoSubject}
            onChange={(e) => setPromoSubject(e.target.value)}
            placeholder="Email Subject"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPromoSubject('🍔 Café Special Offer at Mr Bun & Brew!');
                setPromoMessage('Hi! Order fresh sourdough pizzas, smash burgers & mocktails today at Mr Bun & Brew!');
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold"
            >
              Café Template
            </button>
            <button
              type="button"
              onClick={() => {
                setPromoSubject('🛒 Mart & Grocery Deals at Mr Bun!');
                setPromoMessage('Hi! Fresh buns, cool drinks, frozen items & groceries are now available on Mr Bun Mart!');
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
            >
              Mart Template
            </button>
          </div>
        </div>
        <textarea
          value={promoMessage}
          onChange={(e) => setPromoMessage(e.target.value)}
          rows={2}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
          placeholder="Write your promotional message..."
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const targets = selectedCount > 0
                ? customerSummaries.filter((c) => selectedIds[c.user.id])
                : customerSummaries;
              const emails = targets.map((c) => c.user.email).filter(Boolean);
              if (emails.length === 0) {
                setModalState({
                  isOpen: true,
                  mode: 'alert',
                  message: 'No customer email addresses found in the selected list.',
                  onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
                });
                return;
              }
              window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(promoSubject)}&body=${encodeURIComponent(promoMessage)}`;
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Send Bulk Email ({selectedCount > 0 ? `${selectedCount} selected` : 'All'})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const targets = selectedCount > 0
                ? customerSummaries.filter((c) => selectedIds[c.user.id])
                : customerSummaries;
              const phones = targets.map((c) => c.user.phone).filter(Boolean);
              if (phones.length === 0) return;
              navigator.clipboard?.writeText(phones.join(', '));
              openWhatsApp(phones[0], promoMessage);
              setModalState({
                isOpen: true,
                mode: 'alert',
                message: `Copied ${phones.length} phone number(s) to clipboard and opened WhatsApp for the first recipient.`,
                onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
              });
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Bulk WhatsApp / Copy Phones ({selectedCount > 0 ? `${selectedCount} selected` : 'All'})</span>
          </button>
        </div>
      </div>

      {/* Live Logged-In Users & Active Carts */}
      {liveSessions.length > 0 && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Logged-In Users &amp; Active Carts ({liveSessions.length})</span>
            </h3>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/cart-presence', { method: 'DELETE', headers: getAuthHeaders() });
                await loadData();
              }}
              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold"
            >
              Clear All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {liveSessions.map((s) => {
              let cartItems: any[] = [];
              try { cartItems = JSON.parse(s.cart_items_json || '[]'); } catch {}
              return (
                <div key={s.session_key} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">
                      {s.user_name || 'Guest'} {s.user_phone ? `(+91 ${s.user_phone})` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.is_logged_in ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {s.is_logged_in ? 'Logged In' : 'Guest'}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/cart-presence/${encodeURIComponent(s.session_key)}`, {
                            method: 'DELETE',
                            headers: getAuthHeaders(),
                          });
                          await loadData();
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {cartItems.length > 0 ? (
                    <div className="text-xs text-slate-600">
                      <span className="font-bold text-amber-700">Cart (₹{s.cart_total || 0}): </span>
                      {cartItems.map((ci, idx) => `${ci.name} ×${ci.quantity}`).join(', ')}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Cart is empty</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer by name, phone, or email..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        {selectableIds.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedCount === selectableIds.length && selectableIds.length > 0}
                onChange={toggleSelectAll}
                className="rounded border-slate-300"
              />
              <span>Select All ({selectableIds.length})</span>
            </label>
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
        )}
      </div>

      {loading ? (
        <p className="text-xs text-slate-500">Loading customer records...</p>
      ) : customerSummaries.length === 0 ? (
        <p className="text-xs text-slate-500">No customers found.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customerSummaries.map(({ user, orderCount, totalValue, activeOrder, cancelledPaidOrder }) => (
            <div
              key={user.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {!user.id.startsWith('guest-') && (
                    <input
                      type="checkbox"
                      checked={!!selectedIds[user.id]}
                      onChange={(e) =>
                        setSelectedIds((prev) => ({ ...prev, [user.id]: e.target.checked }))
                      }
                      className="mt-1 rounded border-slate-300"
                    />
                  )}
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{user.name || 'Customer'}</h3>
                    <p className="text-xs text-slate-500 font-mono">
                      +91 {user.phone} {user.email ? `• ${user.email}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="text-right">
                    <p className="text-sm font-black text-emerald-700 flex items-center justify-end gap-0.5">
                      <IndianRupee className="w-3.5 h-3.5" />
                      <span>{totalValue.toFixed(0)}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">{orderCount} orders</p>
                  </div>
                  {!user.id.startsWith('guest-') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(user.id, user.name)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      title="Delete user"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {activeOrder && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-900">
                    Active: #{activeOrder.id} ({activeOrder.status}) — ₹{activeOrder.total}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsApp(
                        user.phone,
                        `Hi ${user.name}, update on your Mr Bun & Brew order #${activeOrder.id}: Current status is ${activeOrder.status.toUpperCase()}.`
                      )
                    }
                    className="text-amber-800 hover:underline font-bold shrink-0"
                  >
                    Notify
                  </button>
                </div>
              )}

              {cancelledPaidOrder && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs flex items-center justify-between gap-2">
                  <span className="font-bold text-red-800 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Cancelled Paid Order #{cancelledPaidOrder.id} (₹{cancelledPaidOrder.total})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleInitiateRefundAndNotify(cancelledPaidOrder, user.name, user.phone)}
                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shrink-0"
                  >
                    {refundedIds[cancelledPaidOrder.id] ? 'Refund Notified ✓' : 'Initiate Refund & Notify'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    openWhatsApp(
                      user.phone,
                      `Hi ${user.name}! 🍔 Craving something fresh? Check out today's Café specials & offers at Mr Bun & Brew!`
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Promote Café</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openWhatsApp(
                      user.phone,
                      `Hi ${user.name}! 🛒 Fresh buns, cool drinks, frozen items & groceries are now available on Mr Bun Mart!`
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold flex items-center gap-1"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Promote Mart</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <ConfirmModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        title={modalState.mode === 'confirm' ? 'Confirm Delete' : 'Notice'}
        message={modalState.message}
        confirmLabel="Delete"
        onConfirm={modalState.onConfirm}
        onCancel={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
