import { OrderStatus } from '../types';

export interface OrderStatusDelta {
  id: string;
  orderStatus: OrderStatus;
  approvedAt?: string;
  assignedPartnerId?: string;
  assignedPartnerName?: string;
  assignedPartnerPhone?: string;
  updatedAt?: string;
}

export interface LiveStatusResponse {
  notModified: boolean;
  etag?: string;
  orders?: OrderStatusDelta[];
}

export interface OrderStatusDisplayMeta {
  title: string;
  message: string;
  badgeColor: string;
  emoji: string;
  isTerminal: boolean;
}

export const ORDER_STATUS_DISPLAY: Record<OrderStatus, OrderStatusDisplayMeta> = {
  pending: {
    title: 'Order Placed',
    message: 'Awaiting confirmation from the kitchen owner.',
    badgeColor: 'bg-amber-500 text-slate-950',
    emoji: '🕒',
    isTerminal: false,
  },
  confirmed: {
    title: 'Order Confirmed by Owner!',
    message: 'Your order is approved and sent straight to the kitchen.',
    badgeColor: 'bg-emerald-500 text-white',
    emoji: '✅',
    isTerminal: false,
  },
  received: {
    title: 'Ticket Received',
    message: 'Kitchen desk has received your order ticket.',
    badgeColor: 'bg-emerald-500 text-white',
    emoji: '🧾',
    isTerminal: false,
  },
  preparing: {
    title: 'Kitchen Preparing Now!',
    message: 'Chef is grilling patties & tossing fresh ingredients.',
    badgeColor: 'bg-orange-500 text-white',
    emoji: '👨‍🍳',
    isTerminal: false,
  },
  baking: {
    title: 'Baking Fresh!',
    message: 'Your sourdough crust & cheesy bun are in the oven.',
    badgeColor: 'bg-orange-500 text-white',
    emoji: '🔥',
    isTerminal: false,
  },
  ready: {
    title: 'Fresh & Packed Ready!',
    message: 'Your hot food is packed and ready for pickup/dispatch.',
    badgeColor: 'bg-teal-500 text-white',
    emoji: '🛍️',
    isTerminal: false,
  },
  out_for_delivery: {
    title: 'Out for Delivery!',
    message: 'Your delivery rider is on the way with your hot meal.',
    badgeColor: 'bg-blue-600 text-white',
    emoji: '🛵',
    isTerminal: false,
  },
  delivered: {
    title: 'Delivered Fresh!',
    message: 'Enjoy your meal from Mr Bun & Brew!',
    badgeColor: 'bg-emerald-600 text-white',
    emoji: '🎉',
    isTerminal: true,
  },
  cancelled: {
    title: 'Order Cancelled',
    message: 'This order was cancelled. Any paid amount will be refunded.',
    badgeColor: 'bg-red-600 text-white',
    emoji: '⚠️',
    isTerminal: true,
  },
};

export const isTerminalOrderStatus = (status?: OrderStatus): boolean =>
  status === 'delivered' || status === 'cancelled';

const CHANNEL_NAME = 'mrbun-customer-order-sync';
const EVENT_NAME = 'mrbun-customer-order-status';
const LEADER_KEY = 'mrbun_order_sync_leader';
const LEADER_TTL_MS = 12000;

function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('mrbun_auth_token_v1') ||
    localStorage.getItem('mrbun_token') ||
    localStorage.getItem('mrbun_auth_token')
  );
}

function resolveEndpoint(path: string): string {
  const isCapacitorOrNative =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port !== '5173'));

  const base =
    (import.meta.env.VITE_API_URL as string) ||
    (isCapacitorOrNative ? 'https://mrbun.ceansystech.workers.dev' : '');

  return `${base}${path}`;
}

/**
 * Queries the lightweight ETag delta endpoint (/api/orders/live-status).
 * Returns 304 Not Modified (0 bytes body) when order statuses have not changed.
 */
export async function fetchOrderLiveStatuses(options: {
  email?: string;
  phone?: string;
  orderIds?: string[];
  etag?: string;
}): Promise<LiveStatusResponse> {
  const params = new URLSearchParams();
  if (options.email) params.set('email', options.email);
  if (options.phone) params.set('phone', options.phone);
  if (options.orderIds && options.orderIds.length > 0) {
    params.set('ids', options.orderIds.join(','));
  }

  const url = resolveEndpoint(`/api/orders/live-status?${params.toString()}`);
  const token = getStoredAuthToken();

  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.etag) {
    headers['If-None-Match'] = `"${options.etag.replace(/^"|"$/g, '')}"`;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    window.clearTimeout(timeoutId);

    if (res.status === 304) {
      const tag = res.headers.get('ETag')?.replace(/^"|"$/g, '') || options.etag;
      return { notModified: true, etag: tag };
    }

    if (!res.ok) {
      return { notModified: true, etag: options.etag };
    }

    const data = await res.json();
    const headerTag = res.headers.get('ETag')?.replace(/^"|"$/g, '');
    return {
      notModified: false,
      etag: data?.etag || headerTag || options.etag,
      orders: Array.isArray(data?.orders) ? data.orders : [],
    };
  } catch {
    window.clearTimeout(timeoutId);
    return { notModified: true, etag: options.etag };
  }
}

/**
 * Broadcasts specific order status updates across all open tabs on the same device
 * and triggers in-app reactive UI listeners without needing a page refresh.
 */
export function emitOrderStatusDeltas(deltas: OrderStatusDelta[]): void {
  if (!deltas || deltas.length === 0 || typeof window === 'undefined') return;

  window.dispatchEvent(new CustomEvent<OrderStatusDelta[]>(EVENT_NAME, { detail: deltas }));

  if ('BroadcastChannel' in window) {
    try {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: 'status-deltas', deltas });
      bc.close();
    } catch {}
  }
}

/** Emits a signal when the customer places a new order so active monitoring wakes immediately. */
export function notifyNewOrderPlaced(order: OrderStatusDelta): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OrderStatusDelta>('mrbun-customer-order-placed', { detail: order }));
  if ('BroadcastChannel' in window) {
    try {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: 'order-placed', order });
      bc.close();
    } catch {}
  }
}

/** Subscribes to live order status deltas from both same-tab and cross-tab BroadcastChannel. */
export function subscribeOrderStatusDeltas(
  onDeltas: (deltas: OrderStatusDelta[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleWindowEvent = (e: Event) => {
    const custom = e as CustomEvent<OrderStatusDelta[]>;
    if (Array.isArray(custom.detail) && custom.detail.length > 0) {
      onDeltas(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, handleWindowEvent);

  let bc: BroadcastChannel | null = null;
  if ('BroadcastChannel' in window) {
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (msg) => {
        if (msg.data?.type === 'status-deltas' && Array.isArray(msg.data.deltas)) {
          onDeltas(msg.data.deltas);
        }
      };
    } catch {}
  }

  return () => {
    window.removeEventListener(EVENT_NAME, handleWindowEvent);
    if (bc) {
      try {
        bc.close();
      } catch {}
    }
  };
}

/**
 * Lightweight leader election via localStorage lease so only ONE open browser tab
 * per customer device performs network delta checks while all other tabs stay synced via BroadcastChannel.
 */
export function tryAcquireSyncLeaderLock(tabId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const now = Date.now();
    const raw = localStorage.getItem(LEADER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id: string; expiresAt: number };
      if (parsed.id !== tabId && parsed.expiresAt > now) {
        return false;
      }
    }
    localStorage.setItem(
      LEADER_KEY,
      JSON.stringify({ id: tabId, expiresAt: now + LEADER_TTL_MS })
    );
    return true;
  } catch {
    return true;
  }
}

export function releaseSyncLeaderLock(tabId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(LEADER_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { id: string };
    if (parsed.id === tabId) {
      localStorage.removeItem(LEADER_KEY);
    }
  } catch {}
}

/** Soft, brief 2-note chime for customer order status notifications. */
export async function playCustomerStatusChime(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') {
      ctx.close().catch(() => {});
      return;
    }

    const now = ctx.currentTime;
    [659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.11 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.28);
    });

    window.setTimeout(() => ctx.close().catch(() => {}), 700);
  } catch {}
}
