import { ExternalLink, Link2, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { useState } from 'react';

export interface GpsPoint {
  lat: number;
  lng: number;
  address?: string;
}

export const STORE_DEFAULT_GPS: GpsPoint = {
  lat: 29.7984,
  lng: 76.4048,
  address:
    'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027',
};

export const KAITHAL_LANDMARK_PINS: Array<{ label: string; lat: number; lng: number; note: string }> = [
  {
    label: 'Ashoka Garden / Jat School Gate 4',
    lat: 29.7984,
    lng: 76.4048,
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

export async function requestCurrentGpsLocation(): Promise<GpsPoint> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('GPS location is not supported in this browser. Pick a Kaithal landmark or paste Google Maps link below.');
  }

  let pos: GeolocationPosition;
  try {
    pos = await getPositionPromise({
      enableHighAccuracy: true,
      timeout: 9000,
      maximumAge: 15000,
    });
  } catch (err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr?.code === 1) {
      throw new Error(
        'Location permission denied in browser. Allow Location permission, or tap a Kaithal landmark / paste your Google Maps link below.'
      );
    }
    // Automatic low-accuracy network/Wi-Fi fallback when GPS satellite times out indoors
    try {
      pos = await getPositionPromise({
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 60000,
      });
    } catch (fallbackErr) {
      const fb = fallbackErr as GeolocationPositionError;
      if (fb?.code === 1) {
        throw new Error(
          'Location permission denied. Allow Location permission or select a Kaithal landmark / paste Google Maps pin below.'
        );
      }
      throw new Error(
        'Unable to detect live GPS indoors. Select nearest Kaithal landmark or paste Google Maps link below.'
      );
    }
  }

  const lat = Number(pos.coords.latitude.toFixed(6));
  const lng = Number(pos.coords.longitude.toFixed(6));
  let address = '';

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
      if (data.display_name) {
        address = data.display_name;
      }
    }
  } catch {
    // Non-blocking: exact GPS coordinates are already captured
  }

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

function buildOsmEmbedUrl(lat: number, lng: number, otherLat?: number | null, otherLng?: number | null): string {
  const hasOther =
    typeof otherLat === 'number' &&
    typeof otherLng === 'number' &&
    Number.isFinite(otherLat) &&
    Number.isFinite(otherLng) &&
    Math.abs(otherLat - lat) < 0.4 &&
    Math.abs(otherLng - lng) < 0.4;

  const minLat = hasOther ? Math.min(lat, otherLat!) - 0.005 : lat - 0.006;
  const maxLat = hasOther ? Math.max(lat, otherLat!) + 0.005 : lat + 0.006;
  const minLng = hasOther ? Math.min(lng, otherLng!) - 0.006 : lng - 0.007;
  const maxLng = hasOther ? Math.max(lng, otherLng!) + 0.006 : lng + 0.007;

  const bbox = [minLng, minLat, maxLng, maxLat].map((n) => n.toFixed(6)).join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lng.toFixed(6)}`;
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
        <div className="flex items-center gap-2">
          <a
            href={googleViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
          >
            <span>Open Map</span>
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

      <iframe
        key={`${lat.toFixed(5)}-${lng.toFixed(5)}-${otherLat ?? ''}-${otherLng ?? ''}`}
        title={title}
        src={buildOsmEmbedUrl(lat, lng, otherLat, otherLng)}
        className={`w-full border-0 ${heightClass}`}
        loading="lazy"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-500">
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
  title = 'Live GPS Location & Address (Two-Way Live Tracking)',
  subtitle = 'Share your live GPS pin or pick your Kaithal area so the delivery partner finds you fast.',
  previewTitle = 'Your Live Delivery Pin (Visible to Store & Delivery Partner)',
}: {
  lat: number | null;
  lng: number | null;
  note: string;
  onChange: (next: { lat: number | null; lng: number | null; note: string }) => void;
  title?: string;
  subtitle?: string;
  previewTitle?: string;
}) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [mapLinkInput, setMapLinkInput] = useState('');

  async function handleDetectGps() {
    setGpsError('');
    setGpsLoading(true);
    try {
      const point = await requestCurrentGpsLocation();
      onChange({
        lat: point.lat,
        lng: point.lng,
        note: point.address || note || 'Live GPS pin captured',
      });
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Unable to detect GPS location.');
    } finally {
      setGpsLoading(false);
    }
  }

  function handleApplyLink() {
    setGpsError('');
    const parsed = parseLocationInput(mapLinkInput);
    if (!parsed) {
      setGpsError('Could not read coordinates. Paste a Google Maps share link or "29.7984, 76.4048".');
      return;
    }
    onChange({
      lat: parsed.lat,
      lng: parsed.lng,
      note: note || `Pinned at ${parsed.lat}, ${parsed.lng}`,
    });
    setMapLinkInput('');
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleDetectGps}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>{gpsLoading ? 'Detecting GPS...' : lat !== null ? 'Refresh Live GPS' : 'Detect My Live GPS'}</span>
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

      {/* Quick Kaithal Area Landmarks fallback when indoors / permission blocked */}
      <div>
        <p className="text-[11px] font-semibold text-slate-600 mb-1.5">
          Quick Kaithal Area Pins (if GPS signal is weak indoors):
        </p>
        <div className="flex flex-wrap gap-1.5">
          {KAITHAL_LANDMARK_PINS.map((pin) => (
            <button
              key={pin.label}
              type="button"
              onClick={() => {
                setGpsError('');
                onChange({ lat: pin.lat, lng: pin.lng, note: note || pin.note });
              }}
              className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
            >
              {pin.label}
            </button>
          ))}
        </div>
      </div>

      {/* Paste Google Maps Link or Lat,Lng */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Link2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={mapLinkInput}
            onChange={(e) => setMapLinkInput(e.target.value)}
            placeholder="Paste Google Maps URL or coordinates (e.g. 29.7984, 76.4048)"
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
        <label className="block text-xs font-semibold text-slate-700">Live Address / GPS Landmark Note</label>
        <input
          type="text"
          value={note}
          onChange={(e) => onChange({ lat, lng, note: e.target.value })}
          placeholder="Auto-filled from GPS or type exact gali / gate / shop landmark"
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      {gpsError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">{gpsError}</p>
      )}

      {lat !== null && lng !== null && (
        <LiveLocationPreview
          title={previewTitle}
          lat={lat}
          lng={lng}
          subtitle={note || undefined}
          otherLat={STORE_DEFAULT_GPS.lat}
          otherLng={STORE_DEFAULT_GPS.lng}
          otherLabel="Pawan Karyana Store"
          heightClass="h-44"
        />
      )}
    </div>
  );
}
