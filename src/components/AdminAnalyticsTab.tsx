import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, IndianRupee, ShoppingBag, Users, CheckCircle2, Clock, RefreshCw } from 'lucide-react';

export const AdminAnalyticsTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('mrbun_token') || '';
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [oRes, uRes] = await Promise.all([
        fetch('/api/orders', { headers: getAuthHeaders() }),
        fetch('/api/users', { headers: getAuthHeaders() }),
      ]);
      const oData = await oRes.json();
      const uData = await uRes.json();
      if (oData.success && Array.isArray(oData.orders)) setOrders(oData.orders);
      if (uData.success && Array.isArray(uData.users)) setUsers(uData.users);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const stats = useMemo(() => {
    const validOrders = orders.filter((o) => (o.status || '').toLowerCase() !== 'cancelled');
    const totalRevenue = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const avgOrderValue = validOrders.length > 0 ? totalRevenue / validOrders.length : 0;
    const completedCount = orders.filter((o) => (o.status || '').toLowerCase() === 'delivered').length;
    const activeCount = orders.filter((o) =>
      ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'].includes((o.status || '').toLowerCase())
    ).length;

    const statusCounts: Record<string, number> = {};
    orders.forEach((o) => {
      const st = (o.status || 'pending').toLowerCase();
      statusCounts[st] = (statusCounts[st] || 0) + 1;
    });

    const itemCounts: Record<string, { name: string; qty: number; rev: number }> = {};
    validOrders.forEach((o) => {
      const items = Array.isArray(o.items) ? o.items : [];
      items.forEach((it: any) => {
        const name = it.product?.name || it.name || 'Item';
        if (!itemCounts[name]) itemCounts[name] = { name, qty: 0, rev: 0 };
        itemCounts[name].qty += Number(it.quantity || 1);
        itemCounts[name].rev += Number(it.totalPrice || it.price || 0);
      });
    });

    const topItems = Object.values(itemCounts)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    return {
      totalRevenue,
      totalOrders: orders.length,
      avgOrderValue,
      completedCount,
      activeCount,
      statusCounts,
      topItems,
    };
  }, [orders]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-amber-600" />
            <span>App Performance &amp; Analytics</span>
          </h2>
          <p className="text-xs text-slate-500">Real-time revenue, order conversion, top-selling items, and customer growth.</p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <IndianRupee className="w-3.5 h-3.5 text-emerald-600" /> Total Revenue
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{stats.totalRevenue.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-600" /> Total Orders
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalOrders}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Avg: ₹{stats.avgOrderValue.toFixed(0)} / order</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-blue-600" /> Active / Delivered
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {stats.activeCount} / <span className="text-emerald-600">{stats.completedCount}</span>
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-purple-600" /> Registered Users
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{users.length}</p>
        </div>
      </div>

      {/* Status Breakdown & Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h3 className="text-sm font-black text-slate-900">Order Status Breakdown</h3>
          {Object.keys(stats.statusCounts).length === 0 ? (
            <p className="text-xs text-slate-500">No orders yet.</p>
          ) : (
            <div className="space-y-2.5">
              {Object.entries(stats.statusCounts).map(([status, count]) => {
                const pct = stats.totalOrders > 0 ? Math.round((count / stats.totalOrders) * 100) : 0;
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="capitalize text-slate-700">{status.replace(/_/g, ' ')}</span>
                      <span className="text-slate-900">{count} ({pct}%)</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Top Selling Items</span>
          </h3>
          {stats.topItems.length === 0 ? (
            <p className="text-xs text-slate-500">No item sales recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.topItems.map((it, idx) => (
                <div key={it.name} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="font-bold text-slate-900">
                    #{idx + 1} {it.name}
                  </span>
                  <span className="font-black text-emerald-700">
                    {it.qty} sold • ₹{it.rev.toFixed(0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
