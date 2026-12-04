import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Copy, ExternalLink, Link2, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface GpsPoint {
  lat: number;
  lng: number;
  address?: string;
}

export const STORE_DEFAULT_GPS: GpsPoint = {
  lat: 29.8012,
  lng: 76.4118,
  address:
    'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027',
};

export function getStoreGpsPoint(settings?: { store_lat?: number; store_lng?: number; address?: string } | null): GpsPoint {
  const lat =
    typeof settings?.store_lat === 'number' && Number.isFinite(settings.store_lat)
      ? settings.store_lat
      : STORE_DEFAULT_GPS.lat;
  const lng =
    typeof settings?.store_lng === 'number' && Number.isFinite(settings.store_lng)
      ? settings.store_lng
      : STORE_DEFAULT_GPS.lng;
  return {
    lat,
    lng,
    address: settings?.address || STORE_DEFAULT_GPS.address,
  };
}

export const KAITHAL_LANDMARK_PINS: Array<{ label: string; lat: number; lng: number; note: string }> = [
  {
    label: 'Ashoka Garden / Jat School Gate 4',
    lat: 29.8012,
    lng: 76.4118,
    note: 'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Near Luminous Center, Kaithal',
  },
  {
    label: 'Model Town, Kaithal',
    lat: 29.7995,
    lng: 76.4085,
    note: 'Model Town, Kaithal 136027',
  },
  {
    label: 'HUDA Sector 19 / 20',
    lat: 29.7892,
    lng: 76.4162,
    note: 'HUDA Sector 19-20, Kaithal 136027',
  },
  {
    label: 'Pehowa Chowk',
    lat: 29.8058,
    lng: 76.4012,
    note: 'Near Pehowa Chowk, Kaithal 136027',
  },
  {
    label: 'Main Bazaar / Sabzi Mandi',
    lat: 29.8015,
    lng: 76.3958,
    note: 'Main Bazaar / Old Sabzi Mandi Road, Kaithal 136027',
  },
];

export function parseLocationInput(raw: string): { lat: number; lng: number } | null {
  const text = String(raw || '').trim();
  if (!text) return null;

  const patterns = [
    /@(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/,
    /[?&](?:q|query|ll|center)=(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/,
    /!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/,
    /^(-?\d{1,2}\.\d{3,})[\s,]+(-?\d{1,3}\.\d{3,})$/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

function getPositionPromise(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function reverseGeocodeSafe(lat: number, lng: number): Promise<string> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      {
        signal: ctrl.signal,
        headers: { Accept: 'application/json' },
      }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as { display_name?: string };
      if (data.display_name) return data.display_name;
    }
  } catch {
    // Non-blocking fallback
  }
  return '';
}

export async function requestCurrentGpsLocation(): Promise<GpsPoint> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Browser GPS not supported here. Tap directly on the Kaithal map below to drop your pin.');
  }

  let pos: GeolocationPosition;
  try {
    pos = await getPositionPromise({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 15000,
    });
  } catch (err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr?.code === 1) {
      throw new Error(
        'Location permission blocked in browser. Tap directly on the Kaithal map below or pick a Kaithal landmark.'
      );
    }
    try {
      pos = await getPositionPromise({
        enableHighAccuracy: false,
        timeout: 9000,
        maximumAge: 60000,
      });
    } catch (fallbackErr) {
      const fb = fallbackErr as GeolocationPositionError;
      if (fb?.code === 1) {
        throw new Error(
          'Location permission blocked. Tap directly on the Kaithal map below or pick a Kaithal landmark.'
        );
      }
      throw new Error(
        'Live GPS signal weak indoors. Tap directly on the Kaithal map below to drop your exact pin.'
      );
    }
  }

  const lat = Number(pos.coords.latitude.toFixed(6));
  const lng = Number(pos.coords.longitude.toFixed(6));
  const address = await reverseGeocodeSafe(lat, lng);

  return { lat, lng, address };
}

export function computeDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function createPinIcon(color: '#1d4ed8' | '#059669' | '#dc2626', labelText: string) {
  return L.divIcon({
    className: 'pks-leaflet-pin',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <span style="background:${color};color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:6px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.28);margin-bottom:2px;">${labelText}</span>
        <svg width="26" height="34" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 0C5.37 0 0 5.37 0 12c0 8.5 12 20 12 20s12-11.5 12-20C24 5.37 18.63 0 12 0z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
          <circle cx="12" cy="11.5" r="4.5" fill="#ffffff"/>
        </svg>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function InteractiveLeafletCanvas({
  lat,
  lng,
  primaryLabel = 'Selected Pin',
  otherLat,
  otherLng,
  otherLabel,
  interactive = false,
  onPick,
  heightClass = 'h-48',
}: {
  lat: number;
  lng: number;
  primaryLabel?: string;
  otherLat?: number | null;
  otherLng?: number | null;
  otherLabel?: string;
  interactive?: boolean;
  onPick?: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const primaryMarkerRef = useRef<L.Marker | null>(null);
  const otherMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 15,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    const primaryMarker = L.marker([lat, lng], {
      draggable: interactive,
      icon: createPinIcon('#1d4ed8', primaryLabel),
    }).addTo(map);

    if (interactive) {
      primaryMarker.on('dragend', () => {
        const pos = primaryMarker.getLatLng();
        onPickRef.current?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });

      map.on('click', (e: L.LeafletMouseEvent) => {
        const nextLat = Number(e.latlng.lat.toFixed(6));
        const nextLng = Number(e.latlng.lng.toFixed(6));
        primaryMarker.setLatLng([nextLat, nextLng]);
        onPickRef.current?.({ lat: nextLat, lng: nextLng });
      });
    }

    mapRef.current = map;
    primaryMarkerRef.current = primaryMarker;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    resizeObserver?.observe(el);

    return () => {
      clearTimeout(timer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      primaryMarkerRef.current = null;
      otherMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, [interactive]);

  // Keep markers, route line, and bounds synced without recreating the map instance
  useEffect(() => {
    const map = mapRef.current;
    const primaryMarker = primaryMarkerRef.current;
    if (!map || !primaryMarker) return;

    primaryMarker.setLatLng([lat, lng]);
    primaryMarker.setIcon(createPinIcon('#1d4ed8', primaryLabel));

    const hasOther =
      typeof otherLat === 'number' &&
      typeof otherLng === 'number' &&
      Number.isFinite(otherLat) &&
      Number.isFinite(otherLng);

    if (hasOther) {
      if (!otherMarkerRef.current) {
        otherMarkerRef.current = L.marker([otherLat!, otherLng!], {
          icon: createPinIcon('#059669', otherLabel || 'Store'),
        }).addTo(map);
      } else {
        otherMarkerRef.current.setLatLng([otherLat!, otherLng!]);
        otherMarkerRef.current.setIcon(createPinIcon('#059669', otherLabel || 'Store'));
      }

      const points: L.LatLngExpression[] = [
        [lat, lng],
        [otherLat!, otherLng!],
      ];
      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(points, {
          color: '#1d4ed8',
          weight: 3,
          dashArray: '6, 6',
          opacity: 0.75,
        }).addTo(map);
      } else {
        routeLineRef.current.setLatLngs(points);
      }

      const dist = computeDistanceKm(lat, lng, otherLat!, otherLng!);
      if (dist > 0.05 && dist < 50) {
        map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 16 });
      } else {
        map.setView([lat, lng], Math.max(map.getZoom(), 15));
      }
    } else {
      if (otherMarkerRef.current) {
        otherMarkerRef.current.remove();
        otherMarkerRef.current = null;
      }
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
      map.setView([lat, lng], Math.max(map.getZoom(), 15));
    }
  }, [lat, lng, primaryLabel, otherLat, otherLng, otherLabel]);

  return (
    <div
      ref={containerRef}
      className={`relative z-0 w-full bg-slate-100 ${heightClass}`}
      style={{ minHeight: '160px' }}
    />
  );
}

export function LiveLocationPreview({
  title,
  lat,
  lng,
  subtitle,
  otherLat,
  otherLng,
  otherLabel,
  heightClass = 'h-48',
}: {
  title: string;
  lat: number;
  lng: number;
  subtitle?: string;
  otherLat?: number | null;
  otherLng?: number | null;
  otherLabel?: string;
  heightClass?: string;
}) {
  const [copiedCoords, setCopiedCoords] = useState(false);

  const hasOther =
    typeof otherLat === 'number' &&
    typeof otherLng === 'number' &&
    Number.isFinite(otherLat) &&
    Number.isFinite(otherLng);
  const distanceKm = hasOther ? computeDistanceKm(lat, lng, otherLat!, otherLng!) : null;
  const estMinutes = distanceKm !== null ? Math.max(4, Math.round(distanceKm * 3.5 + 3)) : null;
  const googleViewUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const directionsUrl = hasOther
    ? `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${otherLat},${otherLng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-800">
          <MapPin className="h-3.5 w-3.5 text-blue-700 shrink-0" />
          <span>{title}</span>
          {distanceKm !== null && (
            <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {distanceKm} km (~{estMinutes} min) {otherLabel ? `from ${otherLabel}` : ''}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`);
              setCopiedCoords(true);
              setTimeout(() => setCopiedCoords(false), 1500);
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Copy className="h-3 w-3" />
            <span>{copiedCoords ? 'Copied Link' : 'Copy Map Link'}</span>
          </button>
          <a
            href={googleViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
          >
            <span>Open Google Map</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded bg-blue-700 px-2 py-1 font-semibold text-white hover:bg-blue-800"
          >
            <Navigation className="h-3 w-3" />
            <span>Directions</span>
          </a>
        </div>
      </div>

      {subtitle && (
        <p className="border-b border-slate-100 bg-blue-50/40 px-3 py-1.5 text-xs text-slate-700">{subtitle}</p>
      )}

      <InteractiveLeafletCanvas
        lat={lat}
        lng={lng}
        primaryLabel={title.includes('Delivery Partner') ? 'Delivery Partner' : 'Location'}
        otherLat={otherLat}
        otherLng={otherLng}
        otherLabel={otherLabel}
        heightClass={heightClass}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-600">
        <span>
          GPS Pin: {lat.toFixed(6)}, {lng.toFixed(6)}
        </span>
        {hasOther && (
          <span>
            {otherLabel || 'Target'}: {otherLat!.toFixed(5)}, {otherLng!.toFixed(5)}
          </span>
        )}
      </div>
    </div>
  );
}

export function GpsLocationPicker({
  lat,
  lng,
  note,
  onChange,
  title = 'Live GPS Location & Interactive Kaithal Map',
  subtitle = 'Tap Detect GPS, or directly tap/drag your pin anywhere on the Kaithal map below.',
  previewTitle = 'Tap Map or Drag Blue Pin to Exact Delivery Spot',
  storeOrigin,
  showStorePin = true,
  noteLabel = 'Live Address / GPS Landmark Note',
}: {
  lat: number | null;
  lng: number | null;
  note: string;
  onChange: (next: { lat: number | null; lng: number | null; note: string }) => void;
  title?: string;
  subtitle?: string;
  previewTitle?: string;
  storeOrigin?: GpsPoint;
  showStorePin?: boolean;
  noteLabel?: string;
}) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [mapLinkInput, setMapLinkInput] = useState('');
  const [showInteractiveMap, setShowInteractiveMap] = useState(true);

  const originPoint = storeOrigin || STORE_DEFAULT_GPS;
  const activeLat = lat ?? originPoint.lat;
  const activeLng = lng ?? originPoint.lng;

  async function handleDetectGps() {
    setGpsStatus('');
    setGpsLoading(true);
    setShowInteractiveMap(true);
    try {
      const point = await requestCurrentGpsLocation();
      onChange({
        lat: point.lat,
        lng: point.lng,
        note: point.address || note || 'Live GPS pin captured',
      });
      setGpsStatus('Live GPS detected! You can fine-tune by tapping on the map below.');
    } catch (err) {
      // Auto-select Kaithal center if pin wasn't set so map works immediately
      if (lat === null || lng === null) {
        onChange({
          lat: originPoint.lat,
          lng: originPoint.lng,
          note: note || originPoint.address || 'Ashoka Garden Colony, Kaithal',
        });
      }
      setGpsStatus(
        err instanceof Error
          ? err.message
          : 'GPS unavailable — interactive Kaithal map is open below, tap anywhere to set your pin.'
      );
    } finally {
      setGpsLoading(false);
    }
  }

  async function handleMapTap(coords: { lat: number; lng: number }) {
    onChange({
      lat: coords.lat,
      lng: coords.lng,
      note: note || `Pinned at ${coords.lat}, ${coords.lng} (Kaithal)`,
    });
    setGpsStatus(`Pin updated to ${coords.lat}, ${coords.lng}`);
    const addr = await reverseGeocodeSafe(coords.lat, coords.lng);
    if (addr) {
      onChange({
        lat: coords.lat,
        lng: coords.lng,
        note: addr,
      });
    }
  }

  function handleApplyLink() {
    setGpsStatus('');
    const parsed = parseLocationInput(mapLinkInput);
    if (!parsed) {
      setGpsStatus('Could not read coordinates. Paste a Google Maps link or "29.7984, 76.4048".');
      return;
    }
    setShowInteractiveMap(true);
    onChange({
      lat: parsed.lat,
      lng: parsed.lng,
      note: note || `Pinned at ${parsed.lat}, ${parsed.lng}`,
    });
    setMapLinkInput('');
    setGpsStatus('Google Maps link pin applied!');
  }

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-blue-700" />
            <span>{title}</span>
          </p>
          <p className="text-xs text-slate-600">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleDetectGps}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>{gpsLoading ? 'Detecting GPS...' : lat !== null ? 'Refresh Live GPS' : 'Detect My Live GPS'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInteractiveMap((v) => !v)}
            className="h-9 rounded-lg border border-blue-300 bg-white px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50"
          >
            {showInteractiveMap ? 'Hide Map' : 'Open GPS Map'}
          </button>
          {lat !== null && (
            <button
              type="button"
              onClick={() => onChange({ lat: null, lng: null, note })}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear Pin
            </button>
          )}
        </div>
      </div>

      {/* Quick Kaithal Area Landmarks */}
      <div>
        <p className="mb-1.5 text-[11px] font-semibold text-slate-600">
          Quick Kaithal Area Pins (1-tap jump on map):
        </p>
        <div className="flex flex-wrap gap-1.5">
          {KAITHAL_LANDMARK_PINS.map((pin) => (
            <button
              key={pin.label}
              type="button"
              onClick={() => {
                setGpsStatus(`Map centered on ${pin.label}`);
                setShowInteractiveMap(true);
                onChange({ lat: pin.lat, lng: pin.lng, note: note || pin.note });
              }}
              className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
            >
              {pin.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Always-Working Map (Click/Tap or Drag Pin) */}
      {showInteractiveMap && (
        <div className="overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-800">
              {previewTitle}
            </span>
            <div className="flex items-center gap-2">
              {showStorePin && lat !== null && lng !== null && (
                <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                  {computeDistanceKm(activeLat, activeLng, originPoint.lat, originPoint.lng)} km from Store
                </span>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${activeLat},${activeLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                <span>Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <InteractiveLeafletCanvas
            lat={activeLat}
            lng={activeLng}
            primaryLabel={lat !== null ? 'Selected Pin (Drag/Tap)' : 'Tap Anywhere to Set Pin'}
            otherLat={showStorePin ? originPoint.lat : null}
            otherLng={showStorePin ? originPoint.lng : null}
            otherLabel="Pawan Karyana Store"
            interactive
            onPick={handleMapTap}
            heightClass="h-56"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
            <span>
              Tip: Map par sahi jagah <strong>tap karein</strong> ya blue pin drag karein.
            </span>
            <span className="font-mono font-semibold text-slate-800">
              {lat !== null && lng !== null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Tap map or paste Google Maps link'}
            </span>
          </div>
        </div>
      )}

      {/* Paste Google Maps Link or Lat,Lng */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Link2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={mapLinkInput}
            onChange={(e) => setMapLinkInput(e.target.value)}
            placeholder="Paste Google Maps URL or coordinates (e.g. 29.8012, 76.4118)"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleApplyLink}
          className="h-9 rounded-lg border border-blue-300 bg-white px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50"
        >
          Set Pin from Link
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">{noteLabel}</label>
        <input
          type="text"
          value={note}
          onChange={(e) => onChange({ lat, lng, note: e.target.value })}
          placeholder="Auto-filled from GPS or type exact gali / gate / shop landmark"
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      {gpsStatus && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-medium text-amber-950">
          {gpsStatus}
        </p>
      )}
    </div>
  );
}
