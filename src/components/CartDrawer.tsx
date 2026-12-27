import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Trash2, 
  Plus, 
  Minus, 
  ShoppingBag, 
  Tag, 
  ArrowRight, 
  Check, 
  Bike, 
  Store,
  Sparkles
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

interface CartDrawerProps {
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onProceedToCheckout }) => {
  const {
    items,
    updateQuantity,
    removeFromCart,
    isCartOpen,
    setIsCartOpen,
    subtotal,
    discount,
    deliveryFee,
    tax,
    totalAmount,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    deliveryType,
    setDeliveryType
  } = useCart();

  const { isAuthenticated, openAuthModal } = useAuth();
  const { offers } = useSettings();
  const [inputCoupon, setInputCoupon] = useState('');
  const [hasEditedCoupon, setHasEditedCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);

  const activeOffers = useMemo(
    () => (offers || []).filter((o) => o.isActive),
    [offers]
  );

  const martCategories = useMemo(() => new Set(['bakery-buns', 'cool-drinks', 'frozen', 'grocery']), []);

  const matchesCartScope = (o: (typeof activeOffers)[number]) => {
    if (items.length === 0) return true;
    const scope = o.offerScope || 'cafe';
    const targetCat = o.targetCategory || 'all';
    return items.some((it) => {
      const isMart =
        it.product?.productScope === 'mart' ||
        martCategories.has(String(it.product?.category || '').toLowerCase()) ||
        String(it.product?.id || '').startsWith('gprod-') ||
        String(it.product?.id || '').startsWith('gp-');
      if ((isMart ? 'mart' : 'cafe') !== scope) return false;
      if (targetCat !== 'all' && String(it.product?.category || '') !== targetCat) return false;
      return true;
    });
  };

  const scopeMatchedOffers = useMemo(
    () => activeOffers.filter(matchesCartScope),
    [activeOffers, items]
  );

  const eligibleOffers = useMemo(
    () =>
      scopeMatchedOffers.filter((o) => {
        if (subtotal < (Number(o.minOrderAmount) || 0)) return false;
        const rule = o.applicableOrderType || 'all';
        if (rule === 'takeaway' && deliveryType !== 'pickup') return false;
        if (rule === 'delivery' && deliveryType !== 'delivery') return false;
        return true;
      }),
    [scopeMatchedOffers, subtotal, deliveryType]
  );

  const takeawaySwitchOffers = useMemo(
    () =>
      deliveryType === 'delivery'
        ? scopeMatchedOffers.filter(
            (o) => (o.applicableOrderType || 'all') === 'takeaway' && subtotal >= (Number(o.minOrderAmount) || 0)
          )
        : [],
    [scopeMatchedOffers, deliveryType, subtotal]
  );

  const upcomingOffers = useMemo(
    () =>
      scopeMatchedOffers
        .filter((o) => {
          const rule = o.applicableOrderType || 'all';
          if (rule === 'takeaway' && deliveryType !== 'pickup') return false;
          if (rule === 'delivery' && deliveryType !== 'delivery') return false;
          return subtotal < (Number(o.minOrderAmount) || 0);
        })
        .sort((a, b) => (Number(a.minOrderAmount) || 0) - (Number(b.minOrderAmount) || 0)),
    [scopeMatchedOffers, subtotal, deliveryType]
  );

  const bestEligibleOffer = useMemo(() => {
    if (eligibleOffers.length === 0) return null;
    const calcDiscount = (o: (typeof eligibleOffers)[number]) => {
      if (o.discountType === 'percentage') {
        const pct = Math.round((subtotal * o.discountValue) / 100);
        return o.maxDiscount ? Math.min(pct, o.maxDiscount) : pct;
      }
      return Math.min(o.discountValue, subtotal);
    };
    return [...eligibleOffers].sort((a, b) => calcDiscount(b) - calcDiscount(a))[0];
  }, [eligibleOffers, subtotal]);

  // Auto-populate promo code field from best matching live offer when cart qualifies
  useEffect(() => {
    if (!isCartOpen || appliedCoupon || hasEditedCoupon) return;
    if (bestEligibleOffer) {
      setInputCoupon(bestEligibleOffer.code.toUpperCase());
    } else {
      setInputCoupon('');
    }
  }, [isCartOpen, appliedCoupon, hasEditedCoupon, bestEligibleOffer]);

  useEffect(() => {
    if (!isCartOpen) {
      setHasEditedCoupon(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  const handleApplyCoupon = (code: string, forceTakeaway = false) => {
    setCouponError(null);
    setCouponSuccess(null);
    if (forceTakeaway) {
      setDeliveryType('pickup');
    }
    const res = applyCoupon(code, forceTakeaway ? 'pickup' : deliveryType);
    if (res.success) {
      setCouponSuccess(res.message);
      setInputCoupon('');
      setHasEditedCoupon(false);
    } else {
      setCouponError(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={() => setIsCartOpen(false)}
    >
      <div 
        className="absolute inset-y-0 right-0 w-full flex justify-end pl-3 sm:pl-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full max-w-md h-full bg-white shadow-2xl flex flex-col justify-between border-l border-amber-100 overflow-hidden">
          
          {/* Drawer Header */}
          <div className="p-4 sm:p-5 border-b border-amber-100 bg-amber-50/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 truncate">Your Fast Food Bag</h2>
                <p className="text-xs text-slate-500 font-medium truncate">
                  {items.length} {items.length === 1 ? 'item' : 'items'} in craving list
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCartOpen(false)}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition shrink-0"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Delivery or Pickup Toggle */}
          <div className="px-4 sm:px-5 pt-3">
            <div className="bg-slate-100 p-1 rounded-xl flex items-center text-xs font-bold">
              <button
                type="button"
                onClick={() => setDeliveryType('delivery')}
                className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition whitespace-nowrap ${
                  deliveryType === 'delivery'
                    ? 'bg-white text-amber-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Bike className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">Express Delivery</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryType('pickup')}
                className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition whitespace-nowrap ${
                  deliveryType === 'pickup'
                    ? 'bg-white text-amber-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Store className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">Store Takeaway</span>
              </button>
            </div>
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {items.length === 0 ? (
              <div className="text-center py-16 space-y-3">
                <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto text-3xl">
                  🍔
                </div>
                <h3 className="text-base font-bold text-slate-800">Your bag is empty!</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Add some delicious pizza, smash burgers, or mocktails from our menu to get started.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="flex gap-3 p-3 bg-amber-50/40 rounded-2xl border border-amber-100 hover:border-amber-200 transition"
                >
                  {/* Item Image */}
                  <img
                    src={item.product.image}
                    alt={item.product.name}
                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-100"
                  />

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4
                        title={item.product.name}
                        className="text-xs font-bold text-slate-900 truncate flex-1 min-w-0 leading-snug"
                      >
                        {item.product.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.cartItemId)}
                        className="text-slate-400 hover:text-red-500 transition p-1 shrink-0"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Custom options pills */}
                    <div className="text-[11px] text-slate-500 space-y-0.5 mt-0.5">
                      {item.selectedSize && <div className="truncate">Size: <span className="font-semibold text-slate-700">{item.selectedSize}</span></div>}
                      {item.selectedBun && <div className="truncate">Bun/Crust: <span className="font-semibold text-slate-700">{item.selectedBun}</span></div>}
                      {item.cheeseBurst && (
                        <span className="inline-block bg-amber-200 text-amber-900 font-bold px-1.5 py-0.2 rounded text-[10px]">
                          + Cheese Burst 🧀
                        </span>
                      )}
                      {item.notes && <div className="italic text-slate-400 text-[10px] truncate">"{item.notes}"</div>}
                    </div>

                    {/* Quantity & Price */}
                    <div className="flex items-center justify-between mt-2 pt-1 border-t border-amber-200/40">
                      <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
                        <button
                          onClick={() => updateQuantity(item.cartItemId, -1)}
                          className="w-6 h-6 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-slate-800">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.cartItemId, 1)}
                          className="w-6 h-6 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-sm font-extrabold text-amber-950 font-display">
                        ₹{item.totalPrice}
                      </span>
                    </div>

                  </div>
                </div>
              ))
            )}

            {/* Coupons Section */}
            {items.length > 0 && (
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 mt-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Tag className="w-3.5 h-3.5 text-amber-600" />
                  <span>Promo Codes &amp; Offers</span>
                </div>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 p-2 rounded-xl text-xs text-emerald-800 font-bold">
                    <span className="flex items-center gap-1 min-w-0">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">Coupon <strong>{appliedCoupon}</strong> Applied!</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHasEditedCoupon(true);
                        removeCoupon();
                      }}
                      className="text-red-500 hover:underline text-[11px] shrink-0 ml-2"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inputCoupon}
                      onChange={(e) => {
                        setHasEditedCoupon(true);
                        setInputCoupon(e.target.value.toUpperCase());
                      }}
                      placeholder={
                        eligibleOffers[0]
                          ? `Enter ${eligibleOffers[0].code}`
                          : activeOffers[0]
                          ? `Enter ${activeOffers[0].code}`
                          : 'Enter promo code'
                      }
                      className="flex-1 min-w-0 text-xs px-3 py-1.5 uppercase font-mono font-bold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon(inputCoupon)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {couponError && <p className="text-[11px] text-red-500 font-medium">{couponError}</p>}
                {couponSuccess && <p className="text-[11px] text-emerald-600 font-medium">{couponSuccess}</p>}

                {/* Live matching offers */}
                {!appliedCoupon && eligibleOffers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {eligibleOffers.map((offer) => {
                      const label =
                        offer.discountType === 'percentage'
                          ? `${offer.discountValue}% OFF`
                          : `₹${offer.discountValue} OFF`;
                      return (
                        <button
                          key={offer.id}
                          type="button"
                          onClick={() => handleApplyCoupon(offer.code)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition flex items-center gap-1 ${
                            offer.discountType === 'percentage'
                              ? 'bg-red-100 hover:bg-red-200 text-red-900'
                              : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                          }`}
                        >
                          <span>{offer.code} ({label})</span>
                          {offer.applicableOrderType === 'takeaway' && (
                            <span className="bg-emerald-600 text-white px-1 py-0.5 rounded text-[8px] uppercase">
                              🏪 Takeaway
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!appliedCoupon && takeawaySwitchOffers.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 space-y-1.5">
                    <p className="text-[11px] font-bold text-emerald-900">
                      🏪 Takeaway Exclusive Offer Available! Switch to Store Takeaway to save:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {takeawaySwitchOffers.map((offer) => {
                        const label =
                          offer.discountType === 'percentage'
                            ? `${offer.discountValue}% OFF`
                            : `₹${offer.discountValue} OFF`;
                        return (
                          <button
                            key={offer.id}
                            type="button"
                            onClick={() => handleApplyCoupon(offer.code, true)}
                            className="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
                          >
                            Switch to Takeaway &amp; Apply {offer.code} ({label})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!appliedCoupon && eligibleOffers.length === 0 && upcomingOffers.length > 0 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5 font-semibold">
                    Add <strong>₹{(Number(upcomingOffers[0].minOrderAmount) || 0) - subtotal}</strong> more to unlock{' '}
                    <strong>{upcomingOffers[0].code}</strong> (
                    {upcomingOffers[0].discountType === 'percentage'
                      ? `${upcomingOffers[0].discountValue}% OFF`
                      : `₹${upcomingOffers[0].discountValue} OFF`}
                    ).
                  </p>
                )}

                {!appliedCoupon && activeOffers.length === 0 && (
                  <p className="text-[11px] text-slate-400">No active promo offers available right now.</p>
                )}
              </div>
            )}

          </div>

          {/* Drawer Footer & Bill Summary */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 border-t border-amber-100 bg-white space-y-3 shadow-lg">
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Item Subtotal</span>
                  <span className="font-bold text-slate-800">₹{subtotal}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Discount Savings</span>
                    <span>-₹{discount}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span>
                    {deliveryFee === 0 ? (
                      <span className="text-emerald-600 font-bold">FREE</span>
                    ) : (
                      `₹${deliveryFee}`
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Taxes (5% GST)</span>
                  <span>₹{tax}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 text-base font-black text-slate-900">
                  <span>To Pay:</span>
                  <span className="text-amber-700 font-display">₹{totalAmount}</span>
                </div>
              </div>

              {subtotal < 399 && deliveryType === 'delivery' && (
                <p className="text-[11px] text-amber-700 bg-amber-50 p-1.5 rounded-lg text-center font-medium">
                  Add ₹{399 - subtotal} more to get <strong>FREE delivery</strong>! 🚀
                </p>
              )}

              <button
                onClick={() => {
                  setIsCartOpen(false);
                  if (!isAuthenticated) {
                    openAuthModal('login');
                  } else {
                    onProceedToCheckout();
                  }
                }}
                className="w-full flex items-center justify-between bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold p-3.5 rounded-xl shadow-lg shadow-amber-500/25 transition transform active:scale-98"
              >
                <span>{isAuthenticated ? 'Proceed to Checkout' : 'Login & Checkout'}</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black">₹{totalAmount}</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
