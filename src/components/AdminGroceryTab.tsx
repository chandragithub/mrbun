import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, ShoppingBag, Tag, Check, X, Upload, Image as ImageIcon } from 'lucide-react';
import { GroceryCategory, GroceryProduct } from '../pages/GroceryPage';
import { ConfirmModal } from './ConfirmModal';
import { RightSideDrawer } from './RightSideDrawer';
import { ViewToggle } from './ViewToggle';

const UNIT_OPTIONS = ['kg', 'g', 'pc', 'pack', 'ltr', 'ml', 'dozen', 'box'];

async function compressImageFile(file: File, maxDim = 800, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas not supported'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AdminGroceryTab: React.FC = () => {
  const [categories, setCategories] = useState<GroceryCategory[]>([]);
  const [products, setProducts] = useState<GroceryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Category form
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('🛒');

  // Product form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodOriginalPrice, setProdOriginalPrice] = useState('');
  const [prodQtyValue, setProdQtyValue] = useState('1');
  const [prodUnitType, setProdUnitType] = useState('pack');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [compressingImg, setCompressingImg] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCatDrawerOpen, setIsCatDrawerOpen] = useState(false);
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

  const loadData = async () => {
    setLoading(true);
    try {
      const [catRes, prodRes] = await Promise.all([
        fetch('/api/grocery-categories'),
        fetch('/api/grocery-products'),
      ]);
      const catData = await catRes.json();
      const prodData = await prodRes.json();
      if (catData.success && Array.isArray(catData.categories)) {
        setCategories(catData.categories);
        if (!prodCategory && catData.categories.length > 0) {
          setProdCategory(catData.categories[0].id);
        }
      }
      if (prodData.success && Array.isArray(prodData.products)) {
        setProducts(prodData.products);
      }
    } catch (err) {
      console.error('Failed to load grocery admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      const res = await fetch('/api/grocery-categories', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: catName.trim(), icon: catIcon || '🛒' }),
      });
      const data = await res.json();
      if (data.success) {
        setCatName('');
        setCatIcon('🛒');
        setIsCatDrawerOpen(false);
        flash('Category added!');
        await loadData();
      } else {
        flash(data.error || 'Failed to add category');
      }
    } catch {
      flash('Network error adding category');
    }
  };

  const handleDeleteCategory = (id: string) => {
    setModalState({
      isOpen: true,
      message: 'Delete this grocery category?',
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/grocery-categories/${id}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          const data = await res.json();
          if (data.success) {
            flash('Category deleted');
            await loadData();
          }
        } catch {
          flash('Failed to delete category');
        }
      },
    });
  };

  const resetProductForm = () => {
    setEditingId(null);
    setProdName('');
    setProdPrice('');
    setProdOriginalPrice('');
    setProdQtyValue('1');
    setProdUnitType('pack');
    setProdDesc('');
    setProdImage('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImg(true);
    try {
      const compressed = await compressImageFile(file, 800, 0.72);
      setProdImage(compressed);
      flash('Photo compressed & ready!');
    } catch {
      flash('Could not compress image');
    } finally {
      setCompressingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodCategory || !prodPrice) return;
    const combinedUnit = `${prodQtyValue.trim() || '1'} ${prodUnitType}`;
    const payload = {
      name: prodName.trim(),
      category: prodCategory,
      price: Number(prodPrice),
      original_price: prodOriginalPrice ? Number(prodOriginalPrice) : null,
      unit: combinedUnit,
      description: prodDesc.trim(),
      image:
        prodImage.trim() ||
        'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&auto=format&fit=crop',
      is_available: 1,
    };

    try {
      const url = editingId ? `/api/grocery-products/${editingId}` : '/api/grocery-products';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        flash(editingId ? 'Product updated!' : 'Product added!');
        resetProductForm();
        setIsDrawerOpen(false);
        await loadData();
      } else {
        flash(data.error || 'Failed to save product');
      }
    } catch {
      flash('Network error saving product');
    }
  };

  const startEditProduct = (p: GroceryProduct) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdPrice(String(p.price));
    setProdOriginalPrice(p.original_price ? String(p.original_price) : '');
    const parts = (p.unit || '1 pack').trim().split(/\s+/);
    if (parts.length >= 2 && UNIT_OPTIONS.includes(parts[1].toLowerCase())) {
      setProdQtyValue(parts[0]);
      setProdUnitType(parts[1].toLowerCase());
    } else {
      setProdQtyValue(parts[0] || '1');
      setProdUnitType('pack');
    }
    setProdDesc(p.description || '');
    setProdImage(p.image || '');
    setIsDrawerOpen(true);
  };

  const handleDeleteProduct = (id: string) => {
    setModalState({
      isOpen: true,
      message: 'Delete this grocery product?',
      onConfirm: async () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/grocery-products/${id}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          const data = await res.json();
          if (data.success) {
            flash('Product deleted');
            await loadData();
          }
        } catch {
          flash('Failed to delete product');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-600" />
            <span>Grocery, Bakery, Cool Drinks &amp; Frozen Mart</span>
          </h2>
          <p className="text-xs text-slate-500">
            Manage mart categories and products separately from your main restaurant menu.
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
            onClick={() => { resetProductForm(); setIsDrawerOpen(true); }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Mart Product</span>
          </button>
        </div>
      </div>

      {/* Category Management */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-emerald-600" />
            <span>Mart Categories ({categories.length})</span>
          </h3>
          <button
            type="button"
            onClick={() => setIsCatDrawerOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800"
            >
              <span>{c.icon}</span>
              <span>{c.name}</span>
              <button
                type="button"
                onClick={() => handleDeleteCategory(c.id)}
                className="text-slate-400 hover:text-red-600 transition"
                title="Delete category"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <RightSideDrawer
        isOpen={isCatDrawerOpen}
        title="Add Mart Category"
        onClose={() => setIsCatDrawerOpen(false)}
      >
        <form onSubmit={handleAddCategory} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={catIcon}
              onChange={(e) => setCatIcon(e.target.value)}
              placeholder="🛒"
              className="w-16 px-3 py-2 rounded-xl border border-slate-300 text-center text-sm"
              title="Emoji Icon"
            />
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category name (e.g. Frozen, Cool Drinks, Bakery)"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Save Category</span>
          </button>
        </form>
      </RightSideDrawer>

      <RightSideDrawer
        isOpen={isDrawerOpen}
        title={editingId ? 'Edit Mart Product' : 'Add New Mart Product'}
        onClose={() => setIsDrawerOpen(false)}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Product Name *</label>
            <input
              type="text"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="e.g. Brioche Burger Buns"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
            <select
              value={prodCategory}
              onChange={(e) => setProdCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500"
              required
            >
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Quantity *</label>
              <input
                type="text"
                value={prodQtyValue}
                onChange={(e) => setProdQtyValue(e.target.value)}
                placeholder="e.g. 1, 500, 6"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Unit *</label>
              <select
                value={prodUnitType}
                onChange={(e) => setProdUnitType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Actual Price / MRP (₹)</label>
              <input
                type="number"
                step="0.01"
                value={prodOriginalPrice}
                onChange={(e) => setProdOriginalPrice(e.target.value)}
                placeholder="e.g. 120"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Discounted Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="e.g. 99"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Product Photo (Auto-Compressed)</label>
            <div className="flex items-center gap-3">
              <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition">
                <Upload className="w-4 h-4 shrink-0" />
                <span>{compressingImg ? "Compressing..." : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {prodImage && (
                <img
                  src={prodImage}
                  alt="Preview"
                  className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Or Image URL (optional)</label>
            <input
              type="url"
              value={prodImage.startsWith("data:") ? "" : prodImage}
              onChange={(e) => setProdImage(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Freshly baked soft brioche burger buns, pack of 4"
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>{editingId ? "Update Product" : "Add Product"}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => { resetProductForm(); setIsDrawerOpen(false); }}
                className="px-4 py-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </RightSideDrawer>

      {/* Product List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-800">
            Mart Products ({products.length})
          </h3>
          <ViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>
        {loading ? (
          <p className="text-xs text-slate-500">Loading mart products...</p>
        ) : products.length === 0 ? (
          <p className="text-xs text-slate-500">No mart products added yet. Use the form above to add your first item.</p>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Qty / Unit</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-bold text-slate-900 flex items-center gap-2">
                      <img src={p.image} alt={p.name} className="w-8 h-8 rounded-lg object-cover bg-slate-200" />
                      <span>{p.name}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{p.category}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{p.unit || '1 pack'}</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">₹{p.price}</td>
                    <td className="py-2.5 text-right space-x-1">
                      <button type="button" onClick={() => startEditProduct(p)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleDeleteProduct(p.id)} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="w-12 h-12 rounded-lg object-cover bg-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      ₹{p.price} • {p.unit || '1 pack'} • <span className="font-semibold">{p.category}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditProduct(p)}
                    className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-amber-600"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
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
