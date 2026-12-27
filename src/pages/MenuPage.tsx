import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Flame,
  MoreVertical,
  Check,
  Tag,
  Sparkles,
  RotateCcw,
  ShoppingBag,
  ArrowRight,
  PartyPopper,
  PhoneCall,
  MessageCircle,
  Zap,
  Truck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { CategoryType, Order, Product } from '../types';
import { FoodCard } from '../components/FoodCard';
import { PageLoader } from '../components/PageLoader';
import { useSettings } from '../context/SettingsContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { dbService } from '../services/db';
import { sortMenuProducts } from '../utils/menuSort';

interface MenuPageProps {
  onCustomizeProduct: (product: Product) => void;
  showPartyTeaser?: boolean;
}

export const MenuPage: React.FC<MenuPageProps> = ({
  onCustomizeProduct,
  showPartyTeaser = false,
}) => {
  const navigate = useNavigate();
  const { products: contextProducts, categories: contextCategories, offers, settings, isLoadingData } = useSettings();
  const {
    items,
    addToCart,
    totalItemsCount,
    subtotal,
    discount,
    appliedCoupon,
    pendingCoupon,
    selectPromoCode,
    setDeliveryType,
    setIsCartOpen,
  } = useCart();
  const { user, isAuthenticated } = useAuth();
  const rawProducts = contextProducts || [];
  const rawCategories = contextCategories || [];

  const sortedCategories = useMemo(
    () => [...rawCategories].sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999)),
    [rawCategories]
  );

  const availableProducts = useMemo(
    () =>
      sortMenuProducts(rawProducts, sortedCategories, {
        sortMode: settings.menuSortMode || 'custom',
        groupByCategory: Boolean(settings.menuGroupByCategory),
      }),
    [rawProducts, sortedCategories, settings.menuSortMode, settings.menuGroupByCategory]
  );

  const activeOffers = useMemo(
    () => (offers || []).filter((o) => o.isActive && (o.offerScope || 'cafe') !== 'mart'),
    [offers]
  );

  const displayCategories = useMemo(() => {
    return [
      { id: 'all', name: 'All Menu', icon: '✨' },
      ...sortedCategories.filter(c => c.isActive !== false).map(c => ({ id: c.id, name: c.name, icon: c.icon || '🍽️' }))
    ];
  }, [sortedCategories]);

  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = (searchParams.get('category') as CategoryType) || 'all';

  const [selectedCategory, setSelectedCategory] = useState<CategoryType>(categoryParam);
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [nonVegOnly, setNonVegOnly] = useState(false);
  const [popularOnly, setPopularOnly] = useState(false);
  const [under199Only, setUnder199Only] = useState(false);
  const [isKebabOpen, setIsKebabOpen] = useState(false);
  const [promoNotice, setPromoNotice] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [reorderedToast, setReorderedToast] = useState(false);

  const kebabRef = useRef<HTMLDivElement>(null);
  const categoryRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const spotlightSliderRef = useRef<HTMLDivElement>(null);

  const slideSpotlight = (dir: 'left' | 'right') => {
    if (!spotlightSliderRef.current) return;
    const offset = dir === 'left' ? -280 : 280;
    spotlightSliderRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  // Close kebab dropdown on click outside or escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (kebabRef.current && !kebabRef.current.contains(event.target as Node)) {
        setIsKebabOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsKebabOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sync state if URL search param changes
  useEffect(() => {
    if (categoryParam && categoryParam !== selectedCategory) {
      setSelectedCategory(categoryParam);
    }
  }, [categoryParam]);

  const handleCategorySelect = (cat: CategoryType) => {
    setSelectedCategory(cat);
    if (cat === 'all') {
      searchParams.delete('category');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ category: cat }, { replace: true });
    }
  };

  // Load last order for 1-click Reorder when customer is logged in
  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !user) {
      setLastOrder(null);
      return;
    }
    const lookup = user.email || user.id;
    dbService
      .getUserOrders(lookup)
      .then((userOrders) => {
        if (active && Array.isArray(userOrders) && userOrders.length > 0) {
          const withItems = userOrders.find((o) => Array.isArray(o.items) && o.items.length > 0);
          setLastOrder(withItems || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.email]);

  const handleOneClickPromo = (
    code: string,
    applicableOrderType?: 'all' | 'takeaway' | 'delivery'
  ) => {
    if (applicableOrderType === 'takeaway') {
      setDeliveryType('pickup');
    } else if (applicableOrderType === 'delivery') {
      setDeliveryType('delivery');
    }
    const res = selectPromoCode(code, applicableOrderType === 'takeaway' ? 'pickup' : undefined);
    const msg =
      applicableOrderType === 'takeaway'
        ? `🏪 Switched to Store Takeaway! ${res.message}`
        : res.message;
    setPromoNotice(msg);
    setTimeout(() => {
      setPromoNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleOneClickReorder = () => {
    if (!lastOrder || !lastOrder.items?.length) return;
    lastOrder.items.forEach((ci) => {
      const matchedProduct =
        availableProducts.find((p) => p.id === ci.product?.id) || ci.product;
      if (matchedProduct) {
        addToCart(matchedProduct, {
          quantity: ci.quantity || 1,
          selectedSize: ci.selectedSize,
          selectedBun: ci.selectedBun,
          cheeseBurst: ci.cheeseBurst,
          extraTopping: ci.extraTopping,
          notes: ci.notes,
        });
      }
    });
    setReorderedToast(true);
    setTimeout(() => setReorderedToast(false), 2500);
  };

  const filteredProducts = useMemo(() => {
    return availableProducts.filter((product) => {
      // Category match
      if (selectedCategory !== 'all' && product.category !== selectedCategory) {
        return false;
      }

      // Quick 1-click craving filters
      if (popularOnly && !product.isPopular) return false;
      if (under199Only && product.price > 199) return false;

      // Veg / Non-veg filter
      if (vegOnly && !product.isVeg) return false;
      if (nonVegOnly && product.isVeg) return false;

      // Search match
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = product.name.toLowerCase().includes(query);
        const matchesDesc = product.description.toLowerCase().includes(query);
        const matchesTag = product.tags?.some((t) => t.toLowerCase().includes(query));
        return matchesName || matchesDesc || matchesTag;
      }

      return true;
    });
  }, [availableProducts, selectedCategory, vegOnly, nonVegOnly, popularOnly, under199Only, searchQuery]);

  // Top 1-click value deals/combos for quick add spotlight
  const quickSpotlightItems = useMemo(() => {
    return availableProducts
      .filter((p) => p.category === 'combos' || (p.originalPrice && p.originalPrice > p.price))
      .slice(0, 6);
  }, [availableProducts]);

  // Group filtered menu items by category for left-to-right mobile scrollers
  const mobileCategorySections = useMemo(() => {
    if (selectedCategory !== 'all' || searchQuery.trim()) return [];
    const activeCats = sortedCategories.filter((c) => c.isActive !== false);
    const activeCatIds = new Set(activeCats.map((c) => c.id));
    const sections = activeCats
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        icon: cat.icon || '🍽️',
        items: filteredProducts.filter((p) => p.category === cat.id),
      }))
      .filter((sec) => sec.items.length > 0);

    const uncategorized = filteredProducts.filter((p) => !activeCatIds.has(p.category));
    if (uncategorized.length > 0) {
      sections.push({
        id: 'other',
        name: 'More Specials',
        icon: '🍽️',
        items: uncategorized,
      });
    }
    return sections;
  }, [filteredProducts, sortedCategories, selectedCategory, searchQuery]);

  const whatsappQuickOrderUrl = `https://wa.me/91${(settings.phone || '9476088111').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
    `Hi ${settings.brandName || 'Mr Bun & Brew'}, I would like to place a quick café order!`
  )}`;

  return (
    <div className="py-2 sm:py-6 lg:py-8 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
      {/* 1. 1-Click Café Perks & Promo Strip + Returning Customer Reorder (Desktop Only) */}
      <div className="hidden lg:block mb-5 rounded-3xl bg-gradient-to-r from-amber-950 via-amber-900 to-red-900 text-white p-3.5 sm:p-4 shadow-lg border border-amber-700/40 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-2.5 py-1 rounded-full text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Freshly Made • 20–25 mins</span>
            </span>
            <span className="text-xs sm:text-sm font-bold text-amber-100">
              {isAuthenticated && user ? (
                <>Hi <strong className="text-white">{user.name.split(' ')[0]}</strong>! Tap any deal or item below to order in seconds.</>
              ) : (
                <>1-Click Café Deals — Tap a coupon to lock in instant savings:</>
              )}
            </span>
          </div>

          {/* 1-Click Promo Chips + Quick WhatsApp Order */}
          <div className="flex items-center gap-2 flex-wrap">
            {activeOffers.slice(0, 3).map((offer) => {
              const isApplied = appliedCoupon === offer.code;
              const isLocked = pendingCoupon === offer.code;
              const label =
                offer.discountType === 'percentage'
                  ? `${offer.discountValue}% OFF`
                  : `₹${offer.discountValue} OFF`;
              return (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => handleOneClickPromo(offer.code, offer.applicableOrderType)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition active:scale-95 border ${
                    isApplied
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-sm'
                      : isLocked
                      ? 'bg-amber-400 text-amber-950 border-amber-200 shadow-sm'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                  }`}
                >
                  <Tag className="w-3 h-3 shrink-0" />
                  <span>{offer.code}</span>
                  <span className="opacity-85">({label})</span>
                  {offer.applicableOrderType === 'takeaway' && (
                    <span className="bg-emerald-400/25 text-emerald-100 px-1.5 py-0.5 rounded text-[9px] uppercase">
                      🏪 Takeaway
                    </span>
                  )}
                  {isApplied && <Check className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}

            <a
              href={whatsappQuickOrderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-[#25D366] hover:bg-[#20bd5a] text-white shadow-sm transition active:scale-95"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>1-Click WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Promo Lock-In Feedback OR 1-Click Reorder Last Order Bar */}
        {(promoNotice || (isAuthenticated && lastOrder)) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-white/15 text-xs">
            {promoNotice ? (
              <div className="flex items-center gap-1.5 text-amber-200 font-bold">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{promoNotice}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-amber-100">
                <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>
                  Last order (#{lastOrder?.id}):{' '}
                  <strong className="text-white">
                    {lastOrder?.items.slice(0, 2).map((i) => `${i.product?.name} ×${i.quantity}`).join(', ')}
                    {(lastOrder?.items.length || 0) > 2 ? ` +${(lastOrder?.items.length || 0) - 2} more` : ''}
                  </strong>
                </span>
              </div>
            )}

            {isAuthenticated && lastOrder && (
              <button
                type="button"
                onClick={handleOneClickReorder}
                className="inline-flex items-center justify-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-amber-950 font-black px-3.5 py-1.5 rounded-xl text-[11px] shadow-sm transition active:scale-95 shrink-0"
              >
                {reorderedToast ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Added to Cart!</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>1-Click Reorder (₹{lastOrder.totalAmount})</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Free Delivery / Cart Progress Bar (when cart has items) */}
      {totalItemsCount > 0 && (
        <div className="mb-2.5 sm:mb-4 bg-emerald-50 border border-emerald-200 rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 flex flex-row flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center gap-1.5 sm:gap-2 text-emerald-900 font-bold min-w-0">
            <Truck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
            {subtotal < 399 ? (
              <span className="truncate">
                Add <strong>₹{399 - subtotal}</strong> for <strong>FREE Delivery</strong>
              </span>
            ) : (
              <span className="truncate">
                <strong>FREE Delivery!</strong>{' '}
                {discount > 0 ? `Saving ₹${discount} (${appliedCoupon})` : 'Ready to checkout.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {subtotal < 399 && (
              <button
                type="button"
                onClick={() => handleCategorySelect('mocktails')}
                className="hidden sm:inline-flex text-[11px] font-extrabold text-amber-800 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition"
              >
                + Add Cold Drink
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] transition shadow-xs"
            >
              <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Cart ({totalItemsCount}) • ₹{subtotal}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Category Filter Pills & Kebab Menu */}
      <div className="relative flex items-center gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-1 sm:py-2 no-scrollbar scroll-smooth flex-1">
          {displayCategories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                ref={(el) => {
                  categoryRefs.current[cat.id] = el;
                }}
                onClick={() => handleCategorySelect(cat.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-5 sm:py-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-200 shadow-xs shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm sm:shadow-md shadow-amber-500/25 sm:scale-105 ring-1 sm:ring-2 ring-amber-400/40'
                    : 'bg-white text-slate-700 border border-amber-100 hover:bg-amber-50 hover:text-amber-800'
                }`}
              >
                <span className="text-sm sm:text-base">{cat.icon}</span>
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>

        {/* Kebab Menu at the end */}
        <div className="relative shrink-0" ref={kebabRef}>
          <button
            type="button"
            onClick={() => setIsKebabOpen((prev) => !prev)}
            aria-expanded={isKebabOpen}
            aria-haspopup="true"
            title="More Categories"
            className={`flex items-center justify-center p-2 sm:p-3 rounded-xl sm:rounded-2xl border transition-all duration-200 shadow-xs ${
              isKebabOpen
                ? 'bg-amber-500 text-white border-amber-500 shadow-md shadow-amber-500/20'
                : 'bg-white text-slate-700 border-amber-100 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-300'
            }`}
          >
            <MoreVertical className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Kebab Dropdown List */}
          {isKebabOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-amber-100 p-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-amber-50 flex items-center justify-between">
                <span>All Categories</span>
                <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                  {displayCategories.length}
                </span>
              </div>
              <div className="mt-1 space-y-1 max-h-72 overflow-y-auto no-scrollbar">
                {displayCategories.map((cat) => {
                  const isActive = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => {
                        handleCategorySelect(cat.id);
                        setIsKebabOpen(false);
                        categoryRefs.current[cat.id]?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                          inline: 'center',
                        });
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white font-bold shadow-sm'
                          : 'text-slate-700 hover:bg-amber-50 hover:text-amber-900'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-base">{cat.icon}</span>
                        <span>{cat.name}</span>
                      </div>
                      {isActive && <Check className="w-4 h-4 shrink-0 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-2.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-amber-100 shadow-sm mt-2 sm:mt-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 sm:gap-4">
        
        {/* Search Input + Mobile Count */}
        <div className="flex items-center gap-2 w-full md:w-80">
          <div className="relative flex-1">
            <Search className="absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pizza, burger, mojito..."
              className="w-full pl-8 sm:pl-10 pr-4 py-1.5 sm:py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>
          <span className="md:hidden shrink-0 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 rounded-xl whitespace-nowrap">
            {filteredProducts.length} items
          </span>
        </div>

        {/* Quick Craving + Veg / Non-Veg Filters (single horizontal row on mobile) */}
        <div className="flex items-center gap-1.5 sm:gap-2 w-full md:w-auto justify-start md:justify-end overflow-x-auto no-scrollbar sm:flex-wrap">
          <button
            type="button"
            onClick={() => setPopularOnly((p) => !p)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition ${
              popularOnly
                ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-amber-50'
            }`}
          >
            <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Bestsellers</span>
          </button>

          <button
            type="button"
            onClick={() => setUnder199Only((p) => !p)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition ${
              under199Only
                ? 'bg-purple-600 border-purple-600 text-white shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-purple-50'
            }`}
          >
            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Under ₹199</span>
          </button>

          <label className={`flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
            vegOnly ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => {
                setVegOnly(e.target.checked);
                if (e.target.checked) setNonVegOnly(false);
              }}
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-emerald-600 inline-block" />
            <span>Pure Veg</span>
          </label>

          <label className={`flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
            nonVegOnly ? 'bg-red-50 border-red-500 text-red-800 ring-1 ring-red-500' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <input
              type="checkbox"
              checked={nonVegOnly}
              onChange={(e) => {
                setNonVegOnly(e.target.checked);
                if (e.target.checked) setVegOnly(false);
              }}
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded text-red-600 focus:ring-red-500"
            />
            <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-red-600 inline-block" />
            <span>Non-Veg</span>
          </label>

          <span className="hidden md:inline-block text-xs font-semibold text-slate-500 ml-1">
            Showing <strong className="text-slate-900">{filteredProducts.length}</strong> items
          </span>
        </div>

      </div>

      {/* 1-Click Value Combos Spotlight (single-line horizontal slider) */}
      {selectedCategory === 'all' && !searchQuery.trim() && !popularOnly && !under199Only && !vegOnly && !nonVegOnly && quickSpotlightItems.length > 0 && (
        <div className="mt-2.5 sm:mt-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl sm:rounded-3xl p-2.5 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="bg-red-600 text-white text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 sm:px-2.5 rounded-full whitespace-nowrap shrink-0">
                Hot Deals
              </span>
              <h2 className="text-xs sm:text-base font-black text-slate-900 truncate">
                1-Click Value Combos &amp; Specials
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => slideSpotlight('left')}
                aria-label="Scroll deals left"
                className="hidden sm:flex w-7 h-7 rounded-full bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 items-center justify-center shadow-2xs transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => slideSpotlight('right')}
                aria-label="Scroll deals right"
                className="hidden sm:flex w-7 h-7 rounded-full bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 items-center justify-center shadow-2xs transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleCategorySelect('combos')}
                className="text-[11px] sm:text-xs font-bold text-amber-800 hover:underline flex items-center gap-0.5 sm:gap-1 whitespace-nowrap ml-1"
              >
                <span>All Combos</span>
                <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={spotlightSliderRef}
            className="flex items-stretch gap-2 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-0.5 sm:pb-1"
          >
            {quickSpotlightItems.map((item) => {
              const savings = item.originalPrice ? item.originalPrice - item.price : 0;
              const spotQty = items
                .filter((i) => i.product.id === item.id)
                .reduce((acc, curr) => acc + curr.quantity, 0);
              return (
                <div
                  key={`spot-${item.id}`}
                  className="shrink-0 w-[215px] sm:w-[285px] snap-start bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-amber-100 shadow-2xs flex items-center gap-2 sm:gap-3 justify-between"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg sm:rounded-xl object-cover shrink-0 bg-amber-50"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-extrabold text-slate-900 truncate">{item.name}</p>
                    <div className="flex items-center gap-1 sm:gap-1.5 mt-0.5 whitespace-nowrap">
                      <span className="text-[11px] sm:text-xs font-black text-amber-700">₹{item.price}</span>
                      {savings > 0 && (
                        <span className="text-[9px] sm:text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1 sm:px-1.5 py-0.5 rounded">
                          Save ₹{savings}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className={`text-[10px] sm:text-[11px] font-black px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl shadow-xs active:scale-95 transition shrink-0 whitespace-nowrap ${
                      spotQty > 0
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                        : 'bg-amber-500 hover:bg-amber-600 text-white'
                    }`}
                  >
                    {spotQty > 0 ? `Added (${spotQty}) +` : '+ Add'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Food Cards: Horizontal Scrollers / Compact Rows on Mobile, Grid on Desktop */}
      {isLoadingData && rawProducts.length === 0 ? (
        <PageLoader message="Loading fresh menu from database..." />
      ) : filteredProducts.length > 0 ? (
        <>
          {/* Mobile View (< sm) */}
          <div className="sm:hidden mt-3 space-y-4">
            {mobileCategorySections.length > 0 ? (
              mobileCategorySections.map((section) => (
                <section key={section.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-base">{section.icon}</span>
                      <h3 className="text-sm font-black text-slate-900 truncate">
                        {section.name}
                      </h3>
                      <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded-full">
                        {section.items.length}
                      </span>
                    </div>
                    {section.id !== 'other' && (
                      <button
                        type="button"
                        onClick={() => handleCategorySelect(section.id as CategoryType)}
                        className="text-[11px] font-bold text-amber-800 hover:underline flex items-center gap-0.5 shrink-0"
                      >
                        <span>See all</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                    {section.items.map((product) => (
                      <FoodCard
                        key={product.id}
                        product={product}
                        onCustomize={onCustomizeProduct}
                        variant="mobileScroller"
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div className="space-y-2.5">
                {selectedCategory !== 'all' && (
                  <div className="flex items-center justify-between px-0.5">
                    <button
                      type="button"
                      onClick={() => handleCategorySelect('all')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>All Menu</span>
                    </button>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {filteredProducts.length} items
                    </span>
                  </div>
                )}
                {filteredProducts.map((product) => (
                  <FoodCard
                    key={product.id}
                    product={product}
                    onCustomize={onCustomizeProduct}
                    variant="mobileCompact"
                  />
                ))}
              </div>
            )}
          </div>

          {/* Desktop / Tablet Grid (>= sm) */}
          <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 sm:gap-7 mt-8">
            {filteredProducts.map((product) => (
              <FoodCard
                key={product.id}
                product={product}
                onCustomize={onCustomizeProduct}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="text-center py-20 bg-white rounded-3xl border border-amber-100 shadow-sm mt-8">
          <p className="text-5xl mb-3">🔍</p>
          <h3 className="text-lg font-bold text-slate-800">No items match your criteria</h3>
          <p className="text-slate-500 text-xs sm:text-sm mt-1">Try resetting filters or searching for something else.</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setVegOnly(false);
              setNonVegOnly(false);
              setPopularOnly(false);
              setUnder199Only(false);
              handleCategorySelect('all');
            }}
            className="mt-4 px-5 py-2.5 bg-amber-500 text-white rounded-xl text-xs font-bold hover:bg-amber-600 transition shadow-sm"
          >
            Show All Menu
          </button>
        </div>
      )}

      {/* Party & Bulk Catering Banner (kept below menu on Home) */}
      {showPartyTeaser && (
        <section className="pt-8">
          <div className="bg-gradient-to-r from-red-600 via-amber-600 to-amber-500 rounded-3xl p-6 sm:p-10 text-white shadow-xl flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-xl text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                <PartyPopper className="w-4 h-4 text-amber-200" />
                <span>Bulk Party Catering &amp; Events (20% OFF)</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                Hosting a Birthday or Office Party?
              </h2>
              <p className="text-amber-100 text-xs sm:text-sm leading-relaxed">
                Hot brioche burgers, cheese burst pizzas &amp; chilled mocktails for 10 to 200+ guests delivered in thermal warmer boxes.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/parties')}
                className="bg-white hover:bg-amber-50 text-amber-950 font-black px-6 py-3 rounded-2xl text-xs sm:text-sm shadow-lg transition active:scale-95"
              >
                Explore Party Packages →
              </button>
              <a
                href={`tel:${settings.phone || '9476088111'}`}
                className="bg-black/30 hover:bg-black/40 text-white font-bold px-5 py-3 rounded-2xl text-xs sm:text-sm border border-white/30 transition flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call {settings.phone || '9476088111'}</span>
              </a>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export default MenuPage;
