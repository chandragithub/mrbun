import React, { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Check, Package, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { Product } from '../types';
import { PageLoader } from '../components/PageLoader';
import { resolveMediaUrl } from '../services/db';
import { resolveApiUrl } from '../utils/gpsLocation';

export interface GroceryCategory {
  id: string;
  name: string;
  icon: string;
  description?: string;
  order_index?: number;
  is_active?: number;
}

export interface GroceryProduct {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  original_price?: number | null;
  unit?: string;
  stock_qty?: number;
  is_available?: number;
  image: string;
}

export const GroceryPage: React.FC = () => {
  const { addToCart, items } = useCart();
  const [categories, setCategories] = useState<GroceryCategory[]>([]);
  const [products, setProducts] = useState<GroceryProduct[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadMart = async () => {
      setLoading(true);
      try {
        const [catRes, prodRes] = await Promise.all([
          fetch(resolveApiUrl('/api/grocery-categories')),
          fetch(resolveApiUrl('/api/grocery-products')),
        ]);
        const catData = await catRes.json();
        const prodData = await prodRes.json();
        if (active) {
          if (catData.success && Array.isArray(catData.categories)) {
            setCategories(catData.categories.filter((c: GroceryCategory) => c.is_active !== 0));
          }
          if (prodData.success && Array.isArray(prodData.products)) {
            setProducts(
              prodData.products.map((p: GroceryProduct) => ({
                ...p,
                image: resolveMediaUrl(p.image),
              }))
            );
          }
        }
      } catch (err) {
        console.error('Failed to load grocery mart:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadMart();
    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (p.is_available === 0) return false;
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.unit || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const handleAdd = (item: GroceryProduct) => {
    const asProduct: Product = {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      price: Number(item.price),
      originalPrice: item.original_price ? Number(item.original_price) : undefined,
      isVeg: true,
      spicyLevel: 0,
      rating: 4.9,
      reviewsCount: 0,
      image: item.image,
    };
    addToCart(asProduct, {
      quantity: 1,
      selectedSize: item.unit || '1 pack',
    });
    setAddedId(item.id);
    setTimeout(() => {
      setAddedId((prev) => (prev === item.id ? null : prev));
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white pt-6 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Search & Category Filter Bar */}
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search buns, cool drinks, frozen items..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition border ${
                selectedCategory === 'all'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              🛒 All Items
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition border flex items-center gap-1.5 ${
                  selectedCategory === cat.id
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                <span>{cat.icon || '📦'}</span>
                <span>{cat.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <PageLoader message="Loading fresh mart items..." />
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16 px-4 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3">
            <Package className="w-12 h-12 text-slate-600 mx-auto" />
            <h3 className="text-lg font-bold text-white">No items found in this category</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Our team is stocking fresh buns, cool drinks, frozen items, and groceries. Check back soon or try another category!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {filteredProducts.map((item) => {
              const isAdded = addedId === item.id;
              const cartQty = items
                .filter((i) => i.product.id === item.id)
                .reduce((acc, curr) => acc + curr.quantity, 0);
              return (
                <div
                  key={item.id}
                  className="group bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 rounded-2xl overflow-hidden flex flex-col justify-between transition shadow-lg min-w-0"
                >
                  <div className="min-w-0">
                    <div className="relative aspect-[4/3] bg-slate-800 overflow-hidden">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        loading="lazy"
                      />
                      {item.unit && (
                        <span className="absolute top-2 left-2 max-w-[75%] truncate px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur text-[10px] sm:text-[11px] font-bold text-emerald-300 border border-emerald-500/30">
                          {item.unit}
                        </span>
                      )}
                      {cartQty > 0 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] sm:text-[11px] font-extrabold shadow-md flex items-center gap-1">
                          <ShoppingBag className="w-3 h-3" />
                          <span>{cartQty}</span>
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 sm:p-4 space-y-1 min-w-0">
                      <h3 title={item.name} className="font-bold text-xs sm:text-base text-white truncate">
                        {item.name}
                      </h3>
                      {item.description && (
                        <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-2 min-h-[2rem]">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4 pt-1 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-baseline gap-1 min-w-0">
                      <span className="text-sm sm:text-lg font-black text-emerald-400">₹{item.price}</span>
                      {item.original_price && item.original_price > item.price && (
                        <span className="text-[11px] sm:text-xs text-slate-500 line-through">₹{item.original_price}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdd(item)}
                      className={`px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center gap-1 transition active:scale-95 whitespace-nowrap shrink-0 ${
                        cartQty > 0
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{cartQty > 0 ? `Added (${cartQty})` : 'Added'}</span>
                        </>
                      ) : cartQty > 0 ? (
                        <>
                          <span>Added ({cartQty})</span>
                          <Plus className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
