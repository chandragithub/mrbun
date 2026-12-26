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

export interface DetectedLocation {
  pincode: string;
  area?: string;
  city?: string;
  state?: string;
  source: 'gps' | 'ip' | 'manual' | 'profile';
}

interface DeliveryZone {
  id: string;
  pincode: string;
  area_name: string;
  delivery_fee: number;
  free_delivery_above: number;
  is_active?: number;
}

export const LOCATION_STORAGE_KEY = 'mrbun_detected_location';

function extractIndianPincode(raw?: string | null): string {
  if (!raw) return '';
  const match = String(raw).match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

export const HeaderLocationBar: React.FC = () => {
  const { user } = useAuth();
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
  const [dismissedNonDeliverablePin, setDismissedNonDeliverablePin] = useState<string | null>(null);

  const pickerRef = useRef<HTMLDivElement>(null);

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
    fetch('/api/delivery-zones')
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

  const reverseGeocodeCoords = async (lat: number, lon: number): Promise<DetectedLocation | null> => {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lon)}&addressdetails=1`
    );
    const data = await res.json().catch(() => null);
    const addr = data?.address || {};
    const pin = extractIndianPincode(addr.postcode);
    if (!pin) return null;
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.village ||
      addr.town ||
      addr.city_district ||
      addr.city ||
      '';
    const city = addr.city || addr.town || addr.state_district || '';
    const state = addr.state || '';
    return { pincode: pin, area, city, state, source: 'gps' };
  };

  const detectViaGps = async (manualTrigger = false): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (manualTrigger) setGpsError('GPS is not supported on this device. Please enter your 6-digit pin code.');
      return false;
    }
    setIsDetecting(true);
    setGpsError(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const loc = await reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
            if (loc) {
              saveLocation(loc);
              setIsPickerOpen(false);
              setIsDetecting(false);
              resolve(true);
              return;
            }
            if (manualTrigger) {
              setGpsError('Could not determine pin code from GPS. Please enter your 6-digit pin code below.');
            }
          } catch {
            if (manualTrigger) {
              setGpsError('Failed to look up pin code from GPS. Please enter it manually.');
            }
          }
          setIsDetecting(false);
          resolve(false);
        },
        () => {
          if (manualTrigger) {
            setGpsError('Location permission denied or unavailable. Enter your 6-digit pin code manually.');
          }
          setIsDetecting(false);
          resolve(false);
        },
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 5 * 60 * 1000 }
      );
    });
  };

  // Auto-detect on initial mount (only if user hasn't manually chosen a pin code)
  useEffect(() => {
    if (locationState?.pincode) return;
    let active = true;

    const autoDetect = async () => {
      setIsDetecting(true);
      try {
        // 1. If browser geolocation is already granted, use exact GPS pin code silently
        if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
          try {
            const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
            if (perm.state === 'granted') {
              const gpsOk = await detectViaGps(false);
              if (gpsOk || !active) return;
            }
          } catch {}
        }

        // 2. Auto-detect via Cloudflare Worker edge metadata (no browser prompt needed)
        const res = await fetch('/api/location/detect');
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
          return;
        }

        // 3. Fallback to pin code in logged-in user's saved address
        const profilePin = extractIndianPincode(user?.address);
        if (active && profilePin) {
          saveLocation({
            pincode: profilePin,
            area: 'Saved Address',
            source: 'profile',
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
  }, [user?.address]);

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
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="relative" ref={pickerRef}>
              {/* Compact Location Pill */}
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setGpsError(null);
                    setManualInput(locationState?.pincode || '');
                    setIsPickerOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition max-w-full min-w-0 ${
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
                    <span className="truncate">Detect Area Pin Code</span>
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

              {/* Location Picker Popover */}
              {isPickerOpen && (
                <div className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-white text-slate-900 rounded-2xl shadow-2xl border border-amber-200 p-4 z-50 space-y-3 animate-in fade-in zoom-in-95">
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

                  {zones.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Deliverable Areas
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {zones.map((z) => (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              saveLocation({
                                pincode: z.pincode,
                                area: z.area_name,
                                city: 'Port Blair',
                                source: 'manual',
                              });
                              setIsPickerOpen(false);
                            }}
                            className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition ${
                              locationState?.pincode === z.pincode
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                            }`}
                          >
                            <span className="font-mono">{z.pincode}</span> · {z.area_name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <span className="hidden md:flex items-center gap-1.5 shrink-0">
              <Phone className="w-3.5 h-3.5 text-amber-200 shrink-0" />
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

          <div className="hidden md:flex items-center gap-2 ml-auto shrink-0">
            <Link
              to="/parties"
              className="flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold transition transform hover:scale-105 shadow-xs whitespace-nowrap"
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
