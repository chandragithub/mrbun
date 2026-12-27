import { DeliveryPartner, Order } from '../types';
import { buildOrderDispatchShareText } from './gpsLocation';

export const DEFAULT_DELIVERY_PAYOUT_PER_ORDER = 35;

export interface RankedDeliveryPartner extends DeliveryPartner {
  activeOrderCount: number;
  dispatchScore: number;
  isRecommended: boolean;
}

export interface DailyDeliveryLineItem {
  orderId: string;
  dateKey: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  orderStatus: string;
  paymentMethod: string;
  paymentStatus: string;
  orderTotal: number;
  deliveryFeeCharged: number;
  estimatedPayout: number;
  partnerId: string;
  partnerName: string;
  partnerPhone: string;
  partnerPhoto?: string;
}

export interface PartnerPerformanceReport {
  partner: DeliveryPartner;
  rank: number;
  rankScore: number;
  payoutRate: number;
  totalDeliveredCount: number;
  totalActiveCount: number;
  totalCancelledCount: number;
  completionRate: number;
  totalOrderValueDelivered: number;
  codCollectedAmount: number;
  dailyDeliveredCount: number;
  dailyOrderValue: number;
  dailyEstimatedPayout: number;
  totalEarnedAmount: number;
  settledAmount: number;
  balancePayable: number;
  dailyDeliveries: DailyDeliveryLineItem[];
  allDeliveredOrders: DailyDeliveryLineItem[];
}

const IN_FLIGHT_STATUSES = new Set([
  'pending',
  'confirmed',
  'received',
  'preparing',
  'baking',
  'ready',
  'out_for_delivery',
]);

/** Convert ISO timestamp into YYYY-MM-DD in local/IST calendar day. */
export function toLocalDateKey(isoOrDate?: string | Date): string {
  if (!isoOrDate) return '';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) {
    return typeof isoOrDate === 'string' ? isoOrDate.slice(0, 10) : '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Estimate rider payout for a single order (uses custom partner rate if higher, else customer delivery fee if positive, else ₹35). */
export function estimateOrderPayout(order: Order, partner?: DeliveryPartner): number {
  const rate = Number(partner?.payoutPerDelivery ?? 0);
  if (rate > 0) return rate;
  const fee = Number(order.deliveryFee ?? 0);
  return fee > 0 ? fee : DEFAULT_DELIVERY_PAYOUT_PER_ORDER;
}

/**
 * Least-Loaded Availability-Weighted Greedy Dispatch Algorithm (O(N + M)).
 * Ranks verified delivery partners so online riders with the fewest active orders
 * appear first for instant 1-click assignment or auto-dispatch.
 */
export function rankVerifiedPartners(
  partners: DeliveryPartner[],
  orders: Order[]
): RankedDeliveryPartner[] {
  const activeCounts = new Map<string, number>();
  for (const ord of orders) {
    if (ord.assignedPartnerId && IN_FLIGHT_STATUSES.has(ord.orderStatus)) {
      activeCounts.set(
        ord.assignedPartnerId,
        (activeCounts.get(ord.assignedPartnerId) || 0) + 1
      );
    }
  }

  const verified = partners.filter((p) => p.verificationStatus === 'verified');
  const scored: RankedDeliveryPartner[] = verified.map((p) => {
    const activeOrderCount = activeCounts.get(p.id) || 0;
    const dispatchScore = (p.isAvailable ? 1000 : 0) - activeOrderCount * 100;
    return {
      ...p,
      activeOrderCount,
      dispatchScore,
      isRecommended: false,
    };
  });

  scored.sort((a, b) => {
    if (b.dispatchScore !== a.dispatchScore) {
      return b.dispatchScore - a.dispatchScore;
    }
    return a.name.localeCompare(b.name);
  });

  if (scored.length > 0 && scored[0].isAvailable) {
    scored[0].isRecommended = true;
  }

  return scored;
}

/**
 * Builds daily delivery logs, total amount payable, performance ranking, and overall reports
 * for every delivery partner in O(P + M log M).
 */
export function buildDeliveryPartnerReports(
  partners: DeliveryPartner[],
  orders: Order[],
  selectedDateKey: string
): {
  partnerReports: PartnerPerformanceReport[];
  dailyDeliveriesAll: DailyDeliveryLineItem[];
} {
  const partnerById = new Map<string, DeliveryPartner>();
  for (const p of partners) partnerById.set(p.id, p);

  const buckets = new Map<
    string,
    {
      delivered: Order[];
      active: Order[];
      cancelled: Order[];
    }
  >();

  for (const p of partners) {
    buckets.set(p.id, { delivered: [], active: [], cancelled: [] });
  }

  const dailyDeliveriesAll: DailyDeliveryLineItem[] = [];

  for (const ord of orders) {
    if (!ord.assignedPartnerId) continue;
    const bucket = buckets.get(ord.assignedPartnerId);
    const partner = partnerById.get(ord.assignedPartnerId);
    if (!bucket || !partner) continue;

    if (ord.orderStatus === 'delivered') {
      bucket.delivered.push(ord);
    } else if (ord.orderStatus === 'cancelled') {
      bucket.cancelled.push(ord);
    } else {
      bucket.active.push(ord);
    }

    const dateKey = toLocalDateKey(ord.approvedAt || ord.createdAt);
    if (!selectedDateKey || dateKey === selectedDateKey) {
      if (ord.orderStatus !== 'cancelled') {
        dailyDeliveriesAll.push({
          orderId: ord.id,
          dateKey,
          createdAt: ord.createdAt,
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          deliveryAddress: ord.deliveryAddress,
          orderStatus: ord.orderStatus,
          paymentMethod: ord.paymentMethod,
          paymentStatus: ord.paymentStatus,
          orderTotal: Number(ord.totalAmount || 0),
          deliveryFeeCharged: Number(ord.deliveryFee || 0),
          estimatedPayout: estimateOrderPayout(ord, partner),
          partnerId: partner.id,
          partnerName: partner.name,
          partnerPhone: partner.phone,
          partnerPhoto: partner.photoImage,
        });
      }
    }
  }

  dailyDeliveriesAll.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const unsorted: PartnerPerformanceReport[] = partners.map((partner) => {
    const bucket = buckets.get(partner.id) || { delivered: [], active: [], cancelled: [] };
    const payoutRate =
      Number(partner.payoutPerDelivery || 0) > 0
        ? Number(partner.payoutPerDelivery)
        : DEFAULT_DELIVERY_PAYOUT_PER_ORDER;

    const toLineItem = (ord: Order): DailyDeliveryLineItem => ({
      orderId: ord.id,
      dateKey: toLocalDateKey(ord.approvedAt || ord.createdAt),
      createdAt: ord.createdAt,
      customerName: ord.customerName,
      customerPhone: ord.customerPhone,
      deliveryAddress: ord.deliveryAddress,
      orderStatus: ord.orderStatus,
      paymentMethod: ord.paymentMethod,
      paymentStatus: ord.paymentStatus,
      orderTotal: Number(ord.totalAmount || 0),
      deliveryFeeCharged: Number(ord.deliveryFee || 0),
      estimatedPayout: estimateOrderPayout(ord, partner),
      partnerId: partner.id,
      partnerName: partner.name,
      partnerPhone: partner.phone,
      partnerPhoto: partner.photoImage,
    });

    const allDeliveredOrders = bucket.delivered
      .map(toLineItem)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const dailyDeliveries = dailyDeliveriesAll.filter((d) => d.partnerId === partner.id);
    const dailyDeliveredItems = dailyDeliveries.filter((d) => d.orderStatus === 'delivered');

    const totalDeliveredCount = bucket.delivered.length;
    const totalActiveCount = bucket.active.length;
    const totalCancelledCount = bucket.cancelled.length;
    const totalAttempted = totalDeliveredCount + totalCancelledCount;
    const completionRate =
      totalAttempted > 0 ? Math.round((totalDeliveredCount / totalAttempted) * 100) : 100;

    const totalOrderValueDelivered = bucket.delivered.reduce(
      (sum, o) => sum + Number(o.totalAmount || 0),
      0
    );
    const codCollectedAmount = bucket.delivered
      .filter((o) => o.paymentMethod === 'cod')
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

    const totalEarnedAmount = allDeliveredOrders.reduce((sum, d) => sum + d.estimatedPayout, 0);
    const dailyOrderValue = dailyDeliveries.reduce((sum, d) => sum + d.orderTotal, 0);
    const dailyEstimatedPayout = dailyDeliveredItems.reduce(
      (sum, d) => sum + d.estimatedPayout,
      0
    );

    const settledAmount = Number(partner.settledAmount || 0);
    const balancePayable = Math.max(0, totalEarnedAmount - settledAmount);

    const verifiedBonus = partner.verificationStatus === 'verified' ? 500 : 0;
    const onlineBonus = partner.isAvailable ? 50 : 0;
    const rankScore =
      verifiedBonus +
      onlineBonus +
      totalDeliveredCount * 100 +
      dailyDeliveredItems.length * 25 +
      Math.round(totalOrderValueDelivered * 0.02) -
      totalCancelledCount * 40;

    return {
      partner,
      rank: 0,
      rankScore,
      payoutRate,
      totalDeliveredCount,
      totalActiveCount,
      totalCancelledCount,
      completionRate,
      totalOrderValueDelivered,
      codCollectedAmount,
      dailyDeliveredCount: dailyDeliveredItems.length,
      dailyOrderValue,
      dailyEstimatedPayout,
      totalEarnedAmount,
      settledAmount,
      balancePayable,
      dailyDeliveries,
      allDeliveredOrders,
    };
  });

  unsorted.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    if (b.totalDeliveredCount !== a.totalDeliveredCount) {
      return b.totalDeliveredCount - a.totalDeliveredCount;
    }
    return a.partner.name.localeCompare(b.partner.name);
  });

  unsorted.forEach((rep, idx) => {
    rep.rank = idx + 1;
  });

  return {
    partnerReports: unsorted,
    dailyDeliveriesAll,
  };
}

/**
 * Opens WhatsApp with a pre-formatted dispatch message containing order items,
 * customer phone, payment due, and live Google Maps navigation link.
 */
export function openWhatsAppOrderDispatch(
  order: Order,
  partnerPhone?: string,
  brandName = 'Mr Bun & Brew'
): void {
  const text = buildOrderDispatchShareText(order, brandName);
  const digits = String(partnerPhone || order.assignedPartnerPhone || '')
    .replace(/\D/g, '')
    .slice(-10);
  const waUrl =
    digits.length === 10
      ? `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
}
