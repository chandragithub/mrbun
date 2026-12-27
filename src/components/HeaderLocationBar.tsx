import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  X,
  RotateCcw,
  Phone,
  Mail,
  ShieldCheck,
  PartyPopper,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  DetectedLocation,
  LOCATION_STORAGE_KEY,
  detectGpsPosition,
  extractIndianPincode,
  formatDetectedAddress,
  resolveApiUrl,
  reverseGeocodeCoordinates,
} from '../utils/gpsLocation';

export type { DetectedLocation };
export { LOCATION_STORAGE_KEY };

interface DeliveryZone {
  id: string;
  pincode: string;
  area_name: string;
  delivery_fee: number;
  free_delivery_above: number;
  is_active?: number;
}

export const HeaderLocationBar: React.FC = () => {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const { settings } = useSettings();
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [zonesLoaded, setZonesLoaded] = useState(false);

  const [locationState, setLocationState] = useState<DetectedLocation | null>(() => {
    try {
      const saved = localStorage.getItem(LOCATION_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isDetecting, setIsDetecting] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsSuccessNote, setGpsSuccessNote] = useState<string | null>(null);
  const [dismissedNonDeliverablePin, setDismissedNonDeliverablePin] = useState<string | null>(null);

  const pickerRef = useRef<HTMLDivElement>(null);
  const lastAutoLoginUserIdRef = useRef<string | null>(null);
  const zonesRef = useRef<DeliveryZone[]>([]);
  zonesRef.current = zones;

  const saveLocation = (loc: DetectedLocation) => {
    setLocationState(loc);
    setDismissedNonDeliverablePin(null);
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
      window.dispatchEvent(new CustomEvent('mrbun-location-changed', { detail: loc }));
    } catch {}
  };

  // Load live delivery zones
  useEffect(() => {
    let active = true;
    fetch(resolveApiUrl('/api/delivery-zones'))
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.success && Array.isArray(d.zones)) {
          setZones(d.zones.filter((z: DeliveryZone) => z.is_active !== 0));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setZonesLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Close popover on click outside / Escape
  useEffect(() => {
    if (!isPickerOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [isPickerOpen]);

  const resolveZonePinFallback = (loc: DetectedLocation): DetectedLocation => {
    if (loc.pincode) return loc;
    const blob = `${loc.area || ''} ${loc.city || ''}`.toLowerCase();
    const matched = zonesRef.current.find((z) =>
      String(z.area_name || '')
        .toLowerCase()
        .split(/[,/()]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 4)
        .some((token) => blob.includes(token))
    );
    if (matched) {
      const updated = { ...loc, pincode: String(matched.pincode).trim() };
      updated.formattedAddress = formatDetectedAddress(updated);
      return updated;
    }
    return loc;
  };

  const detectViaGps = async (manualTrigger = false): Promise<boolean> => {
    setIsDetecting(true);
    setGpsError(null);
    setGpsSuccessNote(null);

    const posResult = await detectGpsPosition();
    if (!posResult.ok || posResult.lat === undefined || posResult.lon === undefined) {
      if (manualTrigger) {
        setGpsError(
          posResult.errorMessage ||
            'Could not access device GPS. Please enter your 6-digit pin code manually.'
        );
      }
      setIsDetecting(false);
      return false;
    }

    const rawLoc = await reverseGeocodeCoordinates(posResult.lat, posResult.lon);
    const resolvedLoc = rawLoc ? resolveZonePinFallback(rawLoc) : null;

    if (resolvedLoc && resolvedLoc.pincode) {
      saveLocation(resolvedLoc);

      // Automatically update logged-in user's saved profile address when missing pin or triggered manually
      if (isAuthenticated && user) {
        const formattedAddr = formatDetectedAddress(resolvedLoc);
        const existingPin = extractIndianPincode(user.address);
        if (!user.address || !existingPin || (manualTrigger && existingPin !== resolvedLoc.pincode)) {
          updateProfile({ address: formattedAddr }).catch(() => {});
          if (manualTrigger) {
            setGpsSuccessNote(`Location & profile updated to ${resolvedLoc.pincode}`);
          }
        }
      }

      setIsDetecting(false);
      if (manualTrigger && !isAuthenticated) {
        setIsPickerOpen(false);
      }
      return true;
    }

    if (manualTrigger) {
      setGpsError(
        resolvedLoc?.area
          ? `Found "${resolvedLoc.area}", but could not read its 6-digit pin code. Please type your pin code below.`
          : 'Could not determine 6-digit pin code from GPS coordinates. Please enter it manually.'
      );
    }
    setIsDetecting(false);
    return false;
  };

  // Auto-detect on initial mount AND automatically re-detect / update when user logs in
  useEffect(() => {
    const loggedInUserId = isAuthenticated && user ? user.id : null;
    const isFreshLogin = Boolean(loggedInUserId && lastAutoLoginUserIdRef.current !== loggedInUserId);

    if (loggedInUserId) {
      lastAutoLoginUserIdRef.current = loggedInUserId;
    } else {
      lastAutoLoginUserIdRef.current = null;
    }

    // Skip only if we already have a location and this is NOT a fresh user login
    if (locationState?.pincode && !isFreshLogin) return;
    // Preserve explicit manual user choice across login unless they had IP-only fallback
    if (isFreshLogin && locationState?.source === 'manual') return;

    let active = true;

    const autoDetect = async () => {
      setIsDetecting(true);
      try {
        // 1. On fresh login or when permission is already granted, detect exact GPS location & auto-update profile
        let shouldTryGps = isFreshLogin;
        if (!shouldTryGps && typeof navigator !== 'undefined' && navigator.permissions?.query) {
          try {
            const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
            shouldTryGps = perm.state === 'granted';
          } catch {}
        }

        if (shouldTryGps) {
          const gpsOk = await detectViaGps(false);
          if (gpsOk || !active) return;
        }

        // 2. Fallback to pin code stored in logged-in user's saved profile address
        const profilePin = extractIndianPincode(user?.address);
        if (active && profilePin) {
          saveLocation({
            pincode: profilePin,
            area: 'Saved Address',
            formattedAddress: user?.address,
            source: 'profile',
          });
          return;
        }

        // 3. Fallback to Cloudflare Worker edge metadata (no browser prompt needed)
        const res = await fetch(resolveApiUrl('/api/location/detect'));
        const data = await res.json().catch(() => null);
        const cfPin = extractIndianPincode(data?.pincode);
        if (active && cfPin) {
          saveLocation({
            pincode: cfPin,
            area: data?.city || '',
            city: data?.city || '',
            state: data?.region || '',
            source: 'ip',
          });
        }
      } catch {
      } finally {
        if (active) setIsDetecting(false);
      }
    };

    autoDetect();
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.address]);

  const matchedZone = useMemo(() => {
    if (!locationState?.pincode || locationState.pincode.length !== 6) return undefined;
    return zones.find((z) => String(z.pincode).trim() === locationState.pincode);
  }, [zones, locationState?.pincode]);

  const isNonDeliverable = Boolean(
    zonesLoaded &&
      zones.length > 0 &&
      locationState?.pincode &&
      locationState.pincode.length === 6 &&
      !matchedZone
  );

  const showNonDeliverableAlert =
    isNonDeliverable && dismissedNonDeliverablePin !== locationState?.pincode;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualInput.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setGpsError('Please enter a valid 6-digit area pin code.');
      return;
    }
    const zoneMatch = zones.find((z) => String(z.pincode).trim() === clean);
    saveLocation({
      pincode: clean,
      area: zoneMatch?.area_name || '',
      city: zoneMatch ? 'Port Blair' : '',
      source: 'manual',
    });
    setManualInput('');
    setGpsError(null);
    setIsPickerOpen(false);
  };

  return (
    <>
      {/* 1. Top Location Pin Code & Announcement Bar (Visible on Mobile & Desktop) */}
      <div className="bg-gradient-to-r from-amber-700 via-amber-600 to-red-600 text-white text-[11px] sm:text-xs font-medium py-1.5 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          {/* Left: Contact & FSSAI Trust Info */}
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <span className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <Phone className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-200 shrink-0" />
              <a href={`tel:${settings.phone}`} className="font-bold underline hover:text-amber-200">
                {settings.phone}
              </a>
            </span>
            <span className="hidden lg:flex items-center gap-1.5 shrink-0">
              <Mail className="w-3.5 h-3.5 text-amber-200 shrink-0" />
              <a href={`mailto:${settings.email}`} className="hover:text-amber-200">
                {settings.email}
              </a>
            </span>
            <span className="hidden xl:flex items-center gap-1.5 bg-black/20 px-2 py-0.5 rounded-full shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>FSSAI Lic:</span>
              <span className="font-mono font-bold tracking-wide">{settings.fssaiLicense}</span>
            </span>
          </div>

          {/* Right Top: Area Pin Code Detector + Bulk & Parties */}
          <div className="flex items-center gap-2 ml-auto shrink-0">
            <div className="relative" ref={pickerRef}>
              {/* Compact Location Pill */}
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setGpsError(null);
                    setManualInput(locationState?.pincode || '');
                    setIsPickerOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition max-w-[190px] sm:max-w-[260px] min-w-0 ${
                    isNonDeliverable
                      ? 'bg-red-900/90 hover:bg-red-900 border-red-300/70 text-white'
                      : matchedZone
                      ? 'bg-emerald-900/70 hover:bg-emerald-900 border-emerald-300/50 text-emerald-100'
                      : 'bg-black/25 hover:bg-black/35 border-white/25 text-white'
                  }`}
                  title="Set or auto-detect your delivery area pin code"
                >
                  {isNonDeliverable ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}

                  {isDetecting ? (
                    <span className="truncate">Detecting pin code...</span>
                  ) : locationState?.pincode ? (
                    <span className="truncate">
                      <span className="font-mono font-extrabold">{locationState.pincode}</span>
                      {matchedZone ? (
                        <span className="hidden xs:inline"> · {matchedZone.area_name}</span>
                      ) : isNonDeliverable ? (
                        <span> · Not Deliverable</span>
                      ) : locationState.area ? (
                        <span className="hidden xs:inline"> · {locationState.area}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="truncate">Detect Pin Code</span>
                  )}

                  <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
                </button>

                {/* Quick 1-Click GPS Refresh */}
                <button
                  type="button"
                  onClick={() => detectViaGps(true)}
                  disabled={isDetecting}
                  title="Auto-detect my GPS pin code"
                  aria-label="Auto-detect my GPS pin code"
                  className="p-1 rounded-full bg-black/20 hover:bg-black/35 text-amber-200 hover:text-white transition shrink-0 disabled:opacity-50"
                >
                  {isDetecting ? (
                    <RotateCcw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Navigation className="w-3 h-3" />
                  )}
                </button>
              </div>

              {/* Location Picker Popover (Right-aligned so it stays inside viewport) */}
              {isPickerOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white text-slate-900 rounded-2xl shadow-2xl border border-amber-200 p-4 z-50 space-y-3 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-600" />
                      <span>Check Delivery Pin Code</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIsPickerOpen(false)}
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      aria-label="Close pin code selector"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => detectViaGps(true)}
                    disabled={isDetecting}
                    className="w-full flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs py-2 px-3 rounded-xl transition shadow-xs disabled:opacity-60"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{isDetecting ? 'Detecting GPS Location...' : 'Auto Detect Using GPS'}</span>
                  </button>

                  <form onSubmit={handleManualSubmit} className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit pin code"
                      className="flex-1 min-w-0 text-xs font-mono font-bold px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition shrink-0"
                    >
                      Check
                    </button>
                  </form>

                  {gpsError && (
                    <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                      {gpsError}
                    </p>
                  )}

                  {gpsSuccessNote && (
                    <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      ✓ {gpsSuccessNote}
                    </p>
                  )}

                  {locationState?.pincode && zonesLoaded && zones.length > 0 && (
                    <div
                      className={`text-[11px] font-bold rounded-xl px-3 py-2 border flex items-start gap-1.5 ${
                        matchedZone
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {matchedZone ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>
                            Deliverable to <strong>{matchedZone.area_name}</strong> ({matchedZone.pincode}) • Fee: ₹
                            {matchedZone.delivery_fee} (Free above ₹{matchedZone.free_delivery_above})
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <span>
                            Sorry, online delivery is not available for pin code{' '}
                            <strong>{locationState.pincode}</strong>. Store Takeaway is available!
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              to="/parties"
              className="hidden md:flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold transition transform hover:scale-105 shadow-xs whitespace-nowrap"
            >
              <PartyPopper className="w-3.5 h-3.5 shrink-0" />
              <span>
                Bulk &amp; Parties <span className="font-extrabold text-red-700">(20% OFF)</span>
              </span>
            </Link>
          </div>
        </div>
      </div>

      {/* Non-Deliverable Location Alert Strip at Top of Header */}
      {showNonDeliverableAlert && locationState?.pincode && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 text-red-900 px-3 sm:px-6 py-2 text-[11px] sm:text-xs"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 font-bold">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                Delivery is currently unavailable for pin code{' '}
                <strong className="font-mono">{locationState.pincode}</strong>
                {locationState.area ? ` (${locationState.area})` : ''}. You can still order for{' '}
                <strong>Store Takeaway</strong> or change pin code.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setManualInput(locationState.pincode);
                  setIsPickerOpen(true);
                }}
                className="bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1 rounded-lg text-[11px] transition"
              >
                Change Pin Code
              </button>
              <button
                type="button"
                onClick={() => detectViaGps(true)}
                className="bg-white hover:bg-red-100 text-red-800 border border-red-300 font-bold px-2.5 py-1 rounded-lg text-[11px] transition"
              >
                Use GPS
              </button>
              <button
                type="button"
                onClick={() => setDismissedNonDeliverablePin(locationState.pincode)}
                className="p-1 text-red-500 hover:text-red-800 rounded-full hover:bg-red-100"
                aria-label="Dismiss non-deliverable alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
