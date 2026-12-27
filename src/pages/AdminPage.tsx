import React, { useState, useEffect, Suspense, lazy } from 'react';
import { PageLoader } from '../components/PageLoader';
const AdminGroceryTab = lazy(() => import('../components/AdminGroceryTab').then((m) => ({ default: m.AdminGroceryTab })));
const AdminDeliveryZonesTab = lazy(() => import('../components/AdminDeliveryZonesTab').then((m) => ({ default: m.AdminDeliveryZonesTab })));
const AdminCustomersTab = lazy(() => import('../components/AdminCustomersTab').then((m) => ({ default: m.AdminCustomersTab })));
const AdminVendorsTab = lazy(() => import('../components/AdminVendorsTab').then((m) => ({ default: m.AdminVendorsTab })));
const AdminAnalyticsTab = lazy(() => import('../components/AdminAnalyticsTab').then((m) => ({ default: m.AdminAnalyticsTab })));
const AdminBalanceSheetTab = lazy(() => import('../components/AdminBalanceSheetTab').then((m) => ({ default: m.AdminBalanceSheetTab })));
const AdminDeliveryPartnersTab = lazy(() => import('../components/AdminDeliveryPartnersTab').then((m) => ({ default: m.AdminDeliveryPartnersTab })));
import { printOrderPosReceipt, printPartyOrderPosReceipt } from '../utils/printPosReceipt';
import { 
  Database, 
  Printer, 
  Menu, 
  ShoppingBag, 
  PartyPopper, 
  Clock, 
  CheckCircle2, 
  ChefHat, 
  Flame, 
  Bike, 
  TrendingUp, 
  RefreshCw,
  Phone,
  Server,
  Lock,
  Search,
  Filter,
  AlertTriangle,
  Mail,
  Check,
  XCircle,
  BellRing,
  Image as ImageIcon,
  Upload,
  Tag,
  Percent,
  MapPin,
  Plus,
  Trash2,
  Edit3,
  Save,
  CreditCard,
  QrCode,
  Banknote,
  RotateCcw,
  Sliders,
  Building2,
  Sparkles,
  ShieldCheck,
  Eye,
  X,
  ArrowRight,
  Users,
  UserPlus,
  Crown,
  Briefcase,
  Utensils,
  Store,
  MoreVertical,
  MessageSquare,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ListOrdered,
  Volume2,
  Play,
  ChevronDown,
  ChevronUp,
  Navigation,
  Share2
} from 'lucide-react';
import { ViewToggle } from '../components/ViewToggle';
import { RightSideDrawer } from '../components/RightSideDrawer';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useDialog } from '../context/DialogContext';
import { dbService, DEFAULT_STORE_SETTINGS } from '../services/db';
import { sortMenuProducts } from '../utils/menuSort';
import { ORDER_ALERT_SOUNDS, playOrderAlertSound, unlockOrderAlertAudio } from '../utils/orderAlertAudio';
import { resolveApiUrl, buildGoogleMapsNavigationUrl } from '../utils/gpsLocation';
import { openWhatsAppOrderDispatch, rankVerifiedPartners } from '../utils/deliveryDispatch';
import { compressImageFile } from '../utils/imageCompression';
import { 
  Order, 
  PartyOrderBooking, 
  OrderStatus, 
  OrderAlertSoundType,
  Product, 
  CategoryItem,
  CategoryType, 
  MenuSortMode,
  StoreOffer, 
  Outlet, 
  StoreSettings,
  PartyPackage,
  FranchiseModel,
  User,
  UserRole,
  ContactMessage,
  CustomizationPreset,
  ExpenseItem,
  PendingApproval,
  DeliveryPartner
} from '../types';

export const AdminPage: React.FC = () => {
  const { user, isAdmin, login } = useAuth();
  const { 
    settings, 
    updateSettings, 
    categories,
    saveCategory,
    deleteCategory,
    reorderCategories,
    products, 
    saveProduct, 
    deleteProduct, 
    reorderProducts,
    refreshAll,
    offers, 
    saveOffer, 
    deleteOffer, 
    outlets, 
    saveOutlet, 
    deleteOutlet,
    packages,
    savePackage,
    deletePackage,
    franchiseModels,
    saveFranchiseModel,
    deleteFranchiseModel
  } = useSettings();
  const { showConfirm, showAlert } = useDialog();
  
  const [activeTab, setActiveTab] = useState<'orders' | 'parties' | 'packages' | 'franchise' | 'brand' | 'menu' | 'mart' | 'delivery' | 'partners' | 'customers' | 'vendors' | 'analytics' | 'balance' | 'offers' | 'outlets' | 'payments' | 'team' | 'messages' | 'db' | 'finance' | 'approvals'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [parties, setParties] = useState<PartyOrderBooking[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartner[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [autoRefreshKitchen, setAutoRefreshKitchen] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ordersViewMode, setOrdersViewMode] = useState<'list' | 'table'>('list');
  const [offersViewMode, setOffersViewMode] = useState<'list' | 'table'>('list');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Staff & Team Management State
  const [usersList, setUsersList] = useState<User[]>([]);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<User | null>(null);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>('all');
  const [staffForm, setStaffForm] = useState<{
    name: string;
    email: string;
    phone: string;
    password?: string;
    role: UserRole;
    assignedOutlet: string;
    status: 'active' | 'inactive' | 'on_leave';
    address: string;
  }>({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'manager',
    assignedOutlet: 'All Outlets',
    status: 'active',
    address: ''
  });

  // Quick login state if user is not admin
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Kebab Menu State for available settings dropdown
  const [isKebabOpen, setIsKebabOpen] = useState(false);
  const kebabRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (kebabRef.current && !kebabRef.current.contains(e.target as Node)) {
        setIsKebabOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsKebabOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Brand Form State
  const [brandForm, setBrandForm] = useState<StoreSettings>(settings);
  const [isSavingBrand, setIsSavingBrand] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [isSyncingMenu, setIsSyncingMenu] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);

  // Category Form Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [categoryForm, setCategoryForm] = useState<Partial<CategoryItem>>({
    name: '',
    icon: '🍔',
    tag: '',
    description: '',
    orderIndex: 1,
    isActive: true
  });
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Product Form Modal State
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [productForm, setProductForm] = useState<Partial<Product>>({
    name: '',
    category: 'burgers',
    price: 199,
    originalPrice: 249,
    isVeg: true,
    spicyLevel: 1,
    description: '',
    image: '',
    isPopular: false,
    isNew: true,
    tags: []
  });
  const [productTagInput, setProductTagInput] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');

  // Customization Presets (Sub-Category Option Lists) State
  const [customizationPresets, setCustomizationPresets] = useState<CustomizationPreset[]>([]);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<CustomizationPreset | null>(null);
  const [presetForm, setPresetForm] = useState<{
    name: string;
    size: { name: string; extraPrice: number }[];
    crustOrBun: { name: string; extraPrice: number }[];
    addCheeseBurst: string;
    extraPattyOrTopping: string;
  }>({
    name: '',
    size: [{ name: 'Regular', extraPrice: 0 }],
    crustOrBun: [],
    addCheeseBurst: '40',
    extraPattyOrTopping: '50'
  });
  const [isSavingPreset, setIsSavingPreset] = useState(false);

  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('mrbun_monthly_budget') : null;
    return saved ? Number(saved) || 50000 : 50000;
  });
  const [expenseForm, setExpenseForm] = useState<{
    title: string;
    department: ExpenseItem['department'];
    amount: string;
    expenseDate: string;
    notes: string;
  }>({
    title: '',
    department: 'Kitchen & Ingredients',
    amount: '',
    expenseDate: new Date().toISOString().split('T')[0],
    notes: ''
  });
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);

  useEffect(() => {
    dbService.getCustomizationPresets().then((presets) => {
      if (presets.length > 0) setCustomizationPresets(presets);
    });
    dbService.getExpenses().then((exps) => {
      setExpenses(exps);
    });
    dbService.getPendingApprovals().then((aprs) => {
      setPendingApprovals(aprs);
    });
  }, []);

  // Offer Form Modal State
  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<StoreOffer | null>(null);
  const [offerForm, setOfferForm] = useState<Partial<StoreOffer>>({
    code: '',
    title: '',
    description: '',
    discountType: 'percentage',
    discountValue: 20,
    minOrderAmount: 299,
    maxDiscount: 150,
    isActive: true
  });

  // Outlet Form Modal State
  const [isOutletModalOpen, setIsOutletModalOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [outletForm, setOutletForm] = useState<Partial<Outlet>>({
    name: '',
    type: 'Dine-In • Takeaway • Live Counter',
    address: '',
    landmark: '',
    phone: '9476088111',
    timings: '11:00 AM – 11:00 PM (All Days)',
    status: 'Open Now',
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    features: ['Air Conditioned', 'Free Wi-Fi', 'Contactless UPI'],
    seatingCapacity: '40 Guests',
    isFlagship: false
  });
  const [outletFeaturesInput, setOutletFeaturesInput] = useState('');
  const [isSavingOutlet, setIsSavingOutlet] = useState(false);
  const [outletError, setOutletError] = useState<string | null>(null);

  // Celebration Package Modal State
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<PartyPackage | null>(null);
  const [packageForm, setPackageForm] = useState<Partial<PartyPackage>>({
    title: '',
    tagline: '',
    minGuests: 15,
    price: 299,
    priceType: 'per_plate',
    badge: 'MOST POPULAR FOR BIRTHDAYS',
    image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80',
    includes: [],
    recommendedFor: 'Birthdays, Parties, Celebrations'
  });
  const [newIncludeItem, setNewIncludeItem] = useState('');
  const [editingIncludeIndex, setEditingIncludeIndex] = useState<number | null>(null);
  const [editingIncludeText, setEditingIncludeText] = useState('');
  const [isSavingPackage, setIsSavingPackage] = useState(false);
  const [packageError, setPackageError] = useState<string | null>(null);

  // Franchise Models Form State
  const [isFranchiseModalOpen, setIsFranchiseModalOpen] = useState(false);
  const [editingFranchiseModel, setEditingFranchiseModel] = useState<FranchiseModel | null>(null);
  const [franchiseForm, setFranchiseForm] = useState<Partial<FranchiseModel>>({
    title: '',
    badge: 'Low Capex • Quick Launch',
    area: '250 – 450 sq ft',
    investment: '₹12 – 18 Lakhs',
    roi: '10 – 14 Months',
    desc: '',
    highlights: [],
    orderIndex: 1,
    isActive: true
  });
  const [newFranchiseHighlight, setNewFranchiseHighlight] = useState('');
  const [isSavingFranchiseModel, setIsSavingFranchiseModel] = useState(false);

  // Payment Options Form State
  const [paymentForm, setPaymentForm] = useState(settings.paymentOptions);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setBrandForm(settings);
    setPaymentForm(settings.paymentOptions);
  }, [settings]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const allOrders = await dbService.getAllOrders();
      setOrders(allOrders);
      const allParties = await dbService.getAllPartyOrders();
      setParties(allParties);
      const allUsers = await dbService.getAllUsers();
      setUsersList(allUsers);
      const allMessages = await dbService.getAllContactMessages();
      setContactMessages(allMessages);
      const allPartners = await dbService.getDeliveryPartners().catch(() => []);
      setDeliveryPartners(allPartners);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 5000);
  };

  // Reload admin desk whenever GlobalOrderAlertMonitor detects incoming orders
  useEffect(() => {
    const handleOrdersUpdated = () => {
      loadData();
    };
    window.addEventListener('mrbun-orders-updated', handleOrdersUpdated);
    return () => window.removeEventListener('mrbun-orders-updated', handleOrdersUpdated);
  }, []);

  useEffect(() => {
    if (!autoRefreshKitchen) return;
    const timer = setInterval(() => {
      loadData();
    }, 30000);
    return () => clearInterval(timer);
  }, [autoRefreshKitchen]);

  // 1. Owner Approval of Order
  const handleApproveOrder = async (orderId: string) => {
    const updated = await dbService.approveOrder(orderId);
    if (updated) {
      const conf = updated.customerConfirmation;
      const emailMsg =
        conf?.emailSent === true
          ? `Confirmation email sent to ${updated.customerEmail}.`
          : conf?.emailError
          ? `Email note: ${conf.emailError}`
          : `Notification logged for ${updated.customerEmail}.`;
      showNotification(`✅ Order #${orderId} Approved! ${emailMsg}`);
      loadData();
    }
  };

  // 2. Owner Approval of Party Booking
  const handleApproveParty = async (partyId: string) => {
    const updated = await dbService.approvePartyOrder(partyId);
    if (updated) {
      const conf = updated.customerConfirmation;
      const emailMsg =
        conf?.emailSent === true
          ? `Confirmation email sent to ${updated.email}.`
          : conf?.emailError
          ? `Email note: ${conf.emailError}`
          : `Confirmation dispatched to ${updated.email}.`;
      showNotification(`✅ Party Booking #${partyId} Approved! ${emailMsg}`);
      loadData();
    }
  };

  const handleRejectParty = async (partyId: string, isPaid: boolean) => {
    const msg = isPaid
      ? `Reject party booking #${partyId}? Since online payment was made, a refund will be initiated within 6 working days and an email will be sent to the customer.`
      : `Reject party booking #${partyId}? A rejection notification email will be sent to the customer.`;
    if (!await showConfirm({ title: 'Reject Party Booking', message: msg, confirmText: 'Reject Booking', variant: 'danger' })) return;
    try {
      const updated = await dbService.rejectPartyOrder(partyId);
      const emailSent = updated?.customerConfirmation?.emailSent;
      showNotification(
        `${isPaid ? `Party Booking #${partyId} rejected (refund in 6 working days).` : `Party Booking #${partyId} rejected.`}${
          emailSent ? ` Rejection email sent to ${updated?.email}.` : ''
        }`
      );
      loadData();
    } catch (err: any) {
      await showAlert(err?.message || `Failed to reject party booking #${partyId}.`);
    }
  };

  const handleUpdateStatus = async (orderId: string, status: OrderStatus) => {
    const updated = await dbService.updateOrderStatus(orderId, status);
    if (status === 'cancelled') {
      const conf = updated?.customerConfirmation;
      const emailMsg = conf?.emailSent
        ? `Rejection email sent to ${updated?.customerEmail}.`
        : conf?.emailError
        ? `Email note: ${conf.emailError}`
        : '';
      showNotification(`Order #${orderId} declined. ${emailMsg}`);
    }
    loadData();
  };

  const handleUpdateOrderPayment = async (
    orderId: string,
    paymentStatus: Order['paymentStatus']
  ) => {
    await dbService.updateOrderPaymentStatus(orderId, paymentStatus);
    showNotification(
      paymentStatus === 'paid'
        ? `💰 Order #${orderId} marked PAID — Live Order Budget updated.`
        : `↩️ Order #${orderId} marked REFUNDED — removed from Live Order Budget.`
    );
    loadData();
  };

  const handleAssignPartnerToOrder = async (orderId: string, partnerId: string) => {
    try {
      const res = await dbService.assignOrderPartner(orderId, partnerId, true);
      showNotification(
        partnerId
          ? `🛵 Order #${orderId} assigned to ${res.assignedPartnerName || 'partner'} (${res.assignedPartnerPhone || ''})!`
          : `Order #${orderId} unassigned.`
      );
      loadData();
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to assign delivery partner.');
    }
  };

  const handleShareOrderToPartner = (ord: Order) => {
    openWhatsAppOrderDispatch(ord, ord.assignedPartnerPhone, settings.brandName);
  };

  const handleUpdatePartyPayment = async (
    partyId: string,
    paymentStatus: PartyOrderBooking['paymentStatus']
  ) => {
    await dbService.updatePartyPaymentStatus(partyId, paymentStatus);
    showNotification(
      paymentStatus === 'paid'
        ? `💰 Party Booking #${partyId} marked PAID — Live Order Budget updated.`
        : `↩️ Party Booking #${partyId} marked REFUNDED — removed from Live Order Budget.`
    );
    loadData();
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!await showConfirm(`Are you sure you want to permanently delete order #${orderId}?`)) {
      return;
    }
    setDeletingOrderId(orderId);
    try {
      await dbService.deleteOrder(orderId);
      setOrders(prev => prev.filter(o => o.id !== orderId));
      showNotification(`🗑️ Order #${orderId} deleted from database.`);
    } catch (err: any) {
      console.error('Failed to delete order:', err);
      await showAlert(err?.message || `Failed to delete order #${orderId}.`);
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleUpdatePartyStatus = async (partyId: string, status: PartyOrderBooking['status']) => {
    await dbService.updatePartyOrderStatus(partyId, status);
    loadData();
  };

  const handleDeletePartyOrder = async (partyId: string) => {
    if (!await showConfirm(`Delete party booking #${partyId}?`)) return;
    try {
      await dbService.deletePartyOrder(partyId);
      await loadData();
      showNotification(`🗑️ Party booking #${partyId} deleted.`);
    } catch (err: any) {
      await showAlert(err?.message || `Failed to delete party booking #${partyId}.`);
    }
  };

  const handleToggleMessageStatus = async (id: string, currentStatus: ContactMessage['status']) => {
    const nextStatus: ContactMessage['status'] = currentStatus === 'new' ? 'contacted' : currentStatus === 'contacted' ? 'resolved' : 'new';
    await dbService.updateContactMessageStatus(id, nextStatus);
    setContactMessages(prev => prev.map(m => m.id === id ? { ...m, status: nextStatus } : m));
    showNotification(`Message #${id} marked as ${nextStatus.toUpperCase()}`);
  };

  const handleAdminQuickLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!adminPassword) {
      setAuthError('Please enter your administrator password.');
      return;
    }
    const res = await login('admin@mrbun.in', adminPassword);
    if (!res.success) {
      setAuthError('Invalid administrator credentials.');
    } else {
      loadData();
    }
  };

  // --- BRAND & LOGO HANDLERS ---
  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxDim: 512,
        quality: 0.85,
        preserveTransparency: true
      });
      setBrandForm(prev => ({ ...prev, logoUrl: compressed }));
      showNotification('Logo compressed & ready. Click Save to apply.');
    } catch (err: any) {
      await showAlert(err?.message || 'Could not process logo image. Please try another file.');
    }
  };

  const handleSaveBrandSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBrand(true);
    try {
      await updateSettings(brandForm);
      showNotification('✨ Store settings (Phone, Email, Address, About Us & FSSAI) updated successfully! Changes are live and saved to the database.');
    } catch (err: any) {
      console.error('Error saving store settings:', err);
      await showAlert(`Database sync error: ${err.message || 'Network error'}`);
    } finally {
      setIsSavingBrand(false);
    }
  };

  const handleResetLogo = () => {
    setBrandForm(prev => ({ ...prev, logoUrl: '/logo.png' }));
  };

  // --- CATEGORY CRUD HANDLERS ---
  const handleOpenAddCategory = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      icon: '🍽️',
      tag: '',
      description: '',
      orderIndex: (categories?.length || 0) + 1,
      isActive: true
    });
    setCategoryError(null);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setCategoryForm({ ...cat });
    setCategoryError(null);
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategoryForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryError(null);
    const trimmedName = (categoryForm.name || '').trim();
    if (!trimmedName) {
      setCategoryError('Please enter a category name.');
      return;
    }

    const generatedSlug = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `cat-${Date.now()}`;

    const categoryToSave: CategoryItem = {
      id: editingCategory ? editingCategory.id : generatedSlug,
      name: trimmedName,
      icon: (categoryForm.icon || '🍽️').trim(),
      tag: (categoryForm.tag || '').trim(),
      description: (categoryForm.description || '').trim(),
      orderIndex: Number(categoryForm.orderIndex) || (categories?.length || 0) + 1,
      isActive: categoryForm.isActive !== false
    };

    setIsSavingCategory(true);
    try {
      await saveCategory(categoryToSave);
      setIsCategoryModalOpen(false);
      showNotification(`📂 Category "${categoryToSave.icon} ${categoryToSave.name}" ${editingCategory ? 'updated' : 'added'} successfully!`);
    } catch (err: any) {
      console.error('Failed to save category:', err);
      setCategoryError(err?.message || 'Failed to save category. Please try again.');
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleDeleteCategoryItem = async (cat: CategoryItem) => {
    const itemsInCat = products.filter(p => p.category === cat.id).length;
    const warning = itemsInCat > 0
      ? `There are ${itemsInCat} menu item(s) under "${cat.name}". Are you sure you want to delete this category?`
      : `Are you sure you want to delete category "${cat.name}"?`;
    if (await showConfirm(warning)) {
      try {
        await deleteCategory(cat.id);
        if (productCategoryFilter === cat.id) {
          setProductCategoryFilter('all');
        }
        showNotification(`🗑️ Category "${cat.name}" removed.`);
      } catch (err: any) {
        await showAlert(err?.message || 'Failed to delete category.');
      }
    }
  };

  // --- MENU CRUD HANDLERS ---
  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      category: categories[0]?.id || 'burgers',
      price: 199,
      originalPrice: 249,
      isVeg: true,
      spicyLevel: 1,
      description: '',
      image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
      isPopular: false,
      isNew: true,
      tags: ['Chef Special']
    });
    setProductTagInput('Chef Special');
    setSelectedPresetId('');
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setProductForm({ ...prod });
    setProductTagInput(prod.tags ? prod.tags.join(', ') : '');
    const matched = customizationPresets.find(
      p => JSON.stringify(p.options) === JSON.stringify(prod.options)
    );
    setSelectedPresetId(matched ? matched.id : (prod.options ? 'custom' : ''));
    setIsProductModalOpen(true);
  };

  // --- CUSTOMIZATION PRESET HANDLERS ---
  const handleOpenPresetManager = () => {
    setEditingPreset(null);
    setPresetForm({
      name: '',
      size: [{ name: 'Regular', extraPrice: 0 }, { name: 'Large', extraPrice: 60 }],
      crustOrBun: [{ name: 'Classic', extraPrice: 0 }],
      addCheeseBurst: '40',
      extraPattyOrTopping: '50'
    });
    setIsPresetModalOpen(true);
  };

  const handleEditPreset = (preset: CustomizationPreset) => {
    setEditingPreset(preset);
    setPresetForm({
      name: preset.name,
      size: preset.options.size ? preset.options.size.map(s => ({ ...s })) : [],
      crustOrBun: preset.options.crustOrBun ? preset.options.crustOrBun.map(b => ({ ...b })) : [],
      addCheeseBurst: preset.options.addCheeseBurst ? String(preset.options.addCheeseBurst) : '',
      extraPattyOrTopping: preset.options.extraPattyOrTopping ? String(preset.options.extraPattyOrTopping) : ''
    });
  };

  const handleSavePresetForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetForm.name.trim()) {
      await showAlert('Please enter a preset name.');
      return;
    }
    setIsSavingPreset(true);
    try {
      const options: NonNullable<Product['options']> = {};
      const cleanSizes = presetForm.size.filter(s => s.name.trim()).map(s => ({ name: s.name.trim(), extraPrice: Number(s.extraPrice) || 0 }));
      const cleanBuns = presetForm.crustOrBun.filter(b => b.name.trim()).map(b => ({ name: b.name.trim(), extraPrice: Number(b.extraPrice) || 0 }));
      if (cleanSizes.length > 0) options.size = cleanSizes;
      if (cleanBuns.length > 0) options.crustOrBun = cleanBuns;
      if (Number(presetForm.addCheeseBurst) > 0) options.addCheeseBurst = Number(presetForm.addCheeseBurst);
      if (Number(presetForm.extraPattyOrTopping) > 0) options.extraPattyOrTopping = Number(presetForm.extraPattyOrTopping);

      const saved = await dbService.saveCustomizationPreset({
        id: editingPreset ? editingPreset.id : `preset-${Date.now()}`,
        name: presetForm.name.trim(),
        options
      });
      setCustomizationPresets(prev => {
        const exists = prev.some(p => p.id === saved.id);
        return exists ? prev.map(p => (p.id === saved.id ? saved : p)) : [...prev, saved];
      });
      setEditingPreset(null);
      setPresetForm({ name: '', size: [{ name: 'Regular', extraPrice: 0 }], crustOrBun: [], addCheeseBurst: '40', extraPattyOrTopping: '50' });
      showNotification(`✨ Customization preset "${saved.name}" saved!`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to save customization preset.');
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleDeletePreset = async (preset: CustomizationPreset) => {
    if (!await showConfirm(`Delete customization preset "${preset.name}"?`)) return;
    try {
      await dbService.deleteCustomizationPreset(preset.id);
      setCustomizationPresets(prev => prev.filter(p => p.id !== preset.id));
      if (editingPreset?.id === preset.id) setEditingPreset(null);
      showNotification(`🗑️ Preset "${preset.name}" deleted.`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to delete preset.');
    }
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, { maxDim: 800, quality: 0.72 });
      setProductForm(prev => ({ ...prev, image: compressed }));
      showNotification('📸 Photo compressed & ready! Click Save Food Item.');
    } catch (err: any) {
      await showAlert(err?.message || 'Could not process selected photo. Please try a JPG or PNG image.');
    }
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name || !productForm.price) {
      await showAlert('Please fill product name and price.');
      return;
    }

    const tagsArray = productTagInput
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const productToSave: Product = {
      id: editingProduct ? editingProduct.id : `prod-${Date.now()}`,
      name: productForm.name || '',
      category: (productForm.category || 'burgers') as Product['category'],
      description: productForm.description || '',
      price: Number(productForm.price),
      originalPrice: productForm.originalPrice ? Number(productForm.originalPrice) : undefined,
      isVeg: !!productForm.isVeg,
      spicyLevel: (productForm.spicyLevel ?? 1) as 0 | 1 | 2 | 3,
      rating: editingProduct ? editingProduct.rating : 4.8,
      reviewsCount: editingProduct ? editingProduct.reviewsCount : 12,
      image: productForm.image || 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
      isPopular: !!productForm.isPopular,
      isNew: !!productForm.isNew,
      orderIndex: editingProduct ? (editingProduct.orderIndex ?? 0) : (products.length + 1),
      tags: tagsArray,
      options: productForm.options
    };

    try {
      await saveProduct(productToSave);
      setIsProductModalOpen(false);
      showNotification(`🍔 Menu item "${productToSave.name}" ${editingProduct ? 'updated' : 'added'} successfully!`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to save menu item.');
    }
  };

  const handleDeleteProductItem = async (prod: Product) => {
    if (await showConfirm(`Are you sure you want to delete "${prod.name}" from the menu?`)) {
      try {
        await deleteProduct(prod.id);
        showNotification(`🗑️ Menu item "${prod.name}" removed.`);
      } catch (err: any) {
        await showAlert(err?.message || 'Failed to delete menu item.');
      }
    }
  };

  const handleSyncDefaultMenu = async () => {
    setIsSyncingMenu(true);
    try {
      await refreshAll();
      await loadData();
      showNotification('🔄 Refreshed live menu & store data from Cloudflare D1!');
    } catch (err: any) {
      console.error('Failed to refresh menu from D1:', err);
      await showAlert(err?.message || 'Failed to refresh menu items from database.');
    } finally {
      setIsSyncingMenu(false);
    }
  };

  // --- STOREFRONT MENU DISPLAY ORDER & SWAP HANDLERS ---
  const sortedCategories = [...categories].sort(
    (a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999)
  );

  const orderedProductsForAdmin = sortMenuProducts(products, sortedCategories, {
    sortMode: settings.menuSortMode || 'custom',
    groupByCategory: Boolean(settings.menuGroupByCategory),
  });

  const handleChangeMenuSortRule = async (
    nextSortMode: MenuSortMode,
    nextGroupByCategory: boolean
  ) => {
    setIsSavingOrder(true);
    try {
      await updateSettings({
        menuSortMode: nextSortMode,
        menuGroupByCategory: nextGroupByCategory,
      });
      showNotification('Menu display order preference updated for customers!');
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update menu display order preference.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleMoveCategory = async (catId: string, direction: -1 | 1) => {
    const idx = sortedCategories.findIndex((c) => c.id === catId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const next = [...sortedCategories];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setIsSavingOrder(true);
    try {
      await reorderCategories(next);
      showNotification(`Updated category display order (${next[targetIdx].name}).`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to reorder categories.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const persistSwappedProducts = async (idA: string, idB: string, label: string) => {
    const list = [...orderedProductsForAdmin];
    const idxA = list.findIndex((p) => p.id === idA);
    const idxB = list.findIndex((p) => p.id === idB);
    if (idxA < 0 || idxB < 0 || idxA === idxB) return;
    [list[idxA], list[idxB]] = [list[idxB], list[idxA]];
    setIsSavingOrder(true);
    try {
      await reorderProducts(list);
      showNotification(label);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to save item display order.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleMoveProductInView = async (prodId: string, direction: -1 | 1) => {
    const viewList = filteredProducts;
    const idx = viewList.findIndex((p) => p.id === prodId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= viewList.length) return;
    await persistSwappedProducts(
      viewList[idx].id,
      viewList[targetIdx].id,
      `Moved "${viewList[idx].name}" ${direction === -1 ? 'up' : 'down'} in display order.`
    );
  };

  const handleSwapClick = async (prodId: string) => {
    if (!swapSourceId) {
      setSwapSourceId(prodId);
      return;
    }
    if (swapSourceId === prodId) {
      setSwapSourceId(null);
      return;
    }
    const sourceProd = orderedProductsForAdmin.find((p) => p.id === swapSourceId);
    const targetProd = orderedProductsForAdmin.find((p) => p.id === prodId);
    setSwapSourceId(null);
    await persistSwappedProducts(
      swapSourceId,
      prodId,
      `Swapped "${sourceProd?.name || 'Item'}" with "${targetProd?.name || 'Item'}".`
    );
  };

  // --- OFFERS CRUD HANDLERS ---
  const handleOpenAddOffer = () => {
    setEditingOffer(null);
    setOfferForm({
      code: '',
      title: '',
      description: '',
      discountType: 'percentage',
      discountValue: 20,
      minOrderAmount: 299,
      maxDiscount: 150,
      offerScope: 'cafe',
      targetCategory: 'all',
      applicableOrderType: 'all',
      isActive: true
    });
    setIsOfferModalOpen(true);
  };

  const handleOpenEditOffer = (offer: StoreOffer) => {
    setEditingOffer(offer);
    setOfferForm({ ...offer });
    setIsOfferModalOpen(true);
  };

  const handleSaveOfferForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerForm.code || !offerForm.title || !offerForm.discountValue) {
      await showAlert('Please fill coupon code, title, and discount value.');
      return;
    }

    const offerToSave: StoreOffer = {
      id: editingOffer ? editingOffer.id : `off-${Date.now()}`,
      code: (offerForm.code || '').trim().toUpperCase(),
      title: offerForm.title || '',
      description: offerForm.description || '',
      discountType: (offerForm.discountType || 'percentage') as 'percentage' | 'flat',
      discountValue: Number(offerForm.discountValue),
      minOrderAmount: Number(offerForm.minOrderAmount || 0),
      maxDiscount: offerForm.maxDiscount ? Number(offerForm.maxDiscount) : undefined,
      offerScope: (offerForm as any).offerScope || 'cafe',
      targetCategory: (offerForm as any).targetCategory || 'all',
      applicableOrderType: (offerForm as any).applicableOrderType || 'all',
      isActive: offerForm.isActive ?? true
    };

    try {
      await saveOffer(offerToSave);
      setIsOfferModalOpen(false);
      showNotification(`🏷️ Coupon code "${offerToSave.code}" ${editingOffer ? 'updated' : 'created'}!`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to save coupon to database.');
    }
  };

  const handleToggleOfferActive = async (offer: StoreOffer) => {
    const updated = { ...offer, isActive: !offer.isActive };
    try {
      await saveOffer(updated);
      showNotification(`Coupon "${offer.code}" is now ${updated.isActive ? 'Active' : 'Disabled'}.`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update coupon status.');
    }
  };

  const handleDeleteOfferItem = async (offer: StoreOffer) => {
    if (await showConfirm(`Delete offer "${offer.code}"?`)) {
      try {
        await deleteOffer(offer.id);
        showNotification(`Offer "${offer.code}" deleted.`);
      } catch (err: any) {
        await showAlert(err?.message || 'Failed to delete coupon.');
      }
    }
  };

  // --- OUTLET CRUD HANDLERS ---
  const handleOpenAddOutlet = () => {
    setEditingOutlet(null);
    setOutletForm({
      name: '',
      type: 'Dine-In • Takeaway • Live Counter',
      address: '',
      landmark: '',
      phone: settings.phone || '9476088111',
      timings: '11:00 AM – 11:00 PM (All Days)',
      status: 'Open Now',
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
      features: ['Air Conditioned', 'Free Wi-Fi', 'Contactless UPI'],
      seatingCapacity: '40 Guests',
      isFlagship: false
    });
    setOutletFeaturesInput('Air Conditioned, Free Wi-Fi, Contactless UPI');
    setOutletError(null);
    setIsOutletModalOpen(true);
  };

  const handleOpenEditOutlet = (outlet: Outlet) => {
    setEditingOutlet(outlet);
    setOutletForm({ ...outlet });
    setOutletFeaturesInput(outlet.features ? outlet.features.join(', ') : '');
    setOutletError(null);
    setIsOutletModalOpen(true);
  };

  const handleOutletImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, { maxDim: 800, quality: 0.72 });
      setOutletForm(prev => ({ ...prev, image: compressed }));
      showNotification('📸 Outlet photo compressed & ready.');
    } catch (err: any) {
      await showAlert(err?.message || 'Could not process outlet photo.');
    }
  };

  const handleSaveOutletForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setOutletError(null);
    if (!outletForm.name?.trim() || !outletForm.address?.trim()) {
      setOutletError('Please fill outlet name and address.');
      return;
    }

    const featuresArray = outletFeaturesInput
      .split(',')
      .map(f => f.trim())
      .filter(Boolean);

    const outletToSave: Outlet = {
      id: editingOutlet ? editingOutlet.id : `outlet-${Date.now()}`,
      name: outletForm.name.trim(),
      type: (outletForm.type || 'Dine-In • Takeaway').trim(),
      address: outletForm.address.trim(),
      landmark: (outletForm.landmark || '').trim(),
      phone: (outletForm.phone || settings.phone || '9476088111').trim(),
      timings: (outletForm.timings || '11:00 AM – 11:00 PM').trim(),
      status: (outletForm.status || 'Open Now') as Outlet['status'],
      image: outletForm.image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
      features: featuresArray,
      seatingCapacity: (outletForm.seatingCapacity || '30 Guests').trim(),
      isFlagship: !!outletForm.isFlagship
    };

    setIsSavingOutlet(true);
    try {
      await saveOutlet(outletToSave);
      setIsOutletModalOpen(false);
      showNotification(`📍 Outlet "${outletToSave.name}" saved to database successfully!`);
    } catch (err: any) {
      console.error('Failed to save outlet:', err);
      setOutletError(err?.message || 'Failed to save outlet to database. Please try again.');
    } finally {
      setIsSavingOutlet(false);
    }
  };

  const handleDeleteOutletItem = async (outlet: Outlet) => {
    if (await showConfirm(`Delete outlet "${outlet.name}"?`)) {
      try {
        await deleteOutlet(outlet.id);
        showNotification(`🗑️ Outlet "${outlet.name}" removed from database.`);
      } catch (err: any) {
        console.error('Failed to delete outlet:', err);
        await showAlert(err?.message || `Failed to delete outlet "${outlet.name}".`);
      }
    }
  };

  // --- CELEBRATION PACKAGES HANDLERS ---
  const handleOpenAddPackage = () => {
    setEditingPackage(null);
    setPackageForm({
      title: '',
      tagline: '',
      minGuests: 15,
      price: 299,
      priceType: 'per_plate',
      badge: 'CHEF SPECIAL',
      image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80',
      includes: [
        'Choice of 2 Signature Burgers (Veg / Non-Veg)',
        'Assorted Medium Cheese Burst Pizzas',
        'Crispy Peri Peri Crinkle Fries platters',
        'Unlimited Chilled Beverage Pitchers (Virgin Mojito / Cola)'
      ],
      recommendedFor: 'Birthdays, Office Celebrations, Friends Hangout'
    });
    setNewIncludeItem('');
    setEditingIncludeIndex(null);
    setPackageError(null);
    setIsPackageModalOpen(true);
  };

  const handleOpenEditPackage = (pkg: PartyPackage) => {
    setEditingPackage(pkg);
    setPackageForm({
      ...pkg,
      price: pkg.price ?? pkg.pricePerGuest ?? 299,
      priceType: pkg.priceType || 'per_plate',
      includes: Array.isArray(pkg.includes) ? [...pkg.includes] : []
    });
    setNewIncludeItem('');
    setEditingIncludeIndex(null);
    setPackageError(null);
    setIsPackageModalOpen(true);
  };

  const handlePackageImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, { maxDim: 800, quality: 0.72 });
      setPackageForm(prev => ({ ...prev, image: compressed }));
      showNotification('📸 Package photo compressed & ready.');
    } catch (err: any) {
      await showAlert(err?.message || 'Could not process package photo.');
    }
  };

  const handleAddIncludeItem = () => {
    if (!newIncludeItem.trim()) return;
    setPackageForm(prev => ({
      ...prev,
      includes: [...(prev.includes || []), newIncludeItem.trim()]
    }));
    setNewIncludeItem('');
  };

  const handleUpdateIncludeItem = (index: number, value: string) => {
    setPackageForm(prev => {
      const updated = [...(prev.includes || [])];
      updated[index] = value;
      return { ...prev, includes: updated };
    });
  };

  const handleDeleteIncludeItem = (index: number) => {
    setPackageForm(prev => ({
      ...prev,
      includes: (prev.includes || []).filter((_, i) => i !== index)
    }));
    if (editingIncludeIndex === index) {
      setEditingIncludeIndex(null);
    }
  };

  const handleSavePackageForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setPackageError(null);

    const trimmedTitle = (packageForm.title || '').trim();
    const parsedPrice = Number(packageForm.price);

    if (!trimmedTitle) {
      setPackageError('Please enter a package title.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setPackageError('Please enter a valid package rate greater than ₹0.');
      return;
    }

    // Commit any active inline edit or typed new bullet item automatically
    let mergedIncludes = [...(packageForm.includes || [])];
    if (editingIncludeIndex !== null && editingIncludeText.trim()) {
      mergedIncludes[editingIncludeIndex] = editingIncludeText.trim();
    }
    if (newIncludeItem.trim()) {
      mergedIncludes.push(newIncludeItem.trim());
    }
    const cleanedIncludes = mergedIncludes.map(item => item.trim()).filter(Boolean);

    const pkgToSave: PartyPackage = {
      id: editingPackage ? editingPackage.id : `pkg-${Date.now()}`,
      title: trimmedTitle,
      tagline: (packageForm.tagline || '').trim(),
      minGuests: Math.max(1, Number(packageForm.minGuests) || 10),
      price: parsedPrice,
      priceType: (packageForm.priceType || 'per_plate') as 'per_plate' | 'fixed',
      pricePerGuest: parsedPrice,
      badge: (packageForm.badge || '').trim(),
      image: packageForm.image || 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80',
      includes: cleanedIncludes.length > 0
        ? cleanedIncludes
        : ['Signature Food Items', 'Crispy Golden Fries', 'Chilled Beverages'],
      recommendedFor: (packageForm.recommendedFor || 'Celebrations').trim(),
      popularItems: editingPackage?.popularItems || ['Burger', 'Pizza', 'Mocktail']
    };

    setIsSavingPackage(true);
    try {
      await savePackage(pkgToSave);
      setNewIncludeItem('');
      setEditingIncludeIndex(null);
      setEditingIncludeText('');
      setIsPackageModalOpen(false);
      showNotification(`🎉 Package "${pkgToSave.title}" (₹${pkgToSave.price}) saved successfully!`);
    } catch (err: any) {
      console.error('Failed to save package:', err);
      setPackageError(err?.message || 'Failed to save package to database. Please try again.');
    } finally {
      setIsSavingPackage(false);
    }
  };

  const handleDeletePackageItem = async (pkg: PartyPackage) => {
    if (await showConfirm(`Are you sure you want to delete package "${pkg.title}"?`)) {
      try {
        await deletePackage(pkg.id);
        showNotification(`Package "${pkg.title}" removed.`);
      } catch (err: any) {
        await showAlert(err?.message || 'Failed to delete package.');
      }
    }
  };

  // --- FRANCHISE FORMATS HANDLERS ---
  const handleOpenAddFranchiseModel = () => {
    setEditingFranchiseModel(null);
    setFranchiseForm({
      title: '',
      badge: 'Low Capex • Quick Launch',
      area: '250 – 450 sq ft',
      investment: '₹12 – 18 Lakhs',
      roi: '10 – 14 Months',
      desc: '',
      highlights: [
        'Compact commercial kitchen',
        'Low rental footprint',
        'Online order dispatch engine',
        '2-3 staff operation'
      ],
      orderIndex: (franchiseModels.length + 1),
      isActive: true
    });
    setNewFranchiseHighlight('');
    setIsFranchiseModalOpen(true);
  };

  const handleOpenEditFranchiseModel = (m: FranchiseModel) => {
    setEditingFranchiseModel(m);
    setFranchiseForm({
      title: m.title,
      badge: m.badge,
      area: m.area,
      investment: m.investment,
      roi: m.roi,
      desc: m.desc,
      highlights: [...(m.highlights || [])],
      orderIndex: m.orderIndex ?? 0,
      isActive: m.isActive !== false
    });
    setNewFranchiseHighlight('');
    setIsFranchiseModalOpen(true);
  };

  const handleAddFranchiseHighlight = () => {
    if (!newFranchiseHighlight.trim()) return;
    setFranchiseForm(prev => ({
      ...prev,
      highlights: [...(prev.highlights || []), newFranchiseHighlight.trim()]
    }));
    setNewFranchiseHighlight('');
  };

  const handleDeleteFranchiseHighlight = (index: number) => {
    setFranchiseForm(prev => ({
      ...prev,
      highlights: (prev.highlights || []).filter((_, i) => i !== index)
    }));
  };

  const handleSaveFranchiseModelForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!franchiseForm.title?.trim() || !franchiseForm.area?.trim()) {
      await showAlert('Please fill in the format title and space required.');
      return;
    }

    setIsSavingFranchiseModel(true);
    try {
      const modelToSave: FranchiseModel = {
        id: editingFranchiseModel ? editingFranchiseModel.id : `fran-model-${Date.now()}`,
        title: franchiseForm.title.trim(),
        badge: franchiseForm.badge?.trim() || 'Flexible Format',
        area: franchiseForm.area.trim(),
        investment: franchiseForm.investment?.trim() || 'Custom Investment',
        roi: franchiseForm.roi?.trim() || '12 – 18 Months',
        desc: franchiseForm.desc?.trim() || '',
        highlights: (franchiseForm.highlights && franchiseForm.highlights.length > 0)
          ? franchiseForm.highlights
          : ['Turnkey Setup', 'High ROI'],
        orderIndex: Number(franchiseForm.orderIndex) || 0,
        isActive: franchiseForm.isActive !== false
      };

      await saveFranchiseModel(modelToSave);
      setIsFranchiseModalOpen(false);
      showNotification(`🏪 Franchise format "${modelToSave.title}" saved to Cloudflare D1!`);
    } catch (err: any) {
      console.error('Error saving franchise model:', err);
      showNotification(`⚠️ Error saving franchise format: ${err.message || 'Network error'}`);
    } finally {
      setIsSavingFranchiseModel(false);
    }
  };

  const handleDeleteFranchiseModelItem = async (m: FranchiseModel) => {
    if (await showConfirm(`Are you sure you want to delete franchise format "${m.title}"?`)) {
      await deleteFranchiseModel(m.id);
      showNotification(`Franchise format "${m.title}" deleted.`);
    }
  };

  // --- PAYMENT SETTINGS HANDLER ---
  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPayment(true);
    try {
      const cleanedPaymentOptions = {
        ...paymentForm,
        upiEnabled: false,
        cashfreeAppId: (paymentForm.cashfreeAppId || '').trim(),
        cashfreeSecretKey: (paymentForm.cashfreeSecretKey || '').trim()
      };
      setPaymentForm(cleanedPaymentOptions);
      await updateSettings({
        paymentOptions: cleanedPaymentOptions
      });
      showNotification('💳 Payment gateway settings & cash policies saved to database and active!');
    } catch (err: any) {
      console.error('Error saving payment settings:', err);
      await showAlert(`Database sync error: ${err.message || 'Network error'}`);
    } finally {
      setIsSavingPayment(false);
    }
  };

  // --- STAFF & TEAM ROLE HANDLERS ---
  const handleOpenAddStaff = () => {
    setEditingStaff(null);
    setStaffForm({
      name: '',
      email: '',
      phone: '',
      password: 'staff' + Math.floor(1000 + Math.random() * 9000),
      role: 'manager',
      assignedOutlet: outlets[0]?.name || 'All Outlets',
      status: 'active',
      address: ''
    });
    setIsStaffModalOpen(true);
  };

  const handleOpenEditStaff = (st: User) => {
    setEditingStaff(st);
    setStaffForm({
      name: st.name || '',
      email: st.email || '',
      phone: st.phone || '',
      password: '',
      role: st.role || 'manager',
      assignedOutlet: st.assignedOutlet || 'All Outlets',
      status: st.status || 'active',
      address: st.address || ''
    });
    setIsStaffModalOpen(true);
  };

  const handleSaveStaffForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.name.trim() || !staffForm.email.trim()) {
      await showAlert('Please fill in staff name and email address.');
      return;
    }

    try {
      if (editingStaff) {
        await dbService.updateStaffUser(editingStaff.id, staffForm);
        showNotification(`✓ Staff member "${staffForm.name}" updated successfully! Role: ${staffForm.role.toUpperCase()}`);
      } else {
        await dbService.createStaffUser(staffForm);
        showNotification(`🎉 New staff member "${staffForm.name}" created with role: ${staffForm.role.toUpperCase()}`);
      }
      setIsStaffModalOpen(false);
      const allUsers = await dbService.getAllUsers();
      setUsersList(allUsers);
    } catch (err: any) {
      await showAlert('Error saving staff member: ' + (err?.message || 'Please check input details.'));
    }
  };

  const handleDeleteStaff = async (id: string, name: string) => {
    if (id === 'usr-admin') {
      await showAlert('The Master Administrator account cannot be deleted.');
      return;
    }
    if (await showConfirm(`Are you sure you want to remove staff member "${name}"?`)) {
      await dbService.deleteStaffUser(id);
      showNotification(`Staff member "${name}" removed successfully.`);
      const allUsers = await dbService.getAllUsers();
      setUsersList(allUsers);
    }
  };

  const totalRevenue = orders.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const pendingOrders = orders.filter((o) => o.orderStatus === 'pending');
  const pendingParties = parties.filter((p) => p.status === 'pending');
  const activeOrders = orders.filter((o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled');
  const newContactMessages = contactMessages.filter((m) => m.status === 'new');

  const settingsTabsList = [
    { id: 'messages' as const, label: 'Contact Inquiries', subLabel: `Sent to contact@mrbun.in (${contactMessages.length})`, icon: MessageSquare, count: contactMessages.length },
    { id: 'payments' as const, label: '6. Cash & Payments', subLabel: 'Cashfree, UPI & Policy', icon: CreditCard },
    { id: 'brand' as const, label: '1. Store Settings & About Us', subLabel: 'Logo, Phone, Email & Legal', icon: ImageIcon },
    { id: 'team' as const, label: '7. Team & Staff', subLabel: `Manage roles (${usersList.length} members)`, icon: Users, count: usersList.length },
    { id: 'finance' as const, label: '8. Finance & Departments', subLabel: 'Budget, Expenses & Profit', icon: TrendingUp },
    { id: 'approvals' as const, label: 'Approvals Queue', subLabel: `Pending (${pendingApprovals.filter(a => a.status === 'pending').length})`, icon: CheckCircle2, count: pendingApprovals.filter(a => a.status === 'pending').length },
    { id: 'packages' as const, label: 'Celebration Packages', subLabel: `Party Combos (${packages.length})`, icon: Sparkles, count: packages.length },
    { id: 'franchise' as const, label: 'Franchise Formats', subLabel: `Investment Models (${franchiseModels.length})`, icon: Store, count: franchiseModels.length },
    { id: 'db' as const, label: 'Cloudflare D1 Database', subLabel: 'SQLite Edge Architecture', icon: Server }
  ];

  const overflowTabsList = [
    { id: 'outlets' as const, label: '5. Outlets', subLabel: `Store Locations (${outlets.length})`, icon: Building2, count: outlets.length },
    { id: 'offers' as const, label: '4. Offers & Promos', subLabel: `Active Discounts (${offers.length})`, icon: Tag, count: offers.length },
    { id: 'menu' as const, label: '3. Dynamic Menu', subLabel: `Dishes & Combos (${products.length})`, icon: ChefHat, count: products.length },
  ];

  const activeSettingTab = [...settingsTabsList, ...overflowTabsList].find(t => t.id === activeTab);
  const isSettingActive = Boolean(activeSettingTab);

  // If user is not admin, show dedicated Admin Login Gateway
  if (!isAdmin && user?.email !== 'admin@mrbun.in') {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="bg-white max-w-md w-full rounded-3xl p-8 border-2 border-slate-900 shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto text-2xl shadow-md">
            <Lock className="w-8 h-8" />
          </div>

          <div>
            <h1 className="text-2xl font-black text-slate-900 font-display">
              {settings.brandName} Kitchen &amp; Owner Portal
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Restricted access for store owner (<strong>{settings.phone}</strong>) &amp; kitchen head.
            </p>
          </div>

          {authError && (
            <div className="bg-red-50 text-red-700 text-xs p-3 rounded-xl border border-red-200">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminQuickLogin} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Owner Email
              </label>
              <input
                type="email"
                defaultValue="admin@mrbun.in"
                readOnly
                className="w-full text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Admin Password
              </label>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full bg-slate-950 hover:bg-slate-800 text-amber-400 font-bold py-3 px-4 rounded-xl text-sm transition shadow-lg"
            >
              Unlock Owner Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Filtered orders list
  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      const matchId = o.id.toLowerCase().includes(q);
      const matchName = o.customerName.toLowerCase().includes(q);
      const matchPhone = o.customerPhone.toLowerCase().includes(q);
      return matchId || matchName || matchPhone;
    }
    return true;
  });

  // Filtered & sorted products list for Menu tab (matches customer display order)
  const filteredProducts = orderedProductsForAdmin.filter(p => {
    if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) return false;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="py-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      
      {/* Top Banner & Company Compliance Info */}
      {/* Management Navigation Bar + Right Slide-Over Drawer */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 py-2.5 gap-2 relative z-30 rounded-t-3xl text-xs font-bold">
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
            <span className="px-3 py-2 rounded-2xl bg-amber-500 text-white shadow-sm flex items-center gap-1.5 whitespace-nowrap">
              <ChefHat className="w-4 h-4 shrink-0" />
              <span className="capitalize">{activeTab === "mart" ? "Grocery & Mart" : activeTab === "delivery" ? "Delivery Zones" : activeTab === "partners" ? "Delivery Partners" : activeTab}</span>
            </span>
            <button
              onClick={() => setActiveTab("orders")}
              className={`hidden md:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "orders" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Orders ({orders.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("menu")}
              className={`hidden md:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "menu" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Menu ({products.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("mart")}
              className={`hidden lg:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "mart" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Mart</span>
            </button>
            <button
              onClick={() => setActiveTab("parties")}
              className={`hidden lg:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "parties" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <PartyPopper className="w-3.5 h-3.5" />
              <span>Parties ({parties.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("delivery")}
              className={`hidden xl:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "delivery" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <Bike className="w-3.5 h-3.5" />
              <span>Delivery</span>
            </button>
            <button
              onClick={() => setActiveTab("partners")}
              className={`hidden xl:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "partners" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Partners ({deliveryPartners.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("customers")}
              className={`hidden xl:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "customers" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Customers</span>
            </button>
            <button
              onClick={() => setActiveTab("vendors")}
              className={`hidden xl:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "vendors" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Vendors</span>
            </button>
            <button
              onClick={() => setActiveTab("balance")}
              className={`hidden xl:flex py-2 px-3 rounded-2xl transition items-center gap-1.5 whitespace-nowrap ${activeTab === "balance" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Balance Sheet</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsKebabOpen(true)}
            className="px-3.5 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-2 whitespace-nowrap shrink-0 shadow-sm transition"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>

        {/* Right Slide-Over Navigation Drawer */}
        {isKebabOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setIsKebabOpen(false)}
            />
            <div className="relative z-10 w-80 max-w-[85vw] bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-amber-600" />
                  <span className="text-sm font-black text-slate-900">Admin Navigation</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsKebabOpen(false)}
                  className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-200 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs font-bold">
                {[
                  { id: "orders", label: `Food Orders (${orders.length})`, icon: ShoppingBag },
                  { id: "parties", label: `Parties (${parties.length})`, icon: PartyPopper },
                  { id: "messages", label: `Inquiries (${contactMessages.length})`, icon: MessageSquare },
                  { id: "menu", label: `Dynamic Menu (${products.length})`, icon: ChefHat },
                  { id: "mart", label: "Grocery & Mart", icon: ShoppingBag },
                  { id: "partners", label: `Delivery Partners (${deliveryPartners.length})`, icon: Navigation },
                  { id: "delivery", label: "Delivery Zones", icon: Bike },
                  { id: "customers", label: "Customers & Promos", icon: Users },
                  { id: "vendors", label: "Mart Vendors", icon: Store },
                  { id: "analytics", label: "Analytics & Performance", icon: TrendingUp },
                  { id: "balance", label: "Balance Sheet & Tax", icon: TrendingUp },
                  { id: "offers", label: `Offers (${offers.length})`, icon: Tag },
                  { id: "outlets", label: `Outlets (${outlets.length})`, icon: Building2 },
                  ...settingsTabsList,
                ].map((item: any) => {
                  const IconComp = item.icon || Menu;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsKebabOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl transition text-left ${isActive ? "bg-amber-500 text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"}`}
                    >
                      <IconComp className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === "orders" && (
<div className="p-3 sm:p-6 pb-0 space-y-3 sm:space-y-5">
<div className="bg-slate-950 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-6 md:p-8 shadow-lg sm:shadow-xl flex flex-col md:flex-row items-center justify-between gap-2.5 sm:gap-6 border border-slate-800">
        <div className="space-y-1 text-center md:text-left w-full md:w-auto">
          <div className="hidden md:flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="font-mono text-xs bg-emerald-950 text-emerald-400 border border-emerald-800 px-2.5 py-0.5 rounded-full font-bold">
              Owner Phone: {settings.phone}
            </span>
            <span className="font-mono text-xs bg-amber-950 text-amber-300 border border-amber-800 px-2.5 py-0.5 rounded-full font-bold">
              Email: {settings.email}
            </span>
            <span className="font-mono text-xs bg-black/40 text-slate-300 border border-slate-700 px-2.5 py-0.5 rounded-full">
              FSSAI: {settings.fssaiLicense}
            </span>
          </div>
          <h1 className="text-sm sm:text-2xl lg:text-4xl font-black font-display tracking-tight md:mt-2 flex items-center justify-between md:justify-start gap-2 sm:gap-3">
            <span className="flex items-center gap-2 sm:gap-3 min-w-0">
              <img 
                src={settings.logoUrl || '/logo.png'} 
                alt={settings.brandName} 
                className="w-7 h-7 sm:w-10 sm:h-10 object-contain rounded-lg sm:rounded-xl bg-white p-0.5 sm:p-1 shrink-0"
                onError={(e) => { (e.target as HTMLImageElement).src = '/logo.png'; }}
              />
              <span className="truncate">{settings.brandName}</span>
            </span>
          </h1>
          <p className="hidden md:block text-xs sm:text-sm text-slate-400">
            Real-time management for live orders, party feasts, logo &amp; brand identity, dynamic menu items, offers, outlets, and payment options.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center md:justify-end gap-1.5 sm:gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setAutoRefreshKitchen(prev => !prev)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition border ${
              autoRefreshKitchen
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
            title="Auto-refresh orders every 30 seconds"
          >
            <span className={`w-2 h-2 rounded-full ${autoRefreshKitchen ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
            <span>Live: {autoRefreshKitchen ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const currentEnabled = settings.orderAlertEnabled !== false;
              const next = !currentEnabled;
              await unlockOrderAlertAudio();
              await updateSettings({ orderAlertEnabled: next });
              if (next) {
                playOrderAlertSound(
                  settings.orderAlertSound || 'classic_chime',
                  settings.orderAlertVolume ?? 85,
                  settings.orderAlertCustomSoundUrl
                );
              }
              showNotification(
                next
                  ? `🔊 Order alert sound enabled (${settings.orderAlertVolume ?? 85}% volume) for all admin & owner devices.`
                  : '🔇 Order alert sound muted across admin & owner devices.'
              );
            }}
            className={`flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition border ${
              settings.orderAlertEnabled !== false
                ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
            title="Toggle new order sound alert across admin & owner login devices"
          >
            <BellRing className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>
              Sound: {settings.orderAlertEnabled !== false ? `${settings.orderAlertVolume ?? 85}%` : 'OFF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('brand');
              setTimeout(() => {
                document.getElementById('order-sound-settings')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }, 80);
            }}
            className="hidden sm:flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-amber-200 px-3 py-2.5 rounded-xl text-xs font-bold transition border border-slate-700"
            title="Choose alert sound type and volume in Store Settings"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Sound Settings</span>
          </button>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-white px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync<span className="hidden sm:inline"> Live DB</span></span>
          </button>
        </div>
      </div>

      {/* Success Notification Alert Toast */}
      {successToast && (
        <div className="bg-emerald-50 border-2 border-emerald-400 text-emerald-950 p-4 rounded-2xl flex items-center justify-between shadow-md animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            <p className="text-xs sm:text-sm font-bold">{successToast}</p>
          </div>
          <button
            onClick={() => setSuccessToast(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Urgent Pending Action Banner */}
      {(pendingOrders.length > 0 || pendingParties.length > 0) && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white rounded-3xl p-5 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-base font-black">
                🚨 ACTION REQUIRED: {pendingOrders.length} Food Order(s) &amp; {pendingParties.length} Party Inquiry Pending Approval!
              </p>
              <p className="text-xs text-amber-100 mt-0.5">
                Approving will automatically send a confirmation SMS &amp; Email to the customer and update their status to Confirmed.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setActiveTab('orders');
              setStatusFilter('pending');
            }}
            className="shrink-0 bg-white text-slate-950 hover:bg-amber-100 font-extrabold px-5 py-2.5 rounded-xl text-xs shadow transition"
          >
            Review Pending Orders
          </button>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Awaiting Owner Approval</p>
          <p className="text-2xl sm:text-3xl font-black text-amber-600 mt-1 font-display">
            {pendingOrders.length} Orders
          </p>
          <p className="text-[11px] text-amber-700 font-bold mt-1">Pending approval</p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Confirmed &amp; Cooking</p>
          <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1 font-display">
            {activeOrders.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Kitchen in progress</p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Menu Items</p>
          <p className="text-2xl sm:text-3xl font-black text-blue-600 mt-1 font-display">
            {products.length} Items
          </p>
          <p className="text-[11px] text-blue-600 font-bold mt-1">Dynamically editable</p>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Orders Revenue</p>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 font-display">
            ₹{totalRevenue.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Across all tickets</p>
        </div>
      </div>

      
</div>
)}

{activeTab === 'orders' && (
          <div className="p-4 sm:p-6 space-y-5">

            {/* Enhanced Dashboard Overview: Party Orders, Complaints & Graphical Analytics */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Quick Action Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('parties')}
                  className="text-left p-4 rounded-2xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200 transition shadow-2xs"
                >
                  <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide flex items-center gap-1.5">
                    <PartyPopper className="w-3.5 h-3.5" />
                    <span>Party Orders</span>
                  </p>
                  <p className="text-2xl font-black text-slate-900 mt-1">{parties.length}</p>
                  <p className="text-[11px] text-amber-700 mt-0.5 font-semibold">View inquiries →</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('messages')}
                  className="text-left p-4 rounded-2xl bg-red-50/70 hover:bg-red-50 border border-red-200 transition shadow-2xs"
                >
                  <p className="text-[11px] font-bold text-red-800 uppercase tracking-wide flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Complaints</span>
                  </p>
                  <p className="text-2xl font-black text-slate-900 mt-1">{contactMessages.length}</p>
                  <p className="text-[11px] text-red-700 mt-0.5 font-semibold">Open inbox →</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className="text-left p-4 rounded-2xl bg-blue-50/70 hover:bg-blue-50 border border-blue-200 transition shadow-2xs"
                >
                  <p className="text-[11px] font-bold text-blue-800 uppercase tracking-wide flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Analytics</span>
                  </p>
                  <p className="text-lg font-black text-slate-900 mt-1">Full Report</p>
                  <p className="text-[11px] text-blue-700 mt-0.5 font-semibold">Open charts →</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('balance')}
                  className="text-left p-4 rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 transition shadow-2xs"
                >
                  <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Revenue</span>
                  </p>
                  <p className="text-lg font-black text-emerald-700 mt-1">₹{totalRevenue.toLocaleString('en-IN')}</p>
                  <p className="text-[11px] text-emerald-700 mt-0.5 font-semibold">Balance sheet →</p>
                </button>
              </div>

              {/* Graphical Activity & Revenue Breakdown */}
              <div className="lg:col-span-2 bg-slate-50 rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-600" />
                    <span>Live Operations &amp; Revenue Overview</span>
                  </h3>
                  <span className="text-[11px] font-bold text-slate-500">
                    Total Tickets: {orders.length + parties.length}
                  </span>
                </div>
                {(() => {
                  const maxCount = Math.max(orders.length, parties.length, contactMessages.length, 1);
                  const pendingCnt = orders.filter((o: any) => (o.orderStatus || o.status) === 'pending').length;
                  const activeCnt = orders.filter((o: any) => ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.orderStatus || o.status)).length;
                  const deliveredCnt = orders.filter((o: any) => (o.orderStatus || o.status) === 'delivered').length;
                  const bars = [
                    { label: 'Food Orders', value: orders.length, color: 'bg-amber-500', detail: `${pendingCnt} pending • ${activeCnt} active • ${deliveredCnt} done` },
                    { label: 'Party Orders', value: parties.length, color: 'bg-purple-500', detail: 'Bulk & event catering inquiries' },
                    { label: 'Complaints & Inquiries', value: contactMessages.length, color: 'bg-red-500', detail: 'Customer messages needing review' },
                  ];
                  return (
                    <div className="space-y-3 pt-1">
                      {bars.map((b) => {
                        const pct = Math.max(b.value > 0 ? Math.round((b.value / maxCount) * 100) : 0, b.value > 0 ? 6 : 0);
                        return (
                          <div key={b.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-800">{b.label}</span>
                              <span className="font-black text-slate-900">{b.value} <span className="font-normal text-slate-500 text-[11px]">({b.detail})</span></span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
                              <div className={`h-full ${b.color} rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
            
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search by order ID, name, phone..."
                  className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-semibold shrink-0">Filter Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold"
                  >
                    <option value="all">All Statuses ({orders.length})</option>
                    <option value="pending">⏳ Pending Owner Approval ({pendingOrders.length})</option>
                    <option value="confirmed">✅ Confirmed</option>
                    <option value="preparing">🔥 Preparing</option>
                    <option value="out_for_delivery">🛵 Out For Delivery</option>
                    <option value="delivered">🎉 Delivered</option>
                    <option value="cancelled">❌ Declined / Cancelled</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {ordersViewMode === 'list' && filteredOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allOpen = filteredOrders.every(
                          (o) => expandedOrderIds[o.id] ?? (o.orderStatus === 'pending')
                        );
                        const next: Record<string, boolean> = {};
                        filteredOrders.forEach((o) => {
                          next[o.id] = !allOpen;
                        });
                        setExpandedOrderIds(next);
                      }}
                      className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 text-slate-700 transition"
                    >
                      {filteredOrders.every(
                        (o) => expandedOrderIds[o.id] ?? (o.orderStatus === 'pending')
                      )
                        ? 'Collapse All'
                        : 'Expand All'}
                    </button>
                  )}
                  <ViewToggle viewMode={ordersViewMode} onChange={setOrdersViewMode} />
                </div>
              </div>
            </div>

            {/* Orders list (Accordion) OR Table View */}
            {filteredOrders.length === 0 ? (
              <p className="text-center text-slate-500 py-12 text-sm">No orders matching your criteria.</p>
            ) : ordersViewMode === 'table' ? (
              <div className="bg-white rounded-3xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Items &amp; Address</th>
                      <th className="py-3 px-4">Amount &amp; Payment</th>
                      <th className="py-3 px-4">Status &amp; Notification</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((ord) => (
                      <tr
                        key={ord.id}
                        className={ord.orderStatus === 'pending' ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <span className="font-mono font-bold text-[11px] bg-slate-900 text-white px-2 py-0.5 rounded-lg">
                            {ord.id}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-1">
                            {String(ord.createdAt || '').slice(0, 10)}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="font-bold text-slate-900">{ord.customerName}</p>
                          <a href={`tel:${ord.customerPhone}`} className="text-[11px] text-amber-700 font-semibold hover:underline block">
                            {ord.customerPhone}
                          </a>
                          <p className="text-[10px] text-slate-400 truncate max-w-[160px]">{ord.customerEmail}</p>
                        </td>
                        <td className="py-3 px-4 align-top max-w-[260px]">
                          <p className="font-semibold text-slate-800 line-clamp-2">
                            {ord.items.map((i) => `${i.quantity}x ${i.product.name}${i.cheeseBurst ? ' (+Cheese)' : ''}`).join(', ')}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5" title={ord.deliveryAddress}>
                            📍 {ord.deliveryAddress}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <a
                              href={buildGoogleMapsNavigationUrl(ord.deliveryAddress, ord.deliveryLat, ord.deliveryLng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded-md"
                            >
                              <Navigation className="w-2.5 h-2.5" />
                              <span>Map</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleShareOrderToPartner(ord)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded-md"
                            >
                              <Share2 className="w-2.5 h-2.5" />
                              <span>Share</span>
                            </button>
                          </div>
                          {ord.deliveryType !== 'pickup' && (
                            <select
                              value={ord.assignedPartnerId || ''}
                              onChange={(e) => handleAssignPartnerToOrder(ord.id, e.target.value)}
                              className="mt-1.5 w-full text-[10px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white"
                            >
                              <option value="">-- Assign Partner --</option>
                              {rankVerifiedPartners(deliveryPartners, orders).map((dp) => (
                                  <option key={dp.id} value={dp.id}>
                                    {dp.isRecommended ? '★ ' : ''}{dp.name} ({dp.phone}) • {dp.activeOrderCount} active
                                  </option>
                                ))}
                            </select>
                          )}
                          {ord.orderNotes && (
                            <p className="text-[10px] text-amber-800 italic mt-0.5 truncate">Note: {ord.orderNotes}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <p className="text-sm font-black text-amber-950">₹{ord.totalAmount}</p>
                          <span className={`inline-block mt-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            ord.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ord.paymentStatus === 'refunded'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {ord.paymentMethod.toUpperCase()} • {ord.paymentStatus}
                          </span>
                          <div className="mt-1.5 flex items-center gap-1">
                            {ord.orderStatus !== 'cancelled' && ord.paymentStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderPayment(ord.id, 'paid')}
                                className="text-[10px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg"
                              >
                                Mark Paid
                              </button>
                            )}
                            {ord.paymentStatus === 'refund_pending' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderPayment(ord.id, 'refunded')}
                                className="text-[10px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-lg"
                              >
                                Mark Refunded
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <span className={`inline-block text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                            ord.orderStatus === 'pending'
                              ? 'bg-amber-500 text-white animate-pulse'
                              : ord.orderStatus === 'confirmed'
                              ? 'bg-emerald-600 text-white'
                              : ord.orderStatus === 'cancelled'
                              ? 'bg-red-600 text-white'
                              : 'bg-slate-800 text-white'
                          }`}>
                            {ord.orderStatus.replace(/_/g, ' ')}
                          </span>
                          <p className="text-[10px] text-slate-500 mt-1 font-semibold">
                            {ord.customerConfirmation?.type === 'owner_rejected_to_customer'
                              ? ord.customerConfirmation.emailSent ? '✕ Rejection Email Sent' : '✕ Declined'
                              : ord.customerConfirmation
                              ? '✓ Notification Sent'
                              : 'Awaiting Approval'}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap max-w-[260px]">
                            <button
                              type="button"
                              onClick={() => printOrderPosReceipt(ord)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white border border-slate-200 transition"
                              title="Print 58mm POS Receipt"
                              aria-label={`Print 58mm POS receipt for ${ord.id}`}
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {ord.orderStatus === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApproveOrder(ord.id)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] px-2.5 py-1 rounded-lg transition"
                                >
                                  ✓ Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(ord.id, 'cancelled')}
                                  className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px] px-2.5 py-1 rounded-lg transition"
                                >
                                  Decline
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(ord.id, 'preparing')}
                                  className={`text-[10px] font-bold px-2 py-1 rounded-lg transition ${
                                    ord.orderStatus === 'preparing' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Prep
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(ord.id, 'out_for_delivery')}
                                  className={`text-[10px] font-bold px-2 py-1 rounded-lg transition ${
                                    ord.orderStatus === 'out_for_delivery' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Dispatch
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(ord.id, 'delivered')}
                                  className={`text-[10px] font-bold px-2 py-1 rounded-lg transition ${
                                    ord.orderStatus === 'delivered' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Delivered
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(ord.id)}
                              disabled={deletingOrderId === ord.id}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-100 disabled:opacity-50"
                              title="Delete order"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((ord) => {
                  const isExpanded = expandedOrderIds[ord.id] ?? (ord.orderStatus === 'pending');
                  const toggleAccordion = () => {
                    setExpandedOrderIds((prev) => ({ ...prev, [ord.id]: !isExpanded }));
                  };

                  return (
                  <div
                    key={ord.id}
                    className={`rounded-3xl border transition shadow-xs overflow-hidden ${
                      ord.orderStatus === 'pending'
                        ? 'border-2 border-amber-400 bg-amber-50/40'
                        : 'border-slate-200 bg-white hover:border-amber-300'
                    }`}
                  >
                    {/* Accordion Header Line */}
                    <div className="w-full p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2 hover:bg-black/[0.02] transition">
                      <button
                        type="button"
                        onClick={toggleAccordion}
                        aria-expanded={isExpanded}
                        className="flex-1 text-left flex flex-wrap items-center justify-between gap-2 min-w-0"
                      >
                        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                          <span className="font-mono font-bold text-xs bg-slate-900 text-white px-2.5 py-1 rounded-xl shrink-0">
                            {ord.id}
                          </span>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900">{ord.customerName}</h3>
                          <span className="text-xs text-amber-700 font-bold flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5" />
                            <span>{ord.customerPhone}</span>
                          </span>
                          <span className="hidden sm:inline text-xs text-slate-400">({ord.customerEmail})</span>
                          {!isExpanded && (
                            <span className="text-[11px] text-slate-500 truncate max-w-xs">
                              • {ord.items.length} item(s)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-auto">
                          <span className="text-base font-black text-amber-950 font-display">
                            ₹{ord.totalAmount}
                          </span>
                          <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                            ord.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {ord.paymentMethod.toUpperCase()} • {ord.paymentStatus}
                          </span>
                          <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                            ord.orderStatus === 'pending' 
                              ? 'bg-amber-500 text-white animate-pulse'
                              : ord.orderStatus === 'confirmed'
                              ? 'bg-emerald-600 text-white'
                              : ord.orderStatus === 'cancelled'
                              ? 'bg-red-600 text-white'
                              : 'bg-slate-800 text-white'
                          }`}>
                            {ord.orderStatus.replace(/_/g, ' ')}
                          </span>
                          <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => printOrderPosReceipt(ord)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white border border-slate-200 transition shrink-0"
                        title="Print 58mm POS Receipt"
                        aria-label={`Print 58mm POS receipt for ${ord.id}`}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Accordion Body */}
                    {isExpanded && (
                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 space-y-3.5 border-t border-slate-100">
                    {/* Details row */}
                    <div className="text-xs text-slate-600 bg-white p-3 rounded-2xl border border-slate-100 space-y-1.5">
                      <p>
                        <strong>Contact:</strong>{' '}
                        <a href={`tel:${ord.customerPhone}`} className="text-amber-700 font-bold hover:underline">
                          {ord.customerPhone}
                        </a>{' '}
                        • {ord.customerEmail}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p>
                          <strong>Destination:</strong> {ord.deliveryAddress}
                          {ord.deliveryLat && ord.deliveryLng && (
                            <span className="ml-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                              GPS: {Number(ord.deliveryLat).toFixed(4)}, {Number(ord.deliveryLng).toFixed(4)}
                            </span>
                          )}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <a
                            href={buildGoogleMapsNavigationUrl(ord.deliveryAddress, ord.deliveryLat, ord.deliveryLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-xl transition"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>Live Google Map</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleShareOrderToPartner(ord)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-xl transition"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Share Order + Map</span>
                          </button>
                        </div>
                      </div>
                      {ord.deliveryType !== 'pickup' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-bold text-slate-500">Delivery Partner:</span>
                          <select
                            value={ord.assignedPartnerId || ''}
                            onChange={(e) => handleAssignPartnerToOrder(ord.id, e.target.value)}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50"
                          >
                            <option value="">-- Select Verified Partner --</option>
                            {rankVerifiedPartners(deliveryPartners, orders).map((dp) => (
                                <option key={dp.id} value={dp.id}>
                                  {dp.isRecommended ? '★ ' : ''}{dp.name} ({dp.phone}) • {dp.activeOrderCount} active{dp.isAvailable ? ' • Online' : ' • Offline'}
                                </option>
                              ))}
                          </select>
                          {ord.assignedPartnerPhone && (
                            <a
                              href={`tel:${ord.assignedPartnerPhone}`}
                              className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call {ord.assignedPartnerName}</span>
                            </a>
                          )}
                        </div>
                      )}
                      <p>
                        <strong>Items:</strong> {ord.items.map((i) => `${i.quantity}x ${i.product.name}${i.cheeseBurst ? ' (+Cheese)' : ''}`).join(', ')}
                      </p>
                      {ord.orderNotes && (
                        <p className="text-amber-900 font-semibold italic"><strong>Instructions:</strong> {ord.orderNotes}</p>
                      )}
                    </div>

                    {/* Notification Audit Trail */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-amber-600" />
                          <span>Owner Alert: Sent to <strong>{settings.phone}</strong> &amp; <strong>{settings.email}</strong></span>
                        </span>
                        <span className="text-emerald-700 font-bold">✓ Dispatched</span>
                      </div>
                      
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Customer Notification: <strong>{ord.customerPhone}</strong> &amp; <strong>{ord.customerEmail}</strong></span>
                        </span>
                        <span
                          className={`font-bold ${
                            ord.customerConfirmation?.type === 'owner_rejected_to_customer'
                              ? 'text-red-700'
                              : ord.customerConfirmation
                              ? ord.customerConfirmation.emailSent === false
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                              : 'text-amber-600'
                          }`}
                          title={ord.customerConfirmation?.emailError || ''}
                        >
                          {ord.customerConfirmation?.type === 'owner_rejected_to_customer'
                            ? ord.customerConfirmation.emailSent
                              ? '✕ Rejection Email Sent'
                              : '✕ Order Declined'
                            : ord.customerConfirmation
                            ? ord.customerConfirmation.emailSent === false
                              ? '✓ Approved (Email Key Missing)'
                              : '✓ Confirmation SMS/Email Sent'
                            : 'Pending Owner Approval'}
                        </span>
                      </div>
                    </div>

                    {/* Cash on Delivery Notice */}
                    {ord.paymentMethod === 'cod' && (
                      <div className="text-[11px] bg-red-50 text-red-800 p-2 rounded-xl border border-red-200 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span><strong>Policy Enforced:</strong> {settings.paymentOptions.cashPolicyNotice}</span>
                      </div>
                    )}

                    {/* Owner Action Buttons */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      {ord.orderStatus === 'pending' ? (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <button
                            onClick={() => handleApproveOrder(ord.id)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-md flex items-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            <span>Approve &amp; Confirm Order (Dispatches SMS &amp; Email)</span>
                          </button>

                          <button
                            onClick={() => handleUpdateStatus(ord.id, 'cancelled')}
                            className="bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs px-3.5 py-2.5 rounded-xl transition border border-red-200"
                          >
                            Decline
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-400 mr-1">Advance Kitchen Stage:</span>
                          
                          <button
                            onClick={() => handleUpdateStatus(ord.id, 'preparing')}
                            className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${
                              ord.orderStatus === 'preparing'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            🔥 1. Start Prepping
                          </button>

                          <button
                            onClick={() => handleUpdateStatus(ord.id, 'out_for_delivery')}
                            className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${
                              ord.orderStatus === 'out_for_delivery'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            🛵 2. Out For Delivery
                          </button>

                          <button
                            onClick={() => handleUpdateStatus(ord.id, 'delivered')}
                            className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${
                              ord.orderStatus === 'delivered'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            🎉 3. Mark Delivered
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2 ml-auto flex-wrap">
                        {ord.orderStatus !== 'cancelled' && ord.paymentStatus === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderPayment(ord.id, 'paid')}
                            className="px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition flex items-center gap-1"
                            title="Mark Cash/Pending payment collected"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Mark Paid</span>
                          </button>
                        )}
                        {ord.paymentStatus === 'refund_pending' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderPayment(ord.id, 'refunded')}
                            className="px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl transition flex items-center gap-1"
                            title="Confirm money refunded to customer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Mark Refunded</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(ord.id)}
                          disabled={deletingOrderId === ord.id}
                          className="px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
                          title="Delete order"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{deletingOrderId === ord.id ? 'Deleting...' : 'Delete Order'}</span>
                        </button>
                      </div>
                    </div>
                    </div>
                    )}

                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PARTY ORDERS */}
        {activeTab === 'parties' && (
          <div className="p-4 sm:p-6 space-y-4">
            {parties.length === 0 ? (
              <p className="text-center text-slate-500 py-12 text-sm">No party inquiries recorded yet.</p>
            ) : (
              parties.map((pt) => (
                <div
                  key={pt.id}
                  className={`p-5 rounded-3xl border transition shadow-xs space-y-3.5 ${
                    pt.status === 'pending'
                      ? 'border-2 border-red-400 bg-red-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-xs bg-red-600 text-white px-2.5 py-1 rounded-xl">
                        {pt.id}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">{pt.fullName}</h3>
                      <a href={`tel:${pt.phone}`} className="text-xs text-emerald-700 font-bold hover:underline flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{pt.phone}</span>
                      </a>
                      <span className="text-xs text-slate-500">({pt.email})</span>
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      <span className="text-base font-black text-red-700 font-display">
                        ₹{pt.budgetEstimate.toLocaleString()}
                      </span>
                      <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${
                        pt.status === 'pending' ? 'bg-amber-500 text-white animate-pulse' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {pt.status.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => printPartyOrderPosReceipt(pt)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white border border-slate-200 transition shrink-0"
                        title="Print 58mm POS Receipt"
                        aria-label={`Print 58mm POS receipt for ${pt.id}`}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 bg-white p-3 rounded-2xl border border-slate-200 space-y-1">
                    <p><strong>Occasion:</strong> {pt.eventType} • <strong>Guests:</strong> {pt.guestCount} Persons</p>
                    <p><strong>Package:</strong> {pt.packageName}</p>
                    <p><strong>Date &amp; Time:</strong> {pt.eventDate} @ {pt.eventTime}</p>
                    <p><strong>Venue Address:</strong> {pt.venueAddress}</p>
                    <p><strong>Payment Mode:</strong> {pt.paymentMethod ? pt.paymentMethod.toUpperCase() : 'ONLINE'}</p>
                    {pt.customNotes && (
                      <p className="text-amber-900 font-semibold"><strong>Dietary &amp; Special Notes:</strong> {pt.customNotes}</p>
                    )}
                  </div>

                  {/* Owner Approval for Party */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
                    {pt.status === 'pending' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleApproveParty(pt.id)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow flex items-center gap-1.5"
                        >
                          <Check className="w-4 h-4" />
                          <span>Approve Party Booking (Sends Confirmation SMS &amp; Email)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectParty(pt.id, pt.paymentStatus === 'paid')}
                          className="bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition shadow flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-400">Update Booking Status:</span>
                          {(['confirmed', 'catering_scheduled', 'completed'] as PartyOrderBooking['status'][]).map((st) => (
                            <button
                              key={st}
                              onClick={() => handleUpdatePartyStatus(pt.id, st)}
                              className={`text-xs font-bold px-3 py-1 rounded-xl uppercase transition ${
                                pt.status === st
                                  ? 'bg-red-600 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {st.replace(/_/g, ' ')}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 ml-auto flex-wrap">
                          {pt.status !== 'rejected' && pt.status !== 'cancelled' && pt.paymentStatus !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleUpdatePartyPayment(pt.id, 'paid')}
                              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition flex items-center gap-1"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Mark Paid</span>
                            </button>
                          )}
                          {pt.paymentStatus === 'refund_pending' && (
                            <button
                              type="button"
                              onClick={() => handleUpdatePartyPayment(pt.id, 'refunded')}
                              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 transition flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Mark Refunded</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeletePartyOrder(pt.id)}
                            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 transition flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: CELEBRATION PACKAGES DYNAMIC MANAGEMENT */}
        {activeTab === 'packages' && (
          <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-600" />
                  <span>Curated Celebration Packages &amp; Feasts</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Dynamically customize celebration packages: manage package title, image, price, pricing mode (per-plate / per-person vs fixed lump sum), and package description bullet list items.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAddPackage}
                  className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Package</span>
                </button>
              </div>
            </div>

            {/* Packages Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="bg-white rounded-3xl overflow-hidden border border-amber-200/90 shadow-md hover:shadow-xl transition flex flex-col justify-between group"
                >
                  <div>
                    {/* Image with badges */}
                    <div className="relative aspect-[16/10] overflow-hidden bg-amber-100">
                      <img
                        src={pkg.image}
                        alt={pkg.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80';
                        }}
                      />
                      {pkg.badge && (
                        <span className="absolute top-2.5 left-2.5 bg-red-600 text-white text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full shadow">
                          {pkg.badge}
                        </span>
                      )}
                      <div className="absolute bottom-2 right-2.5 bg-black/75 backdrop-blur-xs px-2.5 py-0.5 rounded-full text-[11px] font-bold text-amber-300">
                        Min {pkg.minGuests} Guests
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-3">
                      <div>
                        <h3 className="text-base font-black text-slate-900 group-hover:text-amber-700 transition">
                          {pkg.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                          {pkg.tagline}
                        </p>
                      </div>

                      {/* Pricing badge */}
                      <div className="bg-amber-50/80 p-2.5 rounded-2xl border border-amber-200/70 flex items-baseline justify-between">
                        <div>
                          <span className="text-xl font-black text-amber-600 font-display">
                            ₹{(pkg.price ?? pkg.pricePerGuest ?? 299).toLocaleString()}
                          </span>
                          <span className="text-[11px] font-bold text-slate-600 ml-1">
                            {pkg.priceType === 'fixed' ? 'Fixed Lump Sum' : '/ person'}
                          </span>
                        </div>
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          pkg.priceType === 'fixed' ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {pkg.priceType === 'fixed' ? 'Fixed Price' : 'Per Plate'}
                        </span>
                      </div>

                      {/* Inclusions list */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          <span>Package Includes:</span>
                          <span className="text-amber-700 font-bold font-mono">{pkg.includes?.length || 0} bullets</span>
                        </div>
                        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                          {(pkg.includes || []).map((inc, i) => (
                            <div key={i} className="flex items-start gap-1.5 text-xs text-slate-700">
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span className="text-[11px] leading-tight">{inc}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions (Edit / Delete) */}
                  <div className="p-4 pt-0 border-t border-slate-100 flex items-center justify-between gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => handleOpenEditPackage(pkg)}
                      className="flex-1 bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 font-bold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Package</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePackageItem(pkg)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                      title="Delete package"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: FRANCHISE FORMATS & MODELS */}
        {activeTab === 'franchise' && (
          <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
                  <Store className="w-5 h-5 text-amber-600" />
                  <span>Franchise Investment Models &amp; Formats</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Customize the franchise investment models shown on the /franchise page (Area, Investment, ROI, Description, and Bullet Highlights). All changes sync directly to Cloudflare D1.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <a
                  href="/franchise"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 px-3.5 py-2.5 rounded-xl transition"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview Live Page ↗</span>
                </a>
                <button
                  type="button"
                  onClick={handleOpenAddFranchiseModel}
                  className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Franchise Format</span>
                </button>
              </div>
            </div>

            {/* Franchise Models Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {franchiseModels.map((m) => (
                <div
                  key={m.id}
                  className={`bg-white rounded-3xl p-6 border transition-all flex flex-col justify-between group shadow-sm hover:shadow-xl ${
                    m.isActive !== false ? 'border-amber-200/90' : 'border-slate-200 opacity-70 bg-slate-50/50'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block text-[10px] font-extrabold text-amber-800 bg-amber-100 px-3 py-1 rounded-full uppercase">
                        {m.badge || 'Flexible Format'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          m.isActive !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {m.isActive !== false ? 'Live on Website' : 'Hidden / Inactive'}
                        </span>
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-mono">
                          #{m.orderIndex ?? 0}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-slate-900 group-hover:text-amber-700 transition">
                        {m.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {m.desc}
                      </p>
                    </div>

                    <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Space Required:</span>
                        <strong className="text-slate-800 font-bold">{m.area}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Approx. Investment:</span>
                        <strong className="text-amber-800 font-bold">{m.investment}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Expected ROI:</span>
                        <strong className="text-emerald-700 font-bold">{m.roi}</strong>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Model Highlights ({m.highlights?.length || 0}):
                      </p>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                        {m.highlights?.map((h, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-xs text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="p-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-4">
                    <button
                      type="button"
                      onClick={() => handleOpenEditFranchiseModel(m)}
                      className="flex-1 bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 font-bold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Format</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFranchiseModelItem(m)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                      title="Delete format"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: 1. LOGO, CONTACT, ADDRESS, ABOUT US & FSSAI */}
        {activeTab === 'brand' && (
          <div className="p-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display">
                  Store Settings &amp; About Us Configuration
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dynamically update your phone number, email ID, registered address, FSSAI license, logo, and the entire About Us page content.
                </p>
              </div>

              <a
                href="/about"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 px-3.5 py-2 rounded-xl transition"
              >
                <Eye className="w-4 h-4 text-amber-700" />
                <span>Preview Live About Us Page ↗</span>
              </a>
            </div>

            <form onSubmit={handleSaveBrandSettings} className="space-y-6 max-w-4xl">
              
              {/* Feature 1: Logo Upload & Live Preview */}
              <div className="bg-amber-50/60 p-6 rounded-3xl border border-amber-200 space-y-4">
                <h3 className="text-sm font-extrabold text-amber-950 uppercase tracking-wider flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-600" />
                  <span>Official Logo Image</span>
                </h3>

                <div className="flex flex-col sm:flex-row items-center gap-6">
                  {/* Current Logo Preview */}
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border-2 border-dashed border-amber-300 p-2 flex items-center justify-center shadow-inner overflow-hidden">
                      <img 
                        src={brandForm.logoUrl || '/logo.png'} 
                        alt="Logo Preview" 
                        className="w-full h-full object-contain drop-shadow"
                        onError={(e) => { (e.target as HTMLImageElement).src = '/logo.png'; }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Live Logo Preview</span>
                  </div>

                  {/* Logo Upload Inputs */}
                  <div className="space-y-3 flex-1 w-full">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Upload Logo File (PNG, JPG, SVG, WebP)
                      </label>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={handleLogoFileUpload}
                        className="w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-white hover:file:bg-amber-600 cursor-pointer"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">Recommended size: 512x512 square transparent PNG.</p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Or Enter Image URL
                      </label>
                      <input 
                        type="text"
                        value={brandForm.logoUrl}
                        onChange={(e) => setBrandForm(prev => ({ ...prev, logoUrl: e.target.value }))}
                        placeholder="https://example.com/logo.png"
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResetLogo}
                        className="text-xs text-amber-800 hover:text-amber-950 underline font-bold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset to Default Mascot (/logo.png)</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Feature 2: Name, Phone, Email, Address & Statutory FSSAI */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-4">
                <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Store Contact, Address &amp; Legal Compliance</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Brand / Store Name <span className="text-red-500">*</span>
                    </label>
                    <input 
                      type="text"
                      value={brandForm.brandName}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, brandName: e.target.value }))}
                      placeholder="e.g. Mr Bun & Brew"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Tagline / Motto <span className="text-red-500">*</span>
                    </label>
                    <input 
                      type="text"
                      value={brandForm.tagline}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, tagline: e.target.value }))}
                      placeholder="e.g. Pizzas • Burgers • Mocktails"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Owner Helpline Phone Number <span className="text-red-500">*</span></span>
                      <span className="text-[10px] text-emerald-600 font-semibold">SMS / Call alerts</span>
                    </label>
                    <input 
                      type="tel"
                      value={brandForm.phone}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, phone: e.target.value }))}
                      placeholder="e.g. 9476088111"
                      className="w-full text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">Used for order approval notifications, header helpline &amp; customer support.</p>
                  </div>

                  {/* Email ID */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Official Contact Email ID <span className="text-red-500">*</span></span>
                      <span className="text-[10px] text-blue-600 font-semibold">Invoices &amp; Inquiries</span>
                    </label>
                    <input 
                      type="email"
                      value={brandForm.email}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="e.g. contact@mrbun.in"
                      className="w-full text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">Dispatches customer confirmation emails and official billing.</p>
                  </div>

                  {/* Address */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Store / Central Kitchen Address <span className="text-red-500">*</span></span>
                      <span className="text-[10px] text-amber-700 font-semibold">Featured in Footer &amp; Contact Page</span>
                    </label>
                    <textarea 
                      value={brandForm.address || ''}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, address: e.target.value }))}
                      rows={2}
                      placeholder="e.g. Chandra Complex, Near Kanyapuram School, Wimberlygunj, Sri Vijayapuram, A & N Islands 744206"
                      className="w-full text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                  </div>

                  {/* FSSAI License Number */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>FSSAI Food Safety License Number <span className="text-red-500">*</span></span>
                      <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">Govt Food Safety Certified</span>
                    </label>
                    <input 
                      type="text"
                      value={brandForm.fssaiLicense}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, fssaiLicense: e.target.value }))}
                      placeholder="e.g. 22926112000173"
                      className="w-full text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">Displayed in footer, header badge, and party order invoices for regulatory compliance.</p>
                  </div>
                </div>
              </div>

              {/* Feature 3: About Us Page Content Customizer */}
              <div className="bg-amber-50/40 p-6 rounded-3xl border border-amber-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-amber-950 uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>About Us Page Dynamic Customizer</span>
                  </h3>
                  <a
                    href="/about"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-amber-800 hover:underline flex items-center gap-1"
                  >
                    <span>View /about Page</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-xs text-slate-500">
                  Update the headline, mission description, and brand story that your customers read on the <strong>About Us</strong> page.
                </p>

                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      About Us Hero Headline
                    </label>
                    <input 
                      type="text"
                      value={brandForm.aboutHeroTitle || ''}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, aboutHeroTitle: e.target.value }))}
                      placeholder="e.g. Crafting Happiness in Every Bite & Sip"
                      className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      About Us Hero Subtitle / Mission Statement
                    </label>
                    <textarea 
                      value={brandForm.aboutHeroDescription || ''}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, aboutHeroDescription: e.target.value }))}
                      rows={2}
                      placeholder="e.g. Born from a deep obsession with buttery brioche buns, molten cheese burst crusts, and ice-cold artisan mocktails..."
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Full Brand Story &amp; Mascot Lore (The Story of Mr Bun)
                    </label>
                    <textarea 
                      value={brandForm.aboutStory || ''}
                      onChange={(e) => setBrandForm(prev => ({ ...prev, aboutStory: e.target.value }))}
                      rows={4}
                      placeholder="e.g. With his dapper bowler hat, signature mustache, dashing red bow-tie, and enthusiastic thumbs-up, Mr Bun is the embodiment of fast food perfection..."
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">This detailed narrative is displayed directly under &quot;Who is Mr Bun?&quot; on the About Us page.</p>
                  </div>
                </div>
              </div>

              {/* Feature 4: New Order Sound & Volume Alerts (Admin & Owner Devices) */}
              <div
                id="order-sound-settings"
                className="bg-slate-950 text-white p-6 rounded-3xl border border-slate-800 space-y-5 shadow-lg"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-amber-400" />
                      <span>New Order Sound &amp; Volume Alerts</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Plays an automatic audio alert on all logged-in <strong>Admin</strong> &amp; <strong>Owner</strong> devices whenever a new food order or party inquiry arrives (even when browsing another page).
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2.5 bg-slate-900 border border-slate-700 px-3.5 py-2 rounded-2xl cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={brandForm.orderAlertEnabled !== false}
                      onChange={(e) =>
                        setBrandForm((prev) => ({
                          ...prev,
                          orderAlertEnabled: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500"
                    />
                    <span className="text-xs font-extrabold text-white">
                      {brandForm.orderAlertEnabled !== false ? 'Sound Alerts ON' : 'Sound Alerts Muted'}
                    </span>
                  </label>
                </div>

                {/* Volume Control */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="order-alert-volume"
                      className="text-xs font-bold text-slate-200 flex items-center gap-2"
                    >
                      <Volume2 className="w-4 h-4 text-amber-400" />
                      <span>Alert Volume</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-full">
                        {brandForm.orderAlertVolume ?? 85}%
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await unlockOrderAlertAudio();
                          await playOrderAlertSound(
                            (brandForm.orderAlertSound as OrderAlertSoundType) || 'classic_chime',
                            brandForm.orderAlertVolume ?? 85,
                            brandForm.orderAlertCustomSoundUrl
                          );
                        }}
                        className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl transition active:scale-95"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Test Sound</span>
                      </button>
                    </div>
                  </div>

                  <input
                    id="order-alert-volume"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={brandForm.orderAlertVolume ?? 85}
                    onChange={(e) =>
                      setBrandForm((prev) => ({
                        ...prev,
                        orderAlertVolume: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-bold text-slate-400">
                    <span>0% (Mute)</span>
                    <span>50% (Normal)</span>
                    <span>100% (Max Kitchen Loudness)</span>
                  </div>
                </div>

                {/* Sound Type Picker */}
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Choose Alert Sound Type
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ORDER_ALERT_SOUNDS.map((sound) => {
                      const activeSound =
                        (brandForm.orderAlertSound || 'classic_chime') === sound.id;
                      return (
                        <div
                          key={sound.id}
                          onClick={() =>
                            setBrandForm((prev) => ({
                              ...prev,
                              orderAlertSound: sound.id,
                            }))
                          }
                          className={`rounded-2xl p-3.5 border transition cursor-pointer flex items-center justify-between gap-3 ${
                            activeSound
                              ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/50'
                              : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                              <span>{sound.label}</span>
                              {activeSound && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                              {sound.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              setBrandForm((prev) => ({
                                ...prev,
                                orderAlertSound: sound.id,
                              }));
                              await unlockOrderAlertAudio();
                              await playOrderAlertSound(
                                sound.id,
                                brandForm.orderAlertVolume ?? 85
                              );
                            }}
                            className="inline-flex items-center gap-1 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-slate-700 font-bold text-[11px] px-2.5 py-1.5 rounded-xl transition shrink-0"
                            title={`Select and preview ${sound.label}`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Preview</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add / Upload Custom Ringtone or Audio Theme */}
                  <div
                    onClick={() =>
                      setBrandForm((prev) => ({
                        ...prev,
                        orderAlertSound: 'custom',
                      }))
                    }
                    className={`rounded-2xl p-4 border transition cursor-pointer space-y-3 ${
                      brandForm.orderAlertSound === 'custom'
                        ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/50'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {brandForm.orderAlertCustomSoundName
                              ? `Custom Theme: ${brandForm.orderAlertCustomSoundName}`
                              : 'Add / Upload Custom Sound Theme (MP3, WAV, OGG, M4A)'}
                          </span>
                          {brandForm.orderAlertSound === 'custom' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Upload your own ringtone/bell audio file (under 1.5MB) or paste an audio URL so all Admin &amp; Owner devices play your custom sound.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <label className="cursor-pointer inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] px-3 py-1.5 rounded-xl transition">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Audio</span>
                          <input
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              if (file.size > 1.5 * 1024 * 1024) {
                                await showAlert('Please choose an audio file under 1.5MB for fast cloud sync.');
                                return;
                              }
                              const reader = new FileReader();
                              reader.onloadend = async () => {
                                if (typeof reader.result === 'string') {
                                  const dataUrl = reader.result;
                                  const cleanName = file.name.replace(/\.[^.]+$/, '');
                                  setBrandForm((prev) => ({
                                    ...prev,
                                    orderAlertSound: 'custom',
                                    orderAlertCustomSoundUrl: dataUrl,
                                    orderAlertCustomSoundName: cleanName,
                                  }));
                                  await unlockOrderAlertAudio();
                                  await playOrderAlertSound(
                                    'custom',
                                    brandForm.orderAlertVolume ?? 85,
                                    dataUrl
                                  );
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>

                        {brandForm.orderAlertCustomSoundUrl && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                setBrandForm((prev) => ({ ...prev, orderAlertSound: 'custom' }));
                                await unlockOrderAlertAudio();
                                await playOrderAlertSound(
                                  'custom',
                                  brandForm.orderAlertVolume ?? 85,
                                  brandForm.orderAlertCustomSoundUrl
                                );
                              }}
                              className="inline-flex items-center gap-1 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-slate-700 font-bold text-[11px] px-2.5 py-1.5 rounded-xl transition"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBrandForm((prev) => ({
                                  ...prev,
                                  orderAlertCustomSoundUrl: '',
                                  orderAlertCustomSoundName: '',
                                  orderAlertSound:
                                    prev.orderAlertSound === 'custom' ? 'ringing_bell' : prev.orderAlertSound,
                                }))
                              }
                              className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-800"
                              title="Remove custom sound"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={brandForm.orderAlertCustomSoundName || ''}
                        onChange={(e) =>
                          setBrandForm((prev) => ({
                            ...prev,
                            orderAlertCustomSoundName: e.target.value,
                          }))
                        }
                        placeholder="Custom Theme Name (e.g. Café Desk Bell)"
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <input
                        type="text"
                        value={
                          brandForm.orderAlertCustomSoundUrl?.startsWith('data:')
                            ? '[Uploaded Audio File Ready — Click Save below]'
                            : brandForm.orderAlertCustomSoundUrl || ''
                        }
                        onChange={(e) =>
                          setBrandForm((prev) => ({
                            ...prev,
                            orderAlertSound: e.target.value ? 'custom' : prev.orderAlertSound,
                            orderAlertCustomSoundUrl: e.target.value,
                          }))
                        }
                        readOnly={Boolean(brandForm.orderAlertCustomSoundUrl?.startsWith('data:'))}
                        placeholder="Or paste custom audio URL (.mp3 / .wav)"
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Feature 5: Customer Order Decision Emails (Cloudflare Email Service + Optional Fallback) */}
              <div className="bg-emerald-50/60 p-6 rounded-3xl border border-emerald-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-950 uppercase tracking-wider flex items-center gap-2">
                      <Mail className="w-4 h-4 text-emerald-600" />
                      <span>Customer Confirmation &amp; Rejection Emails (Cloudflare Email Service)</span>
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Automatically sends email via <strong>Cloudflare Email Sending Service (<code>env.EMAIL</code>)</strong> to the customer&apos;s email ID whenever the Admin/Owner <strong>Accepts</strong> or <strong>Rejects</strong> a food order or party booking.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetEmail = (brandForm.email || user?.email || '').trim();
                      if (!targetEmail) {
                        await showAlert('Enter an Official Contact Email ID first.');
                        return;
                      }
                      try {
                        const token =
                          localStorage.getItem('mrbun_auth_token_v1') ||
                          localStorage.getItem('mrbun_token') ||
                          localStorage.getItem('mrbun_auth_token');
                        const res = await fetch(resolveApiUrl('/api/settings/test-email'), {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            ...(token ? { Authorization: `Bearer ${token}` } : {}),
                          },
                          body: JSON.stringify({
                            toEmail: targetEmail,
                            resendApiKey: brandForm.resendApiKey,
                            resendFromEmail: brandForm.resendFromEmail,
                          }),
                        });
                        const data = await res.json();
                        if (data?.success) {
                          const provider = data?.result?.provider === 'cloudflare-email' ? 'Cloudflare Email Service' : 'Resend Fallback';
                          showNotification(`✉️ Test email sent via ${provider} to ${targetEmail}!`);
                        } else {
                          await showAlert(data?.error || 'Could not send test email. Verify Cloudflare Email Sending setup & Sender Email.');
                        }
                      } catch (err: any) {
                        await showAlert(err?.message || 'Failed to send test email.');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Send Test Email</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Sender Email (Cloudflare Verified Domain)
                    </label>
                    <input
                      type="text"
                      value={brandForm.resendFromEmail || ''}
                      onChange={(e) => setBrandForm((prev) => ({ ...prev, resendFromEmail: e.target.value }))}
                      placeholder="welcome@ceansys.com or orders@mrbun.in"
                      className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-emerald-500"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Uses Cloudflare <code>[[send_email]] EMAIL</code> binding with an address on your Cloudflare Email Sending domain.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Optional Backup Resend Key (Fallback Only)
                    </label>
                    <input
                      type="password"
                      value={brandForm.resendApiKey || ''}
                      onChange={(e) => setBrandForm((prev) => ({ ...prev, resendApiKey: e.target.value }))}
                      placeholder="Optional fallback (Cloudflare EMAIL runs primary)"
                      className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-emerald-500"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Leave empty when Cloudflare Email Sending Service is enabled on your account.
                    </p>
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2 flex items-center justify-between">
                <button
                  type="submit"
                  disabled={isSavingBrand}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-extrabold px-7 py-3.5 rounded-2xl text-xs sm:text-sm transition shadow-lg flex items-center gap-2"
                >
                  <Save className={`w-4 h-4 ${isSavingBrand ? 'animate-spin' : ''}`} />
                  <span>{isSavingBrand ? 'Saving to Database...' : 'Save All Store & About Us Settings'}</span>
                </button>

                <p className="text-[11px] text-slate-400 hidden sm:block">
                  Updates sync instantly to Cloudflare D1 and across the website.
                </p>
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: 3. UPLOAD MENU DYNAMICALLY (CRUD) */}
        {activeTab === 'menu' && (
          <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display">
                  3. Dynamic Menu Management
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add &amp; manage menu categories, upload food items dynamically, update prices, veg/nonveg markings, and bestsellers.
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleSyncDefaultMenu}
                  disabled={isSyncingMenu}
                  className="bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-amber-300 font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                  title="Reload latest menu items and categories from Cloudflare D1"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingMenu ? 'animate-spin' : ''}`} />
                  <span>{isSyncingMenu ? 'Refreshing...' : 'Refresh from DB'}</span>
                </button>
                {false && (
                <>
                <button
                  type="button"
                  onClick={handleOpenPresetManager}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                  title="Create reusable sub-category customization options (sizes, buns, upgrades)"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Sub-Category Options</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddCategory}
                  className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Category</span>
                </button>
                </>
                )}
                <button
                  type="button"
                  onClick={handleOpenAddProduct}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Food Item</span>
                </button>
              </div>
            </div>

            {/* Dynamic Categories Manager Strip */}
            <div className="bg-amber-50/50 p-4 rounded-2xl border border-amber-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-amber-600" />
                  <span>Menu Categories ({sortedCategories.length}) — Use ◀ ▶ to reorder</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenPresetManager}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                    title="Create reusable sub-category customization options (sizes, buns, upgrades)"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sub-Category Options</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddCategory}
                    className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Category</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {sortedCategories.map((cat, catIdx) => {
                  const count = products.filter(p => p.category === cat.id).length;
                  const isSelected = productCategoryFilter === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={`inline-flex items-center gap-1 pl-2 pr-1.5 py-1.5 rounded-xl border text-xs transition ${
                        isSelected
                          ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-800 border-amber-200 hover:border-amber-400'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isSavingOrder || catIdx === 0}
                        onClick={() => handleMoveCategory(cat.id, -1)}
                        className={`p-0.5 rounded transition disabled:opacity-25 ${
                          isSelected ? 'hover:bg-white/20 text-white' : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                        }`}
                        title="Move category left"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductCategoryFilter(isSelected ? 'all' : cat.id)}
                        className="flex items-center gap-1.5 font-bold"
                        title={`Filter menu items by ${cat.name}`}
                      >
                        <span>{cat.icon}</span>
                        <span>{cat.name}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          isSelected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {count}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isSavingOrder || catIdx === sortedCategories.length - 1}
                        onClick={() => handleMoveCategory(cat.id, 1)}
                        className={`p-0.5 rounded transition disabled:opacity-25 ${
                          isSelected ? 'hover:bg-white/20 text-white' : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                        }`}
                        title="Move category right"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditCategory(cat)}
                        className={`p-1 rounded-lg transition ${
                          isSelected ? 'hover:bg-white/20 text-white' : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                        }`}
                        title={`Edit category ${cat.name}`}
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategoryItem(cat)}
                        className={`p-1 rounded-lg transition ${
                          isSelected ? 'hover:bg-white/20 text-white' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                        }`}
                        title={`Delete category ${cat.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Storefront Menu Display Order Controls */}
            <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <ListOrdered className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">
                    Customer Menu Display Order
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Choose Veg-first, Non-Veg-first, Category grouping, or click <strong>Swap / ↑ ↓</strong> on items below.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <select
                  value={settings.menuSortMode || 'custom'}
                  disabled={isSavingOrder}
                  onChange={(e) =>
                    handleChangeMenuSortRule(
                      e.target.value as MenuSortMode,
                      Boolean(settings.menuGroupByCategory)
                    )
                  }
                  className="text-xs px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                >
                  <option value="custom">Custom Order (Manual Swap)</option>
                  <option value="veg_first">Veg First (Pure Veg → Non-Veg)</option>
                  <option value="non_veg_first">Non-Veg First (Non-Veg → Pure Veg)</option>
                  <option value="popular_first">Bestsellers First</option>
                  <option value="price_low">Price: Low to High</option>
                  <option value="price_high">Price: High to Low</option>
                </select>

                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer hover:bg-amber-50/60 transition">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.menuGroupByCategory)}
                    disabled={isSavingOrder}
                    onChange={(e) =>
                      handleChangeMenuSortRule(
                        settings.menuSortMode || 'custom',
                        e.target.checked
                      )
                    }
                    className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Group by Category Order</span>
                </label>

                {swapSourceId && (
                  <button
                    type="button"
                    onClick={() => setSwapSourceId(null)}
                    className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl hover:bg-red-100 transition"
                  >
                    Cancel Swap
                  </button>
                )}
              </div>
            </div>

            {/* Menu Filters */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search menu items..."
                  className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 font-semibold shrink-0">Category:</span>
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold"
                >
                  <option value="all">All Categories ({products.length})</option>
                  {sortedCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Product Table / Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((prod, idx) => {
                const isSwapSelected = swapSourceId === prod.id;
                const isSwapTargetReady = Boolean(swapSourceId && swapSourceId !== prod.id);
                return (
                <div
                  key={prod.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col justify-between space-y-3 transition ${
                    isSwapSelected
                      ? 'border-indigo-500 ring-2 ring-indigo-300 bg-indigo-50/40'
                      : isSwapTargetReady
                      ? 'border-amber-400 hover:border-indigo-500'
                      : 'border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <div className="flex gap-3">
                    <div className="relative shrink-0">
                      <img 
                        src={prod.image} 
                        alt={prod.name}
                        className="w-20 h-20 rounded-xl object-cover bg-slate-100" 
                        onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80'; }}
                      />
                      <span className="absolute -top-1.5 -left-1.5 bg-slate-900 text-white text-[10px] font-black px-1.5 py-0.5 rounded-lg shadow">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`w-3 h-3 rounded-full flex items-center justify-center p-0.5 border ${
                          prod.isVeg ? 'border-emerald-600' : 'border-red-600'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prod.isVeg ? 'bg-emerald-600' : 'bg-red-600'}`} />
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">{prod.category}</span>
                        {prod.isPopular && (
                          <span className="text-[9px] bg-amber-100 text-amber-800 font-black px-1.5 py-0.2 rounded">BESTSELLER</span>
                        )}
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm truncate mt-0.5">{prod.name}</h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{prod.description}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-black text-amber-950 font-display text-sm">₹{prod.price}</span>
                        {prod.originalPrice && (
                          <span className="text-xs text-slate-400 line-through">₹{prod.originalPrice}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
                    {/* Display Order Swap Controls */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isSavingOrder || idx === 0}
                        onClick={() => handleMoveProductInView(prod.id, -1)}
                        className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 disabled:opacity-30 transition"
                        title="Move earlier in menu"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isSavingOrder || idx === filteredProducts.length - 1}
                        onClick={() => handleMoveProductInView(prod.id, 1)}
                        className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 disabled:opacity-30 transition"
                        title="Move later in menu"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isSavingOrder}
                        onClick={() => handleSwapClick(prod.id)}
                        className={`px-2 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 ${
                          isSwapSelected
                            ? 'bg-indigo-600 text-white'
                            : isSwapTargetReady
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-100 hover:bg-amber-100 text-slate-700'
                        }`}
                        title="Swap display position with another item"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>{isSwapSelected ? 'Selected' : isSwapTargetReady ? 'Swap Here' : 'Swap'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEditProduct(prod)}
                        className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProductItem(prod)}
                        className="px-2.5 py-1 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: 4. SET OFFERS DYNAMICALLY (PERCENTAGE & FLAT CASH BENEFIT) */}
        {activeTab === 'mart' && <Suspense fallback={<PageLoader message="Loading Mart..." />}><div className="p-5 sm:p-6"><AdminGroceryTab /></div></Suspense>}

        {activeTab === 'delivery' && <Suspense fallback={<PageLoader message="Loading Delivery Zones..." />}><div className="p-5 sm:p-6"><AdminDeliveryZonesTab /></div></Suspense>}

        {activeTab === 'partners' && (
          <Suspense fallback={<PageLoader message="Loading Delivery Partners..." />}>
            <AdminDeliveryPartnersTab orders={orders} onRefreshOrders={loadData} />
          </Suspense>
        )}

        {activeTab === 'customers' && <Suspense fallback={<PageLoader message="Loading Customers & Marketing..." />}><div className="p-5 sm:p-6"><AdminCustomersTab /></div></Suspense>}

        {activeTab === 'vendors' && <Suspense fallback={<PageLoader message="Loading Vendors & Stock..." />}><div className="p-5 sm:p-6"><AdminVendorsTab /></div></Suspense>}

        {activeTab === 'analytics' && <Suspense fallback={<PageLoader message="Loading Analytics..." />}><div className="p-5 sm:p-6"><AdminAnalyticsTab /></div></Suspense>}

        {activeTab === 'balance' && <Suspense fallback={<PageLoader message="Loading Balance Sheet..." />}><div className="p-5 sm:p-6"><AdminBalanceSheetTab /></div></Suspense>}

        {activeTab === 'offers' && (
          <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display">
                  4. Dynamic Offers &amp; Promo Coupons
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set up dynamic discounts: either <strong>Percentage OFF (% discount)</strong> or <strong>Direct Cash Benefit (Flat ₹ discount)</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <ViewToggle viewMode={offersViewMode} onChange={setOffersViewMode} />
                <button
                  onClick={handleOpenAddOffer}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create New Offer</span>
                </button>
              </div>
            </div>

            {offersViewMode === 'table' ? (
              <div className="bg-white rounded-3xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Promo Code</th>
                      <th className="py-3 px-4">Title &amp; Description</th>
                      <th className="py-3 px-4">Discount Benefit</th>
                      <th className="py-3 px-4">Min Order / Cap</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {offers.map((offer) => (
                      <tr key={offer.id} className={offer.isActive ? 'hover:bg-slate-50/70' : 'bg-slate-50 opacity-70'}>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-lg">
                            {offer.code}
                          </span>
                          <div className="mt-1 flex items-center gap-1 flex-wrap">
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {offer.offerScope === 'mart' ? '🛒 Mart' : '🍔 Café'}
                            </span>
                            {offer.applicableOrderType === 'takeaway' && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                🏪 Takeaway Only
                              </span>
                            )}
                            {offer.applicableOrderType === 'delivery' && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                                🛵 Delivery Only
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <p className="font-bold text-slate-900">{offer.title}</p>
                          <p className="text-[11px] text-slate-500 truncate">{offer.description}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-bold text-emerald-700">
                          {offer.discountType === 'percentage'
                            ? `${offer.discountValue}% OFF`
                            : `Flat ₹${offer.discountValue} OFF`}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                          Min ₹{offer.minOrderAmount}
                          {offer.maxDiscount ? ` • Cap ₹${offer.maxDiscount}` : ''}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleOfferActive(offer)}
                            className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full transition ${
                              offer.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {offer.isActive ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOffer(offer)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOfferItem(offer)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {offers.map((offer) => (
                <div
                  key={offer.id}
                  className={`p-5 rounded-3xl border transition shadow-xs flex flex-col justify-between space-y-4 ${
                    offer.isActive ? 'border-amber-300 bg-white' : 'border-slate-200 bg-slate-50 opacity-70'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-sm font-black bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 rounded-xl">
                        {offer.code}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {offer.offerScope === 'mart' ? '🛒 Mart' : '🍔 Café'}
                        </span>
                        {offer.applicableOrderType === 'takeaway' && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            🏪 Takeaway Only
                          </span>
                        )}
                        {offer.applicableOrderType === 'delivery' && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                            🛵 Delivery Only
                          </span>
                        )}
                        <button
                          onClick={() => handleToggleOfferActive(offer)}
                          className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full transition ${
                            offer.isActive 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {offer.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>

                    <h4 className="text-base font-bold text-slate-900">{offer.title}</h4>
                    <p className="text-xs text-slate-500 leading-relaxed">{offer.description}</p>

                    <div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-100 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-amber-950">
                        <span>Benefit Type:</span>
                        <span className="capitalize text-emerald-700">
                          {offer.discountType === 'percentage' 
                            ? `${offer.discountValue}% OFF` 
                            : `Flat ₹${offer.discountValue} Cash Discount`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Min Order:</span>
                        <span>₹{offer.minOrderAmount}</span>
                      </div>
                      {offer.maxDiscount && (
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Max Discount Cap:</span>
                          <span>₹{offer.maxDiscount}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleOpenEditOffer(offer)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleDeleteOfferItem(offer)}
                      className="px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        )}

        {/* TAB 6: 5. ADD MULTIPLE OUTLET */}
        {activeTab === 'outlets' && (
          <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display">
                  5. Multiple Outlets &amp; Kitchen Locations
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, edit, or configure your physical diners, express cloud kitchens, and takeaway outlets.
                </p>
              </div>

              <button
                onClick={handleOpenAddOutlet}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition shadow flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Outlet</span>
              </button>
            </div>

            {/* Outlets Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {outlets.map((outlet) => (
                <div
                  key={outlet.id}
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between hover:border-amber-300 transition"
                >
                  <div className="relative h-44 bg-slate-100">
                    <img 
                      src={outlet.image} 
                      alt={outlet.name}
                      className="w-full h-full object-cover" 
                    />
                    <div className="absolute top-3 left-3 flex gap-2">
                      {outlet.isFlagship && (
                        <span className="bg-red-600 text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow">
                          FLAGSHIP DINER
                        </span>
                      )}
                      <span className="bg-slate-900 text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                        {outlet.status}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-2">
                    <h4 className="text-base font-bold text-slate-900">{outlet.name}</h4>
                    <p className="text-xs font-semibold text-amber-700">{outlet.type}</p>
                    <p className="text-xs text-slate-600 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{outlet.address} (Landmark: {outlet.landmark})</span>
                    </p>
                    <p className="text-xs text-slate-600 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{outlet.timings}</span>
                    </p>
                    <p className="text-xs text-slate-600 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{outlet.phone}</span>
                    </p>
                    
                    <div className="flex flex-wrap gap-1 pt-1">
                      {outlet.features.map((feat, i) => (
                        <span key={i} className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-medium">
                          ✓ {feat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleOpenEditOutlet(outlet)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleDeleteOutletItem(outlet)}
                      className="px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: 6. PROVIDE CASH OPTIONS (CASH, UPI, CARD LIKE CASHFREE) */}
        {activeTab === 'payments' && (
          <div className="p-6 space-y-8 max-w-4xl">
            <div>
              <h2 className="text-xl font-black text-slate-900 font-display">
                6. Payment Gateways &amp; Cash Policy Configuration
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enable or disable Cash on Delivery, UPI Online QR, and Card payments powered by Cashfree Payments.
              </p>
            </div>

            <form onSubmit={handleSavePaymentSettings} className="space-y-6">
              
              {/* Option A: Cash on Delivery / Counter Cash */}
              <div className="p-5 rounded-3xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Banknote className="w-5 h-5 text-red-600" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Cash on Delivery / Counter Cash</h4>
                      <p className="text-[11px] text-slate-500">Subject to mandatory pre-preparation collection policy.</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={paymentForm.cashEnabled}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, cashEnabled: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {paymentForm.cashEnabled && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Mandatory Cash Acceptance Policy Notice:
                    </label>
                    <textarea
                      value={paymentForm.cashPolicyNotice}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, cashPolicyNotice: e.target.value }))}
                      rows={2}
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-amber-500 font-medium"
                      required
                    />
                    <p className="text-[10px] text-red-700 font-bold">
                      ⚠️ Note: This exact policy warning is displayed on checkout and customer receipts.
                    </p>
                  </div>
                )}
              </div>

              {/* Option B: Card & Online Gateway (Cashfree: Cards, UPI, NetBanking & Wallets) */}
              <div className="p-5 rounded-3xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-5 h-5 text-blue-600" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Cashfree Online Gateway (UPI, Cards &amp; NetBanking)</h4>
                      <p className="text-[11px] text-slate-500">Supports UPI, Visa, Mastercard, RuPay, NetBanking &amp; Wallets.</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={paymentForm.cardEnabled}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, cardEnabled: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {paymentForm.cardEnabled && (
                  <div className="pt-2 border-t border-slate-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Payment Gateway Provider
                        </label>
                        <select
                          value={paymentForm.cardGateway}
                          onChange={(e) => setPaymentForm(prev => ({ ...prev, cardGateway: e.target.value as 'cashfree' | 'razorpay' | 'direct' }))}
                          className="w-full text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-200 bg-white"
                        >
                          <option value="cashfree">Cashfree Payments (Recommended)</option>
                          <option value="razorpay">Razorpay</option>
                          <option value="direct">Direct Bank Payment</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Cashfree App ID / Client Key
                        </label>
                        <input 
                          type="text"
                          value={paymentForm.cashfreeAppId || ''}
                          onChange={(e) => setPaymentForm(prev => ({ ...prev, cashfreeAppId: e.target.value }))}
                          placeholder="Enter Cashfree App ID / Client Key"
                          className="w-full text-xs font-mono font-bold px-3.5 py-2 rounded-xl border border-slate-200 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Cashfree Secret Key
                        </label>
                        <input 
                          type="password"
                          value={paymentForm.cashfreeSecretKey || ''}
                          onChange={(e) => setPaymentForm(prev => ({ ...prev, cashfreeSecretKey: e.target.value }))}
                          placeholder="Enter Cashfree Secret Key"
                          className="w-full text-xs font-mono font-bold px-3.5 py-2 rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input 
                        type="checkbox"
                        id="testMode"
                        checked={paymentForm.isTestMode}
                        onChange={(e) => setPaymentForm(prev => ({ ...prev, isTestMode: e.target.checked }))}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <label htmlFor="testMode" className="text-xs text-slate-700 font-bold">
                        Enable Sandbox / Test Mode (No real charges will be deducted)
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Save Payment Settings Button */}
              <button
                type="submit"
                disabled={isSavingPayment}
                className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-extrabold px-6 py-3 rounded-2xl text-xs sm:text-sm transition shadow-lg flex items-center gap-2"
              >
                <Save className={`w-4 h-4 ${isSavingPayment ? 'animate-spin' : ''}`} />
                <span>{isSavingPayment ? 'Saving to Database...' : 'Save Payment & Gateway Settings'}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 7: TEAM & STAFF ROLE MANAGEMENT */}
        {activeTab === 'team' && (
          <div className="p-4 sm:p-6 space-y-6">
            
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
                  <Users className="w-6 h-6 text-amber-600" />
                  <span>Team &amp; Staff Role Management</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create accounts and assign operational roles: Owner, Manager, Waiter, Delivery Partner, Cleaner, or Admin.
                </p>
              </div>

              <button
                onClick={handleOpenAddStaff}
                className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs transition shadow-md flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Create Staff Member</span>
              </button>
            </div>

            {/* Quick Role Stats Counter */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { role: 'owner', label: 'Owners', count: usersList.filter(u => u.role === 'owner').length, color: 'bg-amber-50 text-amber-900 border-amber-200' },
                { role: 'manager', label: 'Managers', count: usersList.filter(u => u.role === 'manager').length, color: 'bg-purple-50 text-purple-900 border-purple-200' },
                { role: 'waiter', label: 'Waiters', count: usersList.filter(u => u.role === 'waiter').length, color: 'bg-blue-50 text-blue-900 border-blue-200' },
                { role: 'delivery_partner', label: 'Delivery', count: usersList.filter(u => u.role === 'delivery_partner').length, color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
                { role: 'cleaner', label: 'Cleaners', count: usersList.filter(u => u.role === 'cleaner').length, color: 'bg-teal-50 text-teal-900 border-teal-200' },
                { role: 'admin', label: 'Admins', count: usersList.filter(u => u.role === 'admin').length, color: 'bg-slate-900 text-amber-300 border-slate-700' }
              ].map(stat => (
                <div 
                  key={stat.role} 
                  onClick={() => setStaffRoleFilter(stat.role === staffRoleFilter ? 'all' : stat.role)}
                  className={`p-3 rounded-2xl border cursor-pointer transition transform hover:scale-102 ${stat.color} ${staffRoleFilter === stat.role ? 'ring-2 ring-amber-500' : ''}`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-75">{stat.label}</p>
                  <p className="text-xl font-black mt-0.5">{stat.count}</p>
                </div>
              ))}
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Search staff by name, email, phone..."
                  className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs text-slate-500 font-semibold shrink-0">Filter Role:</span>
                <select
                  value={staffRoleFilter}
                  onChange={(e) => setStaffRoleFilter(e.target.value)}
                  className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold"
                >
                  <option value="all">All Roles ({usersList.length})</option>
                  <option value="owner">👑 Owner ({usersList.filter(u => u.role === 'owner').length})</option>
                  <option value="manager">🎖️ Manager ({usersList.filter(u => u.role === 'manager').length})</option>
                  <option value="waiter">🍽️ Waiter ({usersList.filter(u => u.role === 'waiter').length})</option>
                  <option value="delivery_partner">🛵 Delivery Partner ({usersList.filter(u => u.role === 'delivery_partner').length})</option>
                  <option value="cleaner">🧹 Cleaner ({usersList.filter(u => u.role === 'cleaner').length})</option>
                  <option value="admin">🛡️ Master Admin ({usersList.filter(u => u.role === 'admin').length})</option>
                  <option value="customer">👤 Customer ({usersList.filter(u => u.role === 'customer').length})</option>
                </select>
              </div>
            </div>

            {/* Staff List Cards */}
            {usersList.filter(u => {
              if (staffRoleFilter !== 'all' && u.role !== staffRoleFilter) return false;
              if (staffSearch.trim()) {
                const q = staffSearch.toLowerCase();
                return (
                  u.name.toLowerCase().includes(q) ||
                  u.email.toLowerCase().includes(q) ||
                  (u.phone && u.phone.includes(q)) ||
                  (u.assignedOutlet && u.assignedOutlet.toLowerCase().includes(q))
                );
              }
              return true;
            }).length === 0 ? (
              <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-300 space-y-2">
                <Users className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">No staff members found.</p>
                <p className="text-xs text-slate-400">Click &quot;+ Create Staff Member&quot; to assign your first role.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {usersList.filter(u => {
                  if (staffRoleFilter !== 'all' && u.role !== staffRoleFilter) return false;
                  if (staffSearch.trim()) {
                    const q = staffSearch.toLowerCase();
                    return (
                      u.name.toLowerCase().includes(q) ||
                      u.email.toLowerCase().includes(q) ||
                      (u.phone && u.phone.includes(q)) ||
                      (u.assignedOutlet && u.assignedOutlet.toLowerCase().includes(q))
                    );
                  }
                  return true;
                }).map(st => {
                  const getBadge = (r: UserRole) => {
                    switch (r) {
                      case 'owner': return { label: '👑 Owner / Franchisee', color: 'bg-amber-100 text-amber-900 border-amber-300' };
                      case 'manager': return { label: '🎖️ Store Manager', color: 'bg-purple-100 text-purple-900 border-purple-300' };
                      case 'waiter': return { label: '🍽️ Dine-in Waiter', color: 'bg-blue-100 text-blue-900 border-blue-300' };
                      case 'delivery_partner': return { label: '🛵 Delivery Partner', color: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
                      case 'cleaner': return { label: '🧹 Kitchen Cleaner', color: 'bg-teal-100 text-teal-900 border-teal-300' };
                      case 'admin': return { label: '🛡️ Master Admin', color: 'bg-slate-900 text-amber-300 border-slate-700' };
                      default: return { label: '👤 Foodie Customer', color: 'bg-slate-100 text-slate-700 border-slate-200' };
                    }
                  };
                  const badge = getBadge(st.role);

                  const getStatusColor = (s?: string) => {
                    if (s === 'inactive') return 'bg-red-100 text-red-800 border-red-200';
                    if (s === 'on_leave') return 'bg-yellow-100 text-yellow-800 border-yellow-200';
                    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
                  };

                  return (
                    <div 
                      key={st.id}
                      className="bg-white rounded-3xl p-5 border border-slate-200 hover:border-amber-300 hover:shadow-md transition space-y-3.5 relative"
                    >
                      {/* Top Row: Avatar & Name */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl overflow-hidden bg-amber-500 text-white flex items-center justify-center font-black text-sm uppercase shrink-0 shadow-xs">
                            {st.avatarUrl ? (
                              <img src={st.avatarUrl} alt={st.name} className="w-full h-full object-cover" />
                            ) : (
                              st.name ? st.name[0] : 'U'
                            )}
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 leading-tight">{st.name}</h3>
                            <p className="text-[11px] text-slate-400 truncate max-w-[170px]">{st.email}</p>
                            <p className="text-[11px] font-mono text-slate-600 font-semibold">📞 +91 {st.phone || '9476088111'}</p>
                          </div>
                        </div>

                        {/* Status */}
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${getStatusColor(st.status)}`}>
                          {st.status || 'active'}
                        </span>
                      </div>

                      {/* Role & Outlet Tags */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.color}`}>
                          {badge.label}
                        </span>
                        <span className="text-[10px] bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md border border-slate-200">
                          📍 {st.assignedOutlet || 'All Outlets'}
                        </span>
                      </div>

                      {st.address && (
                        <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-xl line-clamp-2">
                          {st.address}
                        </p>
                      )}

                      {/* Actions */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] font-mono text-slate-400">
                          ID: {st.id.slice(0, 10)}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditStaff(st)}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 border border-amber-200"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {st.id !== 'usr-admin' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(st.id, st.name)}
                              className="bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 border border-red-200"
                              title="Delete staff member"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* TAB: CONTACT & INQUIRIES */}
        {activeTab === 'messages' && (
          <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-amber-500" />
                  <span>Customer Contact Inquiries</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Actionable messages submitted through the Contact Form that land at <strong className="font-mono text-slate-700">contact@mrbun.in</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Total: <strong className="text-slate-800">{contactMessages.length}</strong>
                </span>
                {newContactMessages.length > 0 && (
                  <span className="bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold px-2.5 py-1 rounded-full">
                    {newContactMessages.length} New Inquiries
                  </span>
                )}
              </div>
            </div>

            {contactMessages.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <Mail className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">No contact inquiries yet</p>
                <p className="text-xs text-slate-400 mt-1">Inquiries sent from the Contact Us page will land here and at contact@mrbun.in.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {contactMessages.map((msg) => {
                  const isNew = msg.status === 'new';
                  const isContacted = msg.status === 'contacted';
                  const cleanPhone = msg.phone.replace(/\D/g, '');

                  return (
                    <div 
                      key={msg.id}
                      className={`p-5 rounded-2xl border transition space-y-3.5 ${
                        isNew 
                          ? 'bg-amber-50/40 border-amber-300 shadow-xs' 
                          : 'bg-white border-slate-200 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold text-slate-900">{msg.name}</h3>
                            <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                              {msg.id}
                            </span>
                          </div>
                          <span className="inline-block mt-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-md">
                            {msg.subject}
                          </span>
                        </div>

                        {/* Status Toggle Badge */}
                        <button
                          type="button"
                          onClick={() => handleToggleMessageStatus(msg.id, msg.status)}
                          className={`text-[11px] font-black px-2.5 py-1 rounded-full border transition flex items-center gap-1 ${
                            isNew 
                              ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100' 
                              : isContacted
                              ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          }`}
                          title="Click to cycle status: New -> Contacted -> Resolved"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                          <span>{msg.status ? msg.status.toUpperCase() : 'NEW'}</span>
                        </button>
                      </div>

                      {/* Quoted Message */}
                      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs text-slate-700 leading-relaxed italic">
                        "{msg.message}"
                      </div>

                      {/* Metadata */}
                      <div className="text-[11px] text-slate-500 space-y-1 pt-1 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <span>Delivered To:</span>
                          <span className="font-mono font-bold text-slate-700">{msg.sentToEmail || 'contact@mrbun.in'}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Received At:</span>
                          <span>{new Date(msg.createdAt).toLocaleString()}</span>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        <a
                          href={`tel:${msg.phone}`}
                          className="flex-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5 border border-amber-200"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call {msg.phone}</span>
                        </a>

                        {cleanPhone && (
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=Hi%20${encodeURIComponent(msg.name)},%20thank%20you%20for%20contacting%20Mr%20Bun.%20Our%20team%20is%20reaching%20out%20regarding%20your%20inquiry.`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5 border border-emerald-200"
                            title="Chat on WhatsApp"
                          >
                            <span>WhatsApp</span>
                          </a>
                        )}

                        {msg.email && (
                          <a
                            href={`mailto:${msg.email}?subject=Re:%20${encodeURIComponent(msg.subject)}%20-%20Mr%20Bun&body=Dear%20${encodeURIComponent(msg.name)},%0A%0AThank%20you%20for%20contacting%20Mr%20Bun.`}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                            title="Send Email"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 8: FINANCE, BUDGET, EXPENSES & DEPARTMENTS */}
        {activeTab === 'finance' && (() => {
          const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
          const netProfit = totalRevenue - totalExpenses;
          const marginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
          const budgetRemaining = monthlyBudget - totalExpenses;

          const handleAddExpense = async (e: React.FormEvent) => {
            e.preventDefault();
            if (!expenseForm.title.trim() || !(Number(expenseForm.amount) > 0)) {
              await showAlert('Please enter an expense title and a valid amount.');
              return;
            }
            setIsSavingExpense(true);
            try {
              const saved = await dbService.saveExpense({
                id: `exp-${Date.now()}`,
                title: expenseForm.title.trim(),
                department: expenseForm.department,
                amount: Number(expenseForm.amount),
                expenseDate: expenseForm.expenseDate,
                notes: expenseForm.notes.trim() || undefined
              });
              setExpenses(prev => [saved, ...prev]);
              setExpenseForm({
                title: '',
                department: expenseForm.department,
                amount: '',
                expenseDate: new Date().toISOString().split('T')[0],
                notes: ''
              });
              showNotification(`💸 Expense "${saved.title}" (₹${saved.amount}) recorded in D1.`);
            } catch (err: any) {
              await showAlert(err?.message || 'Failed to save expense.');
            } finally {
              setIsSavingExpense(false);
            }
          };

          const handleDeleteExpenseItem = async (exp: ExpenseItem) => {
            if (!await showConfirm(`Delete expense "${exp.title}" (₹${exp.amount})?`)) return;
            try {
              await dbService.deleteExpense(exp.id);
              setExpenses(prev => prev.filter(x => x.id !== exp.id));
              showNotification(`🗑️ Expense "${exp.title}" deleted.`);
            } catch (err: any) {
              await showAlert(err?.message || 'Failed to delete expense.');
            }
          };

          return (
            <div className="p-5 sm:p-6 space-y-6 animate-in fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-black text-slate-900">8. Company Departments, Budget &amp; Profit Report</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Live P&amp;L summary from D1 orders &amp; expenses, plus quick access to every department.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('balance')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition"
                >
                  <TrendingUp className="w-4 h-4" />
                  <span>Open Full Balance Sheet &amp; Growth Graph</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                  <p className="text-[11px] font-bold text-emerald-700 uppercase">Gross Order Revenue</p>
                  <p className="text-2xl font-black text-emerald-950 mt-1">₹{totalRevenue.toLocaleString()}</p>
                  <p className="text-[11px] text-emerald-700 mt-1">{orders.length} orders tracked</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
                  <p className="text-[11px] font-bold text-red-700 uppercase">Total Expenses</p>
                  <p className="text-2xl font-black text-red-950 mt-1">₹{totalExpenses.toLocaleString()}</p>
                  <p className="text-[11px] text-red-700 mt-1">{expenses.length} recorded entries</p>
                </div>
                <div className={`${netProfit >= 0 ? 'bg-amber-50 border-amber-200' : 'bg-rose-50 border-rose-300'} border rounded-2xl p-4`}>
                  <p className="text-[11px] font-bold text-amber-800 uppercase">Net Profit / Margin</p>
                  <p className="text-2xl font-black text-slate-900 mt-1">₹{netProfit.toLocaleString()}</p>
                  <p className="text-[11px] font-bold text-amber-700 mt-1">{marginPct}% profit margin</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                  <p className="text-[11px] font-bold text-slate-600 uppercase">Monthly Budget</p>
                  <input
                    type="number"
                    value={monthlyBudget}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setMonthlyBudget(val);
                      localStorage.setItem('mrbun_monthly_budget', String(val));
                    }}
                    className="text-xl font-black text-slate-900 bg-white border border-slate-200 rounded-lg px-2 py-0.5 w-32 mt-1"
                  />
                  <p className={`text-[11px] font-bold mt-1 ${budgetRemaining >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {budgetRemaining >= 0 ? `₹${budgetRemaining.toLocaleString()} remaining` : `₹${Math.abs(budgetRemaining).toLocaleString()} over budget`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button type="button" onClick={() => setActiveTab('menu')} className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 text-left transition">
                  <p className="text-xs font-black text-slate-900">💻 Tech &amp; Menu Dev</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{products.length} items • Presets</p>
                </button>
                <button type="button" onClick={() => setActiveTab('offers')} className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 text-left transition">
                  <p className="text-xs font-black text-slate-900">📣 Marketing &amp; Promos</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{offers.length} active offers</p>
                </button>
                <button type="button" onClick={() => setActiveTab('team')} className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 text-left transition">
                  <p className="text-xs font-black text-slate-900">👥 HR &amp; Staff</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{usersList.length} team members</p>
                </button>
                <button type="button" onClick={() => setActiveTab('db')} className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 text-left transition">
                  <p className="text-xs font-black text-slate-900">🧪 QA &amp; D1 Health</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Live Edge SQLite</p>
                </button>
              </div>

              <form onSubmit={handleAddExpense} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Expense Title</label>
                  <input
                    type="text"
                    required
                    value={expenseForm.title}
                    onChange={e => setExpenseForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g. Brioche Buns & Cheese Stock"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Department</label>
                  <select
                    value={expenseForm.department}
                    onChange={e => setExpenseForm(prev => ({ ...prev, department: e.target.value as ExpenseItem['department'] }))}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                  >
                    <option value="Kitchen & Ingredients">Kitchen &amp; Ingredients</option>
                    <option value="Packaging">Packaging</option>
                    <option value="Marketing">Marketing</option>
                    <option value="HR & Salaries">HR &amp; Salaries</option>
                    <option value="Rent & Utilities">Rent &amp; Utilities</option>
                    <option value="Tech & QA">Tech &amp; QA</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={expenseForm.amount}
                    onChange={e => setExpenseForm(prev => ({ ...prev, amount: e.target.value }))}
                    placeholder="2500"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSavingExpense}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold px-4 py-2 rounded-xl text-xs shadow"
                >
                  {isSavingExpense ? 'Saving...' : '+ Add Expense'}
                </button>
              </form>

              <div className="space-y-2">
                {expenses.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No expenses recorded yet. Add your first expense above.</p>
                ) : (
                  expenses.map(exp => (
                    <div key={exp.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 bg-white">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{exp.title}</p>
                        <p className="text-[11px] text-slate-500">{exp.department} • {exp.expenseDate}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-black text-red-700">-₹{exp.amount.toLocaleString()}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpenseItem(exp)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Delete expense"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB: OWNER/ADMIN APPROVALS QUEUE */}
        {activeTab === 'approvals' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">Employee Change Approvals</h3>
                <p className="text-xs text-slate-500">Menu &amp; outlet changes submitted by staff wait here until Owner/Admin approves them to go live.</p>
              </div>
              <button
                type="button"
                onClick={() => dbService.getPendingApprovals().then(setPendingApprovals)}
                className="text-xs font-bold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Refresh Queue
              </button>
            </div>

            {pendingApprovals.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400">No pending employee menu or outlet changes.</div>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map(apr => (
                  <div key={apr.id} className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          apr.status === 'pending' ? 'bg-amber-100 text-amber-800' : apr.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {apr.status}
                        </span>
                        <span className="text-[11px] font-bold uppercase text-indigo-700">{apr.entityType} • {apr.action}</span>
                      </div>
                      <p className="text-sm font-black text-slate-900">{apr.title}</p>
                      <p className="text-[11px] text-slate-500">Submitted by {apr.submittedByName} ({apr.submittedByRole})</p>
                    </div>
                    {apr.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await dbService.approvePendingChange(apr.id);
                              setPendingApprovals(prev => prev.map(x => x.id === apr.id ? { ...x, status: 'approved' } : x));
                              loadData();
                              showNotification(`✅ "${apr.title}" approved and published live!`);
                            } catch (err: any) {
                              await showAlert(err?.message || 'Failed to approve change.');
                            }
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2 rounded-xl"
                        >
                          Approve &amp; Go Live
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!await showConfirm(`Reject "${apr.title}"?`)) return;
                            try {
                              await dbService.rejectPendingChange(apr.id);
                              setPendingApprovals(prev => prev.map(x => x.id === apr.id ? { ...x, status: 'rejected' } : x));
                              showNotification(`✕ "${apr.title}" rejected.`);
                            } catch (err: any) {
                              await showAlert(err?.message || 'Failed to reject change.');
                            }
                          }}
                          className="bg-red-50 hover:bg-red-100 text-red-600 text-xs font-extrabold px-4 py-2 rounded-xl"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 8: CLOUDFLARE D1 ARCHITECTURE */}
        {activeTab === 'db' && (
          <div className="p-6 space-y-4 font-mono text-xs">
            <div className="bg-slate-900 text-amber-300 p-4 rounded-2xl border border-slate-800 space-y-2">
              <p className="font-bold text-white text-sm">Edge D1 SQLite &amp; Worker Connection</p>
              <p>Database: <strong>mrbun</strong> (ID: 0b367436-034c-462f-8811-c1ac76ea2023)</p>
              <p>Binding: <strong>DB</strong> (env.DB.prepare)</p>
              <p>Subdomain: <strong>mrbun.ceansystech.workers.dev</strong></p>
              <p>Owner Contact: <strong>{settings.phone}</strong> • Email: <strong>{settings.email}</strong></p>
              <p>FSSAI License: <strong>{settings.fssaiLicense}</strong></p>
            </div>
          </div>
        )}

      </div>

      {/* --- ADD / EDIT PRODUCT MODAL --- */}
      <RightSideDrawer
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        title={editingProduct ? 'Edit Food Item' : 'Add New Food Item to Menu'}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">

            <form onSubmit={handleSaveProductForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Item Name</label>
                  <input 
                    type="text"
                    value={productForm.name || ''}
                    onChange={(e) => setProductForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Truffle Mushroom Smash Burger"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">Category</label>
                    <button
                      type="button"
                      onClick={handleOpenAddCategory}
                      className="text-[10px] font-bold text-amber-700 hover:text-amber-900 underline"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    value={productForm.category || categories[0]?.id || 'burgers'}
                    onChange={(e) => setProductForm(prev => ({ ...prev, category: e.target.value as Product['category'] }))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.icon} {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Dietary Type</label>
                  <div className="flex items-center gap-2 pt-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 cursor-pointer">
                      <input 
                        type="radio"
                        name="dietary"
                        checked={productForm.isVeg === true}
                        onChange={() => setProductForm(prev => ({ ...prev, isVeg: true }))}
                      />
                      <span>🟢 Veg</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-red-700 cursor-pointer ml-3">
                      <input 
                        type="radio"
                        name="dietary"
                        checked={productForm.isVeg === false}
                        onChange={() => setProductForm(prev => ({ ...prev, isVeg: false }))}
                      />
                      <span>🔴 Non-Veg</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Selling Price (₹)</label>
                  <input 
                    type="number"
                    value={productForm.price || ''}
                    onChange={(e) => setProductForm(prev => ({ ...prev, price: Number(e.target.value) }))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Original Price (₹ - Optional strike)</label>
                  <input 
                    type="number"
                    value={productForm.originalPrice || ''}
                    onChange={(e) => setProductForm(prev => ({ ...prev, originalPrice: e.target.value ? Number(e.target.value) : undefined }))}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Image URL or File</label>
                  <div className="flex items-center gap-2">
                    {productForm.image && (
                      <img
                        src={productForm.image}
                        alt="Preview"
                        className="w-10 h-10 rounded-xl object-cover border border-amber-200 shrink-0 bg-amber-50"
                      />
                    )}
                    <input 
                      type="text"
                      value={productForm.image || ''}
                      onChange={(e) => setProductForm(prev => ({ ...prev, image: e.target.value }))}
                      placeholder="https://... or upload photo"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                    />
                    <label className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-2.5 rounded-xl cursor-pointer shrink-0 flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                      <input type="file" accept="image/*" onChange={handleProductImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                  <textarea 
                    value={productForm.description || ''}
                    onChange={(e) => setProductForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={2}
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2 bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-extrabold text-amber-950">
                      Customization Sub-Category (Popup Options)
                    </label>
                    <button
                      type="button"
                      onClick={handleOpenPresetManager}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 underline"
                    >
                      + Manage Presets
                    </button>
                  </div>
                  <select
                    value={selectedPresetId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedPresetId(val);
                      if (!val) {
                        setProductForm(prev => ({ ...prev, options: undefined }));
                      } else if (val !== 'custom') {
                        const found = customizationPresets.find(p => p.id === val);
                        if (found) {
                          setProductForm(prev => ({ ...prev, options: JSON.parse(JSON.stringify(found.options)) }));
                        }
                      }
                    }}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-amber-300 bg-white"
                  >
                    <option value="">None (Direct Add to Cart)</option>
                    {customizationPresets.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                    {selectedPresetId === 'custom' && (
                      <option value="custom">Custom Item Options (Existing)</option>
                    )}
                  </select>
                  {productForm.options && (
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      ✓ "Add / Customize" popup enabled: {productForm.options.size?.length || 0} Sizes • {productForm.options.crustOrBun?.length || 0} Buns/Crusts
                      {productForm.options.addCheeseBurst ? ` • Cheese Burst (+₹${productForm.options.addCheeseBurst})` : ''}
                      {productForm.options.extraPattyOrTopping ? ` • Extra Topping (+₹${productForm.options.extraPattyOrTopping})` : ''}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tags (Comma-separated)</label>
                  <input 
                    type="text"
                    value={productTagInput}
                    onChange={(e) => setProductTagInput(e.target.value)}
                    placeholder="Brioche, Melted Cheese, Spicy"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="flex items-center gap-4 pt-4">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={!!productForm.isPopular}
                      onChange={(e) => setProductForm(prev => ({ ...prev, isPopular: e.target.checked }))}
                    />
                    <span>Bestseller / Hot</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={!!productForm.isNew}
                      onChange={(e) => setProductForm(prev => ({ ...prev, isNew: e.target.checked }))}
                    />
                    <span>New Arrival</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow"
                >
                  Save Food Item
                </button>
              </div>
            </form>
        </div>
      </RightSideDrawer>

      {/* --- CUSTOMIZATION PRESETS (SUB-CATEGORY OPTIONS) MODAL --- */}
      {isPresetModalOpen && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in">
          <div className="relative bg-white max-w-2xl w-full rounded-3xl p-6 shadow-2xl border border-indigo-200 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Sub-Category Customization Presets</h3>
                <p className="text-[11px] text-slate-500">Create reusable Portion/Size, Bun/Crust, and Upgrade lists to attach to menu items.</p>
              </div>
              <button type="button" onClick={() => setIsPresetModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Existing Presets List */}
            {customizationPresets.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Saved Presets ({customizationPresets.length})</p>
                <div className="grid grid-cols-1 gap-2 max-h-44 overflow-y-auto pr-1">
                  {customizationPresets.map(p => (
                    <div key={p.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {p.options.size?.length || 0} Sizes • {p.options.crustOrBun?.length || 0} Buns/Crusts
                          {p.options.addCheeseBurst ? ` • Cheese Burst (+₹${p.options.addCheeseBurst})` : ''}
                          {p.options.extraPattyOrTopping ? ` • Extra Topping (+₹${p.options.extraPattyOrTopping})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => handleEditPreset(p)} className="p-1.5 text-amber-700 hover:bg-amber-100 rounded-lg" title="Edit">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDeletePreset(p)} className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add / Edit Preset Form */}
            <form onSubmit={handleSavePresetForm} className="space-y-4 pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-indigo-900 uppercase tracking-wider">
                  {editingPreset ? `Editing: ${editingPreset.name}` : 'Create New Sub-Category Preset'}
                </h4>
                {editingPreset && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPreset(null);
                      setPresetForm({ name: '', size: [{ name: 'Regular', extraPrice: 0 }], crustOrBun: [], addCheeseBurst: '40', extraPattyOrTopping: '50' });
                    }}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline"
                  >
                    + New Instead
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Preset Name</label>
                <input
                  type="text"
                  required
                  value={presetForm.name}
                  onChange={e => setPresetForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Classic Burger Options"
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              {/* Sizes / Portions */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Portion / Size Options (Required group)</label>
                  <button
                    type="button"
                    onClick={() => setPresetForm(prev => ({ ...prev, size: [...prev.size, { name: '', extraPrice: 0 }] }))}
                    className="text-[11px] font-bold text-indigo-700 hover:underline"
                  >
                    + Add Size
                  </button>
                </div>
                {presetForm.size.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={s.name}
                      onChange={e => {
                        const next = [...presetForm.size];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setPresetForm(prev => ({ ...prev, size: next }));
                      }}
                      placeholder="e.g. Double Patty Deluxe"
                      className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      type="number"
                      value={s.extraPrice}
                      onChange={e => {
                        const next = [...presetForm.size];
                        next[idx] = { ...next[idx], extraPrice: Number(e.target.value) };
                        setPresetForm(prev => ({ ...prev, size: next }));
                      }}
                      placeholder="+₹"
                      className="w-24 text-xs px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setPresetForm(prev => ({ ...prev, size: prev.size.filter((_, i) => i !== idx) }))}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Bun / Crust Options */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Bun / Crust / Base Options</label>
                  <button
                    type="button"
                    onClick={() => setPresetForm(prev => ({ ...prev, crustOrBun: [...prev.crustOrBun, { name: '', extraPrice: 0 }] }))}
                    className="text-[11px] font-bold text-indigo-700 hover:underline"
                  >
                    + Add Bun / Crust
                  </button>
                </div>
                {presetForm.crustOrBun.map((b, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={b.name}
                      onChange={e => {
                        const next = [...presetForm.crustOrBun];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setPresetForm(prev => ({ ...prev, crustOrBun: next }));
                      }}
                      placeholder="e.g. Classic Brioche Bun"
                      className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      type="number"
                      value={b.extraPrice}
                      onChange={e => {
                        const next = [...presetForm.crustOrBun];
                        next[idx] = { ...next[idx], extraPrice: Number(e.target.value) };
                        setPresetForm(prev => ({ ...prev, crustOrBun: next }));
                      }}
                      placeholder="+₹"
                      className="w-24 text-xs px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setPresetForm(prev => ({ ...prev, crustOrBun: prev.crustOrBun.filter((_, i) => i !== idx) }))}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Chef Upgrades */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Molten Cheese Burst Price (₹, 0 = hide)</label>
                  <input
                    type="number"
                    value={presetForm.addCheeseBurst}
                    onChange={e => setPresetForm(prev => ({ ...prev, addCheeseBurst: e.target.value }))}
                    placeholder="40"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Extra Patty / Topping Price (₹, 0 = hide)</label>
                  <input
                    type="number"
                    value={presetForm.extraPattyOrTopping}
                    onChange={e => setPresetForm(prev => ({ ...prev, extraPattyOrTopping: e.target.value }))}
                    placeholder="50"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPresetModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSavingPreset}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold px-5 py-2 rounded-xl text-xs shadow"
                >
                  {isSavingPreset ? 'Saving...' : (editingPreset ? 'Update Preset' : 'Save Preset')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- ADD / EDIT CATEGORY MODAL --- */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in">
          <div className="bg-white max-w-md w-full rounded-3xl p-6 shadow-2xl border border-amber-200 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900 font-display flex items-center gap-2">
                <Tag className="w-5 h-5 text-amber-600" />
                <span>{editingCategory ? 'Edit Menu Category' : 'Add New Menu Category'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryForm} className="space-y-4">
              {categoryError && (
                <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl px-3.5 py-2.5 text-xs font-bold">
                  ⚠️ {categoryError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={categoryForm.name || ''}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Cold Brews, Desserts, Momos"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Icon / Emoji</label>
                  <input
                    type="text"
                    value={categoryForm.icon || ''}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, icon: e.target.value }))}
                    placeholder="☕"
                    className="w-full text-center text-base px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Quick Emoji Picker */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Quick Icons:</span>
                {['🍔', '🍕', '🥪', '🍹', '☕', '🍟', '🎉', '🧁', '🌮', '🥗', '🍗', '🥤', '🍝', '🍰'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setCategoryForm(prev => ({ ...prev, icon: em }))}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm border transition ${
                      categoryForm.icon === em
                        ? 'bg-amber-100 border-amber-500 scale-105'
                        : 'bg-slate-50 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Badge Tag (Optional)</label>
                  <input
                    type="text"
                    value={categoryForm.tag || ''}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, tag: e.target.value }))}
                    placeholder="e.g. Iced Specials"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min="1"
                    value={categoryForm.orderIndex ?? 1}
                    onChange={(e) => setCategoryForm(prev => ({ ...prev, orderIndex: Number(e.target.value) }))}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Short Description (Optional)</label>
                <textarea
                  value={categoryForm.description || ''}
                  onChange={(e) => setCategoryForm(prev => ({ ...prev, description: e.target.value }))}
                  rows={2}
                  placeholder="Displayed on Home page category card..."
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  disabled={isSavingCategory}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCategory}
                  className="bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow flex items-center gap-1.5"
                >
                  <Save className={`w-4 h-4 ${isSavingCategory ? 'animate-spin' : ''}`} />
                  <span>{isSavingCategory ? 'Saving...' : 'Save Category'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- ADD / EDIT OFFER MODAL --- */}
      <RightSideDrawer
        isOpen={isOfferModalOpen}
        onClose={() => setIsOfferModalOpen(false)}
        title={editingOffer ? 'Edit Offer Coupon' : 'Create New Offer Coupon'}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">

            <form onSubmit={handleSaveOfferForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Offer Section (Café vs Mart)</label>
                  <select
                    value={(offerForm as any).offerScope || 'cafe'}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, offerScope: e.target.value, targetCategory: 'all' } as any))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="cafe">🍔 Café (Food Menu)</option>
                    <option value="mart">🛒 Mart (Grocery / Bakery / Frozen / Drinks)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Target Category</label>
                  <select
                    value={(offerForm as any).targetCategory || 'all'}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, targetCategory: e.target.value } as any))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="all">All Categories in {((offerForm as any).offerScope || 'cafe') === 'mart' ? 'Mart' : 'Café'}</option>
                    {((offerForm as any).offerScope || 'cafe') === 'mart' ? (
                      <>
                        <option value="bakery-buns">🥐 Bakery &amp; Buns</option>
                        <option value="cool-drinks">🥤 Cool Drinks</option>
                        <option value="frozen">🧊 Frozen Items</option>
                        <option value="grocery">🛒 Other Grocery</option>
                      </>
                    ) : (
                      categories.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                      ))
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Order Type Applicability (Attract Store Takeaway Walk-Ins)
                  </label>
                  <select
                    value={(offerForm as any).applicableOrderType || 'all'}
                    onChange={(e) =>
                      setOfferForm((prev) => ({
                        ...prev,
                        applicableOrderType: e.target.value as 'all' | 'takeaway' | 'delivery',
                      }))
                    }
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="all">🌐 All Order Types (Delivery &amp; Store Takeaway)</option>
                    <option value="takeaway">🏪 Takeaway / Store Pickup Only (Walk-in Discount)</option>
                    <option value="delivery">🛵 Express Delivery Only</option>
                  </select>
                  {(offerForm as any).applicableOrderType === 'takeaway' && (
                    <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                      ✓ Valid strictly when customer chooses <strong>Store Takeaway</strong> in {((offerForm as any).offerScope || 'cafe') === 'mart' ? 'Mart' : 'Café'}. Encourages walk-in pickup!
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Coupon Promo Code</label>
                  <input 
                    type="text"
                    value={offerForm.code || ''}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. MRBUN50"
                    className="w-full text-xs font-mono font-black uppercase px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Discount Type</label>
                  <select
                    value={offerForm.discountType || 'percentage'}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, discountType: e.target.value as 'percentage' | 'flat' }))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                  >
                    <option value="percentage">Percentage OFF (%)</option>
                    <option value="flat">Direct Cash Benefit (Flat ₹)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Offer Title</label>
                  <input 
                    type="text"
                    value={offerForm.title || ''}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g. Flat ₹50 Instant Cash Discount"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {offerForm.discountType === 'percentage' ? 'Discount Percentage (%)' : 'Flat Cash Benefit (₹)'}
                  </label>
                  <input 
                    type="number"
                    value={offerForm.discountValue || ''}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, discountValue: Number(e.target.value) }))}
                    placeholder={offerForm.discountType === 'percentage' ? '20' : '50'}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Minimum Order Amount (₹)</label>
                  <input 
                    type="number"
                    value={offerForm.minOrderAmount || ''}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, minOrderAmount: Number(e.target.value) }))}
                    placeholder="299"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                {offerForm.discountType === 'percentage' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Max Discount Cap (₹ - Optional)</label>
                    <input 
                      type="number"
                      value={offerForm.maxDiscount || ''}
                      onChange={(e) => setOfferForm(prev => ({ ...prev, maxDiscount: e.target.value ? Number(e.target.value) : undefined }))}
                      placeholder="e.g. 200"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                  <textarea 
                    value={offerForm.description || ''}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={2}
                    placeholder="e.g. Save ₹50 direct cash on orders above ₹299"
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input 
                    type="checkbox"
                    id="offerActiveCheck"
                    checked={offerForm.isActive ?? true}
                    onChange={(e) => setOfferForm(prev => ({ ...prev, isActive: e.target.checked }))}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="offerActiveCheck" className="text-xs font-bold text-slate-800">
                    Active immediately for customers
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsOfferModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow"
                >
                  Save Coupon
                </button>
              </div>
            </form>
        </div>
      </RightSideDrawer>

      {/* --- ADD / EDIT OUTLET DRAWER --- */}
      <RightSideDrawer
        isOpen={isOutletModalOpen}
        onClose={() => setIsOutletModalOpen(false)}
        title={editingOutlet ? 'Edit Outlet' : 'Add New Outlet Location'}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">

            <form onSubmit={handleSaveOutletForm} className="space-y-4">
              {outletError && (
                <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
                  <span>⚠️ {outletError}</span>
                  <button
                    type="button"
                    onClick={() => setOutletError(null)}
                    className="text-red-500 hover:text-red-800 p-0.5"
                    aria-label="Dismiss error"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Outlet Name</label>
                  <input 
                    type="text"
                    value={outletForm.name || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Mr Bun Express - Cyber Tech Hub"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Format / Service Type</label>
                  <input 
                    type="text"
                    value={outletForm.type || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, type: e.target.value }))}
                    placeholder="e.g. Dine-In • Takeaway • Live Counter"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={outletForm.status || 'Open Now'}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, status: e.target.value as Outlet['status'] }))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200"
                  >
                    <option value="Open Now">Open Now</option>
                    <option value="Late Night Available">Late Night Available</option>
                    <option value="Coming Soon">Coming Soon</option>
                    <option value="Renovating">Renovating</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
                  <input 
                    type="text"
                    value={outletForm.address || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, address: e.target.value }))}
                    placeholder="e.g. Plot 42, Food Court Boulevard, Sector 4"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Landmark</label>
                  <input 
                    type="text"
                    value={outletForm.landmark || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, landmark: e.target.value }))}
                    placeholder="e.g. Opposite City Center Mall"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact Phone</label>
                  <input 
                    type="tel"
                    value={outletForm.phone || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="e.g. 9476088111"
                    className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Operating Timings</label>
                  <input 
                    type="text"
                    value={outletForm.timings || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, timings: e.target.value }))}
                    placeholder="e.g. 11:00 AM – 01:00 AM"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Seating Capacity</label>
                  <input 
                    type="text"
                    value={outletForm.seatingCapacity || ''}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, seatingCapacity: e.target.value }))}
                    placeholder="e.g. 65 Guests"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Amenities / Features (Comma-separated)</label>
                  <input 
                    type="text"
                    value={outletFeaturesInput}
                    onChange={(e) => setOutletFeaturesInput(e.target.value)}
                    placeholder="Free Wi-Fi, Valet Parking, Private Party Hall, Live Grill"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Outlet Photo URL or File</label>
                  <div className="flex gap-2">
                    <input 
                      type="text"
                      value={outletForm.image || ''}
                      onChange={(e) => setOutletForm(prev => ({ ...prev, image: e.target.value }))}
                      placeholder="https://images.unsplash.com/photo-... or upload"
                      className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                    />
                    <label className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                      <input type="file" accept="image/*" onChange={handleOutletImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input 
                    type="checkbox"
                    id="flagshipOutletCheck"
                    checked={!!outletForm.isFlagship}
                    onChange={(e) => setOutletForm(prev => ({ ...prev, isFlagship: e.target.checked }))}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="flagshipOutletCheck" className="text-xs font-bold text-slate-800">
                    Mark as Flagship Diner (Featured on Outlets Page)
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsOutletModalOpen(false)}
                  disabled={isSavingOutlet}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingOutlet}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow flex items-center gap-1.5"
                >
                  <Save className={`w-4 h-4 ${isSavingOutlet ? 'animate-spin' : ''}`} />
                  <span>{isSavingOutlet ? 'Saving...' : 'Save Outlet'}</span>
                </button>
              </div>
            </form>
        </div>
      </RightSideDrawer>

      {/* --- ADD / EDIT CELEBRATION PACKAGE DRAWER --- */}
      <RightSideDrawer
        isOpen={isPackageModalOpen}
        onClose={() => setIsPackageModalOpen(false)}
        title={editingPackage ? 'Edit Celebration Package' : 'Create New Celebration Package'}
        subtitle="Set package title, image, price, pricing mode, and dynamic description list."
        icon={
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
        }
        maxWidthClass="max-w-2xl"
      >
        {/* Drawer Body */}
        <form onSubmit={handleSavePackageForm} className="space-y-5">

              {packageError && (
                <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-2">
                  <span>⚠️ {packageError}</span>
                  <button
                    type="button"
                    onClick={() => setPackageError(null)}
                    className="text-red-500 hover:text-red-800 p-0.5"
                    aria-label="Dismiss error"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              
              {/* Package Title & Ribbon Badge */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Package Name / Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={packageForm.title || ''}
                    onChange={(e) => setPackageForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g. Birthday Bash Mega Feast"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Badge / Tagline Ribbon (Optional)
                  </label>
                  <input
                    type="text"
                    value={packageForm.badge || ''}
                    onChange={(e) => setPackageForm(prev => ({ ...prev, badge: e.target.value }))}
                    placeholder="e.g. MOST POPULAR FOR BIRTHDAYS, GST INCLUDED"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Tagline / Subtitle */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tagline / Short Summary
                </label>
                <input
                  type="text"
                  value={packageForm.tagline || ''}
                  onChange={(e) => setPackageForm(prev => ({ ...prev, tagline: e.target.value }))}
                  placeholder="e.g. Ideal for 15 to 60+ guests! Bursting with burgers, pizzas, fries, mocktails & cake."
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Price Type & Price & Min Guests */}
              <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200 space-y-3">
                <label className="block text-xs font-extrabold text-amber-950 uppercase tracking-wider">
                  Pricing Mode &amp; Amount
                </label>
                
                {/* Radio buttons for per plate vs fixed */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                    packageForm.priceType === 'per_plate' 
                      ? 'border-amber-500 bg-white ring-2 ring-amber-500/20 shadow-xs' 
                      : 'border-slate-200 bg-white/70 hover:bg-white'
                  }`}>
                    <input
                      type="radio"
                      name="packagePriceType"
                      value="per_plate"
                      checked={packageForm.priceType === 'per_plate'}
                      onChange={() => setPackageForm(prev => ({ ...prev, priceType: 'per_plate' }))}
                      className="mt-0.5 text-amber-600 focus:ring-amber-500"
                    />
                    <div>
                      <span className="block text-xs font-black text-slate-900">Per Plate / Per Person</span>
                      <span className="block text-[11px] text-slate-500">
                        Total = Guest Count × Price (e.g. ₹299 / guest)
                      </span>
                    </div>
                  </label>

                  <label className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                    packageForm.priceType === 'fixed' 
                      ? 'border-amber-500 bg-white ring-2 ring-amber-500/20 shadow-xs' 
                      : 'border-slate-200 bg-white/70 hover:bg-white'
                  }`}>
                    <input
                      type="radio"
                      name="packagePriceType"
                      value="fixed"
                      checked={packageForm.priceType === 'fixed'}
                      onChange={() => setPackageForm(prev => ({ ...prev, priceType: 'fixed' }))}
                      className="mt-0.5 text-amber-600 focus:ring-amber-500"
                    />
                    <div>
                      <span className="block text-xs font-black text-slate-900">Fixed Package Lump Sum</span>
                      <span className="block text-[11px] text-slate-500">
                        Flat total package fee regardless of guests (e.g. ₹4,999)
                      </span>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {packageForm.priceType === 'fixed' ? 'Fixed Lump Sum Price (₹)' : 'Price Per Person / Plate (₹)'} <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={packageForm.price === undefined || packageForm.price === null || packageForm.price === 0 ? '' : packageForm.price}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : Number(e.target.value);
                          setPackageForm(prev => ({ ...prev, price: val, pricePerGuest: val }));
                        }}
                        placeholder={packageForm.priceType === 'fixed' ? '4999' : '299'}
                        className="w-full text-xs pl-7 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white font-bold"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Minimum Guests Requirement
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={packageForm.minGuests === undefined || packageForm.minGuests === null || packageForm.minGuests === 0 ? '' : packageForm.minGuests}
                      onChange={(e) => setPackageForm(prev => ({ ...prev, minGuests: e.target.value === '' ? 0 : Number(e.target.value) }))}
                      placeholder="15"
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Package Image & Upload */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">
                  Package Image (Upload or Image URL)
                </label>
                
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Thumbnail Preview */}
                  <div className="w-28 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                    <img
                      src={packageForm.image || 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80'}
                      alt="Preview"
                      className="w-full h-full object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80'; }}
                    />
                  </div>

                  <div className="flex-1 w-full space-y-2">
                    <input
                      type="text"
                      value={packageForm.image || ''}
                      onChange={(e) => setPackageForm(prev => ({ ...prev, image: e.target.value }))}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    />
                    
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePackageImageUpload}
                        className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-amber-100 file:text-amber-800 hover:file:bg-amber-200 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* Preset image suggestions */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Presets:</span>
                  <button
                    type="button"
                    onClick={() => setPackageForm(prev => ({ ...prev, image: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=800&q=80' }))}
                    className="text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    🎈 Birthday Feast
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackageForm(prev => ({ ...prev, image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=800&q=80' }))}
                    className="text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    💼 Corporate Bento
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackageForm(prev => ({ ...prev, image: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=800&q=80' }))}
                    className="text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    🎉 Grand Buffet
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackageForm(prev => ({ ...prev, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80' }))}
                    className="text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-600 px-2 py-0.5 rounded-md"
                  >
                    🍔 House Party
                  </button>
                </div>
              </div>

              {/* DYNAMIC LIST OF INCLUSIONS / DESCRIPTIONS */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-black text-slate-900">
                      Descriptions in List Format (&quot;Package Includes&quot;)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Add multiple list items, edit them in place, or delete them anytime.
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    {packageForm.includes?.length || 0} items
                  </span>
                </div>

                {/* Add new item to list input bar */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newIncludeItem}
                    onChange={(e) => setNewIncludeItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddIncludeItem();
                      }
                    }}
                    placeholder="Type item description (e.g. Choice of 2 Gourmet Burgers)..."
                    className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddIncludeItem}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1 shrink-0 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add to List</span>
                  </button>
                </div>

                {/* Render List Items with Direct Inline Editing & Delete */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {(packageForm.includes && packageForm.includes.length > 0) ? (
                    packageForm.includes.map((item, index) => (
                      <div
                        key={index}
                        className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-2 text-xs"
                      >
                        <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <input
                          type="text"
                          value={item}
                          onChange={(e) => handleUpdateIncludeItem(index, e.target.value)}
                          placeholder="Enter item description..."
                          className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-transparent hover:border-slate-200 focus:border-amber-400 focus:bg-amber-50/30 focus:outline-none text-slate-800 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteIncludeItem(index)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition shrink-0"
                          title="Delete this item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-4 bg-white/60 rounded-xl border border-dashed border-slate-300">
                      <p className="text-xs text-slate-400">No inclusion items in the list. Use the field above to add bullets.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Recommended For */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Recommended For (Optional)
                </label>
                <input
                  type="text"
                  value={packageForm.recommendedFor || ''}
                  onChange={(e) => setPackageForm(prev => ({ ...prev, recommendedFor: e.target.value }))}
                  placeholder="e.g. Birthdays, Kids Parties, Office Get-togethers"
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsPackageModalOpen(false)}
                  disabled={isSavingPackage}
                  className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPackage}
                  className="bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold px-6 py-2.5 rounded-xl text-xs transition shadow-md flex items-center gap-1.5"
                >
                  <Save className={`w-4 h-4 ${isSavingPackage ? 'animate-spin' : ''}`} />
                  <span>{isSavingPackage ? 'Saving...' : 'Save Package'}</span>
                </button>
              </div>

        </form>
      </RightSideDrawer>

      {/* --- ADD / EDIT STAFF & ROLE ASSIGNMENT DRAWER --- */}
      <RightSideDrawer
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        title={editingStaff ? 'Edit Staff Member & Role' : 'Create Staff Member & Assign Role'}
        subtitle="Owner, Manager, Waiter, Delivery Partner, Cleaner, Admin"
        icon={
          <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4" />
          </div>
        }
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">

            <form onSubmit={handleSaveStaffForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Full Name */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Staff Full Name <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text"
                    value={staffForm.name}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Ramesh Verma"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Email Address */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="email"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="e.g. ramesh@mrbun.in"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile Phone Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-slate-400 font-bold text-xs pointer-events-none select-none">
                      +91
                    </span>
                    <input 
                      type="tel"
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm(prev => ({ ...prev, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="9876543210"
                      className="w-full text-xs pl-12 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-mono font-bold"
                      required
                    />
                  </div>
                </div>

                {/* Assign Role */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Assign Operational Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={staffForm.role}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, role: e.target.value as UserRole }))}
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border-2 border-amber-300 focus:outline-none focus:border-amber-500 bg-amber-50/40"
                    required
                  >
                    <option value="owner">👑 Owner / Franchisee (Full Business, Revenue &amp; Outlets)</option>
                    <option value="manager">🎖️ Restaurant / Kitchen Manager (Menu, Orders &amp; Staff)</option>
                    <option value="waiter">🍽️ Dine-in Waiter / Captain (Order Taking &amp; Table Serving)</option>
                    <option value="delivery_partner">🛵 Delivery Partner (Food Courier &amp; Home Delivery)</option>
                    <option value="cleaner">🧹 Kitchen Hygiene &amp; Cleaner (Dishwashing, Sanitization &amp; Floor)</option>
                    <option value="admin">🛡️ Master Administrator (Full System Architecture &amp; DB)</option>
                    <option value="customer">👤 Foodie Customer (Regular Customer)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Roles determine portal permissions. Owners and Managers receive kitchen desk access.
                  </p>
                </div>

                {/* Assigned Outlet */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Assigned Outlet / Kitchen
                  </label>
                  <select
                    value={staffForm.assignedOutlet}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, assignedOutlet: e.target.value }))}
                    className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  >
                    <option value="All Outlets">All Outlets &amp; HQ</option>
                    {outlets.map(o => (
                      <option key={o.id} value={o.name}>{o.name}</option>
                    ))}
                  </select>
                </div>

                {/* Staff Status */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Employment Status
                  </label>
                  <select
                    value={staffForm.status}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, status: e.target.value as 'active' | 'inactive' | 'on_leave' }))}
                    className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  >
                    <option value="active">Active (On Duty)</option>
                    <option value="on_leave">On Leave</option>
                    <option value="inactive">Inactive / Resigned</option>
                  </select>
                </div>

                {/* Password */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>{editingStaff ? 'Change Password (Leave blank to keep unchanged)' : 'Login Password'}</span>
                  </label>
                  <input 
                    type="password"
                    value={staffForm.password || ''}
                    onChange={(e) => setStaffForm(prev => ({ ...prev, password: e.target.value }))}
                    placeholder={editingStaff ? '••••••••' : 'Enter login password (e.g. staff123)'}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required={!editingStaff}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-6 py-2.5 rounded-xl text-xs shadow flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingStaff ? 'Update Staff Member' : 'Create Staff Member'}</span>
                </button>
              </div>
            </form>
        </div>
      </RightSideDrawer>

      {/* 8. Franchise Format Drawer (Add/Edit) */}
      <RightSideDrawer
        isOpen={isFranchiseModalOpen}
        onClose={() => setIsFranchiseModalOpen(false)}
        title={editingFranchiseModel ? 'Edit Franchise Format' : 'Add New Franchise Format'}
        subtitle="All fields persist directly to Cloudflare D1 SQLite database."
        icon={
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold shrink-0">
            <Store className="w-5 h-5 text-amber-600" />
          </div>
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">

            <form onSubmit={handleSaveFranchiseModelForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Title */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Format Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={franchiseForm.title || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g. Express Delivery & Takeaway Hub"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Badge */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Badge Text (Uppercase Tag)
                  </label>
                  <input
                    type="text"
                    value={franchiseForm.badge || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, badge: e.target.value }))}
                    placeholder="e.g. Low Capex • Quick Launch"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Space Required */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Space Required (Area) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={franchiseForm.area || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, area: e.target.value }))}
                    placeholder="e.g. 250 – 450 sq ft"
                    className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Approx Investment */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Approx. Investment <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={franchiseForm.investment || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, investment: e.target.value }))}
                    placeholder="e.g. ₹12 – 18 Lakhs"
                    className="w-full text-xs font-bold text-amber-800 px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Expected ROI */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Expected ROI Period <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={franchiseForm.roi || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, roi: e.target.value }))}
                    placeholder="e.g. 10 – 14 Months"
                    className="w-full text-xs font-bold text-emerald-700 px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Description */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={franchiseForm.desc || ''}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, desc: e.target.value }))}
                    placeholder="e.g. Optimized for high-density delivery orders, online aggregators, and quick takeaway counters."
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 resize-none"
                  />
                </div>

                {/* Order Index & Active Switch */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    value={franchiseForm.orderIndex ?? 1}
                    onChange={(e) => setFranchiseForm(prev => ({ ...prev, orderIndex: parseInt(e.target.value) || 0 }))}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={franchiseForm.isActive !== false}
                      onChange={(e) => setFranchiseForm(prev => ({ ...prev, isActive: e.target.checked }))}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Display Live on Franchise Page
                    </span>
                  </label>
                </div>
              </div>

              {/* Highlights Builder */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700">
                  Model Highlights (Bullet Points)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFranchiseHighlight}
                    onChange={(e) => setNewFranchiseHighlight(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFranchiseHighlight();
                      }
                    }}
                    placeholder="e.g. Compact commercial kitchen, 2-3 staff operation..."
                    className="flex-1 text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddFranchiseHighlight}
                    className="bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                  {(franchiseForm.highlights || []).map((h, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{h}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFranchiseHighlight(idx)}
                        className="text-slate-400 hover:text-red-500 p-1"
                        title="Delete highlight"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {(franchiseForm.highlights || []).length === 0 && (
                    <p className="text-[11px] text-slate-400 italic">No highlights added yet.</p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFranchiseModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingFranchiseModel}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold px-6 py-2.5 rounded-xl text-xs shadow flex items-center gap-1.5"
                >
                  <Save className={`w-4 h-4 ${isSavingFranchiseModel ? 'animate-spin' : ''}`} />
                  <span>{isSavingFranchiseModel ? 'Saving to Database...' : editingFranchiseModel ? 'Update Franchise Format' : 'Create Franchise Format'}</span>
                </button>
              </div>
            </form>
        </div>
      </RightSideDrawer>

    </div>
  );
};

export default AdminPage;
