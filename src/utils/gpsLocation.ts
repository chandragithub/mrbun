export interface DetectedLocation {
  pincode: string;
  area?: string;
  city?: string;
  state?: string;
  formattedAddress?: string;
  lat?: number;
  lon?: number;
  source: 'gps' | 'ip' | 'manual' | 'profile';
}

export function buildGoogleMapsNavigationUrl(
  address: string,
  lat?: number | null,
  lng?: number | null
): string {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address || '')}&travelmode=driving`;
}

export function buildOrderDispatchShareText(order: {
  id: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderNotes?: string;
  items: Array<{ quantity: number; product?: { name?: string }; cheeseBurst?: boolean }>;
}, brandName = 'Mr Bun & Brew'): string {
  const mapUrl = buildGoogleMapsNavigationUrl(
    order.deliveryAddress,
    order.deliveryLat,
    order.deliveryLng
  );
  const itemsList = (order.items || [])
    .map((i) => `• ${i.quantity}x ${i.product?.name || 'Item'}${i.cheeseBurst ? ' (+Cheese)' : ''}`)
    .join('\n');
  const paymentNote =
    order.paymentMethod === 'cod' && order.paymentStatus !== 'paid'
      ? `COLLECT CASH ON DELIVERY: ₹${order.totalAmount}`
      : `PREPAID (${order.paymentMethod.toUpperCase()}): ₹${order.totalAmount}`;

  return [
    `*${brandName} — Delivery Dispatch #${order.id}*`,
    ``,
    `*Customer:* ${order.customerName}`,
    `*Phone:* ${order.customerPhone}`,
    `*Delivery Address:* ${order.deliveryAddress}`,
    order.deliveryLat && order.deliveryLng
      ? `*Live GPS Pin:* ${Number(order.deliveryLat).toFixed(6)}, ${Number(order.deliveryLng).toFixed(6)}`
      : null,
    ``,
    `*Items:*`,
    itemsList,
    order.orderNotes ? `\n*Note:* ${order.orderNotes}` : null,
    ``,
    `*Payment:* ${paymentNote}`,
    ``,
    `*Google Maps Live Navigation:*`,
    mapUrl,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export const LOCATION_STORAGE_KEY = 'mrbun_detected_location';

export function resolveApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const isCapacitorOrNative =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port !== '5173'));

  const base =
    (import.meta.env.VITE_API_URL as string) ||
    (isCapacitorOrNative ? 'https://mrbun.ceansystech.workers.dev' : '');

  return `${base}${path}`;
}

/** Extracts a valid 6-digit Indian PIN code (handling spaces like "744 105"). */
export function extractIndianPincode(raw?: string | null): string {
  if (!raw) return '';
  const normalized = String(raw).replace(/(\d{3})\s+(\d{3})/g, '$1$2');
  const match = normalized.match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

export function formatDetectedAddress(loc: Partial<DetectedLocation>): string {
  if (loc.formattedAddress) return loc.formattedAddress;
  const parts = [
    loc.area,
    loc.city && loc.city !== loc.area ? loc.city : '',
    loc.state,
  ]
    .filter(Boolean)
    .join(', ');
  if (!parts) return loc.pincode || '';
  return `${parts}${loc.pincode ? ` - ${loc.pincode}` : ''}`;
}

export interface GpsPositionResult {
  ok: boolean;
  lat?: number;
  lon?: number;
  reason?: 'unsupported' | 'denied' | 'timeout' | 'unavailable';
  errorMessage?: string;
}

function getPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Gets device coordinates with automatic accuracy fallback
 * (retries high-accuracy if low-accuracy times out or fails, and vice versa).
 */
export async function detectGpsPosition(): Promise<GpsPositionResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      errorMessage: 'GPS is not supported on this device. Please enter your 6-digit pin code.',
    };
  }

  try {
    const pos = await getPositionOnce({
      enableHighAccuracy: false,
      timeout: 9000,
      maximumAge: 180000,
    });
    return { ok: true, lat: pos.coords.latitude, lon: pos.coords.longitude };
  } catch (err1: any) {
    if (err1?.code === 1) {
      return {
        ok: false,
        reason: 'denied',
        errorMessage:
          'Location permission is blocked. Allow location access in browser settings or enter your pin code below.',
      };
    }

    // Retry with high accuracy on timeout or unavailable
    try {
      const pos2 = await getPositionOnce({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      });
      return { ok: true, lat: pos2.coords.latitude, lon: pos2.coords.longitude };
    } catch (err2: any) {
      if (err2?.code === 1) {
        return {
          ok: false,
          reason: 'denied',
          errorMessage:
            'Location permission is blocked. Allow location access in browser settings or enter your pin code below.',
        };
      }
      if (err2?.code === 3) {
        return {
          ok: false,
          reason: 'timeout',
          errorMessage:
            'GPS signal timed out. Please try again or enter your 6-digit pin code manually.',
        };
      }
      return {
        ok: false,
        reason: 'unavailable',
        errorMessage:
          'Could not read device location right now. Please enter your 6-digit pin code manually.',
      };
    }
  }
}

/**
 * Resolves coordinates -> PIN code & address using Worker proxy (/api/location/reverse),
 * falling back cleanly to BigDataCloud & Nominatim if needed.
 */
export async function reverseGeocodeCoordinates(
  lat: number,
  lon: number
): Promise<DetectedLocation | null> {
  // 1. Primary: Server-side reverse proxy (valid User-Agent + D1 zone matcher + CF fallback)
  try {
    const res = await fetch(
      resolveApiUrl(`/api/location/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`)
    );
    if (res.ok) {
      const data = await res.json();
      const pin = extractIndianPincode(data?.pincode);
      if (pin || data?.area || data?.city) {
        return {
          pincode: pin,
          area: data?.area || '',
          city: data?.city || '',
          state: data?.state || '',
          formattedAddress: data?.formattedAddress || '',
          lat,
          lon,
          source: 'gps',
        };
      }
    }
  } catch {}

  // 2. Client Fallback: BigDataCloud (CORS-friendly) + Nominatim
  try {
    const [bdcRes, nomRes] = await Promise.allSettled([
      fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
          lat
        )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lon)}&zoom=16&addressdetails=1`
      ).then((r) => (r.ok ? r.json() : null)),
    ]);

    const bdc: any = bdcRes.status === 'fulfilled' ? bdcRes.value : null;
    const nom: any = nomRes.status === 'fulfilled' ? nomRes.value : null;
    const addr = nom?.address || {};

    const pin =
      extractIndianPincode(addr.postcode) ||
      extractIndianPincode(bdc?.postcode) ||
      extractIndianPincode(nom?.display_name);

    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.village ||
      bdc?.locality ||
      addr.town ||
      addr.city_district ||
      '';
    const city = addr.city || addr.town || bdc?.city || addr.state_district || '';
    const state = addr.state || bdc?.principalSubdivision || '';

    if (!pin && !area && !city) return null;

    const loc: DetectedLocation = {
      pincode: pin,
      area: area || city,
      city: city || area,
      state,
      lat,
      lon,
      source: 'gps',
    };
    loc.formattedAddress = formatDetectedAddress(loc);
    return loc;
  } catch {
    return null;
  }
}
