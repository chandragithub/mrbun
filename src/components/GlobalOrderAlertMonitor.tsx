import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BellRing, Volume2, X, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { dbService } from '../services/db';
import { playOrderAlertSound, unlockOrderAlertAudio } from '../utils/orderAlertAudio';

interface IncomingOrderAlert {
  id: string;
  title: string;
  subtitle: string;
  totalCount: number;
  blockedByBrowser: boolean;
}

const POLL_INTERVAL_MS = 10000;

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

  const initializedRef = useRef(false);
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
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

  useEffect(() => {
    if (!isPrivilegedDevice) {
      initializedRef.current = false;
      seenPendingIdsRef.current.clear();
      setIncomingAlert(null);
      return;
    }

    let cancelled = false;

    const checkForNewOrders = async () => {
      if (cancelled) return;
      try {
        pollCountRef.current += 1;
        // Periodically sync latest alert sound & volume settings across logged-in admin/owner devices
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

        const currentKeys = new Set<string>([
          ...pendingOrders.map((o) => `order:${o.id}`),
          ...pendingParties.map((p) => `party:${p.id}`),
        ]);

        if (!initializedRef.current) {
          seenPendingIdsRef.current = currentKeys;
          initializedRef.current = true;
          return;
        }

        const newOrders = pendingOrders.filter(
          (o) => !seenPendingIdsRef.current.has(`order:${o.id}`)
        );
        const newParties = pendingParties.filter(
          (p) => !seenPendingIdsRef.current.has(`party:${p.id}`)
        );

        seenPendingIdsRef.current = currentKeys;

        if (newOrders.length === 0 && newParties.length === 0) return;

        window.dispatchEvent(new CustomEvent('mrbun-orders-updated'));

        const currentSettings = settingsRef.current;
        const soundEnabled = currentSettings.orderAlertEnabled !== false;
        let blockedByBrowser = false;

        if (soundEnabled) {
          const result = await playOrderAlertSound(
            currentSettings.orderAlertSound || 'classic_chime',
            currentSettings.orderAlertVolume ?? 85,
            currentSettings.orderAlertCustomSoundUrl
          );
          blockedByBrowser = result.blockedByBrowser;
        }

        const latestOrder = newOrders[0];
        const latestParty = newParties[0];
        const totalNew = newOrders.length + newParties.length;

        const title =
          latestOrder
            ? totalNew > 1
              ? `${totalNew} New Incoming Orders!`
              : `New Order #${latestOrder.id}`
            : totalNew > 1
            ? `${totalNew} New Party Requests!`
            : `New Party Request #${latestParty?.id}`;

        const subtitle = latestOrder
          ? `${latestOrder.customerName} • ₹${latestOrder.totalAmount} (${latestOrder.deliveryType === 'pickup' ? 'Takeaway' : 'Delivery'})`
          : `${latestParty?.fullName} • ${latestParty?.guestCount} guests • ₹${latestParty?.budgetEstimate}`;

        setIncomingAlert({
          id: `${Date.now()}`,
          title,
          subtitle,
          totalCount: pendingOrders.length + pendingParties.length,
          blockedByBrowser,
        });
      } catch {
        // Silent retry on transient network errors
      }
    };

    checkForNewOrders();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        checkForNewOrders();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForNewOrders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isPrivilegedDevice]);

  // Auto-hide toast banner after 30s if left untouched
  useEffect(() => {
    if (!incomingAlert) return;
    const timer = window.setTimeout(() => {
      setIncomingAlert(null);
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [incomingAlert]);

  if (!isPrivilegedDevice || !incomingAlert) return null;

  const handleEnableOrReplay = async () => {
    await unlockOrderAlertAudio();
    const res = await playOrderAlertSound(
      settings.orderAlertSound || 'classic_chime',
      settings.orderAlertVolume ?? 85,
      settings.orderAlertCustomSoundUrl
    );
    if (!res.blockedByBrowser) {
      setIncomingAlert((prev) => (prev ? { ...prev, blockedByBrowser: false } : null));
    }
  };

  const handleOpenAdmin = () => {
    setIncomingAlert(null);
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
      className="fixed top-16 right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] max-w-sm bg-slate-950 text-white border-2 border-amber-400 rounded-2xl shadow-2xl p-3.5 sm:p-4 animate-in slide-in-from-top duration-300"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 animate-bounce">
          <BellRing className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-black text-amber-300 truncate">
              {incomingAlert.title}
            </p>
            <button
              type="button"
              onClick={() => setIncomingAlert(null)}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 shrink-0"
              aria-label="Dismiss order notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-200 font-semibold truncate mt-0.5">
            {incomingAlert.subtitle}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {incomingAlert.totalCount} total awaiting approval
          </p>

          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            {location.pathname !== '/admin' && (
              <button
                type="button"
                onClick={handleOpenAdmin}
                className="inline-flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black px-3 py-1.5 rounded-xl transition"
              >
                <span>Open Admin Desk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleEnableOrReplay}
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition ${
                incomingAlert.blockedByBrowser
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300 animate-pulse'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-200 border-slate-700'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>
                {incomingAlert.blockedByBrowser ? 'Tap to Enable Sound' : 'Replay Sound'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
