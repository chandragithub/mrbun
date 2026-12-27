import React, { createContext, useContext, useState, useEffect } from 'react';
import { CartItem, Product } from '../types';
import { dbService } from '../services/db';
import { useAuth } from './AuthContext';
import { resolveApiUrl } from '../utils/gpsLocation';

interface CartContextType {
  items: CartItem[];
  addToCart: (
    product: Product,
    options?: {
      quantity?: number;
      selectedSize?: string;
      selectedBun?: string;
      cheeseBurst?: boolean;
      extraTopping?: boolean;
      notes?: string;
      extraPrice?: number;
    }
  ) => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  totalItemsCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tax: number;
  totalAmount: number;
  couponCode: string;
  appliedCoupon: string | null;
  pendingCoupon: string | null;
  applyCoupon: (code: string, overrideDeliveryType?: 'delivery' | 'pickup') => { success: boolean; message: string; requiresTakeaway?: boolean };
  selectPromoCode: (code: string, overrideDeliveryType?: 'delivery' | 'pickup') => { applied: boolean; pending: boolean; message: string };
  removeCoupon: () => void;
  deliveryType: 'delivery' | 'pickup';
  setDeliveryType: (type: 'delivery' | 'pickup') => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'mrbun_cart_items';

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [pendingCoupon, setPendingCoupon] = useState<string | null>(null);
  const [couponDiscountPercent, setCouponDiscountPercent] = useState<number>(0);
  const [couponFlatDiscount, setCouponFlatDiscount] = useState<number>(0);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.error(e);
    }

    // Sync active cart ONLY for authenticated logged-in users (auto-clears after 24h or when empty)
    if (!isAuthenticated || !user?.id) return;

    const timer = setTimeout(() => {
      try {
        const token =
          localStorage.getItem('mrbun_auth_token_v1') ||
          localStorage.getItem('mrbun_token') ||
          localStorage.getItem('mrbun_auth_token') ||
          '';
        const cartTotal = items.reduce((s, i) => s + Number(i.totalPrice || 0), 0);
        fetch(resolveApiUrl('/api/cart-presence'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            sessionKey: user.id,
            userId: user.id,
            userName: user.name || 'Customer',
            userPhone: user.phone || '',
            userEmail: user.email || '',
            isLoggedIn: true,
            items: items.map((i) => ({
              name: i.product?.name || 'Item',
              quantity: i.quantity,
              price: i.totalPrice,
            })),
            cartTotal,
          }),
        }).catch(() => {});
      } catch {}
    }, 800);

    return () => clearTimeout(timer);
  }, [items, isAuthenticated, user?.id, user?.name, user?.phone, user?.email]);

  const addToCart = (
    product: Product,
    options?: {
      quantity?: number;
      selectedSize?: string;
      selectedBun?: string;
      cheeseBurst?: boolean;
      extraTopping?: boolean;
      notes?: string;
      extraPrice?: number;
    }
  ) => {
    const qty = options?.quantity || 1;
    const basePrice = product.price;
    const extraPrice = options?.extraPrice || 0;
    const unitPrice = basePrice + extraPrice;

    // Unique key for same product with exact same customizations
    const customKey = `${product.id}_${options?.selectedSize || 'def'}_${options?.selectedBun || 'def'}_${options?.cheeseBurst ? 'cb' : 'ncb'}_${options?.extraTopping ? 'xt' : 'nxt'}`;

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.cartItemId === customKey);
      if (existingIndex > -1) {
        const next = [...prev];
        const existing = next[existingIndex];
        const newQty = existing.quantity + qty;
        next[existingIndex] = {
          ...existing,
          quantity: newQty,
          totalPrice: newQty * existing.unitPrice
        };
        return next;
      } else {
        const newItem: CartItem = {
          cartItemId: customKey,
          product,
          quantity: qty,
          selectedSize: options?.selectedSize,
          selectedBun: options?.selectedBun,
          cheeseBurst: options?.cheeseBurst,
          extraTopping: options?.extraTopping,
          notes: options?.notes,
          unitPrice,
          totalPrice: qty * unitPrice
        };
        return [...prev, newItem];
      }
    });
  };

  const updateQuantity = (cartItemId: string, delta: number) => {
    setItems((prev) => {
      return prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            return {
              ...item,
              quantity: nextQty,
              totalPrice: nextQty * item.unitPrice
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (cartItemId: string) => {
    setItems((prev) => prev.filter((i) => i.cartItemId !== cartItemId));
  };

  const clearCart = () => {
    setItems([]);
    setAppliedCoupon(null);
    setCouponDiscountPercent(0);
    setCouponFlatDiscount(0);
  };

  const applyCoupon = (code: string, overrideDeliveryType?: 'delivery' | 'pickup') => {
    const result = dbService.validateOffer(code, subtotal, {
      deliveryType: overrideDeliveryType || deliveryType,
      cartItems: items,
    });
    if (!result.success) {
      return { success: false, message: result.message, requiresTakeaway: result.requiresTakeaway };
    }

    setAppliedCoupon(code.trim().toUpperCase());
    setPendingCoupon(null);
    if (result.discountPercent > 0) {
      setCouponDiscountPercent(result.discountPercent);
      setCouponFlatDiscount(0);
    } else {
      setCouponFlatDiscount(result.discountAmount);
      setCouponDiscountPercent(0);
    }
    return { success: true, message: result.message };
  };

  const selectPromoCode = (code: string, overrideDeliveryType?: 'delivery' | 'pickup') => {
    const normalized = code.trim().toUpperCase();
    const res = dbService.validateOffer(normalized, subtotal, {
      deliveryType: overrideDeliveryType || deliveryType,
      cartItems: items,
    });
    if (res.success) {
      setAppliedCoupon(normalized);
      setPendingCoupon(null);
      if (res.discountPercent > 0) {
        setCouponDiscountPercent(res.discountPercent);
        setCouponFlatDiscount(0);
      } else {
        setCouponFlatDiscount(res.discountAmount);
        setCouponDiscountPercent(0);
      }
      return { applied: true, pending: false, message: res.message };
    }
    setPendingCoupon(normalized);
    return {
      applied: false,
      pending: true,
      message: res.requiresTakeaway
        ? res.message
        : `${normalized} locked in! It will apply automatically once your cart qualifies.`,
    };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setPendingCoupon(null);
    setCouponFlatDiscount(0);
    setCouponDiscountPercent(0);
  };

  const totalItemsCount = items.reduce((acc, curr) => acc + curr.quantity, 0);
  const subtotal = items.reduce((acc, curr) => acc + curr.totalPrice, 0);

  // Auto-apply pending coupon when subtotal/deliveryType/items qualify, and revalidate active coupon
  useEffect(() => {
    if (pendingCoupon) {
      const res = dbService.validateOffer(pendingCoupon, subtotal, { deliveryType, cartItems: items });
      if (res.success) {
        setAppliedCoupon(pendingCoupon);
        setPendingCoupon(null);
        if (res.discountPercent > 0) {
          setCouponDiscountPercent(res.discountPercent);
          setCouponFlatDiscount(0);
        } else {
          setCouponFlatDiscount(res.discountAmount);
          setCouponDiscountPercent(0);
        }
      }
    } else if (appliedCoupon) {
      const res = dbService.validateOffer(appliedCoupon, subtotal, { deliveryType, cartItems: items });
      if (!res.success) {
        setPendingCoupon(appliedCoupon);
        setAppliedCoupon(null);
        setCouponFlatDiscount(0);
        setCouponDiscountPercent(0);
      } else if (res.discountPercent > 0) {
        setCouponDiscountPercent(res.discountPercent);
        setCouponFlatDiscount(0);
      } else {
        setCouponFlatDiscount(res.discountAmount);
        setCouponDiscountPercent(0);
      }
    }
  }, [subtotal, deliveryType, items, pendingCoupon, appliedCoupon]);

  let discount = 0;
  if (couponFlatDiscount > 0) {
    discount = Math.min(subtotal, couponFlatDiscount);
  } else if (couponDiscountPercent > 0) {
    discount = Math.round((subtotal * couponDiscountPercent) / 100);
  }

  const deliveryFee = deliveryType === 'pickup' || subtotal >= 399 || items.length === 0 ? 0 : 35;
  const taxableSubtotal = Math.max(0, subtotal - discount);
  const tax = taxableSubtotal > 0 ? Math.round(taxableSubtotal * 0.05) : 0; // 5% GST
  const totalAmount = Math.max(0, taxableSubtotal + tax + deliveryFee);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        totalItemsCount,
        subtotal,
        discount,
        deliveryFee,
        tax,
        totalAmount,
        couponCode,
        appliedCoupon,
        pendingCoupon,
        applyCoupon,
        selectPromoCode,
        removeCoupon,
        deliveryType,
        setDeliveryType
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};
