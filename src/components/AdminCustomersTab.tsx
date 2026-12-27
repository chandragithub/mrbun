import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  MessageCircle,
  RefreshCw,
  IndianRupee,
  ShoppingBag,
  AlertCircle,
  Download,
  Upload,
  Trash2,
  Mail,
  Send,
  Eye,
  CheckCircle2,
  Image as ImageIcon,
  Phone,
  Clock,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { resolveApiUrl } from '../utils/gpsLocation';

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

interface DeliveryLogItem {
  id: string;
  channel: 'Email' | 'WhatsApp';
  subject: string;
  recipients: number;
  status: 'Dispatched' | 'Opened in Client';
  timestamp: string;
}

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery']);

export const AdminCustomersTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'customers' | 'marketing'>('customers');
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [liveSessions, setLiveSessions] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refundedIds, setRefundedIds] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    mode: 'confirm' | 'alert';
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, mode: 'confirm', message: '', onConfirm: () => {} });

  // Marketing Zone state
  const [promoSubject, setPromoSubject] = useState('Special Offer from Mr Bun & Brew!');
  const [promoMessage, setPromoMessage] = useState(
    'Hi! Enjoy fresh sourdough pizzas, brioche burgers & mart essentials with exclusive discounts today at Mr Bun & Brew!'
  );
  const [promoImage, setPromoImage] = useState('');
  const [promoTheme, setPromoTheme] = useState<'amber' | 'emerald' | 'dark'>('amber');
  const [promoChannel, setPromoChannel] = useState<'email' | 'whatsapp'>('email');
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLogItem[]>([]);

  const getAuthHeaders = (): HeadersInit => {
    const token =
      localStorage.getItem('mrbun_auth_token_v1') ||
      localStorage.getItem('mrbun_token') ||
      localStorage.getItem('mrbun_auth_token') ||
      '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, oRes, sRes] = await Promise.all([
        fetch(resolveApiUrl('/api/users'), { headers: getAuthHeaders() }),
        fetch(resolveApiUrl('/api/orders'), { headers: getAuthHeaders() }),
        fetch(resolveApiUrl('/api/cart-presence'), { headers: getAuthHeaders() }),
      ]);
      const uData = await uRes.json();
      const oData = await oRes.json();
      const sData = await sRes.json().catch(() => ({}));
      if (uData.success && Array.isArray(uData.users)) setUsers(uData.users);
      if (oData.success && Array.isArray(oData.orders)) setOrders(oData.orders);
      if (sData.success && Array.isArray(sData.sessions)) {
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        const onlyLoggedInActive = sData.sessions.filter((s: any) => {
          if (!s.is_logged_in) return false;
          let parsedItems: any[] = [];
          try {
            parsedItems = JSON.parse(s.cart_items_json || '[]');
          } catch {}
          if (!Array.isArray(parsedItems) || parsedItems.length === 0) return false;
          if (s.last_seen) {
            const iso = String(s.last_seen).includes('T')
              ? s.last_seen
              : `${String(s.last_seen).replace(' ', 'T')}Z`;
            const ts = Date.parse(iso);
            if (!Number.isNaN(ts) && ts < cutoff) return false;
          }
          return true;
        });
        setLiveSessions(onlyLoggedInActive);
      }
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
      return { user, orderCount: custOrders.length, totalValue, activeOrder, cancelledPaidOrder };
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

  const selectableIds = customerSummaries
    .map((c) => c.user.id)
    .filter((id) => !id.startsWith('guest-'));

  const selectedCount = selectableIds.filter((id) => selectedIds[id]).length;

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

  const toggleSelectAll = () => {
    if (selectedCount === selectableIds.length && selectableIds.length > 0) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      selectableIds.forEach((id) => { next[id] = true; });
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
            await fetch(`/api/users/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
          } catch {}
        }
        setSelectedIds({});
        await loadData();
      },
    });
  };

  const logCampaign = (channel: 'Email' | 'WhatsApp', recipients: number) => {
    setDeliveryLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        channel,
        subject: promoSubject,
        recipients,
        status: 'Opened in Client',
        timestamp: new Date().toLocaleString('en-IN'),
      },
      ...prev,
    ]);
  };

  const sendCampaignEmail = () => {
    const targets = selectedCount > 0 ? customerSummaries.filter((c) => selectedIds[c.user.id]) : customerSummaries;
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
    const body = promoImage ? `${promoMessage}\n\nImage: ${promoImage}` : promoMessage;
    window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(promoSubject)}&body=${encodeURIComponent(body)}`;
    logCampaign('Email', emails.length);
  };

  const sendCampaignWhatsApp = () => {
    const targets = selectedCount > 0 ? customerSummaries.filter((c) => selectedIds[c.user.id]) : customerSummaries;
    const phones = targets.map((c) => c.user.phone).filter(Boolean);
    if (phones.length === 0) return;
    const text = promoImage ? `${promoSubject}\n\n${promoMessage}\n\n${promoImage}` : `${promoSubject}\n\n${promoMessage}`;
    navigator.clipboard?.writeText(phones.join(', '));
    openWhatsApp(phones[0], text);
    logCampaign('WhatsApp', phones.length);
    setModalState({
      isOpen: true,
      mode: 'alert',
      message: `Copied ${phones.length} phone number(s) to clipboard and opened WhatsApp for the first recipient.`,
      onConfirm: () => setModalState((prev) => ({ ...prev, isOpen: false })),
    });
  };

  const themeClasses =
    promoTheme === 'emerald'
      ? 'from-emerald-600 to-teal-700'
      : promoTheme === 'dark'
      ? 'from-slate-900 to-slate-800'
      : 'from-amber-500 to-orange-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-600" />
            <span>Customers &amp; Marketing Zone</span>
          </h2>
          <p className="text-xs text-slate-500">
            Manage customer details, active carts, UPI/Cashfree refunds, and customized Email &amp; WhatsApp promotions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportCsv} className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Upload CSV</span>
            <input type="file" accept=".csv" onChange={handleBulkUploadCsv} className="hidden" />
          </label>
          <button type="button" onClick={loadData} className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 2 Separate Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('customers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'customers' ? 'bg-slate-900 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          👥 Customers &amp; Orders ({customerSummaries.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('marketing')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'marketing' ? 'bg-amber-500 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          📣 Marketing Zone (Email &amp; WhatsApp)
        </button>
      </div>

      {subTab === 'marketing' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Composer */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-amber-600" />
                <span>Customize Campaign ({selectedCount > 0 ? `${selectedCount} selected` : `All ${customerSummaries.length}`})</span>
              </h3>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPromoChannel('email')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border ${promoChannel === 'email' ? 'bg-blue-50 border-blue-400 text-blue-800' : 'border-slate-200 text-slate-600'}`}
                >
                  <Mail className="w-3.5 h-3.5 inline mr-1" /> Email Theme
                </button>
                <button
                  type="button"
                  onClick={() => setPromoChannel('whatsapp')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border ${promoChannel === 'whatsapp' ? 'bg-emerald-50 border-emerald-400 text-emerald-800' : 'border-slate-200 text-slate-600'}`}
                >
                  <MessageCircle className="w-3.5 h-3.5 inline mr-1" /> WhatsApp Message
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Theme Color</label>
                <div className="flex gap-2">
                  {(['amber', 'emerald', 'dark'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPromoTheme(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border ${
                        promoTheme === t ? 'border-slate-900 bg-slate-100' : 'border-slate-200 text-slate-500'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subject / Headline</label>
                <input
                  type="text"
                  value={promoSubject}
                  onChange={(e) => setPromoSubject(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5" /> Banner Image URL (optional)
                </label>
                <input
                  type="url"
                  value={promoImage}
                  onChange={(e) => setPromoImage(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Message Content</label>
                <textarea
                  value={promoMessage}
                  onChange={(e) => setPromoMessage(e.target.value)}
                  rows={4}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={sendCampaignEmail} className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Send Email
                </button>
                <button type="button" onClick={sendCampaignWhatsApp} className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" /> Send WhatsApp
                </button>
              </div>
            </div>

            {/* Live Preview */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-600" />
                <span>Live {promoChannel === 'email' ? 'Email' : 'WhatsApp'} Preview</span>
              </h3>
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                <div className={`bg-gradient-to-r ${themeClasses} text-white p-4`}>
                  <p className="text-[10px] font-bold uppercase opacity-80">Mr Bun &amp; Brew</p>
                  <h4 className="text-base font-black mt-0.5">{promoSubject || 'Your Offer Headline'}</h4>
                </div>
                {promoImage && (
                  <img src={promoImage} alt="Campaign Banner" className="w-full h-40 object-cover bg-slate-100" />
                )}
                <div className="p-4 bg-white space-y-3">
                  <p className="text-xs text-slate-700 whitespace-pre-line">{promoMessage}</p>
                  <div className="inline-block px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold">
                    Order Now at mrbun.in
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Delivery Status Log */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Campaign Delivery Status ({deliveryLogs.length})</span>
            </h3>
            {deliveryLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No campaigns sent in this session yet.</p>
            ) : (
              <div className="space-y-2">
                {deliveryLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{log.channel}: {log.subject}</p>
                      <p className="text-[11px] text-slate-500">{log.timestamp} • {log.recipients} recipient(s)</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      {log.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Live Logged-In Users with Active Carts (24h Auto-Clear; Guests Excluded) */}
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live Logged-In Users &amp; Active Carts ({liveSessions.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>Only shows logged-in customers with active cart items to assist with ordering. Clears automatically after 24 hours.</span>
                </p>
              </div>
              {liveSessions.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(resolveApiUrl('/api/cart-presence'), { method: 'DELETE', headers: getAuthHeaders() });
                    await loadData();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold"
                >
                  Clear All
                </button>
              )}
            </div>

            {liveSessions.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                No logged-in customers currently have pending cart items (entries older than 24 hours clear automatically).
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {liveSessions.map((s) => {
                  let cartItems: any[] = [];
                  try { cartItems = JSON.parse(s.cart_items_json || '[]'); } catch {}
                  const itemListText = cartItems.map((ci) => `${ci.name} ×${ci.quantity}`).join(', ');
                  const cleanPhone = String(s.user_phone || '').replace(/\D/g, '').slice(-10);
                  const matchedCustomer = users.find(
                    (u) => u.id === s.user_id || (cleanPhone && (u.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone)
                  );
                  const email = s.user_email || matchedCustomer?.email || '';
                  const helpMsg = `Hi ${s.user_name || 'there'}, noticed you left ${itemListText} (₹${s.cart_total || 0}) in your Mr Bun & Brew cart! Would you like help completing your order or any combo deal?`;

                  return (
                    <div key={s.session_key} className="p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/30 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 truncate">
                            {s.user_name || 'Logged-In Customer'}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {cleanPhone ? `📞 +91 ${cleanPhone}` : 'No phone'}{email ? ` • ✉️ ${email}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Logged In
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(resolveApiUrl(`/api/cart-presence/${encodeURIComponent(s.session_key)}`), {
                                method: 'DELETE',
                                headers: getAuthHeaders(),
                              });
                              await loadData();
                            }}
                            className="p-1 text-slate-400 hover:text-red-600"
                            title="Remove cart entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <span className="font-extrabold text-amber-700">Cart (₹{Number(s.cart_total || 0).toLocaleString('en-IN')}): </span>
                        <span>{itemListText}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {cleanPhone.length >= 10 && (
                          <>
                            <button
                              type="button"
                              onClick={() => openWhatsApp(cleanPhone, helpMsg)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-white text-[11px] font-bold transition"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp Help</span>
                            </button>
                            <a
                              href={`tel:+91${cleanPhone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                          </>
                        )}
                        {email && (
                          <a
                            href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
                              'Need help with your Mr Bun & Brew order?'
                            )}&body=${encodeURIComponent(helpMsg)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition"
                          >
                            <Mail className="w-3 h-3" />
                            <span>Email</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search & Bulk Actions */}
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
                <div key={user.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {!user.id.startsWith('guest-') && (
                        <input
                          type="checkbox"
                          checked={!!selectedIds[user.id]}
                          onChange={(e) => setSelectedIds((prev) => ({ ...prev, [user.id]: e.target.checked }))}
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
                    {user.email && (
                      <a
                        href={`mailto:${user.email}?subject=${encodeURIComponent(promoSubject)}&body=${encodeURIComponent(promoMessage)}`}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </a>
                    )}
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
                      <span>WhatsApp Café</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsApp(
                          user.phone,
                          `Hi ${user.name}! 🛒 Fresh buns, cool drinks, frozen items & groceries are now available on Mr Bun Mart!`
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold flex items-center gap-1"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>WhatsApp Mart</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
