import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BellRing, Volume2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { dbService } from '../services/db';
import {
  startContinuousOrderAlarm,
  stopOrderAlertSound,
  unlockOrderAlertAudio,
} from '../utils/orderAlertAudio';

interface IncomingOrderAlert {
  id: string;
  title: string;
  subtitle: string;
  totalCount: number;
  blockedByBrowser: boolean;
}

const ACTIVE_POLL_INTERVAL_MS = 5000;
const IDLE_POLL_INTERVAL_MS = 10000;

export const GlobalOrderAlertMonitor: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();

  const [incomingAlert, setIncomingAlert] = useState<IncomingOrderAlert | null>(null);

  const isPrivilegedDevice =
    isAuthenticated &&
    (user?.role === 'admin' ||
      user?.role === 'owner' ||
      user?.email === 'admin@mrbun.in');

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const hasPendingRef = useRef(false);
  const pollCountRef = useRef(0);

  // Unlock Web AudioContext on the first user gesture anywhere in the app
  useEffect(() => {
    if (!isPrivilegedDevice) return;

    const handleGesture = () => {
      unlockOrderAlertAudio().then((unlocked) => {
        if (unlocked) {
          window.removeEventListener('pointerdown', handleGesture);
          window.removeEventListener('keydown', handleGesture);
          window.removeEventListener('touchstart', handleGesture);
        }
      });
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
      window.removeEventListener('touchstart', handleGesture);
    };
  }, [isPrivilegedDevice]);

  // Immediately sync alarm if admin toggles Mute/Sound Type/Volume in settings
  useEffect(() => {
    if (!isPrivilegedDevice || !hasPendingRef.current) {
      if (!isPrivilegedDevice || settings.orderAlertEnabled === false) {
        stopOrderAlertSound();
      }
      return;
    }

    if (settings.orderAlertEnabled === false) {
      stopOrderAlertSound();
      return;
    }

    startContinuousOrderAlarm(
      settings.orderAlertSound || 'classic_chime',
      settings.orderAlertVolume ?? 85,
      settings.orderAlertCustomSoundUrl,
      (blocked) => {
        setIncomingAlert((prev) => (prev ? { ...prev, blockedByBrowser: blocked } : prev));
      }
    );
  }, [
    isPrivilegedDevice,
    settings.orderAlertEnabled,
    settings.orderAlertSound,
    settings.orderAlertVolume,
    settings.orderAlertCustomSoundUrl,
  ]);

  useEffect(() => {
    if (!isPrivilegedDevice) {
      hasPendingRef.current = false;
      stopOrderAlertSound();
      setIncomingAlert(null);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let lastPendingIdsSig = '';

    const checkPendingOrders = async (notifyAdminPage = false) => {
      if (cancelled) return;
      try {
        pollCountRef.current += 1;
        if (pollCountRef.current % 6 === 0) {
          dbService.fetchSettingsFromD1().catch(() => {});
        }

        const [orders, parties] = await Promise.all([
          dbService.getAllOrders(),
          dbService.getAllPartyOrders(),
        ]);
        if (cancelled) return;

        const pendingOrders = orders.filter((o) => o.orderStatus === 'pending');
        const pendingParties = parties.filter((p) => p.status === 'pending');
        const totalPending = pendingOrders.length + pendingParties.length;
        const nextSig = [
          ...pendingOrders.map((o) => o.id),
          ...pendingParties.map((p) => p.id),
        ].join(',');

        if (nextSig !== lastPendingIdsSig) {
          lastPendingIdsSig = nextSig;
          if (notifyAdminPage) {
            window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
          }
        }

        // Stop ringing IMMEDIATELY once every pending order & party booking is accepted or rejected
        if (totalPending === 0) {
          hasPendingRef.current = false;
          stopOrderAlertSound();
          setIncomingAlert(null);
          return;
        }

        hasPendingRef.current = true;
        const currentSettings = settingsRef.current;

        if (currentSettings.orderAlertEnabled !== false) {
          startContinuousOrderAlarm(
            currentSettings.orderAlertSound || 'classic_chime',
            currentSettings.orderAlertVolume ?? 85,
            currentSettings.orderAlertCustomSoundUrl,
            (blocked) => {
              setIncomingAlert((prev) =>
                prev ? { ...prev, blockedByBrowser: blocked } : prev
              );
            }
          );
        } else {
          stopOrderAlertSound();
        }

        const latestOrder = pendingOrders[0];
        const latestParty = pendingParties[0];

        const title = latestOrder
          ? totalPending > 1
            ? `${totalPending} Orders Awaiting Approval!`
            : `Incoming Order #${latestOrder.id}`
          : totalPending > 1
          ? `${totalPending} Party Requests Awaiting Approval!`
          : `Party Request #${latestParty?.id}`;

        const subtitle = latestOrder
          ? `${latestOrder.customerName} • ₹${latestOrder.totalAmount} (${latestOrder.deliveryType === 'pickup' ? 'Takeaway' : 'Delivery'})`
          : `${latestParty?.fullName} • ${latestParty?.guestCount} guests • ₹${latestParty?.budgetEstimate}`;

        setIncomingAlert((prev) => ({
          id: latestOrder?.id || latestParty?.id || `${Date.now()}`,
          title,
          subtitle,
          totalCount: totalPending,
          blockedByBrowser: prev?.blockedByBrowser ?? false,
        }));
      } catch {
        // Silent retry on transient network errors
      }
    };

    const scheduleNext = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (cancelled) return;
      const delay = hasPendingRef.current ? ACTIVE_POLL_INTERVAL_MS : IDLE_POLL_INTERVAL_MS;
      timerId = window.setTimeout(async () => {
        if (document.visibilityState !== 'hidden') {
          await checkPendingOrders(true);
        }
        scheduleNext();
      }, delay);
    };

    checkPendingOrders(false).then(() => scheduleNext());

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPendingOrders(true).then(() => scheduleNext());
      }
    };
    const handleAdminAction = () => {
      checkPendingOrders(false).then(() => scheduleNext());
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('mrbun-admin-action-completed', handleAdminAction);
    window.addEventListener('mrbun-customer-order-placed', handleAdminAction);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('mrbun-admin-action-completed', handleAdminAction);
      window.removeEventListener('mrbun-customer-order-placed', handleAdminAction);
      stopOrderAlertSound();
    };
  }, [isPrivilegedDevice]);

  if (!isPrivilegedDevice || !incomingAlert) return null;

  const handleEnableOrReplay = async () => {
    await unlockOrderAlertAudio();
    await startContinuousOrderAlarm(
      settings.orderAlertSound || 'classic_chime',
      settings.orderAlertVolume ?? 85,
      settings.orderAlertCustomSoundUrl,
      (blocked) => {
        setIncomingAlert((prev) => (prev ? { ...prev, blockedByBrowser: blocked } : null));
      }
    );
  };

  const handleOpenAdmin = () => {
    if (location.pathname !== '/admin') {
      navigate('/admin');
    } else {
      window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));
    }
  };

  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed top-16 right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] max-w-sm bg-slate-950 text-white border-2 border-red-500 rounded-2xl shadow-2xl p-3.5 sm:p-4 animate-in slide-in-from-top duration-300"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 animate-bounce">
          <BellRing className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-black text-amber-300 truncate">
            {incomingAlert.title}
          </p>
          <p className="text-xs text-slate-200 font-semibold truncate mt-0.5">
            {incomingAlert.subtitle}
          </p>
          <p className="text-[11px] text-amber-200/90 mt-0.5 font-semibold">
            🔔 Ringing until accepted or rejected ({incomingAlert.totalCount} pending)
          </p>

          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            {location.pathname !== '/admin' && (
              <button
                type="button"
                onClick={handleOpenAdmin}
                className="inline-flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black px-3 py-1.5 rounded-xl transition"
              >
                <span>Review Order</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {incomingAlert.blockedByBrowser && (
              <button
                type="button"
                onClick={handleEnableOrReplay}
                className="inline-flex items-center gap-1 text-[11px] font-black px-3 py-1.5 rounded-xl border bg-emerald-500 text-slate-950 border-emerald-300 animate-pulse transition"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Tap to Start Sound</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
