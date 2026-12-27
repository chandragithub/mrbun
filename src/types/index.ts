export type CategoryType = 'all' | string;

export interface CategoryItem {
  id: string;
  name: string;
  icon: string;
  tag?: string;
  description?: string;
  orderIndex?: number;
  isActive?: boolean;
}

export type MenuSortMode =
  | 'custom'
  | 'veg_first'
  | 'non_veg_first'
  | 'popular_first'
  | 'price_low'
  | 'price_high';

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  originalPrice?: number;
  isVeg: boolean;
  spicyLevel?: 0 | 1 | 2 | 3;
  rating: number;
  reviewsCount: number;
  image: string;
  isPopular?: boolean;
  isNew?: boolean;
  orderIndex?: number;
  productScope?: 'cafe' | 'mart';
  tags?: string[];
  options?: {
    size?: { name: string; extraPrice: number }[];
    crustOrBun?: { name: string; extraPrice: number }[];
    addCheeseBurst?: number;
    extraPattyOrTopping?: number;
  };
}

export interface CustomizationPreset {
  id: string;
  name: string;
  options: NonNullable<Product['options']>;
}

export interface ExpenseItem {
  id: string;
  title: string;
  department: 'Kitchen & Ingredients' | 'Packaging' | 'Marketing' | 'HR & Salaries' | 'Rent & Utilities' | 'Tech & QA' | 'Operations';
  amount: number;
  expenseDate: string;
  notes?: string;
}

export interface PendingApproval {
  id: string;
  entityType: 'product' | 'outlet';
  action: 'create' | 'update';
  entityId: string;
  title: string;
  payload: any;
  submittedByName: string;
  submittedByRole: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface CartItem {
  cartItemId: string;
  product: Product;
  quantity: number;
  selectedSize?: string;
  selectedBun?: string;
  cheeseBurst?: boolean;
  extraTopping?: boolean;
  notes?: string;
  unitPrice: number;
  totalPrice: number;
}

export type UserRole = 'owner' | 'manager' | 'waiter' | 'delivery_partner' | 'cleaner' | 'admin' | 'customer';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  avatarUrl?: string;
  role: UserRole;
  assignedOutlet?: string;
  status?: 'active' | 'inactive' | 'on_leave';
  createdAt?: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'baking' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'received';

export interface NotificationDispatch {
  sentToPhone: string;
  sentToEmail: string;
  dispatchedAt: string;
  message: string;
  type: 'order_placed_to_owner' | 'owner_approved_to_customer' | 'owner_rejected_to_customer';
  emailSent?: boolean;
  emailProvider?: string;
  emailMessageId?: string;
  emailError?: string;
}

export type DeliveryPartnerVerificationStatus = 'pending' | 'verified' | 'rejected';

export interface DeliveryPartner {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  email?: string;
  aadharNumber: string;
  panNumber: string;
  photoImage?: string;
  aadharImage?: string;
  panImage?: string;
  vehicleNumber?: string;
  payoutPerDelivery?: number;
  settledAmount?: number;
  lastSettledAt?: string;
  phoneVerified: boolean;
  verificationStatus: DeliveryPartnerVerificationStatus;
  verificationNotes?: string;
  isAvailable: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  createdAt?: string;
}

export interface Order {
  id: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup';
  deliveryAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  assignedPartnerId?: string;
  assignedPartnerName?: string;
  assignedPartnerPhone?: string;
  assignedAt?: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: 'cod' | 'upi' | 'card';
  paymentStatus: 'pending' | 'paid' | 'refund_pending' | 'refunded';
  orderStatus: OrderStatus;
  orderNotes?: string;
  fssaiLicense: string;
  createdAt: string;
  estimatedDeliveryTime?: string;
  adminNotification?: NotificationDispatch;
  customerConfirmation?: NotificationDispatch;
  approvedAt?: string;
  approvedBy?: string;
}

export interface PartyPackage {
  id: string;
  title: string;
  tagline: string;
  minGuests: number;
  price: number;
  priceType: 'per_plate' | 'fixed'; // 'per_plate' (e.g. ₹299/person) or 'fixed' (e.g. ₹4,999 lump sum)
  pricePerGuest?: number; // legacy backward compatibility
  badge?: string;
  image: string;
  includes: string[]; // List of package features / inclusions
  recommendedFor?: string;
  popularItems?: string[];
}

export interface PartyOrderBooking {
  id: string;
  userId?: string;
  fullName: string;
  phone: string;
  email: string;
  eventType: string;
  guestCount: number;
  eventDate: string;
  eventTime: string;
  venueAddress: string;
  packageId?: string;
  packageName?: string;
  customNotes?: string;
  budgetEstimate: number;
  paymentMethod?: 'online' | 'upi' | 'cash_before_prep';
  paymentStatus?: 'pending' | 'paid' | 'refund_pending' | 'refunded';
  status: 'pending' | 'confirmed' | 'catering_scheduled' | 'inquiry_received' | 'completed' | 'cancelled' | 'rejected';
  createdAt: string;
  adminNotification?: NotificationDispatch;
  customerConfirmation?: NotificationDispatch;
  approvedAt?: string;
  approvedBy?: string;
}

export interface StorePaymentOptions {
  cashEnabled: boolean;
  cashPolicyNotice: string;
  upiEnabled: boolean;
  upiId: string;
  upiName: string;
  cardEnabled: boolean;
  cardGateway: 'cashfree' | 'razorpay' | 'direct';
  cashfreeAppId?: string;
  cashfreeSecretKey?: string;
  isTestMode: boolean;
}

export type OrderAlertSoundType =
  | 'classic_chime'
  | 'urgent_bell'
  | 'kitchen_buzzer'
  | 'melody_ping'
  | 'counter_bell'
  | 'ringing_bell'
  | 'custom';

export interface StoreSettings {
  brandName: string;
  tagline: string;
  logoUrl: string;
  phone: string;
  email: string;
  address: string;
  aboutStory: string;
  aboutHeroTitle: string;
  aboutHeroDescription: string;
  fssaiLicense: string;
  msg91AuthKey?: string;
  msg91TemplateId?: string;
  msg91WidgetId?: string;
  msg91TokenAuth?: string;
  requireOtpVerification?: boolean;
  menuSortMode?: MenuSortMode;
  menuGroupByCategory?: boolean;
  orderAlertEnabled?: boolean;
  orderAlertSound?: OrderAlertSoundType;
  orderAlertVolume?: number;
  orderAlertCustomSoundUrl?: string;
  orderAlertCustomSoundName?: string;
  resendApiKey?: string;
  resendFromEmail?: string;
  paymentOptions: StorePaymentOptions;
}

export interface StoreOffer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percentage' | 'flat'; // 'percentage' e.g. 20% OFF or 'flat' direct cash benefit e.g. ₹50 OFF
  discountValue: number;
  minOrderAmount: number;
  maxDiscount?: number;
  offerScope?: 'cafe' | 'mart';
  targetCategory?: string;
  applicableOrderType?: 'all' | 'takeaway' | 'delivery';
  isActive: boolean;
}

export interface Outlet {
  id: string;
  name: string;
  type: string;
  address: string;
  landmark: string;
  phone: string;
  timings: string;
  status: 'Open Now' | 'Late Night Available' | 'Coming Soon' | 'Renovating';
  image: string;
  features: string[];
  seatingCapacity: string;
  isFlagship?: boolean;
}

export interface FranchiseModel {
  id: string;
  title: string;
  badge: string;
  area: string; // Space Required (e.g. '250 – 450 sq ft')
  investment: string; // Approx. Investment (e.g. '₹12 – 18 Lakhs')
  roi: string; // Expected ROI (e.g. '10 – 14 Months')
  desc: string; // Description
  highlights: string[]; // List of bullet points
  orderIndex?: number;
  isActive?: boolean;
}

export interface ContactMessage {
  id: string;
  name: string;
  phone: string;
  email?: string;
  subject: string;
  message: string;
  sentToEmail: string;
  status: 'new' | 'contacted' | 'resolved';
  createdAt: string;
}

