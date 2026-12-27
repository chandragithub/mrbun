import { 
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
  ContactMessage
} from '../types';
import { MENU_PRODUCTS, INITIAL_CATEGORIES } from '../data/menuData';
import { PARTY_PACKAGES } from '../data/partyPackages';
import { INITIAL_FRANCHISE_MODELS } from '../data/franchiseModels';
import { emitOrderStatusDeltas, notifyNewOrderPlaced } from './orderLiveSync';

// Local Cache Keys for Instant UI rendering & Offline Resilience
const SETTINGS_STORAGE_KEY = 'mrbun_settings_v4';
const CATEGORIES_STORAGE_KEY = 'mrbun_categories_v1';
const PRODUCTS_STORAGE_KEY = 'mrbun_products_v3';
const OFFERS_STORAGE_KEY = 'mrbun_offers_v3';
const OUTLETS_STORAGE_KEY = 'mrbun_outlets_v3';
const PACKAGES_STORAGE_KEY = 'mrbun_packages_v3';
const FRANCHISE_MODELS_STORAGE_KEY = 'mrbun_franchise_models_v1';
const USERS_STORAGE_KEY = 'mrbun_users_db_v2';
const ORDERS_STORAGE_KEY = 'mrbun_orders_db_v2';
const PARTY_ORDERS_STORAGE_KEY = 'mrbun_party_orders_db_v2';
const CONTACT_MESSAGES_STORAGE_KEY = 'mrbun_contact_messages_v1';
const CURRENT_USER_KEY = 'mrbun_active_session_v2';
const AUTH_TOKEN_KEY = 'mrbun_auth_token_v1';

export const INITIAL_CONTACT_MESSAGES: ContactMessage[] = [
  {
    id: 'MSG-88412',
    name: 'Rahul Sharma',
    phone: '9476088111',
    email: 'rahul.sharma@example.com',
    subject: 'Party & Catering Inquiry',
    message: 'We are planning a birthday party for 40 guests this weekend. Would love to know customized combo options and setup availability.',
    sentToEmail: 'contact@mrbun.in',
    status: 'new',
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
  }
];

const isLocalEnvironment = 
  (typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || 
     window.location.hostname === '127.0.0.1' || 
     window.location.hostname.endsWith('.local'))) || 
  Boolean((import.meta as any).env?.DEV);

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

export const INITIAL_OFFERS: StoreOffer[] = [
  {
    id: 'off-1',
    code: 'MRBUN50',
    title: 'Flat ₹50 Instant Cash Benefit',
    description: 'Save ₹50 direct cash on orders above ₹299',
    discountType: 'flat',
    discountValue: 50,
    minOrderAmount: 299,
    isActive: true
  },
  {
    id: 'off-2',
    code: 'PARTY20',
    title: '20% Mega Celebration Off',
    description: 'Get 20% discount on party feasting orders above ₹800',
    discountType: 'percentage',
    discountValue: 20,
    minOrderAmount: 800,
    maxDiscount: 300,
    isActive: true
  },
  {
    id: 'off-3',
    code: 'FIRSTBITE',
    title: 'Flat ₹75 Welcome Bonus',
    description: 'Direct cash discount on your first crave box above ₹350',
    discountType: 'flat',
    discountValue: 75,
    minOrderAmount: 350,
    isActive: true
  }
];

export const INITIAL_OUTLETS: Outlet[] = [
  {
    id: 'outlet-1',
    name: 'Mr Bun Flagship Diner & Central Kitchen',
    type: 'Dine-In • Takeaway • Live Counter • Party Hall',
    address: 'Plot 42, Food Court Boulevard, Central Plaza, Main Avenue',
    landmark: 'Opposite City Center Mall, Near Apollo Fountain',
    phone: '9476088111',
    timings: '11:00 AM – 01:00 AM (All Days)',
    status: 'Open Now',
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    features: ['65+ Seating Dine-in', 'Private Party Hall', 'Live Burger Grill', 'Free Wi-Fi', 'Valet Parking', 'Kids Play Zone'],
    seatingCapacity: '65 Guests',
    isFlagship: true
  },
  {
    id: 'outlet-2',
    name: 'Mr Bun Express - Cyber Tech Hub',
    type: 'Express Lunch Boxes • Office Catering • Takeaway',
    address: 'Tower B, Ground Floor, Global Cyber Tech Park, Sector 4',
    landmark: 'Adjacent to Metro Gate 3',
    phone: '9476088111',
    timings: '10:30 AM – 11:30 PM (Mon – Sat)',
    status: 'Open Now',
    image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=800&q=80',
    features: ['Quick 5-min Pickup Counter', 'Corporate Bento Boxes', 'Drive-Thru Lane', 'Air Conditioned', 'Contactless UPI'],
    seatingCapacity: '25 Quick Seats',
    isFlagship: false
  },
  {
    id: 'outlet-3',
    name: 'Mr Bun Late Night Delivery Kitchen',
    type: 'High-Speed Express Delivery • Midnight Cravings',
    address: 'Shop 12, Metro Interchange Arcade, Railway Station Road',
    landmark: 'Behind Central Post Office',
    phone: '9476088111',
    timings: '11:00 AM – 02:00 AM (Midnight Special)',
    status: 'Late Night Available',
    image: 'https://images.unsplash.com/photo-1559925393-8be0ec4767c8?auto=format&fit=crop&w=800&q=80',
    features: ['Insulated Hot Warmer Depot', 'Superfast 25-min Radius', 'Late Night Burgers & Pizzas', 'Strict FSSAI Sanitization'],
    seatingCapacity: 'Takeaway & Delivery Only',
    isFlagship: false
  }
];

export const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin',
    name: 'Mr Bun & Brew Master Admin',
    email: 'admin@mrbun.in',
    phone: '9476088111',
    role: 'admin',
    assignedOutlet: 'All Outlets',
    status: 'active',
    address: 'Mr Bun & Brew Flagship Kitchen, Central Plaza'
  }
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'ORD-89421',
    userId: 'usr-demo-1',
    customerName: 'Rahul Sharma',
    customerEmail: 'rahul.sharma@example.com',
    customerPhone: '9876543210',
    deliveryType: 'delivery',
    deliveryAddress: 'Flat 402, Green Glen Heights, Park Street',
    items: [
      {
        cartItemId: 'item-1',
        product: MENU_PRODUCTS[0],
        quantity: 2,
        cheeseBurst: true,
        unitPrice: 228,
        totalPrice: 456
      },
      {
        cartItemId: 'item-2',
        product: MENU_PRODUCTS[3],
        quantity: 1,
        unitPrice: 129,
        totalPrice: 129
      }
    ],
    subtotal: 585,
    discount: 50,
    tax: 27,
    deliveryFee: 0,
    totalAmount: 562,
    paymentMethod: 'upi',
    paymentStatus: 'paid',
    orderStatus: 'confirmed',
    orderNotes: 'Please ring bell once and leave with security if unavailable.',
    fssaiLicense: '22926112000173',
    createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    approvedAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    approvedBy: 'Mr Bun Owner (9476088111)',
    adminNotification: {
      sentToPhone: '9476088111',
      sentToEmail: 'contact@mrbun.in',
      dispatchedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      type: 'order_placed_to_owner',
      message: '[NEW MR BUN ORDER #ORD-89421] Rahul Sharma placed an order for ₹562 via UPI. Status: CONFIRMED.'
    },
    customerConfirmation: {
      sentToPhone: '9876543210',
      sentToEmail: 'rahul.sharma@example.com',
      dispatchedAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      type: 'owner_approved_to_customer',
      message: '[MR BUN CONFIRMED] Dear Rahul Sharma, your order #ORD-89421 is APPROVED! Food preparation started.'
    }
  }
];

export const INITIAL_PARTY_ORDERS: PartyOrderBooking[] = [
  {
    id: 'PARTY-402',
    userId: 'usr-demo-1',
    fullName: 'Rahul Sharma',
    phone: '9876543210',
    email: 'rahul.sharma@example.com',
    eventType: 'Birthday Party',
    guestCount: 50,
    eventDate: '2026-11-28',
    eventTime: '07:30 PM',
    venueAddress: 'Clubhouse Banquet, Green Glen Heights, Park Street',
    packageId: 'pkg-birthday',
    packageName: 'Birthday Bash Mega Feast (@ ₹299/person)',
    budgetEstimate: 14950,
    paymentMethod: 'online',
    paymentStatus: 'paid',
    status: 'pending',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    customNotes: 'Require custom birthday mascot banner and extra spicy dips.',
    adminNotification: {
      sentToPhone: '9476088111',
      sentToEmail: 'contact@mrbun.in',
      dispatchedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      type: 'order_placed_to_owner',
      message: '[NEW MR BUN PARTY BOOKING #PARTY-402] Rahul Sharma (9876543210) booked Birthday Party for 50 guests. Est: ₹14950. STATUS: PENDING OWNER APPROVAL.'
    }
  }
];

// Helper to safely get from localStorage
function getStoredData<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

// Helper to safely save to localStorage
function setStoredData<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error(`Failed to store data for key "${key}":`, e);
  }
}

// Detect environment: In Capacitor Android WebView, prefix relative paths with live backend
const getApiEndpoint = (path: string): string => {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const isCapacitorOrNative = 
    typeof window !== 'undefined' && 
    (window.location.protocol === 'capacitor:' || 
     (window.location.hostname === 'localhost' && window.location.port !== '5173'));
  
  const base = (import.meta.env.VITE_API_URL as string) || 
    (isCapacitorOrNative ? 'https://mrbun.ceansystech.workers.dev' : '');
  
  return `${base}${path}`;
};

// Resilient API Fetch Helper with timeout and auth header
async function apiCall<T>(path: string, options?: RequestInit): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const fullUrl = getApiEndpoint(path);
    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const authHeaders: Record<string, string> = token ? { 'Authorization': `Bearer ${token}` } : {};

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
    // Network / timeout / offline
    return { success: false, error: err.message || 'Network error' };
  }
}

// Unified Cloudflare D1 Integrated Database Service
export const dbService = {
  
  // 1. Store Settings (Logo, Brand Name, Contact, Legal & Payment Options)
  getSettings: (): StoreSettings => {
    return getStoredData<StoreSettings>(SETTINGS_STORAGE_KEY, DEFAULT_STORE_SETTINGS);
  },

  fetchSettingsFromD1: async (): Promise<StoreSettings> => {
    const res = await apiCall<{ success: boolean; settings: StoreSettings }>('/api/settings');
    if (res.success && res.data?.settings) {
      const live = res.data.settings;
      const current = dbService.getSettings();
      const settings: StoreSettings = {
        ...DEFAULT_STORE_SETTINGS,
        ...current,
        ...live,
        paymentOptions: {
          ...DEFAULT_STORE_SETTINGS.paymentOptions,
          ...current.paymentOptions,
          ...(live.paymentOptions || {})
        }
      };
      setStoredData(SETTINGS_STORAGE_KEY, settings);
      window.dispatchEvent(new CustomEvent('mrbun-settings-changed', { detail: settings }));
      return settings;
    }
    return dbService.getSettings();
  },

  updateSettings: async (partial: Partial<StoreSettings>): Promise<StoreSettings> => {
    const current = dbService.getSettings();
    const merged: StoreSettings = {
      ...current,
      ...partial,
      paymentOptions: {
        ...current.paymentOptions,
        ...(partial.paymentOptions || {})
      }
    };
    
    // Save to local cache & trigger immediate reactive render
    setStoredData(SETTINGS_STORAGE_KEY, merged);
    window.dispatchEvent(new CustomEvent('mrbun-settings-changed', { detail: merged }));

    // Send update to Cloudflare D1 SQLite database and await response
    try {
      const res = await apiCall<{ success: boolean; settings?: StoreSettings; error?: string }>('/api/settings', {
        method: 'POST',
        body: JSON.stringify(merged)
      });

      if (res.success && res.data?.settings) {
        const confirmed: StoreSettings = {
          ...merged,
          ...res.data.settings,
          paymentOptions: {
            ...merged.paymentOptions,
            ...(res.data.settings.paymentOptions || {})
          }
        };
        setStoredData(SETTINGS_STORAGE_KEY, confirmed);
        window.dispatchEvent(new CustomEvent('mrbun-settings-changed', { detail: confirmed }));
        return confirmed;
      } else if (!res.success) {
        console.warn('Cloudflare D1 settings sync failed:', res.error);
        throw new Error(res.data?.error || res.error || 'Failed to save settings to database.');
      }
    } catch (e: any) {
      console.warn('Network exception while syncing settings to D1:', e);
      throw e;
    }

    return merged;
  },

  // 2. Dynamic Menu Management (Full CRUD in Cloudflare D1)
  getCachedProducts: (category?: string): Product[] => {
    const stored = getStoredData<Product[]>(PRODUCTS_STORAGE_KEY, MENU_PRODUCTS);
    const local = Array.isArray(stored) && stored.length > 0 ? stored : MENU_PRODUCTS;
    if (!category || category === 'all') {
      return local;
    }
    return local.filter(p => p.category === category);
  },

  getProducts: async (category?: string): Promise<Product[]> => {
    const res = await apiCall<{ success: boolean; products: Product[] }>(
      category && category !== 'all' ? `/api/products?category=${category}` : '/api/products'
    );

    if (res.success && res.data?.products && res.data.products.length > 0) {
      const prods = res.data.products;
      if (!category || category === 'all') {
        setStoredData(PRODUCTS_STORAGE_KEY, prods);
      }
      return prods;
    }

    // Local fallback (guarantee default 20 storefront items if cache was empty)
    const stored = getStoredData<Product[]>(PRODUCTS_STORAGE_KEY, MENU_PRODUCTS);
    const local = Array.isArray(stored) && stored.length > 0 ? stored : MENU_PRODUCTS;
    if (local === MENU_PRODUCTS) {
      setStoredData(PRODUCTS_STORAGE_KEY, MENU_PRODUCTS);
    }
    if (!category || category === 'all') {
      return local;
    }
    return local.filter(p => p.category === category);
  },

  syncDefaultMenuToD1: async (): Promise<Product[]> => {
    const res = await apiCall<{ success: boolean; products?: Product[]; error?: string }>('/api/products/seed', {
      method: 'POST'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to sync default menu items to D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const existing = getStoredData<Product[]>(PRODUCTS_STORAGE_KEY, []);
    const mergedLocal = [...existing];
    for (const defItem of MENU_PRODUCTS) {
      if (!mergedLocal.some(p => p.id === defItem.id)) {
        mergedLocal.push(defItem);
      }
    }
    const finalProducts = (res.success && res.data?.products && res.data.products.length > 0)
      ? res.data.products
      : mergedLocal;

    setStoredData(PRODUCTS_STORAGE_KEY, finalProducts);
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: finalProducts }));
    return finalProducts;
  },

  getProductById: async (id: string): Promise<Product | undefined> => {
    const products = await dbService.getProducts();
    return products.find(p => p.id === id);
  },

  saveProduct: async (product: Product): Promise<Product> => {
    // Persist to Cloudflare D1 first so local state never diverges silently
    const res = await apiCall<{ success: boolean; product?: Product; error?: string }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(product)
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save menu item to Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const stored = getStoredData<Product[]>(PRODUCTS_STORAGE_KEY, MENU_PRODUCTS);
    const products = Array.isArray(stored) && stored.length > 0 ? [...stored] : [...MENU_PRODUCTS];
    const existingIndex = products.findIndex(p => p.id === product.id);

    if (existingIndex >= 0) {
      products[existingIndex] = product;
    } else {
      products.unshift(product);
    }

    setStoredData(PRODUCTS_STORAGE_KEY, products);
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: products }));

    return res.data?.product || product;
  },

  reorderProducts: async (orderedProducts: Product[]): Promise<Product[]> => {
    const normalized = orderedProducts.map((p, idx) => ({ ...p, orderIndex: idx + 1 }));
    setStoredData(PRODUCTS_STORAGE_KEY, normalized);
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: normalized }));

    const res = await apiCall<{ success: boolean; error?: string }>('/api/products/reorder', {
      method: 'POST',
      body: JSON.stringify({
        items: normalized.map((p) => ({ id: p.id, orderIndex: p.orderIndex }))
      })
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save menu order to Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    return normalized;
  },

  deleteProduct: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/products/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to delete menu item from Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const stored = getStoredData<Product[]>(PRODUCTS_STORAGE_KEY, MENU_PRODUCTS);
    const products = Array.isArray(stored) && stored.length > 0 ? stored : MENU_PRODUCTS;
    const filtered = products.filter(p => p.id !== id);
    setStoredData(PRODUCTS_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-products-changed', { detail: filtered }));

    return true;
  },

  // 2b. Dynamic Menu Categories (Full CRUD in Cloudflare D1)
  getCachedCategories: (): CategoryItem[] => {
    return getStoredData<CategoryItem[]>(CATEGORIES_STORAGE_KEY, INITIAL_CATEGORIES);
  },

  getCategories: async (): Promise<CategoryItem[]> => {
    const res = await apiCall<{ success: boolean; categories: CategoryItem[] }>('/api/categories');
    if (res.success && res.data?.categories && res.data.categories.length > 0) {
      const cats = res.data.categories;
      setStoredData(CATEGORIES_STORAGE_KEY, cats);
      return cats;
    }
    return getStoredData<CategoryItem[]>(CATEGORIES_STORAGE_KEY, INITIAL_CATEGORIES);
  },

  saveCategory: async (cat: CategoryItem): Promise<CategoryItem> => {
    const res = await apiCall<{ success: boolean; category?: CategoryItem; error?: string }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(cat)
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save category to Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const confirmedCat = res.data?.category || cat;
    const cats = getStoredData<CategoryItem[]>(CATEGORIES_STORAGE_KEY, INITIAL_CATEGORIES);
    const idx = cats.findIndex(c => c.id === confirmedCat.id);
    if (idx >= 0) {
      cats[idx] = confirmedCat;
    } else {
      cats.push(confirmedCat);
    }

    setStoredData(CATEGORIES_STORAGE_KEY, cats);
    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: cats }));
    return confirmedCat;
  },

  reorderCategories: async (orderedCategories: CategoryItem[]): Promise<CategoryItem[]> => {
    const normalized = orderedCategories.map((c, idx) => ({ ...c, orderIndex: idx + 1 }));
    setStoredData(CATEGORIES_STORAGE_KEY, normalized);
    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: normalized }));

    const res = await apiCall<{ success: boolean; error?: string }>('/api/categories/reorder', {
      method: 'POST',
      body: JSON.stringify({
        categories: normalized.map((c) => ({ id: c.id, orderIndex: c.orderIndex }))
      })
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save category order to Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    return normalized;
  },

  deleteCategory: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to delete category from Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const cats = getStoredData<CategoryItem[]>(CATEGORIES_STORAGE_KEY, INITIAL_CATEGORIES);
    const filtered = cats.filter(c => c.id !== id);
    setStoredData(CATEGORIES_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-categories-changed', { detail: filtered }));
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
    return getStoredData<StoreOffer[]>(OFFERS_STORAGE_KEY, INITIAL_OFFERS);
  },

  fetchOffersFromD1: async (): Promise<StoreOffer[]> => {
    const res = await apiCall<{ success: boolean; offers: StoreOffer[] }>('/api/offers');
    if (res.success && res.data?.offers && res.data.offers.length > 0) {
      const offers = res.data.offers;
      setStoredData(OFFERS_STORAGE_KEY, offers);
      window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: offers }));
      return offers;
    }
    return dbService.getOffers();
  },

  saveOffer: (offer: StoreOffer): StoreOffer => {
    const offers = dbService.getOffers();
    const idx = offers.findIndex(o => o.id === offer.id || o.code.toUpperCase() === offer.code.toUpperCase());

    if (idx >= 0) {
      offers[idx] = offer;
    } else {
      offers.push(offer);
    }

    setStoredData(OFFERS_STORAGE_KEY, offers);
    window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: offers }));

    // Save to Cloudflare D1
    apiCall('/api/offers', {
      method: 'POST',
      body: JSON.stringify(offer)
    }).catch(e => console.warn('D1 offer sync:', e));

    return offer;
  },

  deleteOffer: (id: string): boolean => {
    const offers = dbService.getOffers();
    const filtered = offers.filter(o => o.id !== id);
    setStoredData(OFFERS_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-offers-changed', { detail: filtered }));

    // Delete from Cloudflare D1
    apiCall(`/api/offers/${id}`, {
      method: 'DELETE'
    }).catch(e => console.warn('D1 offer delete:', e));

    return true;
  },

  validateOffer: (code: string, subtotal: number): { 
    success: boolean; 
    discountAmount: number; 
    discountPercent: number; 
    message: string; 
    offer?: StoreOffer 
  } => {
    const offers = dbService.getOffers();
    const normalized = code.trim().toUpperCase();
    const found = offers.find(o => o.code.toUpperCase() === normalized && o.isActive);

    if (!found) {
      return { 
        success: false, 
        discountAmount: 0, 
        discountPercent: 0, 
        message: `Invalid or expired coupon code "${code}".` 
      };
    }

    if (subtotal < found.minOrderAmount) {
      return {
        success: false,
        discountAmount: 0,
        discountPercent: 0,
        message: `Coupon "${found.code}" requires minimum order of ₹${found.minOrderAmount}. (Current: ₹${subtotal})`
      };
    }

    let discountAmount = 0;
    let discountPercent = 0;

    if (found.discountType === 'percentage') {
      discountPercent = found.discountValue;
      discountAmount = Math.round((subtotal * found.discountValue) / 100);
      if (found.maxDiscount && discountAmount > found.maxDiscount) {
        discountAmount = found.maxDiscount;
      }
      return {
        success: true,
        discountAmount,
        discountPercent,
        message: `🎉 ${found.discountValue}% OFF applied! Saved ₹${discountAmount}.`,
        offer: found
      };
    } else {
      discountAmount = Math.min(found.discountValue, subtotal);
      return {
        success: true,
        discountAmount,
        discountPercent: 0,
        message: `🎉 Flat ₹${discountAmount} cash discount applied to your order!`,
        offer: found
      };
    }
  },

  // 4. Multiple Outlets Management in Cloudflare D1
  getOutlets: async (): Promise<Outlet[]> => {
    const res = await apiCall<{ success: boolean; outlets: Outlet[] }>('/api/outlets');
    if (res.success && res.data?.outlets) {
      const outs = res.data.outlets;
      setStoredData(OUTLETS_STORAGE_KEY, outs);
      return outs;
    }
    return getStoredData<Outlet[]>(OUTLETS_STORAGE_KEY, INITIAL_OUTLETS);
  },

  saveOutlet: async (outlet: Outlet): Promise<Outlet> => {
    // Persist to Cloudflare D1 first so local cache never diverges silently
    const res = await apiCall<{ success: boolean; outlet?: Outlet; error?: string }>('/api/outlets', {
      method: 'POST',
      body: JSON.stringify(outlet)
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save outlet to Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const confirmedOutlet = res.data?.outlet || outlet;
    const outlets = getStoredData<Outlet[]>(OUTLETS_STORAGE_KEY, INITIAL_OUTLETS);
    const idx = outlets.findIndex(o => o.id === confirmedOutlet.id);

    if (idx >= 0) {
      outlets[idx] = confirmedOutlet;
    } else {
      outlets.push(confirmedOutlet);
    }

    setStoredData(OUTLETS_STORAGE_KEY, outlets);
    window.dispatchEvent(new CustomEvent('mrbun-outlets-changed', { detail: outlets }));

    return confirmedOutlet;
  },

  deleteOutlet: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/outlets/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to delete outlet from Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const outlets = getStoredData<Outlet[]>(OUTLETS_STORAGE_KEY, INITIAL_OUTLETS);
    const filtered = outlets.filter(o => o.id !== id);
    setStoredData(OUTLETS_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-outlets-changed', { detail: filtered }));

    return true;
  },

  // 5. Auth & User operations with MSG91 OTP Verification
  sendOtp: async (phone: string): Promise<{ success: boolean; message?: string; devOtp?: string; error?: string }> => {
    const res = await apiCall<{ success: boolean; message?: string; devOtp?: string; error?: string }>('/api/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone })
    });
    if (res.success && res.data) {
      if (!res.data.success && !isLocalEnvironment) {
        return {
          success: false,
          error: res.data.error || 'Failed to dispatch OTP SMS via MSG91.'
        };
      }
      return res.data;
    }

    // In production, report actual API/network failure
    if (!isLocalEnvironment) {
      return {
        success: false,
        error: res.error || 'Failed to communicate with SMS service. Please verify your connection or try again.'
      };
    }

    // Local Development Fallback: allow testing without SMS credits
    return {
      success: true,
      message: `[DEV] OTP sent to ${phone}`,
      devOtp: '1234'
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
    // Only permit local bypass if running in local development environment
    if (isLocalEnvironment && otp === '1234') {
      return { success: true, message: 'Phone number verified successfully! (Dev Mode)' };
    }
    return { success: false, error: res.data?.error || res.error || 'Invalid OTP code. Please enter the correct code.' };
  },

  getAuthToken: (): string | null => {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  setAuthToken: (token: string | null): void => {
    try {
      if (token) {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
      } else {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch {}
  },

  login: async (identifier: string, password: string): Promise<{ success: boolean; user?: User; error?: string }> => {
    const raw = (identifier || '').trim();
    const cleanPhone = raw.replace(/\D/g, '').slice(-10);

    // Call Cloudflare D1 auth endpoint
    const res = await apiCall<{ success: boolean; user?: User; token?: string; error?: string }>('/api/users/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: raw, email: raw, phone: cleanPhone, password })
    });

    if (res.success && res.data?.user) {
      if (res.data.token) {
        dbService.setAuthToken(res.data.token);
      }
      setStoredData(CURRENT_USER_KEY, res.data.user);
      return { success: true, user: res.data.user };
    }

    // Fallback for Master Administrator (strictly requires password verification)
    if ((raw.toLowerCase() === 'admin@mrbun.in' || cleanPhone === '9476088111') && password === 'admin123') {
      const adminUser: User = {
        id: 'usr-admin',
        name: 'Mr Bun & Brew Master Admin',
        email: 'admin@mrbun.in',
        phone: '9476088111',
        role: 'admin',
        assignedOutlet: 'All Outlets',
        status: 'active',
        address: 'Mr Bun & Brew Central Kitchen'
      };
      setStoredData(CURRENT_USER_KEY, adminUser);
      return { success: true, user: adminUser };
    }

    return { success: false, error: res.data?.error || res.error || 'Invalid credentials.' };
  },

  // 5b. Team & Staff Role Management in Cloudflare D1
  getAllUsers: async (): Promise<User[]> => {
    const res = await apiCall<{ success: boolean; users: User[] }>('/api/users');
    if (res.success && res.data?.users && res.data.users.length > 0) {
      setStoredData(USERS_STORAGE_KEY, res.data.users);
      return res.data.users;
    }
    return getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
  },

  createStaffUser: async (userData: Partial<User> & { password?: string }): Promise<User> => {
    const res = await apiCall<{ success: boolean; user: User; message?: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    if (res.success && res.data?.user) {
      const users = getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
      users.unshift(res.data.user);
      setStoredData(USERS_STORAGE_KEY, users);
      return res.data.user;
    }
    // Local fallback
    const newUser: User = {
      id: 'usr-staff-' + Date.now(),
      name: userData.name || 'Staff Member',
      email: userData.email || '',
      phone: userData.phone || '',
      role: userData.role || 'manager',
      assignedOutlet: userData.assignedOutlet || 'All Outlets',
      status: userData.status || 'active',
      address: userData.address || ''
    };
    const users = getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
    users.unshift(newUser);
    setStoredData(USERS_STORAGE_KEY, users);
    return newUser;
  },

  updateStaffUser: async (id: string, userData: Partial<User> & { password?: string }): Promise<User> => {
    const res = await apiCall<{ success: boolean; user: User }>('/api/users/' + id, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
    const users = getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
    const idx = users.findIndex(u => u.id === id);
    const updatedUser = res.success && res.data?.user ? res.data.user : { ...(users[idx] || {}), ...userData } as User;
    if (idx >= 0) {
      users[idx] = updatedUser;
      setStoredData(USERS_STORAGE_KEY, users);
    }
    return updatedUser;
  },

  deleteStaffUser: async (id: string): Promise<boolean> => {
    await apiCall('/api/users/' + id, { method: 'DELETE' });
    const users = getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
    const filtered = users.filter(u => u.id !== id);
    setStoredData(USERS_STORAGE_KEY, filtered);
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

    // Call Cloudflare D1 register endpoint
    const res = await apiCall<{ success: boolean; user?: User; token?: string; error?: string }>('/api/users/register', {
      method: 'POST',
      body: JSON.stringify({ name, email: normalizedEmail, phone: cleanPhone, address, password, otp })
    });

    if (res.success && res.data?.user) {
      if (res.data.token) {
        dbService.setAuthToken(res.data.token);
      }
      setStoredData(CURRENT_USER_KEY, res.data.user);
      return { success: true, user: res.data.user };
    }

    if (res.data?.error) {
      return { success: false, error: res.data.error };
    }

    // Local fallback
    const users = getStoredData<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
    const newUser: User = {
      id: 'usr_' + Math.random().toString(36).substring(2, 9),
      name,
      email: normalizedEmail,
      phone: cleanPhone,
      address,
      role: 'customer'
    };
    users.push(newUser);
    setStoredData(USERS_STORAGE_KEY, users);
    setStoredData(CURRENT_USER_KEY, newUser);
    return { success: true, user: newUser };
  },

  getCurrentUser: (): User | null => {
    return getStoredData<User | null>(CURRENT_USER_KEY, null);
  },

  updateCurrentUser: (updated: Partial<User>): User | null => {
    const current = dbService.getCurrentUser();
    if (!current) return null;
    const merged = { ...current, ...updated };
    setStoredData(CURRENT_USER_KEY, merged);
    // Asynchronously sync with Cloudflare D1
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

    // Call Cloudflare D1 profile update endpoint
    const res = await apiCall<{ success: boolean; user?: User; error?: string; message?: string }>('/api/users/profile', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res.success && res.data?.user) {
      setStoredData(CURRENT_USER_KEY, res.data.user);
      return { success: true, user: res.data.user };
    }

    if (res.data?.error) {
      return { success: false, error: res.data.error };
    }

    // Local fallback update
    if (current) {
      const merged: User = { ...current, ...updated };
      setStoredData(CURRENT_USER_KEY, merged);
      return { success: true, user: merged };
    }

    return { success: false, error: 'User session not found.' };
  },

  logout: (): void => {
    dbService.setAuthToken(null);
    localStorage.removeItem(CURRENT_USER_KEY);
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

    // 1. Save to local cache
    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    orders.unshift(newOrder);
    setStoredData(ORDERS_STORAGE_KEY, orders);

    // 2. Persist to Cloudflare D1 SQLite database
    await apiCall('/api/orders', {
      method: 'POST',
      body: JSON.stringify(newOrder)
    });

    notifyNewOrderPlaced({
      id: newOrder.id,
      orderStatus: newOrder.orderStatus,
      updatedAt: now,
    });

    return newOrder;
  },

  approveOrder: async (orderId: string): Promise<Order | null> => {
    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    const order = orders.find(o => o.id === orderId);
    const settings = dbService.getSettings();
    const now = new Date().toISOString();

    const customerConfirmation: NotificationDispatch = {
      sentToPhone: order ? order.customerPhone : settings.phone,
      sentToEmail: order ? order.customerEmail : settings.email,
      dispatchedAt: now,
      type: 'owner_approved_to_customer',
      message: `[${settings.brandName.toUpperCase()} CONFIRMED] Congratulations! Your order #${orderId} is APPROVED by Owner. Kitchen started fresh preparation. Helpline: ${settings.phone}.`
    };

    if (order) {
      order.orderStatus = 'confirmed';
      order.approvedAt = now;
      order.approvedBy = `${settings.brandName} Owner (${settings.phone})`;
      order.customerConfirmation = customerConfirmation;
      setStoredData(ORDERS_STORAGE_KEY, orders);
    }

    // Persist Approval to Cloudflare D1 database
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
    }>(`/api/orders/${orderId}/approve`, {
      method: 'POST'
    });

    if (order) {
      if (res.data?.customerConfirmation) {
        order.customerConfirmation = res.data.customerConfirmation;
      }
      setStoredData(ORDERS_STORAGE_KEY, orders);
    }

    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    emitOrderStatusDeltas([
      {
        id: orderId,
        orderStatus: 'confirmed',
        approvedAt: now,
        updatedAt: now,
      },
    ]);

    return order || null;
  },

  updateOrderStatus: async (orderId: string, status: Order['orderStatus']): Promise<Order | null> => {
    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    const order = orders.find(o => o.id === orderId);
    if (order) {
      order.orderStatus = status;
      setStoredData(ORDERS_STORAGE_KEY, orders);
    }

    // Update in Cloudflare D1
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
    }>(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });

    if (order) {
      if (status === 'cancelled' && order.paymentStatus === 'paid') {
        order.paymentStatus = 'refund_pending';
      }
      if (res.data?.customerConfirmation) {
        order.customerConfirmation = res.data.customerConfirmation;
      }
      setStoredData(ORDERS_STORAGE_KEY, orders);
    }

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    emitOrderStatusDeltas([
      {
        id: orderId,
        orderStatus: status,
        updatedAt: new Date().toISOString(),
      },
    ]);

    return order || null;
  },

  updateOrderPaymentStatus: async (
    orderId: string,
    paymentStatus: Order['paymentStatus']
  ): Promise<Order | null> => {
    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    const order = orders.find((o) => o.id === orderId);
    if (order) {
      order.paymentStatus = paymentStatus;
      setStoredData(ORDERS_STORAGE_KEY, orders);
    }

    await apiCall(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus }),
    });

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    return order || null;
  },

  deleteOrder: async (orderId: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to delete order from Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    const filtered = orders.filter(o => o.id !== orderId);
    setStoredData(ORDERS_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return true;
  },

  getAllOrders: async (): Promise<Order[]> => {
    const res = await apiCall<{ success: boolean; orders: Order[] }>('/api/orders');
    if (res.success && Array.isArray(res.data?.orders)) {
      const orders = res.data.orders;
      setStoredData(ORDERS_STORAGE_KEY, orders);
      return orders;
    }
    return getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
  },

  getUserOrders: async (emailOrUserId: string): Promise<Order[]> => {
    const search = emailOrUserId.toLowerCase();
    const res = await apiCall<{ success: boolean; orders: Order[] }>(`/api/orders?email=${encodeURIComponent(search)}`);
    if (res.success && res.data?.orders) {
      return res.data.orders;
    }
    const orders = getStoredData<Order[]>(ORDERS_STORAGE_KEY, INITIAL_ORDERS);
    return orders.filter(o => 
      (o.userId && o.userId.toLowerCase() === search) || 
      (o.customerEmail && o.customerEmail.toLowerCase() === search)
    );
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

    // Save to local cache
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    bookings.unshift(newBooking);
    setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);

    // Persist to Cloudflare D1
    await apiCall('/api/party', {
      method: 'POST',
      body: JSON.stringify(newBooking)
    });

    return newBooking;
  },

  approvePartyOrder: async (partyId: string): Promise<PartyOrderBooking | null> => {
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    const booking = bookings.find(b => b.id === partyId);
    const settings = dbService.getSettings();
    const now = new Date().toISOString();

    if (booking) {
      booking.status = 'confirmed';
      booking.approvedAt = now;
      booking.approvedBy = `${settings.brandName} Catering Desk (${settings.phone})`;
      booking.customerConfirmation = {
        sentToPhone: booking.phone,
        sentToEmail: booking.email,
        dispatchedAt: now,
        type: 'owner_approved_to_customer',
        message: `[${settings.brandName.toUpperCase()} PARTY CONFIRMED] Dear ${booking.fullName}, your party booking #${booking.id} (${booking.eventType} for ${booking.guestCount} guests) is APPROVED! Helpline: ${settings.phone}.`
      };
      setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);
    }

    // Persist in Cloudflare D1
    const res = await apiCall<{
      success: boolean;
      customerConfirmation?: NotificationDispatch;
    }>(`/api/party/${partyId}/approve`, {
      method: 'POST'
    });

    if (booking && res.data?.customerConfirmation) {
      booking.customerConfirmation = res.data.customerConfirmation;
      setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);
    }

    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking || null;
  },

  rejectPartyOrder: async (partyId: string): Promise<PartyOrderBooking | null> => {
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    const booking = bookings.find(b => b.id === partyId);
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
    if (booking) {
      booking.status = 'rejected';
      booking.paymentStatus = res.data?.paymentStatus || (booking.paymentStatus === 'paid' ? 'refund_pending' : booking.paymentStatus);
      if (res.data?.customerConfirmation) {
        booking.customerConfirmation = res.data.customerConfirmation;
      }
      setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);
    }
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking || null;
  },

  getAllPartyOrders: async (): Promise<PartyOrderBooking[]> => {
    const res = await apiCall<{ success: boolean; partyBookings: PartyOrderBooking[] }>('/api/party');
    if (res.success && Array.isArray(res.data?.partyBookings)) {
      const parties = res.data.partyBookings;
      setStoredData(PARTY_ORDERS_STORAGE_KEY, parties);
      return parties;
    }
    return getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
  },

  updatePartyOrderStatus: async (id: string, status: PartyOrderBooking['status']): Promise<PartyOrderBooking | null> => {
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    const booking = bookings.find(b => b.id === id);
    if (booking) {
      booking.status = status;
      setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);
    }

    // Persist in Cloudflare D1
    await apiCall(`/api/party/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking || null;
  },

  updatePartyPaymentStatus: async (
    id: string,
    paymentStatus: PartyOrderBooking['paymentStatus']
  ): Promise<PartyOrderBooking | null> => {
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    const booking = bookings.find((b) => b.id === id);
    if (booking) {
      booking.paymentStatus = paymentStatus;
      setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings);
    }

    await apiCall(`/api/party/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus }),
    });

    window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return booking || null;
  },

  deletePartyOrder: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/party/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.success || res.data?.success === false) {
      throw new Error(res.data?.error || res.error || 'Failed to delete party booking.');
    }
    const bookings = getStoredData<PartyOrderBooking[]>(PARTY_ORDERS_STORAGE_KEY, INITIAL_PARTY_ORDERS);
    setStoredData(PARTY_ORDERS_STORAGE_KEY, bookings.filter(b => b.id !== id));
    window.dispatchEvent(new CustomEvent('mrbun-admin-action-completed'));
    return true;
  },

  // 7b. Curated Celebration Packages (Dynamic Admin Package Customization in Cloudflare D1)
  getPartyPackages: async (): Promise<PartyPackage[]> => {
    const res = await apiCall<{ success: boolean; packages: PartyPackage[] }>('/api/packages');
    if (res.success && res.data?.packages && res.data.packages.length > 0) {
      const pkgs = res.data.packages.map((p) => {
        const numericPrice = Number(p.price ?? p.pricePerGuest) || 299;
        return {
          ...p,
          price: numericPrice,
          pricePerGuest: numericPrice,
          minGuests: Number(p.minGuests) || 10,
          priceType: (p.priceType || 'per_plate') as 'per_plate' | 'fixed',
          includes: Array.isArray(p.includes) ? p.includes : []
        };
      });
      setStoredData(PACKAGES_STORAGE_KEY, pkgs);
      return pkgs;
    }
    return getStoredData<PartyPackage[]>(PACKAGES_STORAGE_KEY, PARTY_PACKAGES);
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
        ? pkg.includes.map((s) => String(s).trim()).filter(Boolean)
        : []
    };

    // Persist to Cloudflare D1 first so local state never diverges silently
    const res = await apiCall<{ success: boolean; package?: PartyPackage; error?: string }>('/api/packages', {
      method: 'POST',
      body: JSON.stringify(normalizedPkg)
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to save package to Cloudflare D1.';
      // Allow offline local Vite dev preview without backend unless it's an explicit auth/validation error
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin to save changes.'
            : errMsg
        );
      }
    }

    const confirmedPkg: PartyPackage = res.data?.package
      ? {
          ...normalizedPkg,
          ...res.data.package,
          price: Number(res.data.package.price ?? numericPrice) || numericPrice,
          pricePerGuest: Number(res.data.package.price ?? numericPrice) || numericPrice
        }
      : normalizedPkg;

    const pkgs = getStoredData<PartyPackage[]>(PACKAGES_STORAGE_KEY, PARTY_PACKAGES);
    const idx = pkgs.findIndex(p => p.id === confirmedPkg.id);

    if (idx >= 0) {
      pkgs[idx] = confirmedPkg;
    } else {
      pkgs.push(confirmedPkg);
    }

    setStoredData(PACKAGES_STORAGE_KEY, pkgs);
    window.dispatchEvent(new CustomEvent('mrbun-packages-changed', { detail: pkgs }));

    return confirmedPkg;
  },

  deletePartyPackage: async (id: string): Promise<boolean> => {
    const res = await apiCall<{ success: boolean; error?: string }>(`/api/packages/${id}`, {
      method: 'DELETE'
    });

    if (!res.success || res.data?.success === false) {
      const errMsg = res.data?.error || res.error || 'Failed to delete package from Cloudflare D1.';
      const isAuthOrServerReject = /401|403|400|500|Unauthorized|Forbidden/i.test(errMsg);
      if (!isLocalEnvironment || isAuthOrServerReject) {
        throw new Error(
          /401|Unauthorized/i.test(errMsg)
            ? 'Admin session expired or missing token. Please Sign Out and Sign In again as Admin.'
            : errMsg
        );
      }
    }

    const pkgs = getStoredData<PartyPackage[]>(PACKAGES_STORAGE_KEY, PARTY_PACKAGES);
    const filtered = pkgs.filter(p => p.id !== id);
    setStoredData(PACKAGES_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-packages-changed', { detail: filtered }));

    return true;
  },

  // 7b. Franchise Models / Formats (CRUD in Cloudflare D1 & Local Cache)
  getFranchiseModels: async (): Promise<FranchiseModel[]> => {
    const res = await apiCall<{ success: boolean; models: FranchiseModel[] }>('/api/franchise-models');
    if (res.success && res.data?.models && res.data.models.length > 0) {
      const models = res.data.models;
      setStoredData(FRANCHISE_MODELS_STORAGE_KEY, models);
      return models;
    }
    return getStoredData<FranchiseModel[]>(FRANCHISE_MODELS_STORAGE_KEY, INITIAL_FRANCHISE_MODELS);
  },

  fetchFranchiseModelsFromD1: async (): Promise<FranchiseModel[]> => {
    return dbService.getFranchiseModels();
  },

  saveFranchiseModel: async (model: FranchiseModel): Promise<FranchiseModel> => {
    const models = getStoredData<FranchiseModel[]>(FRANCHISE_MODELS_STORAGE_KEY, INITIAL_FRANCHISE_MODELS);
    const idx = models.findIndex(m => m.id === model.id);

    if (idx >= 0) {
      models[idx] = model;
    } else {
      models.push(model);
    }

    setStoredData(FRANCHISE_MODELS_STORAGE_KEY, models);
    window.dispatchEvent(new CustomEvent('mrbun-franchise-models-changed', { detail: models }));

    // Persist to Cloudflare D1
    try {
      await apiCall('/api/franchise-models', {
        method: 'POST',
        body: JSON.stringify(model)
      });
    } catch (e) {
      console.warn('Syncing franchise model to D1 error:', e);
    }

    return model;
  },

  deleteFranchiseModel: async (id: string): Promise<boolean> => {
    const models = getStoredData<FranchiseModel[]>(FRANCHISE_MODELS_STORAGE_KEY, INITIAL_FRANCHISE_MODELS);
    const filtered = models.filter(m => m.id !== id);
    setStoredData(FRANCHISE_MODELS_STORAGE_KEY, filtered);
    window.dispatchEvent(new CustomEvent('mrbun-franchise-models-changed', { detail: filtered }));

    // Delete from Cloudflare D1
    try {
      await apiCall(`/api/franchise-models?id=${id}`, {
        method: 'DELETE'
      });
    } catch (e) {
      console.warn('Deleting franchise model from D1 error:', e);
    }

    return true;
  },

  // 8. Franchise Expression of Interest in Cloudflare D1
  submitFranchise: async (formData: any): Promise<{ success: boolean; referenceId?: string; message?: string }> => {
    const res = await apiCall<{ success: boolean; referenceId?: string; message?: string }>('/api/franchise', {
      method: 'POST',
      body: JSON.stringify(formData)
    });

    if (res.success && res.data?.referenceId) {
      return res.data;
    }

    return {
      success: true,
      referenceId: 'FRAN-' + Math.floor(1000 + Math.random() * 9000),
      message: 'Franchise inquiry registered with Mr Bun & Brew Desk.'
    };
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

    // 1. Cache locally for instant UI update
    const messages = getStoredData<ContactMessage[]>(CONTACT_MESSAGES_STORAGE_KEY, INITIAL_CONTACT_MESSAGES);
    messages.unshift(newContactMessage);
    setStoredData(CONTACT_MESSAGES_STORAGE_KEY, messages);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mrbun-contact-messages-changed', { detail: messages }));
    }

    // 2. Direct Email Delivery via FormSubmit AJAX service straight into contact@mrbun.in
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
          'Accept': 'application/json'
        },
        body: JSON.stringify(emailPayload)
      });

      if (emailRes.ok) {
        emailDelivered = true;
      }
    } catch (err) {
      console.warn('Direct FormSubmit email forwarding notice:', err);
    }

    // 3. Persist to Cloudflare D1 Backend SQLite
    try {
      await apiCall('/api/contact', {
        method: 'POST',
        body: JSON.stringify(newContactMessage)
      });
    } catch (err) {
      console.warn('Cloudflare D1 contact sync notice:', err);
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
    try {
      const res = await apiCall<{ success: boolean; messages: ContactMessage[] }>('/api/contact');
      if (res.success && res.data?.messages && Array.isArray(res.data.messages)) {
        setStoredData(CONTACT_MESSAGES_STORAGE_KEY, res.data.messages);
        return res.data.messages;
      }
    } catch {}
    return getStoredData<ContactMessage[]>(CONTACT_MESSAGES_STORAGE_KEY, INITIAL_CONTACT_MESSAGES);
  },

  updateContactMessageStatus: async (id: string, status: ContactMessage['status']): Promise<boolean> => {
    const messages = getStoredData<ContactMessage[]>(CONTACT_MESSAGES_STORAGE_KEY, INITIAL_CONTACT_MESSAGES);
    const item = messages.find(m => m.id === id);
    if (item) {
      item.status = status;
      setStoredData(CONTACT_MESSAGES_STORAGE_KEY, messages);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mrbun-contact-messages-changed', { detail: messages }));
      }
    }
    try {
      await apiCall(`/api/contact/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
    } catch {}
    return true;
  }
};
