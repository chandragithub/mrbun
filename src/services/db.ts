import {
  CartItem,
  Order,
  PartyOrderBooking,
  Product,
  CategoryItem,
  CustomizationPreset,
  ExpenseItem,
  PendingApproval,
  User,
  NotificationDispatch,
  StoreSettings,
  StoreOffer,
  Outlet,
  PartyPackage,
  FranchiseModel,
  ContactMessage,
  DeliveryPartner,
  DeliveryPartnerVerificationStatus
} from '../types';
import { emitOrderStatusDeltas, notifyNewOrderPlaced } from './orderLiveSync';

// Only authentication credentials remain in browser storage so login sessions persist across refreshes.
// All storefront, menu, offers, outlets, packages, orders, and user lists load live from Cloudflare D1.
const CURRENT_USER_KEY = 'mrbun_active_session_v2';
const AUTH_TOKEN_KEY = 'mrbun_auth_token_v1';

// Purge legacy localStorage entity caches on startup so stale/mock data can never be populated.
const LEGACY_DATA_CACHE_KEYS = [
  'mrbun_settings_v4',
  'mrbun_categories_v1',
  'mrbun_products_v3',
  'mrbun_offers_v3',
  'mrbun_outlets_v3',
  'mrbun_packages_v3',
  'mrbun_franchise_models_v1',
  'mrbun_users_db_v2',
  'mrbun_orders_db_v2',
  'mrbun_party_orders_db_v2',
  'mrbun_contact_messages_v1'
];

if (typeof window !== 'undefined') {
  try {
    for (const key of LEGACY_DATA_CACHE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {}
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  brandName: 'Mr Bun & Brew',
  tagline: 'Pizzas • Burgers • Mocktails',
  logoUrl: '/logo.png',
  phone: '9476088111',
  email: 'contact@mrbun.in',
  address: 'Chandra Complex, Near Kanyapuram School, Wimberlygunj, Sri Vijayapuram, A & N Islands 744206',
  aboutStory: 'With his dapper bowler hat, signature mustache, dashing red bow-tie, and enthusiastic thumbs-up, Mr Bun & Brew is the embodiment of fast food and chilled drink perfection. Coming straight out of a warm pizza box holding a fresh slice of cheese burst pizza alongside refreshing brews, he reminds us that great food and drinks should always be fun, generous, and served with a wink! Whether it\'s a quick midnight craving or a 100-guest birthday bash, Mr Bun & Brew brings the party to your table with steaming hot patties, freshly toasted sesame buns, chilled brews, and handcrafted dips.',
  aboutHeroTitle: 'Crafting Happiness in Every Bite & Sip',
  aboutHeroDescription: 'Born from a deep obsession with buttery brioche buns, molten cheese burst crusts, and ice-cold artisan mocktails & brews, Mr Bun & Brew is on a mission to elevate fast food into a culinary celebration.',
  fssaiLicense: '22926112000173',
  msg91AuthKey: '',
  msg91TemplateId: '',
  msg91WidgetId: ((import.meta as any).env?.VITE_MSG91_WIDGET_ID as string) || '',
  msg91TokenAuth: '',
  requireOtpVerification: true,
  menuSortMode: 'custom',
  menuGroupByCategory: false,
  orderAlertEnabled: true,
  orderAlertSound: 'classic_chime',
  orderAlertVolume: 85,
  orderAlertCustomSoundUrl: '',
  orderAlertCustomSoundName: '',
  resendApiKey: '',
  resendFromEmail: 'Mr Bun & Brew <orders@ceansys.com>',
  paymentOptions: {
    cashEnabled: true,
    cashPolicyNotice: 'Cash payment is accepted strictly BEFORE food preparation begins in kitchen.',
    upiEnabled: false,
    upiId: 'mrbun@upi',
    upiName: 'Mr Bun & Brew Central',
    cardEnabled: true,
    cardGateway: 'cashfree',
    cashfreeAppId: ((import.meta as any).env?.VITE_CASHFREE_APP_ID as string) || '',
    cashfreeSecretKey: '',
    isTestMode: false
  }
};

// In-memory state populated exclusively from Cloudflare D1 responses during the active session
let inMemorySettings: StoreSettings = DEFAULT_STORE_SETTINGS;
let inMemoryCategories: CategoryItem[] = [];
let inMemoryProducts: Product[] = [];
let inMemoryOffers: StoreOffer[] = [];
let inMemoryOutlets: Outlet[] = [];
let inMemoryPackages: PartyPackage[] = [];
let inMemoryFranchiseModels: FranchiseModel[] = [];
let inMemoryOrders: Order[] = [];
let inMemoryPartyOrders: PartyOrderBooking[] = [];

// Detect environment: In Capacitor Android WebView, prefix relative paths with live backend
const getApiEndpoint = (path: string): string => {
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const isCapacitorOrNative =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port !== '5173'));

  const base =
    (import.meta.env.VITE_API_URL as string) ||
    (isCapacitorOrNative ? 'https://mrbun.ceansystech.workers.dev' : '');

  return `${base}${path}`;
};

export const resolveMediaUrl = (url?: string | null): string => {
  const val = String(url || '').trim();
  if (!val) return '/logo.png';
  if (val.startsWith('/api/')) {
    return getApiEndpoint(val);
  }
  return val;
};

function getStoredSessionUser(): User | null {
  try {
    const item = localStorage.getItem(CURRENT_USER_KEY) || localStorage.getItem('mrbun_user');
    return item ? JSON.parse(item) : null;
  } catch {
    return null;
  }
}

function setStoredSessionUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
      localStorage.setItem('mrbun_user', JSON.stringify(user));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
      localStorage.removeItem('mrbun_user');
    }
  } catch {}
}

// Resilient API Fetch Helper with timeout and auth header
async function apiCall<T>(path: string, options?: RequestInit): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    const fullUrl = getApiEndpoint(path);
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem(AUTH_TOKEN_KEY) ||
          localStorage.getItem('mrbun_token') ||
          localStorage.getItem('mrbun_auth_token')
        : null;
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const res = await fetch(fullUrl, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(options?.headers || {})
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      let serverError = '';
      try {
        const text = await res.text();
        if (text) {
          const errorJson = JSON.parse(text);
          if (errorJson && (errorJson.error || errorJson.message)) {
            serverError = errorJson.error || errorJson.message;
          }
        }
      } catch {}
      return { success: false, error: serverError || `HTTP ${res.status}` };
    }

    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    return { success: true, data: json };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

function formatD1Error(errMsg: string, fallback: string): Error {
  if (/401|Unauthorized/i.test(errMsg)) {
    return new Error('Admin session expired or missing token. Please Sign Out and Sign In again as Admin.');
  }
  return new Error(errMsg || fallback);
}

// Unified Cloudflare D1 Integrated Database Service (No localStorage caches or local mock data)
export const dbService = {
  // 1. Store Settings (Logo, Brand Name, Contact, Legal & Payment Options)
  getSettings: (): StoreSettings => {
    return inMemorySettings;
  },

  fetchSettingsFromD1: async (): Promise<StoreSettings> => {
    const res = await apiCall<{ success: boolean; settings: StoreSettings }>('/api/settings');
    if (res.success && res.data?.settings) {
      const live = res.data.settings;
      const settings: StoreSettings = {
        ...DEFAULT_STORE_SETTINGS,
        ...live,
        paymentOptions: {
          ...DEFAULT_STORE_SETTINGS.paymentOptions,
          ...(live.paymentOptions || {})
        }
      };
      inMemorySettings = settings;
      window.dispatchEvent(new CustomEvent('mrbun-settings-changed', { detail: settings }));
      return settings;
    }
    return inMemorySettings;
  },

  updateSettings: async (partial: Partial<StoreSettings>): Promise<StoreSettings> => {
    const merged: StoreSettings = {
      ...inMemorySettings,
      ...partial,
      paymentOptions: {
        ...inMemorySettings.paymentOptions,
        ...(partial.paymentOptions || {})
      }
    };

    const res = await apiCall<{ success: boolean; settings?: StoreSettings; error?: string }>('/api/settings', {
      method: 'POST',
      body: JSON.stringify(merged)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save settings to database.');
    }

    const confirmed: StoreSettings = res.data?.settings
      ? {
          ...merged,
          ...res.data.settings,
          paymentOptions: {
            ...merged.paymentOptions,
            ...(res.data.settings.paymentOptions || {})
          }
        }
      : merged;

    inMemorySettings = confirmed;
    window.dispatchEvent(new CustomEvent('mrbun-settings-changed', { detail: confirmed }));
    return confirmed;
  },

  // 2. Dynamic Menu Management (Full CRUD in Cloudflare D1)
  getCachedProducts: (category?: string): Product[] => {
    if (!category || category === 'all') {
      return inMemoryProducts;
    }
    return inMemoryProducts.filter(p => p.category === category);
  },

  getProducts: async (category?: string): Promise<Product[]> => {
    const res = await apiCall<{ success: boolean; products: Product[] }>(
      category && category !== 'all' ? `/api/products?category=${encodeURIComponent(category)}` : '/api/products'
    );

    if (res.success && Array.isArray(res.data?.products)) {
      const prods = res.data.products.map(p => ({
        ...p,
        image: resolveMediaUrl(p.image)
      }));
      if (!category || category === 'all') {
        inMemoryProducts = prods;
      }
      return prods;
    }

    return category && category !== 'all'
      ? inMemoryProducts.filter(p => p.category === category)
      : inMemoryProducts;
  },

  getProductById: async (id: string): Promise<Product | undefined> => {
    const products = await dbService.getProducts();
    return products.find(p => p.id === id);
  },

  saveProduct: async (product: Product): Promise<Product> => {
    const res = await apiCall<{ success: boolean; product?: Product; error?: string }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(product)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save menu item to Cloudflare D1.');
    }

    const savedProd: Product = {
      ...(res.data?.product || product),
      image: resolveMediaUrl((res.data?.product || product).image)
    };

    const existingIndex = inMemoryProducts.findIndex(p => p.id === savedProd.id);
    if (existingIndex >= 0) {
      inMemoryProducts = inMemoryProducts.map(p => (p.id === savedProd.id ? savedProd : p));
    } else {
      inMemoryProducts = [savedProd, ...inMemoryProducts];
    }

    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: inMemoryProducts }));
    return savedProd;
  },

  reorderProducts: async (orderedProducts: Product[]): Promise<Product[]> => {
    const normalized = orderedProducts.map((p, idx) => ({ ...p, orderIndex: idx + 1 }));

    const res = await apiCall<{ success: boolean; error?: string }>('/api/products/reorder', {
      method: 'POST',
      body: JSON.stringify({
        items: normalized.map(p => ({ id: p.id, orderIndex: p.orderIndex }))
      })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save menu order to Cloudflare D1.');
    }

    inMemoryProducts = normalized;
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: normalized }));
    return normalized;
  },

  deleteProduct: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/products/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete menu item from Cloudflare D1.');
    }

    inMemoryProducts = inMemoryProducts.filter(p => p.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: inMemoryProducts }));
    return true;
  },

  // 2b. Dynamic Menu Categories (Full CRUD in Cloudflare D1)
  getCachedCategories: (): CategoryItem[] => {
    return inMemoryCategories;
  },

  getCategories: async (): Promise<CategoryItem[]> => {
    const res = await apiCall<{ success: boolean; categories: CategoryItem[] }>('/api/categories');
    if (res.success && Array.isArray(res.data?.categories)) {
      inMemoryCategories = res.data.categories;
      return inMemoryCategories;
    }
    return inMemoryCategories;
  },

  saveCategory: async (cat: CategoryItem): Promise<CategoryItem> => {
    const res = await apiCall<{ success: boolean; category?: CategoryItem; error?: string }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(cat)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save category to Cloudflare D1.');
    }

    const confirmedCat = res.data?.category || cat;
    const idx = inMemoryCategories.findIndex(c => c.id === confirmedCat.id);
    if (idx >= 0) {
      inMemoryCategories = inMemoryCategories.map(c => (c.id === confirmedCat.id ? confirmedCat : c));
    } else {
      inMemoryCategories = [...inMemoryCategories, confirmedCat];
    }

    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: inMemoryCategories }));
    return confirmedCat;
  },

  reorderCategories: async (orderedCategories: CategoryItem[]): Promise<CategoryItem[]> => {
    const normalized = orderedCategories.map((c, idx) => ({ ...c, orderIndex: idx + 1 }));

    const res = await apiCall<{ success: boolean; error?: string }>('/api/categories/reorder', {
      method: 'POST',
      body: JSON.stringify({
        categories: normalized.map(c => ({ id: c.id, orderIndex: c.orderIndex }))
      })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save category order to Cloudflare D1.');
    }

    inMemoryCategories = normalized;
    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: normalized }));
    return normalized;
  },

  deleteCategory: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete category from Cloudflare D1.');
    }

    inMemoryCategories = inMemoryCategories.filter(c => c.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: inMemoryCategories }));
    return true;
  },

  // 2c. Customization Presets (Reusable Sub-Category Option Lists)
  getCustomizationPresets: async (): Promise<CustomizationPreset[]> => {
    const res = await apiCall<{ success: boolean; presets?: CustomizationPreset[] }>('/api/customization-presets');
    if (res.success && Array.isArray(res.data?.presets)) {
      return res.data.presets;
    }
    return [];
  },

  saveCustomizationPreset: async (preset: CustomizationPreset): Promise<CustomizationPreset> => {
    const res = await apiCall<{ success: boolean; preset?: CustomizationPreset; error?: string }>('/api/customization-presets', {
      method: 'POST',
      body: JSON.stringify(preset)
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to save customization preset.');
    }
    return res.data?.preset || preset;
  },

  deleteCustomizationPreset: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/customization-presets/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to delete customization preset.');
    }
    return true;
  },

  // 2d. Company Expenses & Budget
  getExpenses: async (): Promise<ExpenseItem[]> => {
    const res = await apiCall<{ success: boolean; expenses?: ExpenseItem[] }>('/api/expenses');
    if (res.success && Array.isArray(res.data?.expenses)) {
      return res.data.expenses;
    }
    return [];
  },

  saveExpense: async (expense: ExpenseItem): Promise<ExpenseItem> => {
    const res = await apiCall<{ success: boolean; expense?: ExpenseItem; error?: string }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(expense)
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to save expense.');
    }
    return res.data?.expense || expense;
  },

  deleteExpense: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to delete expense.');
    }
    return true;
  },

  // 2e. Owner/Admin Approvals for Employee Menu & Outlet Changes
  getPendingApprovals: async (): Promise<PendingApproval[]> => {
    const res = await apiCall<{ success: boolean; approvals?: PendingApproval[] }>('/api/approvals');
    if (res.success && Array.isArray(res.data?.approvals)) {
      return res.data.approvals;
    }
    return [];
  },

  approvePendingChange: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/approvals/${encodeURIComponent(id)}/approve`, {
      method: 'POST'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to approve change.');
    }
    return true;
  },

  rejectPendingChange: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/approvals/${encodeURIComponent(id)}/reject`, {
      method: 'POST'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to reject change.');
    }
    return true;
  },

  // 3. Dynamic Offers & Discounts (Percentage OFF & Flat Cash Benefit in D1)
  getOffers: (): StoreOffer[] => {
    return inMemoryOffers;
  },

  fetchOffersFromD1: async (): Promise<StoreOffer[]> => {
    const res = await apiCall<{ success: boolean; offers: StoreOffer[] }>('/api/offers');
    if (res.success && Array.isArray(res.data?.offers)) {
      inMemoryOffers = res.data.offers;
      window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: inMemoryOffers }));
      return inMemoryOffers;
    }
    return inMemoryOffers;
  },

  saveOffer: async (offer: StoreOffer): Promise<StoreOffer> => {
    const res = await apiCall<{ success: boolean; offer?: StoreOffer; error?: string }>('/api/offers', {
      method: 'POST',
      body: JSON.stringify(offer)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save offer to Cloudflare D1.');
    }

    const saved = res.data?.offer || offer;
    const idx = inMemoryOffers.findIndex(o => o.id === saved.id || o.code.toUpperCase() === saved.code.toUpperCase());
    if (idx >= 0) {
      inMemoryOffers = inMemoryOffers.map((o, i) => (i === idx ? saved : o));
    } else {
      inMemoryOffers = [saved, ...inMemoryOffers];
    }

    window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: inMemoryOffers }));
    return saved;
  },

  deleteOffer: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/offers/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete offer from Cloudflare D1.');
    }

    inMemoryOffers = inMemoryOffers.filter(o => o.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: inMemoryOffers }));
    return true;
  },

  validateOffer: (
    code: string,
    subtotal: number,
    options?: {
      deliveryType?: 'delivery' | 'pickup';
      cartItems?: CartItem[];
    }
  ): {
    success: boolean;
    discountAmount: number;
    discountPercent: number;
    message: string;
    requiresTakeaway?: boolean;
    offer?: StoreOffer;
  } => {
    const normalized = code.trim().toUpperCase();
    const found = inMemoryOffers.find(o => o.code.toUpperCase() === normalized && o.isActive);

    if (!found) {
      return {
        success: false,
        discountAmount: 0,
        discountPercent: 0,
        message: `Invalid or expired coupon code "${code}".`
      };
    }

    const orderTypeRule = found.applicableOrderType || 'all';
    if (orderTypeRule === 'takeaway' && options?.deliveryType === 'delivery') {
      return {
        success: false,
        discountAmount: 0,
        discountPercent: 0,
        requiresTakeaway: true,
        offer: found,
        message: `🏪 "${found.code}" is a Takeaway-Only offer! Switch to Store Takeaway to apply this discount.`
      };
    }
    if (orderTypeRule === 'delivery' && options?.deliveryType === 'pickup') {
      return {
        success: false,
        discountAmount: 0,
        discountPercent: 0,
        offer: found,
        message: `🛵 "${found.code}" is valid on Express Delivery orders only.`
      };
    }

    let applicableSubtotal = subtotal;
    const cartItems = options?.cartItems;
    if (cartItems && cartItems.length > 0) {
      const offerScope = found.offerScope || 'cafe';
      const targetCat = found.targetCategory || 'all';
      const martCategories = new Set(['bakery-buns', 'cool-drinks', 'frozen', 'grocery']);
      const matchingItems = cartItems.filter((item) => {
        const isMartItem =
          item.product?.productScope === 'mart' ||
          martCategories.has(String(item.product?.category || '').toLowerCase()) ||
          String(item.product?.id || '').startsWith('gprod-') ||
          String(item.product?.id || '').startsWith('gp-');
        const itemScope = isMartItem ? 'mart' : 'cafe';
        if (itemScope !== offerScope) return false;
        if (targetCat !== 'all' && String(item.product?.category || '') !== targetCat) {
          return false;
        }
        return true;
      });

      if (matchingItems.length === 0) {
        return {
          success: false,
          discountAmount: 0,
          discountPercent: 0,
          offer: found,
          message:
            offerScope === 'mart'
              ? `🛒 "${found.code}" applies only to Mr Bun Mart items${targetCat !== 'all' ? ` (${targetCat})` : ''}.`
              : `🍔 "${found.code}" applies only to Café Food Menu items${targetCat !== 'all' ? ` (${targetCat})` : ''}.`
        };
      }
      applicableSubtotal = matchingItems.reduce((sum, it) => sum + Number(it.totalPrice || 0), 0);
    }

    if (applicableSubtotal < found.minOrderAmount) {
      return {
        success: false,
        discountAmount: 0,
        discountPercent: 0,
        offer: found,
        message: `Coupon "${found.code}" requires minimum ${found.offerScope === 'mart' ? 'Mart' : 'order'} amount of ₹${found.minOrderAmount}. (Current: ₹${applicableSubtotal})`
      };
    }

    if (found.discountType === 'percentage') {
      let discountAmount = Math.round((applicableSubtotal * found.discountValue) / 100);
      if (found.maxDiscount && discountAmount > found.maxDiscount) {
        discountAmount = found.maxDiscount;
      }
      return {
        success: true,
        discountAmount,
        discountPercent: applicableSubtotal === subtotal ? found.discountValue : 0,
        message: `🎉 ${found.discountValue}% OFF applied${orderTypeRule === 'takeaway' ? ' (Store Takeaway Offer)' : ''}! Saved ₹${discountAmount}.`,
        offer: found
      };
    } else {
      const discountAmount = Math.min(found.discountValue, applicableSubtotal);
      return {
        success: true,
        discountAmount,
        discountPercent: 0,
        message: `🎉 Flat ₹${discountAmount} cash discount applied${orderTypeRule === 'takeaway' ? ' (Store Takeaway Offer)' : ''}!`,
        offer: found
      };
    }
  },

  // 4. Multiple Outlets Management in Cloudflare D1
  getOutlets: async (): Promise<Outlet[]> => {
    const res = await apiCall<{ success: boolean; outlets: Outlet[] }>('/api/outlets');
    if (res.success && Array.isArray(res.data?.outlets)) {
      inMemoryOutlets = res.data.outlets.map(o => ({
        ...o,
        image: resolveMediaUrl(o.image)
      }));
      return inMemoryOutlets;
    }
    return inMemoryOutlets;
  },

  saveOutlet: async (outlet: Outlet): Promise<Outlet> => {
    const res = await apiCall<{ success: boolean; outlet?: Outlet; error?: string }>('/api/outlets', {
      method: 'POST',
      body: JSON.stringify(outlet)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save outlet to Cloudflare D1.');
    }

    const rawConfirmed = res.data?.outlet || outlet;
    const confirmedOutlet: Outlet = {
      ...rawConfirmed,
      image: resolveMediaUrl(rawConfirmed.image)
    };
    const idx = inMemoryOutlets.findIndex(o => o.id === confirmedOutlet.id);
    if (idx >= 0) {
      inMemoryOutlets = inMemoryOutlets.map(o => (o.id === confirmedOutlet.id ? confirmedOutlet : o));
    } else {
      inMemoryOutlets = [...inMemoryOutlets, confirmedOutlet];
    }

    window.dispatchEvent(new CustomEvent('mrbun-outlets-changed', { detail: inMemoryOutlets }));
    return confirmedOutlet;
  },

  deleteOutlet: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/outlets/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete outlet from Cloudflare D1.');
    }

    inMemoryOutlets = inMemoryOutlets.filter(o => o.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-outlets-changed', { detail: inMemoryOutlets }));
    return true;
  },

  // 5. Auth & User operations with MSG91 OTP Verification
  sendOtp: async (phone: string): Promise<{ success: boolean; message?: string; devOtp?: string; error?: string }> => {
    const res = await apiCall<{ success: boolean; message?: string; devOtp?: string; error?: string }>('/api/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone })
    });
    if (res.success && res.data) {
      if (!res.data.success) {
        return {
          success: false,
          error: res.data.error || 'Failed to dispatch OTP SMS via MSG91.'
        };
      }
      return res.data;
    }

    return {
      success: false,
      error: res.error || 'Failed to communicate with SMS service. Please verify your connection or try again.'
    };
  },

  verifyOtp: async (phone: string, otp: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    const res = await apiCall<{ success: boolean; message?: string; error?: string }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp })
    });
    if (res.success && res.data?.success) {
      return res.data;
    }
    return { success: false, error: res.data?.error || res.error || 'Invalid OTP code. Please enter the correct code.' };
  },

  getAuthToken: (): string | null => {
    try {
      return (
        localStorage.getItem(AUTH_TOKEN_KEY) ||
        localStorage.getItem('mrbun_token') ||
        localStorage.getItem('mrbun_auth_token')
      );
    } catch {
      return null;
    }
  },

  setAuthToken: (token: string | null): void => {
    try {
      if (token) {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
        localStorage.setItem('mrbun_token', token);
      } else {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem('mrbun_token');
        localStorage.removeItem('mrbun_auth_token');
      }
    } catch {}
  },

  login: async (identifier: string, password: string): Promise<{ success: boolean; user?: User; error?: string }> => {
    const raw = (identifier || '').trim();
    const cleanPhone = raw.replace(/\D/g, '').slice(-10);

    const res = await apiCall<{ success: boolean; user?: User; token?: string; error?: string }>('/api/users/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: raw, email: raw, phone: cleanPhone, password })
    });

    if (res.success && res.data?.user) {
      if (res.data.token) {
        dbService.setAuthToken(res.data.token);
      }
      setStoredSessionUser(res.data.user);
      return { success: true, user: res.data.user };
    }

    return { success: false, error: res.data?.error || res.error || 'Invalid credentials.' };
  },

  // 5b. Team & Staff Role Management in Cloudflare D1
  getAllUsers: async (): Promise<User[]> => {
    const res = await apiCall<{ success: boolean; users: User[] }>('/api/users');
    if (res.success && Array.isArray(res.data?.users)) {
      return res.data.users;
    }
    return [];
  },

  createStaffUser: async (userData: Partial<User> & { password?: string }): Promise<User> => {
    const res = await apiCall<{ success: boolean; user?: User; error?: string; message?: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    if (!res.success || !res.data?.user) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to create staff member in database.');
    }
    return res.data.user;
  },

  updateStaffUser: async (id: string, userData: Partial<User> & { password?: string }): Promise<User> => {
    const res = await apiCall<{ success: boolean; user?: User; error?: string }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
    if (!res.success || !res.data?.user) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update staff member in database.');
    }
    return res.data.user;
  },

  deleteStaffUser: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete staff member.');
    }
    return true;
  },

  register: async (
    name: string,
    phone: string,
    password: string,
    email = '',
    address = '',
    otp = ''
  ): Promise<{ success: boolean; user?: User; error?: string }> => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const normalizedEmail = (email || `${cleanPhone}@mrbun.in`).trim().toLowerCase();

    const res = await apiCall<{ success: boolean; user?: User; token?: string; error?: string }>('/api/users/register', {
      method: 'POST',
      body: JSON.stringify({ name, email: normalizedEmail, phone: cleanPhone, address, password, otp })
    });

    if (res.success && res.data?.user) {
      if (res.data.token) {
        dbService.setAuthToken(res.data.token);
      }
      setStoredSessionUser(res.data.user);
      return { success: true, user: res.data.user };
    }

    return { success: false, error: res.data?.error || res.error || 'Registration failed.' };
  },

  getCurrentUser: (): User | null => {
    return getStoredSessionUser();
  },

  updateCurrentUser: (updated: Partial<User>): User | null => {
    const current = dbService.getCurrentUser();
    if (!current) return null;
    const merged = { ...current, ...updated };
    setStoredSessionUser(merged);
    apiCall('/api/users/profile', {
      method: 'POST',
      body: JSON.stringify(merged)
    }).catch(() => {});
    return merged;
  },

  updateUserProfile: async (updated: Partial<User> & { otp?: string }): Promise<{ success: boolean; user?: User; error?: string }> => {
    const current = dbService.getCurrentUser();
    const payload = {
      id: current?.id,
      email: current?.email,
      phone: current?.phone,
      ...updated
    };

    const res = await apiCall<{ success: boolean; user?: User; error?: string; message?: string }>('/api/users/profile', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res.success && res.data?.user) {
      setStoredSessionUser(res.data.user);
      return { success: true, user: res.data.user };
    }

    return { success: false, error: res.data?.error || res.error || 'Failed to update profile.' };
  },

  logout: (): void => {
    dbService.setAuthToken(null);
    setStoredSessionUser(null);
  },

  // 6. Food Orders & Owner Approvals Workflow in Cloudflare D1
  createOrder: async (orderData: Omit<Order, 'id' | 'createdAt' | 'fssaiLicense'> & { id?: string }): Promise<Order> => {
    const settings = dbService.getSettings();
    const orderId = orderData.id || ('ORD-' + Math.floor(10000 + Math.random() * 90000));
    const now = new Date().toISOString();

    const adminNotification: NotificationDispatch = {
      sentToPhone: settings.phone,
      sentToEmail: settings.email,
      dispatchedAt: now,
      type: 'order_placed_to_owner',
      message: `[NEW ${settings.brandName.toUpperCase()} ORDER #${orderId}] Customer: ${orderData.customerName} (${orderData.customerPhone}) placed order for ₹${orderData.totalAmount} via ${orderData.paymentMethod.toUpperCase()} (${orderData.paymentStatus}). STATUS: PENDING OWNER APPROVAL.`
    };

    const newOrder: Order = {
      ...orderData,
      id: orderId,
      fssaiLicense: settings.fssaiLicense,
      orderStatus: 'pending',
      createdAt: now,
      estimatedDeliveryTime: '25-30 mins',
      adminNotification
    };

    const res = await apiCall<{ success: boolean; order?: Order; error?: string }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(newOrder)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to create order in database.');
    }

    inMemoryOrders = [newOrder, ...inMemoryOrders];

    notifyNewOrderPlaced({
      id: newOrder.id,
      orderStatus: newOrder.orderStatus,
      updatedAt: now
    });

    return newOrder;
  },

  approveOrder: async (orderId: string): Promise<Order | null> => {
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
      error?: string;
    }>(`/api/orders/${encodeURIComponent(orderId)}/approve`, {
      method: 'POST'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to approve order in database.');
    }

    const settings = dbService.getSettings();
    const now = new Date().toISOString();
    let order = inMemoryOrders.find(o => o.id === orderId) || null;
    if (order) {
      order = {
        ...order,
        orderStatus: 'confirmed',
        approvedAt: now,
        approvedBy: `${settings.brandName} Owner (${settings.phone})`,
        customerConfirmation: res.data?.customerConfirmation || order.customerConfirmation
      };
      inMemoryOrders = inMemoryOrders.map(o => (o.id === orderId ? order! : o));
    }

    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    emitOrderStatusDeltas([
      {
        id: orderId,
        orderStatus: 'confirmed',
        approvedAt: now,
        updatedAt: now
      }
    ]);

    return order;
  },

  updateOrderStatus: async (orderId: string, status: Order['orderStatus']): Promise<Order | null> => {
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
      error?: string;
    }>(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update order status in database.');
    }

    let order = inMemoryOrders.find(o => o.id === orderId) || null;
    if (order) {
      order = {
        ...order,
        orderStatus: status,
        paymentStatus: status === 'cancelled' && order.paymentStatus === 'paid' ? 'refund_pending' : order.paymentStatus,
        customerConfirmation: res.data?.customerConfirmation || order.customerConfirmation
      };
      inMemoryOrders = inMemoryOrders.map(o => (o.id === orderId ? order! : o));
    }

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    emitOrderStatusDeltas([
      {
        id: orderId,
        orderStatus: status,
        updatedAt: new Date().toISOString()
      }
    ]);

    return order;
  },

  updateOrderPaymentStatus: async (
    orderId: string,
    paymentStatus: Order['paymentStatus']
  ): Promise<Order | null> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update order payment status.');
    }

    let order = inMemoryOrders.find(o => o.id === orderId) || null;
    if (order) {
      order = { ...order, paymentStatus };
      inMemoryOrders = inMemoryOrders.map(o => (o.id === orderId ? order! : o));
    }

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    return order;
  },

  deleteOrder: async (orderId: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete order from Cloudflare D1.');
    }

    inMemoryOrders = inMemoryOrders.filter(o => o.id !== orderId);
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return true;
  },

  getAllOrders: async (): Promise<Order[]> => {
    const res = await apiCall<{ success: boolean; orders: Order[] }>('/api/orders');
    if (res.success && Array.isArray(res.data?.orders)) {
      inMemoryOrders = res.data.orders;
      return inMemoryOrders;
    }
    return inMemoryOrders;
  },

  getUserOrders: async (emailOrUserId: string): Promise<Order[]> => {
    const search = emailOrUserId.toLowerCase();
    const res = await apiCall<{ success: boolean; orders: Order[] }>(`/api/orders?email=${encodeURIComponent(search)}`);
    if (res.success && Array.isArray(res.data?.orders)) {
      return res.data.orders;
    }
    return [];
  },

  // 7. Party Bookings & Approvals Workflow in Cloudflare D1
  createPartyOrder: async (data: Omit<PartyOrderBooking, 'id' | 'createdAt' | 'status'>): Promise<PartyOrderBooking> => {
    const settings = dbService.getSettings();
    const partyId = 'PARTY-' + Math.floor(100 + Math.random() * 900);
    const now = new Date().toISOString();

    const adminNotification: NotificationDispatch = {
      sentToPhone: settings.phone,
      sentToEmail: settings.email,
      dispatchedAt: now,
      type: 'order_placed_to_owner',
      message: `[NEW ${settings.brandName.toUpperCase()} PARTY BOOKING #${partyId}] ${data.fullName} (${data.phone}) booked ${data.eventType} for ${data.guestCount} guests. Est Budget: ₹${data.budgetEstimate}. STATUS: PENDING OWNER APPROVAL.`
    };

    const newBooking: PartyOrderBooking = {
      ...data,
      id: partyId,
      status: 'pending',
      createdAt: now,
      adminNotification
    };

    const res = await apiCall<{ success: boolean; error?: string }>('/api/party', {
      method: 'POST',
      body: JSON.stringify(newBooking)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to submit party booking.');
    }

    inMemoryPartyOrders = [newBooking, ...inMemoryPartyOrders];
    return newBooking;
  },

  approvePartyOrder: async (partyId: string): Promise<PartyOrderBooking | null> => {
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
      error?: string;
    }>(`/api/party/${encodeURIComponent(partyId)}/approve`, {
      method: 'POST'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to approve party booking.');
    }

    const settings = dbService.getSettings();
    const now = new Date().toISOString();
    let booking = inMemoryPartyOrders.find(b => b.id === partyId) || null;
    if (booking) {
      booking = {
        ...booking,
        status: 'confirmed',
        approvedAt: now,
        approvedBy: `${settings.brandName} Catering Desk (${settings.phone})`,
        customerConfirmation: res.data?.customerConfirmation || booking.customerConfirmation
      };
      inMemoryPartyOrders = inMemoryPartyOrders.map(b => (b.id === partyId ? booking! : b));
    }

    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking;
  },

  rejectPartyOrder: async (partyId: string): Promise<PartyOrderBooking | null> => {
    const res = await apiCall<{
      success: boolean;
      paymentStatus?: PartyOrderBooking['paymentStatus'];
      customerConfirmation?: NotificationDispatch;
      error?: string;
    }>(`/api/party/${encodeURIComponent(partyId)}/reject`, {
      method: 'POST'
    });

    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to reject party booking.');
    }

    let booking = inMemoryPartyOrders.find(b => b.id === partyId) || null;
    if (booking) {
      booking = {
        ...booking,
        status: 'rejected',
        paymentStatus: res.data?.paymentStatus || (booking.paymentStatus === 'paid' ? 'refund_pending' : booking.paymentStatus),
        customerConfirmation: res.data?.customerConfirmation || booking.customerConfirmation
      };
      inMemoryPartyOrders = inMemoryPartyOrders.map(b => (b.id === partyId ? booking! : b));
    }

    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking;
  },

  getAllPartyOrders: async (): Promise<PartyOrderBooking[]> => {
    const res = await apiCall<{ success: boolean; partyBookings: PartyOrderBooking[] }>('/api/party');
    if (res.success && Array.isArray(res.data?.partyBookings)) {
      inMemoryPartyOrders = res.data.partyBookings;
      return inMemoryPartyOrders;
    }
    return inMemoryPartyOrders;
  },

  updatePartyOrderStatus: async (id: string, status: PartyOrderBooking['status']): Promise<PartyOrderBooking | null> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/party/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update party booking status.');
    }

    let booking = inMemoryPartyOrders.find(b => b.id === id) || null;
    if (booking) {
      booking = { ...booking, status };
      inMemoryPartyOrders = inMemoryPartyOrders.map(b => (b.id === id ? booking! : b));
    }

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking;
  },

  updatePartyPaymentStatus: async (
    id: string,
    paymentStatus: PartyOrderBooking['paymentStatus']
  ): Promise<PartyOrderBooking | null> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/party/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus })
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update party payment status.');
    }

    let booking = inMemoryPartyOrders.find(b => b.id === id) || null;
    if (booking) {
      booking = { ...booking, paymentStatus };
      inMemoryPartyOrders = inMemoryPartyOrders.map(b => (b.id === id ? booking! : b));
    }

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking;
  },

  deletePartyOrder: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/party/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to delete party booking.');
    }
    inMemoryPartyOrders = inMemoryPartyOrders.filter(b => b.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return true;
  },

  // 7b. Curated Celebration Packages (Dynamic Admin Package Customization in Cloudflare D1)
  getPartyPackages: async (): Promise<PartyPackage[]> => {
    const res = await apiCall<{ success: boolean; packages: PartyPackage[] }>('/api/packages');
    if (res.success && Array.isArray(res.data?.packages)) {
      inMemoryPackages = res.data.packages.map(p => {
        const numericPrice = Number(p.price ?? p.pricePerGuest) || 299;
        return {
          ...p,
          price: numericPrice,
          pricePerGuest: numericPrice,
          minGuests: Number(p.minGuests) || 10,
          priceType: (p.priceType || 'per_plate') as 'per_plate' | 'fixed',
          image: resolveMediaUrl(p.image),
          includes: Array.isArray(p.includes) ? p.includes : []
        };
      });
      return inMemoryPackages;
    }
    return inMemoryPackages;
  },

  fetchPartyPackagesFromD1: async (): Promise<PartyPackage[]> => {
    return dbService.getPartyPackages();
  },

  savePartyPackage: async (pkg: PartyPackage): Promise<PartyPackage> => {
    const numericPrice = Number(pkg.price ?? pkg.pricePerGuest) || 299;
    const normalizedPkg: PartyPackage = {
      ...pkg,
      price: numericPrice,
      pricePerGuest: numericPrice,
      minGuests: Math.max(1, Number(pkg.minGuests) || 10),
      priceType: (pkg.priceType || 'per_plate') as 'per_plate' | 'fixed',
      includes: Array.isArray(pkg.includes)
        ? pkg.includes.map(s => String(s).trim()).filter(Boolean)
        : []
    };

    const res = await apiCall<{ success: boolean; package?: PartyPackage; error?: string }>('/api/packages', {
      method: 'POST',
      body: JSON.stringify(normalizedPkg)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save package to Cloudflare D1.');
    }

    const rawConfirmed = res.data?.package || normalizedPkg;
    const confirmedPkg: PartyPackage = {
      ...normalizedPkg,
      ...rawConfirmed,
      price: Number(rawConfirmed.price ?? numericPrice) || numericPrice,
      pricePerGuest: Number(rawConfirmed.price ?? numericPrice) || numericPrice,
      image: resolveMediaUrl(rawConfirmed.image)
    };

    const idx = inMemoryPackages.findIndex(p => p.id === confirmedPkg.id);
    if (idx >= 0) {
      inMemoryPackages = inMemoryPackages.map(p => (p.id === confirmedPkg.id ? confirmedPkg : p));
    } else {
      inMemoryPackages = [...inMemoryPackages, confirmedPkg];
    }

    window.dispatchEvent(new CustomEvent('mrbun-packages-changed', { detail: inMemoryPackages }));
    return confirmedPkg;
  },

  deletePartyPackage: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/packages/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete package from Cloudflare D1.');
    }

    inMemoryPackages = inMemoryPackages.filter(p => p.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-packages-changed', { detail: inMemoryPackages }));
    return true;
  },

  // 7c. Franchise Models / Formats (CRUD in Cloudflare D1)
  getFranchiseModels: async (): Promise<FranchiseModel[]> => {
    const res = await apiCall<{ success: boolean; models: FranchiseModel[] }>('/api/franchise-models');
    if (res.success && Array.isArray(res.data?.models)) {
      inMemoryFranchiseModels = res.data.models;
      return inMemoryFranchiseModels;
    }
    return inMemoryFranchiseModels;
  },

  fetchFranchiseModelsFromD1: async (): Promise<FranchiseModel[]> => {
    return dbService.getFranchiseModels();
  },

  saveFranchiseModel: async (model: FranchiseModel): Promise<FranchiseModel> => {
    const res = await apiCall<{ success: boolean; model?: FranchiseModel; error?: string }>('/api/franchise-models', {
      method: 'POST',
      body: JSON.stringify(model)
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save franchise format to Cloudflare D1.');
    }

    const savedModel = res.data?.model || model;
    const idx = inMemoryFranchiseModels.findIndex(m => m.id === savedModel.id);
    if (idx >= 0) {
      inMemoryFranchiseModels = inMemoryFranchiseModels.map(m => (m.id === savedModel.id ? savedModel : m));
    } else {
      inMemoryFranchiseModels = [...inMemoryFranchiseModels, savedModel];
    }

    window.dispatchEvent(new CustomEvent('mrbun-franchise-models-changed', { detail: inMemoryFranchiseModels }));
    return savedModel;
  },

  deleteFranchiseModel: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/franchise-models?id=${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete franchise format from Cloudflare D1.');
    }

    inMemoryFranchiseModels = inMemoryFranchiseModels.filter(m => m.id !== id);
    window.dispatchEvent(new CustomEvent('mrbun-franchise-models-changed', { detail: inMemoryFranchiseModels }));
    return true;
  },

  // 8. Franchise Expression of Interest in Cloudflare D1
  submitFranchise: async (formData: any): Promise<{ success: boolean; referenceId?: string; message?: string }> => {
    const res = await apiCall<{ success: boolean; referenceId?: string; message?: string; error?: string }>('/api/franchise', {
      method: 'POST',
      body: JSON.stringify(formData)
    });

    if (res.success && res.data?.referenceId) {
      return res.data;
    }

    throw new Error(res.data?.error || res.error || 'Failed to submit franchise application.');
  },

  // 9. Cashfree Payment Gateway Integration
  createCashfreeOrder: async (data: {
    orderId?: string;
    orderAmount: number;
    customerPhone: string;
    customerName: string;
    customerEmail?: string;
    userId?: string;
  }): Promise<{
    success: boolean;
    orderId?: string;
    paymentSessionId?: string;
    cfOrderId?: string;
    isTestMode?: boolean;
    error?: string;
  }> => {
    const res = await apiCall<{
      success: boolean;
      orderId?: string;
      paymentSessionId?: string;
      cfOrderId?: string;
      isTestMode?: boolean;
      error?: string;
    }>('/api/payments/cashfree/create-order', {
      method: 'POST',
      body: JSON.stringify(data)
    });

    if (res.success && res.data?.success && res.data.paymentSessionId) {
      return res.data;
    }

    return {
      success: false,
      error: res.data?.error || res.error || 'Failed to initiate Cashfree payment session.'
    };
  },

  verifyCashfreeOrder: async (orderId: string): Promise<{
    success: boolean;
    orderId?: string;
    orderStatus?: string;
    isPaid?: boolean;
    cfOrder?: any;
    error?: string;
  }> => {
    const res = await apiCall<{
      success: boolean;
      orderId?: string;
      orderStatus?: string;
      isPaid?: boolean;
      cfOrder?: any;
      error?: string;
    }>('/api/payments/cashfree/verify-order', {
      method: 'POST',
      body: JSON.stringify({ orderId })
    });

    if (res.success && res.data) {
      return res.data;
    }

    return {
      success: false,
      error: res.data?.error || res.error || 'Failed to verify Cashfree payment.'
    };
  },

  // 10. Contact Inquiries & Direct Email Dispatch to contact@mrbun.in
  submitContactMessage: async (data: {
    name: string;
    phone: string;
    email?: string;
    subject: string;
    message: string;
    sentToEmail?: string;
  }): Promise<{
    success: boolean;
    id: string;
    sentToEmail: string;
    emailDelivered: boolean;
    message: string;
  }> => {
    const settings = dbService.getSettings();
    const targetEmail = data.sentToEmail || settings.email || 'contact@mrbun.in';
    const messageId = 'MSG-' + Math.floor(10000 + Math.random() * 90000);
    const now = new Date().toISOString();

    const newContactMessage: ContactMessage = {
      id: messageId,
      name: data.name,
      phone: data.phone,
      email: data.email || '',
      subject: data.subject || 'General Inquiry',
      message: data.message,
      sentToEmail: targetEmail,
      status: 'new',
      createdAt: now
    };

    let emailDelivered = false;
    try {
      const emailPayload = {
        name: data.name,
        phone: data.phone,
        email: data.email || 'Not provided',
        subject: data.subject || 'General Inquiry',
        message: data.message,
        _subject: `[Mr Bun & Brew Contact Form] ${data.subject || 'Inquiry'} from ${data.name} (${data.phone})`,
        _template: 'table',
        _captcha: 'false'
      };

      const emailRes = await fetch(`https://formsubmit.co/ajax/${targetEmail}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(emailPayload)
      });

      if (emailRes.ok) {
        emailDelivered = true;
      }
    } catch (err) {
      console.warn('Direct FormSubmit email forwarding notice:', err);
    }

    const res = await apiCall<{ success: boolean; error?: string }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(newContactMessage)
    });

    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to save inquiry to database.');
    }

    return {
      success: true,
      id: messageId,
      sentToEmail: targetEmail,
      emailDelivered,
      message: 'Our team will contact you soon.'
    };
  },

  getAllContactMessages: async (): Promise<ContactMessage[]> => {
    const res = await apiCall<{ success: boolean; messages: ContactMessage[] }>('/api/contact');
    if (res.success && Array.isArray(res.data?.messages)) {
      return res.data.messages;
    }
    return [];
  },

  updateContactMessageStatus: async (id: string, status: ContactMessage['status']): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/contact/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update contact message status.');
    }
    return true;
  },

  // 11. Delivery Partners (KYC Verification, Order Assignment & Live Portal)
  getDeliveryPartners: async (): Promise<DeliveryPartner[]> => {
    const res = await apiCall<{ success: boolean; partners: DeliveryPartner[] }>('/api/delivery-partners');
    if (res.success && Array.isArray(res.data?.partners)) {
      return res.data.partners.map((p) => ({
        ...p,
        aadharImage: p.aadharImage ? resolveMediaUrl(p.aadharImage) : '',
        panImage: p.panImage ? resolveMediaUrl(p.panImage) : ''
      }));
    }
    return [];
  },

  saveDeliveryPartnerAdmin: async (payload: {
    id?: string;
    name: string;
    phone: string;
    email?: string;
    password?: string;
    aadharNumber: string;
    panNumber: string;
    vehicleNumber?: string;
    photoImage?: string;
    aadharImage?: string;
    panImage?: string;
    payoutPerDelivery?: number;
    verificationStatus?: DeliveryPartnerVerificationStatus;
  }): Promise<{ success: boolean; id?: string }> => {
    const res = await apiCall<{ success: boolean; id?: string; error?: string }>('/api/delivery-partners', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to save delivery partner.');
    }
    return { success: true, id: res.data?.id };
  },

  verifyDeliveryPartner: async (
    id: string,
    verificationStatus: DeliveryPartnerVerificationStatus,
    verificationNotes = ''
  ): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(
      `/api/delivery-partners/${encodeURIComponent(id)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus, verificationNotes })
      }
    );
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update partner verification.');
    }
    return true;
  },

  deleteDeliveryPartner: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(
      `/api/delivery-partners/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to delete delivery partner.');
    }
    return true;
  },

  assignOrderPartner: async (
    orderId: string,
    partnerId: string,
    markOutForDelivery = true
  ): Promise<{
    success: boolean;
    assignedPartnerId?: string | null;
    assignedPartnerName?: string;
    assignedPartnerPhone?: string;
    orderStatus?: string;
  }> => {
    const res = await apiCall<{
      success: boolean;
      assignedPartnerId?: string | null;
      assignedPartnerName?: string;
      assignedPartnerPhone?: string;
      orderStatus?: string;
      error?: string;
    }>(`/api/orders/${encodeURIComponent(orderId)}/assign-partner`, {
      method: 'POST',
      body: JSON.stringify({ partnerId, markOutForDelivery })
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to assign delivery partner.');
    }
    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    return res.data || { success: true };
  },

  registerDeliveryPartner: async (payload: {
    name: string;
    phone: string;
    email?: string;
    password: string;
    aadharNumber: string;
    panNumber: string;
    vehicleNumber?: string;
    photoImage?: string;
    aadharImage?: string;
    panImage?: string;
    accessToken?: string;
    otp?: string;
  }): Promise<{ success: boolean; partner?: DeliveryPartner; message?: string; error?: string }> => {
    const res = await apiCall<{
      success: boolean;
      partner?: DeliveryPartner;
      message?: string;
      error?: string;
    }>('/api/delivery-partners/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!res.success || res.data?.success === false) {
      return {
        success: false,
        error: res.data?.error || res.error || 'Failed to submit delivery partner registration.'
      };
    }
    return {
      success: true,
      partner: res.data?.partner,
      message: res.data?.message
    };
  },

  loginDeliveryPartner: async (payload: {
    phone: string;
    password?: string;
    accessToken?: string;
    otp?: string;
  }): Promise<{
    success: boolean;
    user?: User;
    partner?: DeliveryPartner;
    token?: string;
    verificationStatus?: string;
    error?: string;
  }> => {
    const res = await apiCall<{
      success: boolean;
      user?: User;
      partner?: DeliveryPartner;
      token?: string;
      verificationStatus?: string;
      error?: string;
    }>('/api/delivery-partners/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res.success && res.data?.success && res.data.user && res.data.token) {
      dbService.setAuthToken(res.data.token);
      setStoredSessionUser(res.data.user);
      return res.data;
    }

    return {
      success: false,
      verificationStatus: res.data?.verificationStatus,
      partner: res.data?.partner,
      error: res.data?.error || res.error || 'Login failed.'
    };
  },

  getDeliveryPartnerMyOrders: async (): Promise<{ partner: DeliveryPartner | null; orders: Order[] }> => {
    const res = await apiCall<{
      success: boolean;
      partner?: DeliveryPartner | null;
      orders?: Order[];
      error?: string;
    }>('/api/delivery-partner/my-orders');
    if (res.success && res.data) {
      return {
        partner: res.data.partner || null,
        orders: Array.isArray(res.data.orders) ? res.data.orders : []
      };
    }
    return { partner: null, orders: [] };
  },

  fetchDeliveryPartnerLiveStatus: async (
    etag?: string
  ): Promise<{ notModified: boolean; etag?: string }> => {
    try {
      const fullUrl = getApiEndpoint('/api/delivery-partner/live-status');
      const token = dbService.getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (etag) headers['If-None-Match'] = `"${etag.replace(/^"|"$/g, '')}"`;

      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(fullUrl, { headers, signal: controller.signal });
      clearTimeout(tid);

      if (res.status === 304) {
        return { notModified: true, etag: res.headers.get('ETag')?.replace(/^"|"$/g, '') || etag };
      }
      if (!res.ok) {
        return { notModified: true, etag };
      }
      const data = await res.json().catch(() => ({}));
      const nextTag = data?.etag || res.headers.get('ETag')?.replace(/^"|"$/g, '') || etag;
      return { notModified: false, etag: nextTag };
    } catch {
      return { notModified: true, etag };
    }
  },

  updateDeliveryPartnerAvailability: async (isAvailable: boolean): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>('/api/delivery-partner/availability', {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable })
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update availability.');
    }
    return true;
  },

  updateDeliveryPartnerPayout: async (
    id: string,
    payload: { payoutPerDelivery?: number; settledAmount?: number; addSettledAmount?: number }
  ): Promise<{ payoutPerDelivery: number; settledAmount: number; lastSettledAt?: string }> => {
    const res = await apiCall<{
      success: boolean;
      payoutPerDelivery?: number;
      settledAmount?: number;
      lastSettledAt?: string;
      error?: string;
    }>(`/api/delivery-partners/${encodeURIComponent(id)}/payout`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    if (!res.success || res.data?.success === false) {
      throw formatD1Error(res.data?.error || res.error || '', 'Failed to update partner payout.');
    }
    return {
      payoutPerDelivery: Number(res.data?.payoutPerDelivery || 35),
      settledAmount: Number(res.data?.settledAmount || 0),
      lastSettledAt: res.data?.lastSettledAt
    };
  },

  fetchAuthorizedImageBlobUrl: async (url: string): Promise<string> => {
    if (!url || url.startsWith('data:') || url.startsWith('http://') && !url.includes('/api/')) {
      return url;
    }
    const fullUrl = resolveMediaUrl(url);
    const token = dbService.getAuthToken();
    const res = await fetch(fullUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      throw new Error('Could not load document image');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
};
