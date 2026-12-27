import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dbService } from '../services/db';
import { Order, OrderStatus } from '../types';
import {
  ORDER_STATUS_DISPLAY,
  OrderStatusDelta,
  emitOrderStatusDeltas,
  fetchOrderLiveStatuses,
  isTerminalOrderStatus,
  playCustomerStatusChime,
  releaseSyncLeaderLock,
  subscribeOrderStatusDeltas,
  tryAcquireSyncLeaderLock,
} from '../services/orderLiveSync';

interface CustomerOrderStatusMonitorProps {
  onOpenOrder?: (order: Order) => void;
}

interface StatusToastAlert {
  orderId: string;
  status: OrderStatus;
  title: string;
  message: string;
  emoji: string;
  badgeColor: string;
}

const FAST_POLL_MS = 4000;     // 0–5 mins after order placed or last change
const MEDIUM_POLL_MS = 8000;   // 5–20 mins
const SLOW_POLL_MS = 15000;    // 20+ mins
const IDLE_VISIBILITY_THROTTLE_MS = 20000;

export const CustomerOrderStatusMonitor: React.FC<CustomerOrderStatusMonitorProps> = ({
  onOpenOrder,
}) => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [toastAlert, setToastAlert] = useState<StatusToastAlert | null>(null);

  const tabIdRef = useRef<string>(`tab-${Math.random().toString(36).slice(2, 10)}`);
  const knownStatusesRef = useRef<Map<string, OrderStatus>>(new Map());
  const initializedRef = useRef(false);
  const etagRef = useRef<string | undefined>(undefined);
  const hasActiveOrdersRef = useRef(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const lastCheckAtRef = useRef<number>(0);

  const userRef = useRef(user);
  userRef.current = user;

  const triggerStatusNotification = (delta: OrderStatusDelta) => {
    const meta = ORDER_STATUS_DISPLAY[delta.orderStatus] || {
      title: `Order Updated: ${delta.orderStatus}`,
      message: `Order #${delta.id} status is now ${delta.orderStatus}.`,
      badgeColor: 'bg-amber-500 text-slate-950',
      emoji: '🔔',
      isTerminal: false,
    };

    setToastAlert({
      orderId: delta.id,
      status: delta.orderStatus,
      title: `${meta.emoji} ${meta.title}`,
      message: `Order #${delta.id} — ${meta.message}`,
      emoji: meta.emoji,
      badgeColor: meta.badgeColor,
    });

    playCustomerStatusChime();

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`${meta.title} (#${delta.id})`, {
          body: meta.message,
          icon: '/logo.png',
        });
      } catch {}
    }
  };

  // Subscribe to BroadcastChannel / same-device deltas so follower tabs also show instant notifications
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const unsubscribe = subscribeOrderStatusDeltas((deltas) => {
      let newestChanged: OrderStatusDelta | null = null;
      deltas.forEach((d) => {
        const prev = knownStatusesRef.current.get(d.id);
        if (prev && prev !== d.orderStatus) {
          newestChanged = d;
        }
        knownStatusesRef.current.set(d.id, d.orderStatus);
      });

      hasActiveOrdersRef.current = Array.from(knownStatusesRef.current.values()).some(
        (s) => !isTerminalOrderStatus(s)
      );

      if (newestChanged) {
        lastActivityAtRef.current = Date.now();
        triggerStatusNotification(newestChanged);
      }
    });

    return unsubscribe;
  }, [isAuthenticated, user?.id]);

  // Adaptive Conditional ETag Sync Loop (Zero polling when no active orders or tab hidden)
  useEffect(() => {
    if (!isAuthenticated || !user) {
      initializedRef.current = false;
      knownStatusesRef.current.clear();
      etagRef.current = undefined;
      hasActiveOrdersRef.current = false;
      setToastAlert(null);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const computeNextIntervalMs = () => {
      const elapsed = Date.now() - lastActivityAtRef.current;
      if (elapsed < 5 * 60 * 1000) return FAST_POLL_MS;
      if (elapsed < 20 * 60 * 1000) return MEDIUM_POLL_MS;
      return SLOW_POLL_MS;
    };

    const scheduleNext = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (cancelled || !hasActiveOrdersRef.current || document.visibilityState === 'hidden') {
        return;
      }
      timerId = window.setTimeout(async () => {
        await runDeltaSync(false);
        scheduleNext();
      }, computeNextIntervalMs());
    };

    const runDeltaSync = async (force = false) => {
      if (cancelled || !userRef.current) return;
      if (document.visibilityState === 'hidden' && !force) return;

      // Cross-tab leader lock: only 1 tab per device queries Cloudflare when polling
      if (!force && !tryAcquireSyncLeaderLock(tabIdRef.current)) {
        return;
      }

      lastCheckAtRef.current = Date.now();

      const res = await fetchOrderLiveStatuses({
        email: userRef.current.email,
        phone: userRef.current.phone,
        etag: etagRef.current,
      });

      if (cancelled) return;

      if (res.etag) {
        etagRef.current = res.etag;
      }

      // HTTP 304 Not Modified -> 0 bytes parsed, nothing changed!
      if (res.notModified || !res.orders) {
        return;
      }

      const incoming = res.orders;
      if (!initializedRef.current) {
        knownStatusesRef.current.clear();
        incoming.forEach((o) => knownStatusesRef.current.set(o.id, o.orderStatus));
        initializedRef.current = true;
        hasActiveOrdersRef.current = incoming.some((o) => !isTerminalOrderStatus(o.orderStatus));
        return;
      }

      const changedDeltas: OrderStatusDelta[] = [];
      incoming.forEach((o) => {
        const prev = knownStatusesRef.current.get(o.id);
        if (prev !== undefined && prev !== o.orderStatus) {
          changedDeltas.push(o);
        }
        knownStatusesRef.current.set(o.id, o.orderStatus);
      });

      hasActiveOrdersRef.current = Array.from(knownStatusesRef.current.values()).some(
        (s) => !isTerminalOrderStatus(s)
      );

      if (changedDeltas.length > 0) {
        lastActivityAtRef.current = Date.now();
        // Broadcast to all components (OrdersPage, OrderTrackingModal) & all open tabs
        emitOrderStatusDeltas(changedDeltas);
        triggerStatusNotification(changedDeltas[0]);
      }
    };

    // Initial baseline check once at login/mount
    runDeltaSync(true).then(() => {
      scheduleNext();
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const sinceLast = Date.now() - lastCheckAtRef.current;
        if (hasActiveOrdersRef.current || sinceLast >= IDLE_VISIBILITY_THROTTLE_MS) {
          runDeltaSync(true).then(() => scheduleNext());
        } else {
          scheduleNext();
        }
      } else if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const handleNewOrderPlaced = (e: Event) => {
      const order = (e as CustomEvent<OrderStatusDelta>).detail;
      if (order?.id) {
        knownStatusesRef.current.set(order.id, order.orderStatus || 'pending');
        hasActiveOrdersRef.current = true;
        lastActivityAtRef.current = Date.now();
        etagRef.current = undefined;
        scheduleNext();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('mrbun-customer-order-placed', handleNewOrderPlaced);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('mrbun-customer-order-placed', handleNewOrderPlaced);
      releaseSyncLeaderLock(tabIdRef.current);
    };
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (!toastAlert) return;
    const t = window.setTimeout(() => setToastAlert(null), 16000);
    return () => window.clearTimeout(t);
  }, [toastAlert]);

  if (!isAuthenticated || !toastAlert) return null;

  const handleTrackClick = async () => {
    const targetId = toastAlert.orderId;
    setToastAlert(null);
    if (onOpenOrder && user) {
      try {
        const list = await dbService.getUserOrders(user.email || user.phone || user.id);
        const matched = list.find((o) => o.id === targetId);
        if (matched) {
          onOpenOrder(matched);
          return;
        }
      } catch {}
    }
    navigate('/orders');
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] max-w-sm bg-white border-2 border-amber-400 rounded-2xl shadow-2xl p-3.5 sm:p-4 animate-in slide-in-from-bottom duration-300"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-xs ${toastAlert.badgeColor}`}
        >
          <span>{toastAlert.emoji}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
              <Sparkles className="w-2.5 h-2.5" />
              Live Order Update
            </span>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              aria-label="Close status update notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm font-black text-slate-900 mt-1 truncate">
            {toastAlert.title}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
            {toastAlert.message}
          </p>

          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={handleTrackClick}
              className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold px-3 py-1.5 rounded-xl transition shadow-xs"
            >
              <span>Track Live Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
