import React, { useEffect, useState } from 'react';
import { Package, Plus, Trash2, MessageCircle, AlertTriangle } from 'lucide-react';
import { MartVendor } from './AdminVendorsTab';

interface StockItem {
  id: string;
  item_name: string;
  category: string;
  quantity: number;
  unit: string;
  min_threshold: number;
}

interface VendorRawProduct {
  id: string;
  vendor_id: string;
  vendor_name: string;
  product_name: string;
  unit: string;
  unit_price: number;
  min_order_qty: number;
}

export const AdminStockAndProcurement: React.FC<{ vendors: MartVendor[]; section?: 'stock' | 'raw' | 'all' }> = ({ vendors, section = 'all' }) => {
  const [stock, setStock] = useState<StockItem[]>([]);
  const [rawProducts, setRawProducts] = useState<VendorRawProduct[]>([]);

  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('');
  const [itemUnit, setItemUnit] = useState('kg');
  const [itemMin, setItemMin] = useState('5');

  const [selVendorId, setSelVendorId] = useState('');
  const [rawName, setRawName] = useState('');
  const [rawUnit, setRawUnit] = useState('kg');
  const [rawPrice, setRawPrice] = useState('');

  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('mrbun_token') || '';
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  const loadAll = async () => {
    try {
      const [sRes, rRes] = await Promise.all([
        fetch('/api/stock-inventory', { headers: getAuthHeaders() }),
        fetch('/api/vendor-raw-products', { headers: getAuthHeaders() }),
      ]);
      const sData = await sRes.json();
      const rData = await rRes.json();
      if (sData.success) setStock(sData.items || []);
      if (rData.success) setRawProducts(rData.products || []);
    } catch {}
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    await fetch('/api/stock-inventory', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        item_name: itemName.trim(),
        quantity: Number(itemQty || 0),
        unit: itemUnit,
        min_threshold: Number(itemMin || 5),
      }),
    });
    setItemName('');
    setItemQty('');
    await loadAll();
  };

  const handleAddRawProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = vendors.find((x) => x.id === selVendorId);
    if (!v || !rawName.trim()) return;
    await fetch('/api/vendor-raw-products', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        vendor_id: v.id,
        vendor_name: v.name,
        product_name: rawName.trim(),
        unit: rawUnit,
        unit_price: Number(rawPrice || 0),
      }),
    });
    setRawName('');
    setRawPrice('');
    await loadAll();
  };

  const orderFromVendor = (rp: VendorRawProduct) => {
    const v = vendors.find((x) => x.id === rp.vendor_id);
    const phone = (v?.phone || '').replace(/\D/g, '').slice(-10);
    if (!phone) return;
    const msg = `Hi ${v?.name}, we would like to order ${rp.product_name} (${rp.unit} @ ₹${rp.unit_price}) from Mr Bun & Brew.`;
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Stock Inventory */}
      {(section === 'all' || section === 'stock') && (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Package className="w-4 h-4 text-amber-600" />
          <span>Stock Inventory ({stock.length})</span>
        </h3>
        <form onSubmit={handleAddStock} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Item (e.g. Mozzarella Cheese)"
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
            required
          />
          <input
            type="number"
            step="0.1"
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
            placeholder="Qty"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
            required
          />
          <select value={itemUnit} onChange={(e) => setItemUnit(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
            <option value="kg">kg</option>
            <option value="ltr">ltr</option>
            <option value="pc">pc</option>
            <option value="pack">pack</option>
          </select>
          <button type="submit" className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Stock
          </button>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {stock.map((s) => {
            const isLow = s.quantity <= s.min_threshold;
            return (
              <div key={s.id} className={`p-3 rounded-xl border flex items-center justify-between ${isLow ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                <div>
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                    {isLow && <AlertTriangle className="w-3.5 h-3.5 text-red-600" />}
                    <span>{s.item_name}</span>
                  </p>
                  <p className="text-[11px] text-slate-600">{s.quantity} {s.unit}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/stock-inventory/${s.id}`, { method: 'DELETE', headers: getAuthHeaders() });
                    loadAll();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Vendor Raw Products to Order From */}
      {(section === 'all' || section === 'raw') && (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <h3 className="text-sm font-black text-slate-900">Vendor Raw Products to Order From ({rawProducts.length})</h3>
        <form onSubmit={handleAddRawProduct} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <select value={selVendorId} onChange={(e) => setSelVendorId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white" required>
            <option value="">Select Vendor</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={rawName}
            onChange={(e) => setRawName(e.target.value)}
            placeholder="Raw Product (e.g. Burger Buns)"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
            required
          />
          <input
            type="number"
            step="0.01"
            value={rawPrice}
            onChange={(e) => setRawPrice(e.target.value)}
            placeholder="Price (₹)"
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
            required
          />
          <select value={rawUnit} onChange={(e) => setRawUnit(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
            <option value="kg">per kg</option>
            <option value="ltr">per ltr</option>
            <option value="pc">per pc</option>
            <option value="pack">per pack</option>
          </select>
          <button type="submit" className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Raw Item
          </button>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {rawProducts.map((rp) => (
            <div key={rp.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black text-slate-900">{rp.product_name} — ₹{rp.unit_price}/{rp.unit}</p>
                <p className="text-[11px] text-slate-500">Vendor: {rp.vendor_name}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => orderFromVendor(rp)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3" /> Order
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/vendor-raw-products/${rp.id}`, { method: 'DELETE', headers: getAuthHeaders() });
                    loadAll();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
};
