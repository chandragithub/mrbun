import React, { useEffect, useState, useCallback } from 'react';
import {
  Bike,
  ShieldCheck,
  Phone,
  Lock,
  Navigation,
  MapPin,
  CheckCircle2,
  Clock,
  RefreshCw,
  Upload,
  FileText,
  Banknote,
  AlertTriangle,
  Smartphone,
  LogOut,
  PackageCheck,
  Camera,
  IndianRupee,
} from 'lucide-react';
import { DeliveryPartner, Order } from '../types';
import { dbService } from '../services/db';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useDialog } from '../context/DialogContext';
import { compressImageFile } from '../utils/imageCompression';
import { buildGoogleMapsNavigationUrl } from '../utils/gpsLocation';
import { estimateOrderPayout, toLocalDateKey } from '../utils/deliveryDispatch';

export const DeliveryPartnerPage: React.FC = () => {
  const { user, logout, syncSessionUser } = useAuth();
  const { settings } = useSettings();
  const { showAlert, showConfirm } = useDialog();

  const isPartnerLoggedIn = user?.role === 'delivery_partner';

  // Auth / Onboarding tab state
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');

  // Login form
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginDevOtp, setLoginDevOtp] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [kycStatusCard, setKycStatusCard] = useState<{
    status: string;
    name?: string;
    phone?: string;
    aadharNumber?: string;
    panNumber?: string;
    message: string;
  } | null>(null);

  // Registration KYC form
  const [regForm, setRegForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    aadharNumber: '',
    panNumber: '',
    vehicleNumber: '',
    photoImage: '',
    aadharImage: '',
    panImage: '',
  });
  const [regOtpStep, setRegOtpStep] = useState<'details' | 'otp' | 'submitted'>('details');
  const [regOtp, setRegOtp] = useState('');
  const [regDevOtp, setRegDevOtp] = useState<string | null>(null);
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);

  // Partner Portal state
  const [partner, setPartner] = useState<DeliveryPartner | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const etagRef = React.useRef<string | undefined>(undefined);
  const activeOrdersCountRef = React.useRef<number>(0);

  const loadPartnerOrders = useCallback(async () => {
    if (!isPartnerLoggedIn) return;
    setLoadingOrders(true);
    try {
      const [data, live] = await Promise.all([
        dbService.getDeliveryPartnerMyOrders(),
        dbService.fetchDeliveryPartnerLiveStatus(undefined),
      ]);
      setPartner(data.partner);
      setOrders(data.orders);
      activeOrdersCountRef.current = data.orders.filter(
        (o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled'
      ).length;
      if (live.etag) etagRef.current = live.etag;
    } catch (err) {
      console.error('Failed to load assigned orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, [isPartnerLoggedIn]);

  // Adaptive ETag 304 delta sync + Page Visibility pause (minimizes D1 reads & bandwidth)
  useEffect(() => {
    if (!isPartnerLoggedIn) return;
    loadPartnerOrders();

    let cancelled = false;
    let timerId: number | undefined;
    let consecutive304 = 0;

    const getNextDelayMs = () => {
      const hasActive = activeOrdersCountRef.current > 0;
      const base = hasActive ? 15000 : 30000;
      const step = Math.min(consecutive304, 2);
      return Math.min(base * Math.pow(2, step), 60000);
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (typeof document !== 'undefined' && document.hidden) return;
      timerId = window.setTimeout(runDeltaCheck, getNextDelayMs());
    };

    const runDeltaCheck = async () => {
      if (cancelled || (typeof document !== 'undefined' && document.hidden)) return;
      const delta = await dbService.fetchDeliveryPartnerLiveStatus(etagRef.current);
      if (delta.etag) etagRef.current = delta.etag;

      if (!delta.notModified) {
        consecutive304 = 0;
        await loadPartnerOrders();
      } else {
        consecutive304 += 1;
      }
      scheduleNext();
    };

    const onVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        if (timerId !== undefined) window.clearTimeout(timerId);
        return;
      }
      consecutive304 = 0;
      runDeltaCheck();
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    scheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [isPartnerLoggedIn, loadPartnerOrders]);

  const handleSendLoginOtp = async () => {
    const cleanPhone = loginPhone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setAuthError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setAuthError(null);
    const res = await dbService.sendOtp(cleanPhone);
    if (!res.success) {
      setAuthError(res.error || 'Could not send OTP. Please try Password Login or call 9476088111.');
      return;
    }
    setLoginOtpSent(true);
    setLoginDevOtp(res.devOtp || null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setKycStatusCard(null);

    const cleanPhone = loginPhone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      setAuthError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await dbService.loginDeliveryPartner({
        phone: cleanPhone,
        ...(loginMethod === 'otp' ? { otp: loginOtp.trim() } : { password: loginPassword }),
      });

      if (res.success && res.user) {
        syncSessionUser(res.user);
        setPartner(res.partner || null);
        return;
      }

      if (res.verificationStatus) {
        setKycStatusCard({
          status: res.verificationStatus,
          name: res.partner?.name,
          phone: res.partner?.phone || cleanPhone,
          aadharNumber: res.partner?.aadharNumber,
          panNumber: res.partner?.panNumber,
          message: res.error || 'KYC verification is pending Admin review.',
        });
      } else {
        setAuthError(res.error || 'Sign in failed.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRegDocUpload = async (
    field: 'photoImage' | 'aadharImage' | 'panImage',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxDim: field === 'photoImage' ? 600 : 900,
        quality: 0.75,
      });
      setRegForm((prev) => ({ ...prev, [field]: compressed }));
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to read image file.');
    }
  };

  const handleStartRegOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const cleanPhone = regForm.phone.replace(/\D/g, '').slice(-10);
    const cleanAadhar = regForm.aadharNumber.replace(/\D/g, '');
    const cleanPan = regForm.panNumber.trim().toUpperCase();

    if (!regForm.name.trim() || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setAuthError('Full name and valid 10-digit Indian mobile number are required.');
      return;
    }
    if (regForm.password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (!/^\d{12}$/.test(cleanAadhar)) {
      setAuthError('Please enter a valid 12-digit Aadhar Card number.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setAuthError('Please enter a valid 10-character PAN Card number (e.g. ABCDE1234F).');
      return;
    }
    if (!regForm.aadharImage || !regForm.panImage) {
      setAuthError('Please upload both your Aadhar Card photo and PAN Card photo for admin verification.');
      return;
    }

    setIsSubmittingReg(true);
    try {
      const otpRes = await dbService.sendOtp(cleanPhone);
      if (!otpRes.success) {
        setAuthError(otpRes.error || 'Failed to send verification OTP to your phone.');
        return;
      }
      setRegDevOtp(otpRes.devOtp || null);
      setRegOtpStep('otp');
    } finally {
      setIsSubmittingReg(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanPhone = regForm.phone.replace(/\D/g, '').slice(-10);
    if (!regOtp.trim()) {
      setAuthError('Please enter the OTP sent to your mobile number.');
      return;
    }

    setIsSubmittingReg(true);
    try {
      const res = await dbService.registerDeliveryPartner({
        name: regForm.name.trim(),
        phone: cleanPhone,
        email: regForm.email.trim(),
        password: regForm.password,
        aadharNumber: regForm.aadharNumber.replace(/\D/g, ''),
        panNumber: regForm.panNumber.trim().toUpperCase(),
        vehicleNumber: regForm.vehicleNumber.trim().toUpperCase(),
        photoImage: regForm.photoImage,
        aadharImage: regForm.aadharImage,
        panImage: regForm.panImage,
        otp: regOtp.trim(),
      });

      if (!res.success) {
        setAuthError(res.error || 'Could not complete KYC registration.');
        return;
      }

      setRegOtpStep('submitted');
    } finally {
      setIsSubmittingReg(false);
    }
  };

  const handleToggleAvailability = async () => {
    if (!partner) return;
    const nextVal = !partner.isAvailable;
    try {
      await dbService.updateDeliveryPartnerAvailability(nextVal);
      setPartner((prev) => (prev ? { ...prev, isAvailable: nextVal } : prev));
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update online status.');
    }
  };

  const handleUpdateOrderStage = async (ord: Order, status: 'out_for_delivery' | 'delivered') => {
    if (status === 'delivered') {
      const ok = await showConfirm({
        title: 'Confirm Order Delivered',
        message: `Mark Order #${ord.id} for ${ord.customerName} as DELIVERED?`,
        confirmText: 'Mark Delivered',
      });
      if (!ok) return;
    }
    setUpdatingOrderId(ord.id);
    try {
      await dbService.updateOrderStatus(ord.id, status);
      await loadPartnerOrders();
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // --- PORTAL VIEW WHEN VERIFIED & LOGGED IN ---
  if (isPartnerLoggedIn) {
    const activeOrders = orders.filter((o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled');
    const deliveredOrders = orders.filter((o) => o.orderStatus === 'delivered');
    const todayKey = toLocalDateKey(new Date());
    const todayDelivered = deliveredOrders.filter(
      (o) => toLocalDateKey(o.approvedAt || o.createdAt) === todayKey
    );
    const todayEarnings = todayDelivered.reduce(
      (sum, o) => sum + estimateOrderPayout(o, partner || undefined),
      0
    );
    const totalEarned = deliveredOrders.reduce(
      (sum, o) => sum + estimateOrderPayout(o, partner || undefined),
      0
    );
    const settledAmt = Number(partner?.settledAmount || 0);
    const balanceDue = Math.max(0, totalEarned - settledAmt);

    return (
      <div className="py-8 max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Partner Header */}
        <div className="bg-slate-950 text-white rounded-3xl p-5 sm:p-7 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {partner?.photoImage ? (
              <img
                src={partner.photoImage}
                alt={partner.name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400/60 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-amber-500 text-slate-950 font-black text-xl flex items-center justify-center shrink-0">
                {(partner?.name || user?.name || 'DP').slice(0, 2).toUpperCase()}
              </div>
            )}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Aadhar &amp; PAN Verified Rider</span>
              </span>
              {partner?.vehicleNumber && (
                <span className="font-mono text-[11px] bg-slate-800 text-amber-300 px-2.5 py-0.5 rounded-full border border-slate-700">
                  🛵 {partner.vehicleNumber}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-display">
              {partner?.name || user?.name}
            </h1>
            <p className="text-xs text-slate-400">
              {settings.brandName} Delivery Portal • Registered Mobile: <strong className="text-white">{partner?.phone || user?.phone}</strong>
            </p>
          </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {partner && (
              <button
                type="button"
                onClick={handleToggleAvailability}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
                  partner.isAvailable
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {partner.isAvailable ? '● Online (Ready)' : '○ Offline'}
              </button>
            )}
            <button
              type="button"
              onClick={loadPartnerOrders}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-950/70 hover:bg-red-900 text-red-200 border border-red-800/70 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Partner Daily Deliveries & Payout Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-[11px] font-bold uppercase text-slate-500">Today&apos;s Deliveries</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{todayDelivered.length}</p>
            <p className="text-[11px] text-slate-500">Completed today</p>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
            <p className="text-[11px] font-bold uppercase text-amber-800">Today&apos;s Est. Earnings</p>
            <p className="text-2xl font-black text-amber-950 mt-1">₹{todayEarnings.toFixed(0)}</p>
            <p className="text-[11px] text-amber-700">Rate ₹{partner?.payoutPerDelivery || 35}/delivery</p>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
            <p className="text-[11px] font-bold uppercase text-blue-800">Lifetime Earned</p>
            <p className="text-2xl font-black text-blue-950 mt-1">₹{totalEarned.toFixed(0)}</p>
            <p className="text-[11px] text-blue-700">{deliveredOrders.length} total deliveries</p>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
            <p className="text-[11px] font-bold uppercase text-emerald-800">Amount Payable To You</p>
            <p className="text-2xl font-black text-emerald-950 mt-1">₹{balanceDue.toFixed(0)}</p>
            <p className="text-[11px] text-emerald-700">Settled: ₹{settledAmt.toFixed(0)}</p>
          </div>
        </div>

        {/* Active Assigned Deliveries */}
        <div className="space-y-3">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Bike className="w-5 h-5 text-amber-600" />
            <span>Active Assigned Orders ({activeOrders.length})</span>
          </h2>

          {activeOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-xs space-y-2">
              <PackageCheck className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No active deliveries assigned right now</p>
              <p className="text-xs text-slate-500">
                Keep your status <strong>Online</strong>. When Admin or Store Staff assigns an order, it will appear here with the customer&apos;s Google Maps route.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {activeOrders.map((ord) => {
                const mapUrl = buildGoogleMapsNavigationUrl(
                  ord.deliveryAddress,
                  ord.deliveryLat,
                  ord.deliveryLng
                );
                const isCodUnpaid = ord.paymentMethod === 'cod' && ord.paymentStatus !== 'paid';

                return (
                  <div
                    key={ord.id}
                    className="bg-white rounded-3xl p-5 border-2 border-amber-300 shadow-md space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold bg-slate-900 text-white px-2.5 py-1 rounded-xl">
                          {ord.id}
                        </span>
                        <h3 className="text-base font-black text-slate-900">{ord.customerName}</h3>
                        <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-blue-600 text-white">
                          {ord.orderStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${ord.customerPhone}`}
                          className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs px-3.5 py-2 rounded-xl shadow-xs"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call {ord.customerPhone}</span>
                        </a>
                      </div>
                    </div>

                    {/* Customer Address & Live Google Maps Button */}
                    <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-[11px] font-extrabold uppercase text-blue-900 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-red-600" />
                          <span>Customer Delivery Location</span>
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-slate-900">{ord.deliveryAddress}</p>
                        {ord.deliveryLat && ord.deliveryLng && (
                          <p className="text-[11px] font-mono text-emerald-700 font-bold">
                            Live GPS Pin: {Number(ord.deliveryLat).toFixed(6)}, {Number(ord.deliveryLng).toFixed(6)}
                          </p>
                        )}
                      </div>

                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs px-4 py-3 rounded-xl shadow-md flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <Navigation className="w-4 h-4" />
                        <span>Navigate in Google Maps</span>
                      </a>
                    </div>

                    {/* Items & Payment Alert */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                        <p className="text-[10px] font-extrabold uppercase text-slate-400 mb-1">Order Items</p>
                        <p className="font-semibold text-slate-800">
                          {ord.items.map((i) => `${i.quantity}x ${i.product.name}${i.cheeseBurst ? ' (+Cheese)' : ''}`).join(', ')}
                        </p>
                        {ord.orderNotes && (
                          <p className="text-amber-900 font-bold italic mt-1">Note: {ord.orderNotes}</p>
                        )}
                      </div>

                      <div
                        className={`p-3 rounded-2xl border flex items-center justify-between ${
                          isCodUnpaid
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        }`}
                      >
                        <div>
                          <p className="text-[10px] font-extrabold uppercase">Payment to Collect</p>
                          <p className="text-lg font-black">
                            {isCodUnpaid ? `₹${ord.totalAmount} CASH` : '₹0 (PAID ONLINE)'}
                          </p>
                        </div>
                        <Banknote className="w-6 h-6 opacity-70" />
                      </div>
                    </div>

                    {/* Rider Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      {ord.orderStatus !== 'out_for_delivery' && (
                        <button
                          type="button"
                          disabled={updatingOrderId === ord.id}
                          onClick={() => handleUpdateOrderStage(ord, 'out_for_delivery')}
                          className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition disabled:opacity-60"
                        >
                          🛵 Picked Up &amp; Out For Delivery
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={updatingOrderId === ord.id}
                        onClick={() => handleUpdateOrderStage(ord, 'delivered')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl shadow transition flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Mark Order Delivered</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Completed Deliveries */}
        {deliveredOrders.length > 0 && (
          <div className="space-y-3 pt-4">
            <h3 className="text-sm font-black text-slate-700 uppercase tracking-wider">
              Completed Deliveries ({deliveredOrders.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {deliveredOrders.map((ord) => (
                <div key={ord.id} className="bg-white rounded-2xl p-4 border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{ord.id}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-black bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                        <IndianRupee className="w-2.5 h-2.5" />
                        <span>Est. Payout: ₹{estimateOrderPayout(ord, partner || undefined)}</span>
                      </span>
                      <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        DELIVERED
                      </span>
                    </div>
                  </div>
                  <p className="font-bold text-slate-800">{ord.customerName} • Order ₹{ord.totalAmount}</p>
                  <p className="text-slate-500 truncate">{ord.deliveryAddress}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- LOGIN / KYC ONBOARDING GATE ---
  return (
    <div className="py-10 max-w-2xl mx-auto px-4 sm:px-6 space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center mx-auto shadow-md">
            <Bike className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 font-display">
            {settings.brandName} Delivery Partner Portal
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            Delivery partners must authenticate their mobile number and get Aadhar &amp; PAN Card KYC verified by Admin before accessing assigned orders &amp; live Google Maps routes.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl text-xs font-extrabold">
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              setAuthError(null);
            }}
            className={`py-2.5 rounded-xl transition ${
              authTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Verified Partner Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('register');
              setAuthError(null);
              setKycStatusCard(null);
            }}
            className={`py-2.5 rounded-xl transition ${
              authTab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Register with Aadhar &amp; PAN
          </button>
        </div>

        {authError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3.5 rounded-2xl flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {kycStatusCard && (
          <div
            className={`p-4 rounded-2xl border space-y-2 text-xs ${
              kycStatusCard.status === 'rejected'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-black uppercase text-[11px]">
              <Clock className="w-4 h-4" />
              <span>KYC Verification Status: {kycStatusCard.status}</span>
            </div>
            <p className="font-semibold">{kycStatusCard.message}</p>
            <div className="bg-white/80 rounded-xl p-2.5 border border-black/5 font-mono text-[11px] space-y-0.5">
              {kycStatusCard.name && <p>Partner: {kycStatusCard.name} ({kycStatusCard.phone})</p>}
              {kycStatusCard.aadharNumber && <p>Aadhar: {kycStatusCard.aadharNumber}</p>}
              {kycStatusCard.panNumber && <p>PAN: {kycStatusCard.panNumber}</p>}
            </div>
          </div>
        )}

        {authTab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600">Sign In Method:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('password');
                    setAuthError(null);
                  }}
                  className={`px-3 py-1 rounded-lg font-bold border ${
                    loginMethod === 'password'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('otp');
                    setAuthError(null);
                  }}
                  className={`px-3 py-1 rounded-lg font-bold border ${
                    loginMethod === 'otp'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Phone OTP
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Registered Mobile Number *</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="w-full text-xs font-mono pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {loginMethod === 'password' ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password *</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full text-xs pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleSendLoginOtp}
                  className="w-full bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold py-2.5 rounded-xl text-xs border border-amber-300 transition flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{loginOtpSent ? 'Resend OTP to Mobile' : 'Send OTP to Mobile Number'}</span>
                </button>
                {loginOtpSent && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Enter OTP *</label>
                    <input
                      type="text"
                      required
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter OTP code"
                      className="w-full text-xs font-mono px-4 py-3 rounded-xl border border-slate-200"
                    />
                    {loginDevOtp && (
                      <p className="text-[11px] text-emerald-700 font-bold mt-1">
                        Dev Mode OTP: {loginDevOtp}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full bg-slate-950 hover:bg-slate-800 text-amber-400 font-black py-3.5 rounded-2xl text-sm shadow-lg transition disabled:opacity-60"
            >
              {isLoggingIn ? 'Checking Verification & Signing In...' : 'Sign In to Delivery Portal'}
            </button>
          </form>
        ) : regOtpStep === 'submitted' ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-6 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h3 className="text-lg font-black text-slate-900">KYC Documents Submitted!</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your mobile number is authenticated and your <strong>Aadhar</strong> &amp; <strong>PAN Card</strong> details have been sent to the Admin Verification Desk. Once verified, you can sign in to view assigned orders and live customer Google Maps locations.
            </p>
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setLoginPhone(regForm.phone);
                setRegOtpStep('details');
              }}
              className="bg-slate-900 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
            >
              Go to Partner Sign In
            </button>
          </div>
        ) : regOtpStep === 'otp' ? (
          <form onSubmit={handleCompleteRegistration} className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950">
              <p className="font-bold flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-amber-700" />
                <span>Phone Authentication Required</span>
              </p>
              <p className="mt-1 text-slate-700">
                Enter the OTP sent to <strong>{regForm.phone}</strong> to verify your mobile number and submit your Aadhar &amp; PAN documents.
              </p>
              {regDevOtp && (
                <p className="mt-1 text-emerald-700 font-mono font-bold">Dev Mode OTP: {regDevOtp}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">OTP Code *</label>
                <button
                  type="button"
                  disabled={isSubmittingReg}
                  onClick={handleStartRegOtp as any}
                  className="text-[11px] font-bold text-amber-700 hover:underline disabled:opacity-50"
                >
                  Resend OTP
                </button>
              </div>
              <input
                type="text"
                required
                value={regOtp}
                onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter OTP"
                className="w-full text-sm font-mono font-bold px-4 py-3 rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRegOtpStep('details')}
                className="px-4 py-3 rounded-xl text-xs font-bold bg-slate-100 text-slate-700"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmittingReg}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-xs shadow-lg disabled:opacity-60"
              >
                {isSubmittingReg ? 'Submitting KYC...' : 'Verify Phone & Submit Aadhar / PAN KYC'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleStartRegOtp} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="As on Aadhar Card"
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number (For OTP) *</label>
                <input
                  type="tel"
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                  placeholder="10-digit mobile"
                  className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Aadhar Card Number (12 digits) *</label>
                <input
                  type="text"
                  required
                  value={regForm.aadharNumber}
                  onChange={(e) => setRegForm((p) => ({ ...p, aadharNumber: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                  placeholder="123456789012"
                  className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">PAN Card Number *</label>
                <input
                  type="text"
                  required
                  value={regForm.panNumber}
                  onChange={(e) => setRegForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase().slice(0, 10) }))}
                  placeholder="ABCDE1234F"
                  className="w-full text-xs font-mono uppercase px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Registration No.</label>
                <input
                  type="text"
                  value={regForm.vehicleNumber}
                  onChange={(e) => setRegForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                  placeholder="e.g. AN-01-X-1234"
                  className="w-full text-xs font-mono uppercase px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Create Portal Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regForm.password}
                  onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Min 6 characters"
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-100/70 cursor-pointer text-center">
                <Camera className="w-5 h-5 text-amber-700" />
                <span className="text-xs font-bold text-slate-800">
                  {regForm.photoImage ? '✓ Your Photo Uploaded' : 'Upload Profile Photo'}
                </span>
                <span className="text-[10px] text-slate-500">Shown in partner report</span>
                <input type="file" accept="image/*" onChange={(e) => handleRegDocUpload('photoImage', e)} className="hidden" />
              </label>

              <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-amber-50 cursor-pointer text-center">
                <FileText className="w-5 h-5 text-amber-600" />
                <span className="text-xs font-bold text-slate-800">
                  {regForm.aadharImage ? '✓ Aadhar Card Uploaded' : 'Upload Aadhar Card Photo *'}
                </span>
                <span className="text-[10px] text-slate-500">Auto-compressed for quick upload</span>
                <input type="file" accept="image/*" onChange={(e) => handleRegDocUpload('aadharImage', e)} className="hidden" />
              </label>

              <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-amber-50 cursor-pointer text-center">
                <Upload className="w-5 h-5 text-amber-600" />
                <span className="text-xs font-bold text-slate-800">
                  {regForm.panImage ? '✓ PAN Card Uploaded' : 'Upload PAN Card Photo *'}
                </span>
                <span className="text-[10px] text-slate-500">Auto-compressed for quick upload</span>
                <input type="file" accept="image/*" onChange={(e) => handleRegDocUpload('panImage', e)} className="hidden" />
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmittingReg}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-black py-3.5 rounded-2xl text-sm shadow-lg transition disabled:opacity-60"
            >
              {isSubmittingReg ? 'Sending OTP...' : 'Continue & Verify Mobile Number via OTP'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default DeliveryPartnerPage;
