import { ExternalLink, MapPin, Navigation } from 'lucide-react';

export interface GpsPoint {
  lat: number;
  lng: number;
  address?: string;
}

export async function requestCurrentGpsLocation(): Promise<GpsPoint> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('GPS location is not supported in this browser.');
  }

  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 15000,
    });
  }).catch((err: GeolocationPositionError) => {
    if (err?.code === 1) {
      throw new Error('Location permission denied. Please allow location access in browser settings or type your landmark/address manually.');
    }
    if (err?.code === 3) {
      throw new Error('GPS timeout. Try again near a window or enter your live landmark/address manually.');
    }
    throw new Error('Unable to detect GPS right now. You can type your live address/landmark below.');
  });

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
    // Non-blocking: exact GPS coordinates still captured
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

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.008;
  const bbox = [lng - delta, lat - delta, lng + delta, lat + delta].map((n) => n.toFixed(6)).join('%2C');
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
  const distanceKm = hasOther ? computeDistanceKm(lat, lng, otherLat, otherLng) : null;
  const googleViewUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const directionsUrl = hasOther
    ? `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${otherLat},${otherLng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
          <MapPin className="h-3.5 w-3.5 text-blue-700 shrink-0" />
          <span>{title}</span>
          {distanceKm !== null && (
            <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {distanceKm} km away {otherLabel ? `from ${otherLabel}` : ''}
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

      {subtitle && <p className="border-b border-slate-100 bg-blue-50/40 px-3 py-1.5 text-xs text-slate-700">{subtitle}</p>}

      <iframe
        title={title}
        src={buildOsmEmbedUrl(lat, lng)}
        className={`w-full border-0 ${heightClass}`}
        loading="lazy"
      />
      <div className="bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-500">
        GPS Pin: {lat.toFixed(6)}, {lng.toFixed(6)}
      </div>
    </div>
  );
}
