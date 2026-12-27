import { DeliveryPartner, Order } from '../types';
import { buildOrderDispatchShareText } from './gpsLocation';

export interface RankedDeliveryPartner extends DeliveryPartner {
  activeOrderCount: number;
  dispatchScore: number;
  isRecommended: boolean;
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
