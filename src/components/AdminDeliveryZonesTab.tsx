import React, { useEffect, useState } from 'react';
import { MapPin, Plus, Trash2, Edit2, Check } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { RightSideDrawer } from './RightSideDrawer';
import { ViewToggle } from './ViewToggle';

export interface DeliveryZone {
  id: string;
  pincode: string;
  area_name: string;
  max_km: number;
  delivery_fee: number;
  min_order_amount?: number;
  free_delivery_above: number;
  is_active: number;
}

export const AdminDeliveryZonesTab: React.FC = () => {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [pincode, setPincode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [maxKm, setMaxKm] = useState('5');
  const [deliveryFee, setDeliveryFee] = useState('30');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [freeAbove, setFreeAbove] = useState('499');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'table'>('list');
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, message: '', onConfirm: () => {} });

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

  const loadZones = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/delivery-zones');
      const data = await res.json();
      if (data.success && Array.isArray(data.zones)) {
        setZones(data.zones);
      }
    } catch (err) {
      console.error('Failed to load delivery zones:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadZones();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setPincode('');
    setAreaName('');
    setMaxKm('5');
    setDeliveryFee('30');
    setMinOrderAmount('0');
    setFreeAbove('499');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pincode.trim() || !areaName.trim()) return;
    try {
      const url = editingId ? `/api/delivery-zones/${editingId}` : '/api/delivery-zones';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          pincode: pincode.trim(),
          area_name: areaName.trim(),
          max_km: Number(maxKm || 5),
          delivery_fee: Number(deliveryFee || 0),
          min_order_amount: Number(minOrderAmount || 0),
          free_delivery_above: Number(freeAbove || 0),
          is_active: 1,
        }),
      });
      const data = await res.json();
      if (data.success) {
        flash(editingId ? 'Delivery zone updated!' : 'Delivery zone added!');
        resetForm();
        setIsDrawerOpen(false);
        await loadZones();
      } else {
        flash(data.error || 'Failed to save zone');
      }
    } catch {
      flash('Network error saving zone');
    }
  };

  const startEdit = (z: DeliveryZone) => {
    setEditingId(z.id);
    setPincode(z.pincode);
    setAreaName(z.area_name);
    setMaxKm(String(z.max_km));
    setDeliveryFee(String(z.delivery_fee));
    setMinOrderAmount(String(z.min_order_amount ?? 0));
    setFreeAbove(String(z.free_delivery_above));
    setIsDrawerOpen(true);
  };

  const handleDelete = (id: string) => {
    setModalState({
      isOpen: true,
      message: 'Delete this delivery pin code zone?',
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/delivery-zones/${id}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          const data = await res.json();
          if (data.success) {
            flash('Delivery zone deleted');
            await loadZones();
          }
        } catch {
          flash('Failed to delete zone');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-600" />
            <span>Delivery Locations, Pin Codes &amp; KM Range</span>
          </h2>
          <p className="text-xs text-slate-500">
            Configure serviceable pin codes, area names, distance in km, per-pin delivery fees, and free delivery order thresholds.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {statusMsg && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
              {statusMsg}
            </div>
          )}
          <button
            type="button"
            onClick={() => { resetForm(); setIsDrawerOpen(true); }}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Delivery Zone</span>
          </button>
        </div>
      </div>

      <RightSideDrawer
        isOpen={isDrawerOpen}
        title={editingId ? 'Edit Delivery Zone' : 'Add New Delivery Pin Code'}
        onClose={() => setIsDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Pin Code *</label>
            <input
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="e.g. 744101"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-amber-500"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Area Name *</label>
            <input
              type="text"
              value={areaName}
              onChange={(e) => setAreaName(e.target.value)}
              placeholder="e.g. Aberdeen Bazaar"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-500"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Range (km) *</label>
              <input
                type="number"
                step="0.5"
                value={maxKm}
                onChange={(e) => setMaxKm(e.target.value)}
                placeholder="5"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Delivery Fee (₹) *</label>
              <input
                type="number"
                step="1"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                placeholder="30"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-500"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Min Order Price (₹)</label>
              <input
                type="number"
                step="1"
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Free Delivery Above (₹) *</label>
              <input
                type="number"
                step="1"
                value={freeAbove}
                onChange={(e) => setFreeAbove(e.target.value)}
                placeholder="499"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-500"
                required
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{editingId ? "Update Zone" : "Add Delivery Zone"}</span>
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

      {/* Zones List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-800">
            Configured Delivery Zones ({zones.length})
          </h3>
          <ViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>
        {loading ? (
          <p className="text-xs text-slate-500">Loading delivery zones...</p>
        ) : zones.length === 0 ? (
          <p className="text-xs text-slate-500">No pin codes configured yet. Add your first delivery zone above.</p>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Pin Code</th>
                  <th className="py-2 pr-3">Area</th>
                  <th className="py-2 pr-3">Range</th>
                  <th className="py-2 pr-3">Fee</th>
                  <th className="py-2 pr-3">Min Order</th>
                  <th className="py-2 pr-3">Free Above</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {zones.map((z) => (
                  <tr key={z.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-700">{z.pincode}</td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{z.area_name}</td>
                    <td className="py-2.5 pr-3">{z.max_km} km</td>
                    <td className="py-2.5 pr-3">₹{z.delivery_fee}</td>
                    <td className="py-2.5 pr-3">₹{z.min_order_amount ?? 0}</td>
                    <td className="py-2.5 pr-3 text-emerald-700 font-bold">₹{z.free_delivery_above}</td>
                    <td className="py-2.5 text-right space-x-1">
                      <button type="button" onClick={() => startEdit(z)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleDelete(z.id)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div>
                  <p className="text-sm font-black text-slate-900">
                    <span className="font-mono text-amber-700">{z.pincode}</span> — {z.area_name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Up to <strong>{z.max_km} km</strong> • Fee: <strong>₹{z.delivery_fee}</strong> • Min Order: <strong>₹{z.min_order_amount ?? 0}</strong> • Free above <strong>₹{z.free_delivery_above}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(z)}
                    className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-amber-600"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(z.id)}
                    className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-red-600"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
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
