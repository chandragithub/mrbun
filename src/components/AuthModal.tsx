import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  X, Lock, Mail, User as UserIcon, Phone, MapPin, 
  Sparkles, CheckCircle2, ShieldCheck, ArrowRight, 
  RotateCcw, Eye, EyeOff, KeyRound, Smartphone, AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  initMsg91CustomWidget,
  sendMsg91Otp,
  verifyMsg91Otp,
  retryMsg91Otp,
} from '../utils/msg91Widget';

const isLocalDevelopment = 
  (typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || 
     window.location.hostname === '127.0.0.1' || 
     window.location.hostname.endsWith('.local'))) || 
  Boolean((import.meta as any).env?.DEV);

export const AuthModal: React.FC = () => {
  const { 
    isAuthModalOpen, 
    closeAuthModal, 
    login, 
    sendOtp, 
    register, 
    authModalMode 
  } = useAuth();
  const { settings } = useSettings();
  const requireOtp = settings.requireOtpVerification !== false;
  
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>(
    location.pathname === '/create_account' ? 'register' : (authModalMode || 'login')
  );
  
  // Registration States
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  // Login & Forgot Password States (Password Login only)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotMode, setForgotMode] = useState<false | 'phone' | 'otp'>(false);
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotOtpProvider, setForgotOtpProvider] = useState<'widget' | 'server'>('widget');
  const [forgotResendCountdown, setForgotResendCountdown] = useState(0);
  const [forgotDevOtp, setForgotDevOtp] = useState<string | null>(null);
  const [verifiedResetToken, setVerifiedResetToken] = useState<string | null>(null);

  // Status & Feedback
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync mode with parent prop when modal opens
  useEffect(() => {
    if (authModalMode) {
      setMode(authModalMode);
      setForgotMode(false);
      setVerifiedResetToken(null);
      setError(null);
      setSuccessMsg(null);
    }
  }, [authModalMode, isAuthModalOpen]);

  // Countdown timer for Registration OTP resend
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (resendCountdown > 0) {
      timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  // Countdown timer for Forgot Password OTP resend
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (forgotResendCountdown > 0) {
      timer = setTimeout(() => setForgotResendCountdown(forgotResendCountdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [forgotResendCountdown]);

  const verifyTokenWithServer = async (accessToken: string, phoneVal: string) => {
    const res = await fetch('/api/auth/verify-msg91-widget', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accessToken,
        phone: phoneVal,
        ...(mode === 'register'
          ? {
              name: name.trim(),
              email: email.trim(),
              address: address.trim(),
              password,
            }
          : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.token) {
      throw new Error(data.error || 'OTP verification failed on server. Please retry.');
    }
    localStorage.setItem('mrbun_token', data.token);
    localStorage.setItem('mrbun_user', JSON.stringify(data.user));
    closeAuthModal();
    navigate('/', { replace: true });
    window.location.href = '/';
  };

  useEffect(() => {
    const shouldInitReg = mode === 'register' && regStep === 'form';
    const shouldInitForgot = mode === 'login' && forgotMode === 'phone';
    if (isAuthModalOpen && (shouldInitReg || shouldInitForgot)) {
      const raf = requestAnimationFrame(() => {
        initMsg91CustomWidget({
          captchaRenderId: 'msg91-captcha-container',
          onSuccess: async (accessToken) => {
            // Only auto-complete registration when in registration flow;
            // Forgot Password verifies & submits explicitly inside its form handler.
            if (mode !== 'register') return;
            try {
              await verifyTokenWithServer(accessToken, phone);
            } catch (err: any) {
              setError(err?.message || 'OTP verification failed.');
              setIsSubmitting(false);
            }
          },
          onError: (msg) => {
            setError(msg);
            setIsSubmitting(false);
          },
        }).catch(() => {});
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isAuthModalOpen, mode, regStep, forgotMode]);

  if (!isAuthModalOpen) return null;

  // Clean phone string to 10 digits
  const sanitizePhone = (raw: string) => raw.replace(/\D/g, '').slice(-10);

  // ===================== REGISTRATION FLOW =====================
  // Step 1: Validate inputs and trigger MSG91 OTP
  const handleInitiateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanPhone = sanitizePhone(phone);
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!password || password.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (!requireOtp) {
        const res = await register(
          name.trim(),
          cleanPhone,
          password,
          email.trim(),
          address.trim(),
          ''
        );
        if (res.success) {
          setSuccessMsg('Account registered successfully! Welcome to Mr Bun & Brew.');
          setTimeout(() => {
            closeAuthModal();
          }, 600);
        } else {
          setError(res.error || 'Registration failed. Please check your details.');
        }
        return;
      }

      const checkRes = await fetch(`/api/auth/check-phone?phone=${cleanPhone}`);
      const checkData = await checkRes.json().catch(() => ({}));
      if (checkData?.exists) {
        setError('This mobile number is already registered. Please Sign In instead.');
        setIsSubmitting(false);
        return;
      }

      await sendMsg91Otp(cleanPhone);
      setRegStep('otp');
      setResendCountdown(30);
      setSuccessMsg(`OTP sent to +91 ${cleanPhone} via SMS`);
    } catch (err: any) {
      setError(err?.message || 'Error communicating with SMS service.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Verify OTP and Register user in Cloudflare D1
  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanPhone = sanitizePhone(phone);
    if (!otp.trim()) {
      setError('Please enter the verification OTP code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const accessToken = await verifyMsg91Otp(otp.trim());
      if (accessToken) {
        await verifyTokenWithServer(accessToken, cleanPhone);
      } else {
        setError('Invalid OTP code. Please enter the correct code.');
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired OTP code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend Registration OTP
  const handleResendRegOtp = async () => {
    if (resendCountdown > 0) return;
    setError(null);
    setIsSubmitting(true);
    const cleanPhone = sanitizePhone(phone);
    try {
      await retryMsg91Otp(null);
      setResendCountdown(30);
      setSuccessMsg(`A new OTP has been sent to +91 ${cleanPhone}`);
    } catch (err: any) {
      setError('Could not resend OTP. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ===================== LOGIN & FORGOT PASSWORD FLOW =====================
  // Password Login
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!loginIdentifier.trim()) {
      setError('Please enter your mobile phone number or email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await login(loginIdentifier.trim(), loginPassword);
      if (res.success) {
        setSuccessMsg('Logged in successfully!');
        const stayOnCurrentRoute = ['/mart', '/parties', '/orders', '/admin'].includes(location.pathname);
        setTimeout(() => {
          closeAuthModal();
          if (!stayOnCurrentRoute) {
            navigate('/', { replace: true });
          }
        }, 350);
      } else {
        setError(res.error || 'Invalid login credentials. Please verify your phone/email and password.');
      }
    } catch (err: any) {
      setError('Unable to log in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot Password: Step 1 (Send Reset OTP via MSG91 widget with server OTP fallback)
  const handleSendForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setForgotDevOtp(null);
    setVerifiedResetToken(null);

    const clean = sanitizePhone(forgotPhone);
    if (clean.length !== 10 || !/^[6-9]\d{9}$/.test(clean)) {
      setError('Please enter a valid 10-digit registered mobile number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const checkRes = await fetch(`/api/auth/check-phone?phone=${clean}`);
      const chk = await checkRes.json().catch(() => ({}));
      if (!checkRes.ok) {
        setError('Unable to verify mobile number right now. Please contact system admin or call 9476088111.');
        return;
      }
      if (!chk?.exists) {
        setError('No account found with this mobile number. Please contact system admin or call 9476088111.');
        return;
      }

      // Try MSG91 Widget first; if unavailable/timed out, fall back to server /api/auth/send-otp
      try {
        await sendMsg91Otp(clean);
        setForgotOtpProvider('widget');
        setForgotMode('otp');
        setForgotResendCountdown(30);
        setSuccessMsg(`Reset OTP sent to +91 ${clean}`);
        return;
      } catch {
        const serverRes = await sendOtp(clean);
        if (serverRes.success) {
          setForgotOtpProvider('server');
          setForgotDevOtp(serverRes.devOtp || null);
          setForgotMode('otp');
          setForgotResendCountdown(30);
          setSuccessMsg(serverRes.message || `Reset OTP sent to +91 ${clean}`);
          return;
        }
        setError('Unable to send reset OTP right now. Please contact system admin or call 9476088111.');
      }
    } catch {
      setError('Unable to send reset OTP right now. Please contact system admin or call 9476088111.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot Password: Resend OTP
  const handleResendForgotOtp = async () => {
    if (forgotResendCountdown > 0) return;
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    const clean = sanitizePhone(forgotPhone);
    try {
      if (forgotOtpProvider === 'widget') {
        try {
          await retryMsg91Otp(null);
          setForgotResendCountdown(30);
          setSuccessMsg(`A new reset OTP has been sent to +91 ${clean}`);
          return;
        } catch {
          const serverRes = await sendOtp(clean);
          if (serverRes.success) {
            setForgotOtpProvider('server');
            setForgotDevOtp(serverRes.devOtp || null);
            setForgotResendCountdown(30);
            setSuccessMsg(serverRes.message || `A new reset OTP has been sent to +91 ${clean}`);
            return;
          }
        }
      } else {
        const serverRes = await sendOtp(clean);
        if (serverRes.success) {
          setForgotDevOtp(serverRes.devOtp || null);
          setForgotResendCountdown(30);
          setSuccessMsg(serverRes.message || `A new reset OTP has been sent to +91 ${clean}`);
          return;
        }
      }
      setError('Could not resend OTP. Please contact system admin or call 9476088111.');
    } catch {
      setError('Could not resend OTP. Please contact system admin or call 9476088111.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Forgot Password: Step 2 (Verify OTP & Update Password)
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const clean = sanitizePhone(forgotPhone);
    const cleanOtp = forgotOtp.trim();
    if (!cleanOtp || cleanOtp.length < 4) {
      setError('Please enter the verification OTP sent to your mobile.');
      return;
    }
    if (forgotNewPassword.length < 8 || !/[A-Za-z]/.test(forgotNewPassword) || !/\d/.test(forgotNewPassword)) {
      setError('New password must be at least 8 characters and include both letters and numbers.');
      return;
    }

    setIsSubmitting(true);
    try {
      let payload: Record<string, string> = {
        phone: clean,
        newPassword: forgotNewPassword,
      };

      if (forgotOtpProvider === 'widget') {
        let token = verifiedResetToken;
        if (!token) {
          token = await verifyMsg91Otp(cleanOtp);
          if (!token) {
            setError('Invalid or expired OTP. Please try again, or contact system admin / call 9476088111.');
            return;
          }
          setVerifiedResetToken(token);
        }
        payload.accessToken = token;
      } else {
        payload.otp = cleanOtp;
      }

      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to reset password.';
        setError(`${msg} If the problem persists, please contact system admin or call 9476088111.`);
        return;
      }

      setSuccessMsg('Password reset successfully! You can now sign in with your new password.');
      setForgotMode(false);
      setLoginIdentifier(clean);
      setLoginPassword('');
      setForgotOtp('');
      setForgotNewPassword('');
      setForgotDevOtp(null);
      setVerifiedResetToken(null);
    } catch (err: any) {
      setError(`${err?.message || 'Invalid or expired OTP.'} Please try again, or contact system admin / call 9476088111.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
      <div 
        className="relative bg-white w-full max-w-md max-h-[94vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden border border-amber-200 animate-in fade-in zoom-in-95 duration-200 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 p-4 sm:p-5 text-white text-center relative shrink-0">
          <button
            onClick={closeAuthModal}
            className="absolute top-3.5 right-3.5 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full transition"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-center gap-2 mb-1">
            <img 
              src="/logo.png" 
              alt="Mr Bun & Brew Logo" 
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain bg-white rounded-xl p-1 shadow-md"
            />
            <div className="text-left">
              <h2 className="text-lg sm:text-xl font-black tracking-tight leading-tight">Welcome to Mr Bun &amp; Brew</h2>
            </div>
          </div>
          <p className="text-xs text-amber-100 mt-1 max-w-xs mx-auto">
            {mode === 'register' 
              ? 'Create your account with SMS-verified mobile number & enjoy fast ordering!' 
              : 'Sign in to track orders, save party menus & enjoy exclusive deals!'}
          </p>

          {/* Mode Switcher Tabs */}
          <div className="flex bg-black/25 p-1 rounded-xl mt-3 max-w-xs mx-auto text-xs font-bold border border-white/10">
            <button
              type="button"
              onClick={() => { setMode('login'); setForgotMode(false); setError(null); setSuccessMsg(null); navigate('/signin', { replace: true }); }}
              className={`flex-1 py-1.5 rounded-lg transition ${
                mode === 'login' ? 'bg-white text-amber-900 shadow-sm' : 'text-amber-100 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setRegStep('form'); setForgotMode(false); setError(null); setSuccessMsg(null); navigate('/create_account', { replace: true }); }}
              className={`flex-1 py-1.5 rounded-lg transition ${
                mode === 'register' ? 'bg-white text-amber-900 shadow-sm' : 'text-amber-100 hover:text-white'
              }`}
            >
              New Account
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* Feedback Alerts */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-2xl flex items-start gap-2.5 animate-in slide-in-from-top-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1 font-semibold space-y-1">
                <div>{error}</div>
                {error.includes('9476088111') && (
                  <a
                    href="tel:9476088111"
                    className="inline-flex items-center gap-1 text-red-800 underline font-bold hover:text-red-950"
                  >
                    <Phone className="w-3 h-3" />
                    <span>Call System Admin: 9476088111</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-3 rounded-2xl flex items-start gap-2.5 animate-in slide-in-from-top-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-semibold">{successMsg}</div>
            </div>
          )}

          {/* ========================================================= */}
          {/* ================= NEW ACCOUNT REGISTRATION ============== */}
          {/* ========================================================= */}
          {mode === 'register' && (
            <>
              {regStep === 'form' ? (
                <form onSubmit={handleInitiateRegistration} className="space-y-3.5">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Chandra Sekhar"
                        className="w-full text-xs pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                        required
                      />
                    </div>
                  </div>

                  {/* Mobile Phone Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Mobile Phone Number <span className="text-red-500">*</span></span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3 flex items-center gap-1 text-slate-500 font-bold text-xs pointer-events-none select-none border-r border-slate-200 pr-2">
                        <span>🇮🇳 +91</span>
                      </div>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9876543210 (10 digits)"
                        className="w-full text-xs pl-20 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-mono font-bold tracking-wider"
                        required
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      We will verify this phone number via instant SMS verification before creating your account.
                    </p>
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Password <span className="text-red-500">*</span></span>
                      <span className="text-[10px] text-slate-400">Min. 4 characters</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create your account password"
                        className="w-full text-xs pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Optional Details Collapsible Toggle */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOptionalFields(!showOptionalFields)}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1"
                    >
                      <span>{showOptionalFields ? '− Hide optional details' : '+ Add Email & Delivery Address (Optional)'}</span>
                    </button>

                    {showOptionalFields && (
                      <div className="mt-2 space-y-3 p-3 bg-amber-50/50 rounded-2xl border border-amber-200/60 animate-in fade-in">
                        {/* Optional Email */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Email Address (Optional)
                          </label>
                          <div className="relative">
                            <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="e.g. foodie@example.com"
                              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                            />
                          </div>
                        </div>

                        {/* Optional Address */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Delivery Address (Optional)
                          </label>
                          <div className="relative">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="e.g. Venkat Villa, Flat 402, Park Street"
                              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Primary CTA */}
                  <div id="msg91-captcha-container" className="my-2 flex justify-center" />
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold py-3 px-4 rounded-xl text-xs sm:text-sm shadow-md transition disabled:opacity-50 mt-3 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <RotateCcw className="w-4 h-4 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify Mobile &amp; Register</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                /* Registration OTP Verification Step */
                <form onSubmit={handleVerifyAndRegister} className="space-y-4 animate-in fade-in slide-in-from-right-4">
                  <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-center space-y-1.5">
                    <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-700 flex items-center justify-center mx-auto">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-black text-amber-950">Authenticate Phone Number</h3>
                    <p className="text-xs text-slate-600">
                      Enter the 4-digit OTP code sent via SMS to{' '}
                      <span className="font-bold font-mono text-slate-900">+91 {sanitizePhone(phone)}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setRegStep('form')}
                      className="text-[11px] font-bold text-amber-700 hover:underline"
                    >
                      ← Change Phone Number
                    </button>
                  </div>

                  {/* OTP Input Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 text-center">
                      4-Digit OTP Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="• • • •"
                      className="w-full text-center text-2xl font-mono font-black tracking-widest py-3 px-4 rounded-2xl border-2 border-amber-300 focus:border-amber-600 focus:outline-none bg-amber-50/20"
                      autoFocus
                      required
                    />
                  </div>

                  {/* Development / Demo Hint Helper (Rendered ONLY on local development) */}
                  {isLocalDevelopment && devOtp && (
                    <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <KeyRound className="w-4 h-4 text-amber-600" />
                        <span>Demo OTP: <strong>{devOtp}</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtp(devOtp)}
                        className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-2.5 py-1 rounded-lg text-[11px] transition shadow-xs"
                      >
                        Auto Fill
                      </button>
                    </div>
                  )}

                  {/* Resend OTP Timer & Button */}
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="text-slate-500">Didn&apos;t receive SMS?</span>
                    {resendCountdown > 0 ? (
                      <span className="text-slate-400 font-mono font-semibold">
                        Resend in {resendCountdown}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendRegOtp}
                        disabled={isSubmitting}
                        className="font-bold text-amber-700 hover:underline flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Resend OTP</span>
                      </button>
                    )}
                  </div>

                  {/* Confirm CTA */}
                  <button
                    type="submit"
                    disabled={isSubmitting || !otp.trim()}
                    className="w-full bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-extrabold py-3 px-4 rounded-xl text-xs sm:text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <RotateCcw className="w-4 h-4 animate-spin" />
                        <span>Verifying &amp; Registering...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Verify OTP &amp; Complete Registration</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </>
          )}

          {/* ========================================================= */}
          {/* ===================== SIGN IN (LOGIN) =================== */}
          {/* ========================================================= */}
          {mode === 'login' && (
            <div className="space-y-4">
              {/* Password Login Method / Forgot Password */}
              {forgotMode ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-900">Reset Password via OTP</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setVerifiedResetToken(null);
                        setForgotDevOtp(null);
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-xs font-bold text-amber-700 hover:underline"
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                  {forgotMode === 'phone' ? (
                    <form onSubmit={handleSendForgotOtp} className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Registered Mobile Phone Number
                        </label>
                        <div className="relative flex items-center">
                          <div className="absolute left-3 flex items-center gap-1 text-slate-500 font-bold text-xs pointer-events-none select-none border-r border-slate-200 pr-2">
                            <span>🇮🇳 +91</span>
                          </div>
                          <input
                            type="tel"
                            value={forgotPhone}
                            onChange={(e) => setForgotPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="9876543210 (10 digits)"
                            className="w-full text-xs pl-20 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-mono font-bold tracking-wider"
                            required
                          />
                        </div>
                      </div>
                      <div id="msg91-captcha-container" className="my-2 flex justify-center" />
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-white font-black py-3 rounded-2xl text-sm disabled:opacity-60 transition flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <RotateCcw className="w-4 h-4 animate-spin" />
                            <span>Sending OTP...</span>
                          </>
                        ) : (
                          <span>Send Reset OTP</span>
                        )}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleResetPassword} className="space-y-3">
                      <div className="bg-amber-50 border border-amber-200 p-3 rounded-2xl text-center space-y-1">
                        <p className="text-xs text-slate-600">
                          Enter the OTP sent to <strong className="font-mono text-slate-900">+91 {sanitizePhone(forgotPhone)}</strong>
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMode('phone');
                            setForgotOtp('');
                            setVerifiedResetToken(null);
                            setForgotDevOtp(null);
                            setError(null);
                            setSuccessMsg(null);
                          }}
                          className="text-[11px] font-bold text-amber-700 hover:underline"
                        >
                          ← Change Phone Number
                        </button>
                      </div>

                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        value={forgotOtp}
                        onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter OTP"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono font-bold tracking-widest text-center focus:outline-none focus:border-amber-500"
                        required
                      />

                      {isLocalDevelopment && forgotDevOtp && (
                        <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <KeyRound className="w-4 h-4 text-amber-600" />
                            <span>Demo OTP: <strong>{forgotDevOtp}</strong></span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setForgotOtp(forgotDevOtp)}
                            className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-2.5 py-1 rounded-lg text-[11px] transition shadow-xs"
                          >
                            Auto Fill
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs px-1">
                        <span className="text-slate-500">Didn&apos;t receive OTP?</span>
                        {forgotResendCountdown > 0 ? (
                          <span className="text-slate-400 font-mono font-semibold">
                            Resend in {forgotResendCountdown}s
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleResendForgotOtp}
                            disabled={isSubmitting}
                            className="font-bold text-amber-700 hover:underline flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Resend OTP</span>
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showForgotPassword ? 'text' : 'password'}
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="New Password (min 8 chars, letters & numbers)"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-amber-500"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPassword(!showForgotPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                          tabIndex={-1}
                        >
                          {showForgotPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-2xl text-sm disabled:opacity-60 transition"
                      >
                        {isSubmitting ? 'Resetting...' : 'Verify OTP & Reset Password'}
                      </button>
                    </form>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-center text-[11px] text-slate-600">
                    Need help resetting your password? Contact system admin or call{' '}
                    <a href="tel:9476088111" className="font-bold text-amber-700 hover:underline">
                      9476088111
                    </a>
                    .
                  </div>
                </div>
              ) : (
                <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Phone Number
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="w-full text-xs pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Password</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your account password"
                        className="w-full text-xs pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold py-3 px-4 rounded-xl text-xs sm:text-sm shadow-md transition disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <RotateCcw className="w-4 h-4 animate-spin" />
                        <span>Signing In...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In &amp; Order</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode('phone');
                        setForgotPhone(/\d/.test(loginIdentifier) ? sanitizePhone(loginIdentifier) : '');
                        setForgotOtp('');
                        setForgotNewPassword('');
                        setVerifiedResetToken(null);
                        setForgotDevOtp(null);
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-xs font-bold text-amber-700 hover:underline"
                    >
                      Forgot Password? Reset via OTP
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
