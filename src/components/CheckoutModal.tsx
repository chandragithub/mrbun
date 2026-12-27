import React, { useState, useEffect } from 'react';
import { 
  X, 
  MapPin, 
  Navigation,
  CreditCard, 
  QrCode, 
  Banknote, 
  ShieldCheck, 
  ArrowRight,
  AlertTriangle,
  Lock,
  PhoneCall,
  CheckCircle2,
  Mail,
  Clock
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { dbService } from '../services/db';
import { Order } from '../types';
import {
  LOCATION_STORAGE_KEY,
  detectGpsPosition,
  formatDetectedAddress,
  resolveApiUrl,
  reverseGeocodeCoordinates,
} from '../utils/gpsLocation';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess
}) => {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { settings } = useSettings();
  const {
    items,
    subtotal,
    discount,
    tax,
    deliveryFee,
    totalAmount,
    deliveryType,
    clearCart
  } = useCart();

  const paymentOpts = settings.paymentOptions || {
    cashEnabled: true,
    cashPolicyNotice: 'Cash payment is accepted strictly BEFORE food preparation begins in kitchen.',
    upiEnabled: false,
    upiId: '9552030559@ybl',
    upiName: 'Mr Bun & Brew Central',
    cardEnabled: true,
    cardGateway: 'cashfree',
    cashfreeAppId: '',
    isTestMode: false
  };

  const defaultMethod: 'card' | 'cod' = paymentOpts.cardEnabled ? 'card' : 'cod';

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState(user?.address || '');
  const [pincode, setPincode] = useState(() => {
    try {
      const saved = localStorage.getItem('mrbun_detected_location');
      return saved ? JSON.parse(saved)?.pincode || '' : '';
    } catch {
      return '';
    }
  });
  const [city, setCity] = useState(() => {
    try {
      const saved = localStorage.getItem('mrbun_detected_location');
      return (saved && JSON.parse(saved)?.city) || 'Port Blair';
    } catch {
      return 'Port Blair';
    }
  });
  const [stateName, setStateName] = useState(() => {
    try {
      const saved = localStorage.getItem('mrbun_detected_location');
      return (saved && JSON.parse(saved)?.state) || 'Andaman & Nicobar Islands';
    } catch {
      return 'Andaman & Nicobar Islands';
    }
  });
  const [deliveryZones, setDeliveryZones] = useState<any[]>([]);
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(() => {
    try {
      const saved = localStorage.getItem(LOCATION_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      return typeof parsed?.lat === 'number' ? parsed.lat : undefined;
    } catch {
      return undefined;
    }
  });
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(() => {
    try {
      const saved = localStorage.getItem(LOCATION_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      return typeof parsed?.lon === 'number' ? parsed.lon : undefined;
    } catch {
      return undefined;
    }
  });
  const [isPinningGps, setIsPinningGps] = useState(false);

  useEffect(() => {
    const syncDetected = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      if (detail?.pincode) setPincode(detail.pincode);
      if (detail?.city) setCity(detail.city);
      if (detail?.state) setStateName(detail.state);
      if (typeof detail?.lat === 'number') setDeliveryLat(detail.lat);
      if (typeof detail?.lon === 'number') setDeliveryLng(detail.lon);
      if (detail?.formattedAddress) {
        setAddress((prev) => prev || detail.formattedAddress);
      }
    };
    window.addEventListener('mrbun-location-changed', syncDetected);
    return () => window.removeEventListener('mrbun-location-changed', syncDetected);
  }, []);

  const handlePinLiveGps = async () => {
    setIsPinningGps(true);
    setPaymentError(null);
    try {
      const pos = await detectGpsPosition();
      if (!pos.ok || typeof pos.lat !== 'number' || typeof pos.lon !== 'number') {
        setPaymentError(pos.errorMessage || 'Could not capture live GPS coordinates.');
        return;
      }
      setDeliveryLat(pos.lat);
      setDeliveryLng(pos.lon);
      const rev = await reverseGeocodeCoordinates(pos.lat, pos.lon);
      if (rev) {
        if (rev.pincode) setPincode(rev.pincode);
        if (rev.city) setCity(rev.city);
        if (rev.state) setStateName(rev.state);
        if (!address.trim()) {
          setAddress(formatDetectedAddress(rev));
        }
        try {
          localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(rev));
          window.dispatchEvent(new CustomEvent('mrbun-location-changed', { detail: rev }));
        } catch {}
      }
    } finally {
      setIsPinningGps(false);
    }
  };

  useEffect(() => {
    if (user?.name) setName((prev) => prev || user.name);
    if (user?.phone) setPhone((prev) => prev || user.phone);
    if (user?.email) setEmail((prev) => prev || user.email);
    if (user?.address) setAddress((prev) => prev || user.address || '');
  }, [user?.name, user?.phone, user?.email, user?.address]);

  useEffect(() => {
    fetch(resolveApiUrl('/api/delivery-zones'))
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.zones)) {
          setDeliveryZones(d.zones.filter((z: any) => z.is_active !== 0));
        }
      })
      .catch(() => {});
  }, []);
  const [landmark, setLandmark] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cod'>(defaultMethod);
  const [isPlacing, setIsPlacing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  // Dynamic Cashfree SDK loader helper
  const loadCashfreeSdk = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      if (typeof (window as any).Cashfree === 'function') {
        return resolve((window as any).Cashfree);
      }
      const existing = document.querySelector('script[src*="cashfree.com"]');
      if (existing) {
        existing.addEventListener('load', () => resolve((window as any).Cashfree));
        existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree checkout library.')));
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.async = true;
      script.onload = () => resolve((window as any).Cashfree);
      script.onerror = () => reject(new Error('Failed to load Cashfree checkout library.'));
      document.head.appendChild(script);
    });
  };

  // Keep paymentMethod aligned with enabled options
  React.useEffect(() => {
    if (paymentMethod === 'card' && !paymentOpts.cardEnabled && paymentOpts.cashEnabled) {
      setPaymentMethod('cod');
    } else if (paymentMethod === 'cod' && !paymentOpts.cashEnabled && paymentOpts.cardEnabled) {
      setPaymentMethod('card');
    }
  }, [paymentMethod, paymentOpts.cardEnabled, paymentOpts.cashEnabled]);

  // Sync with user profile whenever user details update
  React.useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setAddress(user.address || '');
    }
  }, [user]);

  if (!isOpen) return null;

  // 1. Authentication Gate: User MUST be logged in to order
  if (!isAuthenticated || !user) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in duration-200">
        <div 
          className="relative bg-white max-w-md w-full rounded-3xl p-6 sm:p-8 shadow-2xl border border-amber-200 text-center space-y-5 animate-in zoom-in-95 my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto text-3xl shadow-inner">
            <Lock className="w-8 h-8 text-amber-700" />
          </div>

          <div>
            <h2 className="text-2xl font-black text-slate-900 font-display">
              Login Required to Order
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {settings.brandName} requires customers to login before ordering so the kitchen owner can verify payment, dispatch SMS/Email receipts, and send instant status updates.
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              onClick={() => {
                onClose();
                openAuthModal('login');
              }}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold py-3.5 px-4 rounded-xl text-sm transition shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2"
            >
              <span>Sign In to Continue Order</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                onClose();
                openAuthModal('register');
              }}
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-3 px-4 rounded-xl text-xs transition"
            >
              Create New {settings.brandName} Account
            </button>
          </div>

          <p className="text-[10px] text-slate-400">
            FSSAI Lic: 22926112000173 • Phone Support: 9476088111
          </p>
        </div>
      </div>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);

    if (!name || !phone || (deliveryType === 'delivery' && !address)) {
      setPaymentError('Please fill in your name, contact phone, and delivery address.');
      return;
    }

    setIsPlacing(true);
    try {
      const fullAddress = deliveryType === 'pickup' 
        ? `Store Takeaway - ${settings.brandName} Central Counter` 
        : `${address}${landmark ? ` (Landmark: ${landmark})` : ''}, ${city}, ${stateName}${pincode ? ` - ${pincode}` : ''}`.trim();

      const orderId = 'ORD-' + Math.floor(10000 + Math.random() * 90000);

      // Handle CASHFREE GATEWAY (card payment mode)
      if (paymentMethod === 'card') {
        // 1. Request Cashfree payment session from backend
        const cfRes = await dbService.createCashfreeOrder({
          orderId,
          orderAmount: totalAmount,
          customerPhone: phone || user.phone,
          customerName: name || user.name,
          customerEmail: email || user.email,
          userId: user.id
        });

        if (!cfRes.success || !cfRes.paymentSessionId) {
          setIsPlacing(false);
          setPaymentError(
            cfRes.error || 'Failed to initiate Cashfree payment gateway session. Please try again or choose an alternate payment option.'
          );
          return;
        }

        // 2. Initialize Cashfree Web SDK v3
        let cashfreeSdk: any;
        try {
          cashfreeSdk = await loadCashfreeSdk();
        } catch (loadErr: any) {
          setIsPlacing(false);
          setPaymentError('Could not load Cashfree payment SDK. Please try an alternate payment mode.');
          return;
        }

        const cashfreeInstance = cashfreeSdk({
          mode: cfRes.isTestMode || paymentOpts.isTestMode ? 'sandbox' : 'production'
        });

        // 3. Open Cashfree Popup Checkout Modal
        let checkoutResult: any = null;
        try {
          checkoutResult = await cashfreeInstance.checkout({
            paymentSessionId: cfRes.paymentSessionId,
            redirectTarget: '_modal'
          });
        } catch (sdkErr: any) {
          console.warn('Cashfree modal error:', sdkErr);
        }

        // 4. Verify payment status with server
        let verifyRes: any = null;
        try {
          verifyRes = await dbService.verifyCashfreeOrder(orderId);
        } catch (vErr) {
          console.warn('Verification request error:', vErr);
        }

        const isPaid = (verifyRes && verifyRes.isPaid) || Boolean(checkoutResult?.paymentDetails);

        if (!isPaid) {
          // Payment was not completed or user closed modal
          setIsPlacing(false);
          const failureMsg = 
            checkoutResult?.error?.message || 
            (verifyRes && verifyRes.orderStatus ? `Cashfree payment status: ${verifyRes.orderStatus}` : null) ||
            'Payment was not completed. You can retry Cashfree or choose Cash Payment below.';
          setPaymentError(failureMsg);
          return;
        }

        // 5. Payment Successful! Create the confirmed order in DB
        const createdOrder = await dbService.createOrder({
          id: orderId,
          userId: user.id,
          customerName: name,
          customerEmail: email || user.email,
          customerPhone: phone || user.phone,
          deliveryType,
          deliveryAddress: fullAddress,
          deliveryLat,
          deliveryLng,
          items,
          subtotal,
          discount,
          tax,
          deliveryFee,
          totalAmount,
          paymentMethod: 'card',
          paymentStatus: 'paid',
          orderStatus: 'pending', // Starts as pending owner approval
          orderNotes: orderNotes.trim() || undefined
        });

        clearCart();
        setPlacedOrder(createdOrder);
        return;
      }

      // Handle UPI & Cash on Delivery (Instant creation)
      const createdOrder = await dbService.createOrder({
        id: orderId,
        userId: user.id,
        customerName: name,
        customerEmail: email || user.email,
        customerPhone: phone || user.phone,
        deliveryType,
        deliveryAddress: fullAddress,
        deliveryLat,
        deliveryLng,
        items,
        subtotal,
        discount,
        tax,
        deliveryFee,
        totalAmount,
        paymentMethod,
        paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
        orderStatus: 'pending', // Starts as pending until owner approves!
        orderNotes: orderNotes.trim() || undefined
      });

      clearCart();
      setPlacedOrder(createdOrder);
    } catch (err: any) {
      console.error(err);
      setPaymentError(err?.message || 'Failed to place order. Please try again or call 9476088111.');
    } finally {
      setIsPlacing(false);
    }
  };

  const handleFinish = () => {
    if (placedOrder) {
      onOrderSuccess(placedOrder);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="relative bg-white w-full max-w-xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden border border-amber-200 animate-in zoom-in-95 duration-200 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 to-amber-700 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-black">
              {placedOrder ? 'Order Placed • Awaiting Owner Approval' : 'Checkout & Delivery Details'}
            </h2>
            <p className="text-xs text-amber-100">
              Customer: <strong>{user.name}</strong> • Helpline: 9476088111
            </p>
          </div>
          <button
            onClick={placedOrder ? handleFinish : onClose}
            className="p-1.5 bg-white/20 hover:bg-white/30 text-white rounded-full transition"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {placedOrder ? (
          /* Confirmation View detailing owner notification and pending approval */
          <div className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-6 text-center">
            <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto shadow-inner animate-pulse">
              <Clock className="w-8 h-8" />
            </div>

            <div>
              <span className="font-mono text-xs font-bold bg-amber-100 text-amber-900 px-3 py-1 rounded-full uppercase tracking-wider">
                Ticket: {placedOrder.id}
              </span>
              <h2 className="text-2xl font-black text-slate-900 mt-2 font-display">
                Order Sent to {settings.brandName} Owner!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto mt-1.5 leading-relaxed">
                Thank you <strong>{placedOrder.customerName}</strong>! Your order has been placed with status <strong className="text-amber-700 uppercase">PENDING</strong>.
              </p>
            </div>

            {/* Notification Dispatch Receipt */}
            <div className="bg-amber-50/80 rounded-2xl p-4 border border-amber-200 text-left text-xs space-y-2.5">
              <div className="flex items-center gap-2 text-amber-900 font-bold border-b border-amber-200/80 pb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Order Details Dispatched to Owner</span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-amber-100">
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Owner Phone / SMS: <strong className="font-mono text-slate-800">9476088111</strong></span>
                </div>
                <div className="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-amber-100">
                  <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Owner Email: <strong className="font-mono text-slate-800">contact@mrbun.in</strong></span>
                </div>
              </div>

              <div className="pt-1 text-[11px] text-slate-600 space-y-1">
                <p>• <strong>Payment Method:</strong> {placedOrder.paymentMethod.toUpperCase()} ({placedOrder.paymentStatus === 'paid' ? 'Verified Online' : 'Cash before prep'})</p>
                <p>• <strong>Total Amount:</strong> ₹{placedOrder.totalAmount}</p>
                <p>• <strong>Next Step:</strong> As soon as the owner approves in the admin kitchen portal, a confirmation SMS will be sent to <strong>{placedOrder.customerPhone}</strong> and email to <strong>{placedOrder.customerEmail}</strong>, and status will update to <strong className="text-emerald-700">CONFIRMED</strong>!</p>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={handleFinish}
                className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 px-6 rounded-xl text-xs sm:text-sm transition shadow-md flex items-center justify-center gap-2"
              >
                <span>Track Live Order Status</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="tel:9476088111"
                className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-5 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-1.5"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Owner: 9476088111</span>
              </a>
            </div>
          </div>
        ) : (
          /* Form Body */
          <form onSubmit={handlePlaceOrder} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
            
            {/* Customer Info */}
            <div>
              <h3 className="text-xs font-extrabold uppercase text-amber-800 tracking-wider mb-2">
                1. Recipient Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              <div className="mt-2.5">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Address (For Confirmation &amp; Invoice)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. rahul@example.com"
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
            </div>

            {/* Delivery Address */}
            {deliveryType === 'delivery' && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-extrabold uppercase text-amber-800 tracking-wider flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>2. Delivery Destination</span>
                  </h3>
                  <button
                    type="button"
                    onClick={handlePinLiveGps}
                    disabled={isPinningGps}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl transition disabled:opacity-60"
                  >
                    <Navigation className={`w-3 h-3 ${isPinningGps ? 'animate-spin' : ''}`} />
                    <span>
                      {isPinningGps
                        ? 'Pinning GPS...'
                        : deliveryLat && deliveryLng
                        ? `GPS Pinned (${deliveryLat.toFixed(4)}, ${deliveryLng.toFixed(4)})`
                        : 'Pin Live GPS for Rider Map'}
                    </span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Street Address / House or Flat No.
                    </label>
                    <textarea
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. Flat 402, Green Glen Heights, Park Street"
                      rows={2}
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nearby Landmark (Optional)
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g. Opposite City Mall, Near Metro Gate 2"
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Pin Code *</label>
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="e.g. 744101"
                        className="w-full text-xs font-mono px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">City *</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City"
                        className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">State *</label>
                      <input
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="State"
                        className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                        required
                      />
                    </div>
                  </div>

                  {pincode.length === 6 && deliveryZones.length > 0 && (() => {
                    const matched = deliveryZones.find((z) => String(z.pincode).trim() === pincode);
                    return matched ? (
                      <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                        ✓ Deliverable to {matched.area_name} ({matched.pincode}) • Fee: ₹{matched.delivery_fee} (Free above ₹{matched.free_delivery_above})
                      </div>
                    ) : (
                      <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">
                        ⚠️ Sorry, delivery is currently not available for pin code {pincode}.
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Special Instructions */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Special Cooking / Delivery Instructions
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="e.g. Extra oregano, do not ring bell, deliver piping hot"
                className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Payment Method Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-extrabold uppercase text-amber-800 tracking-wider">
                  3. Select Payment Mode
                </h3>
                {paymentError && (
                  <span className="text-[10px] text-red-600 font-bold animate-pulse">
                    ⚠️ Action required: Select an alternate method or retry
                  </span>
                )}
              </div>

              {/* Payment Failure / Cancel Notice */}
              {paymentError && (
                <div className="mb-3.5 bg-red-50 border-2 border-red-300 rounded-2xl p-4 text-xs space-y-2 animate-in fade-in slide-in-from-top-1 shadow-xs">
                  <div className="flex items-start gap-2.5 text-red-900 font-bold">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-black text-red-950">Payment Not Successful</p>
                      <p className="text-xs text-red-800 font-medium mt-0.5 leading-relaxed">{paymentError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentError(null)}
                      className="text-red-400 hover:text-red-700 p-1 rounded-lg hover:bg-red-100 transition"
                      aria-label="Dismiss alert"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="bg-white/90 rounded-xl p-2.5 border border-red-200 text-[11px] text-red-800 flex items-center gap-2">
                    <span className="text-base shrink-0">💡</span>
                    <span>
                      Don't worry, your cart is intact! You can <strong>retry Cashfree</strong>{paymentOpts.cashEnabled ? <> or choose <strong>Cash Payment</strong> below</> : null}.
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                
                {/* Card / Online Option (Cashfree: Cards, UPI, NetBanking, Wallets) */}
                {paymentOpts.cardEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('card');
                      setPaymentError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                      paymentMethod === 'card'
                        ? 'border-amber-500 bg-amber-50/90 ring-2 ring-amber-500/20'
                        : 'border-slate-200 hover:border-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <CreditCard className="w-5 h-5 text-amber-600" />
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.2 rounded">
                        {paymentOpts.cardGateway === 'cashfree' ? 'Cashfree Gateway' : 'Cards'}
                      </span>
                    </div>
                    <div className="mt-2">
                      <p className="text-xs font-bold text-slate-900">
                        {paymentOpts.cardGateway === 'cashfree' ? 'Cashfree Payments' : 'Card / NetBanking'}
                      </p>
                      <p className="text-[10px] text-slate-500">Cards, UPI, NetBanking, Wallets</p>
                    </div>
                  </button>
                )}

                {/* COD Option with Strict Cash Policy Notice */}
                {paymentOpts.cashEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('cod');
                      setPaymentError(null);
                    }}
                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                      paymentMethod === 'cod'
                        ? 'border-red-500 bg-red-50/70 ring-2 ring-red-500/20'
                        : 'border-slate-200 hover:border-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Banknote className="w-5 h-5 text-red-600" />
                      <span className="text-[10px] font-bold text-red-700 bg-red-100 px-1.5 py-0.2 rounded">Policy</span>
                    </div>
                    <div className="mt-2">
                      <p className="text-xs font-bold text-slate-900">Cash Payment</p>
                      <p className="text-[10px] text-red-700 font-semibold">Pay before prep starts</p>
                    </div>
                  </button>
                )}

              </div>

              {/* Online Card preview */}
              {paymentMethod === 'card' && paymentOpts.cardEnabled && (
                <div className="mt-3 bg-blue-50/80 p-3.5 rounded-2xl border border-blue-200 flex items-center gap-3">
                  <CreditCard className="w-8 h-8 text-blue-600 shrink-0" />
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      {paymentOpts.cardGateway === 'cashfree' ? 'Secured by Cashfree Payments Gateway' : 'Secure Online 256-Bit SSL Payment'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Opens official Cashfree payment modal. Supports UPI, Debit &amp; Credit Cards, NetBanking, and Wallets{paymentOpts.isTestMode ? ' [Sandbox Active]' : ''}.
                    </p>
                  </div>
                </div>
              )}

              {/* Strict Cash Policy Alert */}
              {paymentMethod === 'cod' && paymentOpts.cashEnabled && (
                <div className="mt-3 bg-red-50 p-3.5 rounded-2xl border-2 border-red-300 text-xs space-y-1 animate-in fade-in">
                  <div className="flex items-center gap-1.5 text-red-900 font-bold">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>⚠️ Cash Payment Mandatory Policy</span>
                  </div>
                  <p className="text-[11px] text-red-800 leading-relaxed font-medium">
                    {paymentOpts.cashPolicyNotice || 'Cash payment is accepted strictly BEFORE food preparation begins in kitchen.'}
                  </p>
                </div>
              )}
            </div>

            {/* Total Pay & Place Order Button */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-3 text-sm">
                <span className="text-slate-600 font-medium">Final Payable Amount:</span>
                <span className="text-xl font-black text-amber-950 font-display">
                  ₹{totalAmount}
                </span>
              </div>

              <button
                type="submit"
                disabled={isPlacing}
                className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-amber-500/25 transition transform active:scale-98 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {isPlacing ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>
                      {paymentMethod === 'card' 
                        ? 'Opening Cashfree Gateway...' 
                        : 'Dispatching order to kitchen owner...'}
                    </span>
                  </span>
                ) : (
                  <>
                    <span>Confirm Order &amp; Pay ₹{totalAmount}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>FSSAI: 22926112000173 • Owner Contact: 9476088111 • contact@mrbun.in</span>
            </div>

          </form>
        )}
      </div>
    </div>
  );
};
export default CheckoutModal;
