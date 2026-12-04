import { Download, Link2, LocateFixed, MapPin, MessageCircle, PhoneCall, RefreshCw, Star, Trash2, Truck } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { downloadOrderInvoicePdf } from '../../lib/invoicePdf.ts';
import type {
  Category,
  DeliveryArea,
  DeliverySettings,
  LiveStoreStatus,
  Offer,
  Order,
  Product,
} from '../../types.ts';
import {
  GpsLocationPicker,
  LiveLocationPreview,
  getStoreGpsPoint,
  parseLocationInput,
  requestCurrentGpsLocation,
} from '../LiveLocationMap.tsx';

interface PartnerDraft {
  name: string;
  phone: string;
  note: string;
  lat: string;
  lng: string;
  markOut: boolean;
}

export function OwnerOrdersPanel({
  token,
  liveStatus,
  onReloadOverview,
  refreshSignal = 0,
}: {
  token: string;
  liveStatus: LiveStoreStatus | null;
  onReloadOverview: () => Promise<void>;
  refreshSignal?: number;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [partnerDrafts, setPartnerDrafts] = useState<Record<number, PartnerDraft>>({});
  const [gpsLoadingId, setGpsLoadingId] = useState<number | null>(null);
  const [savingLocId, setSavingLocId] = useState<number | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<number, string>>({});
  const [linkInputs, setLinkInputs] = useState<Record<number, string>>({});
  const [watchOrderId, setWatchOrderId] = useState<number | null>(null);
  const [partnerMapOrderId, setPartnerMapOrderId] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const watchIntervalRef = useRef<number | null>(null);
  const partnerDraftsRef = useRef<Record<number, PartnerDraft>>(partnerDrafts);
  partnerDraftsRef.current = partnerDrafts;

  async function loadOrders() {
    const res = await apiRequest<{ orders: Order[] }>('/api/owner/orders', { token });
    const list = res.orders || [];
    setOrders(list);
    setPartnerDrafts((prev) => {
      const next: Record<number, PartnerDraft> = { ...prev };
      for (const o of list) {
        if (!next[o.id]) {
          next[o.id] = {
            name: o.delivery_partner_name || '',
            phone: o.delivery_partner_phone || liveStatus?.settings?.phone || '9817041116',
            note: o.delivery_partner_location_note || '',
            lat: typeof o.delivery_partner_lat === 'number' ? String(o.delivery_partner_lat) : '',
            lng: typeof o.delivery_partner_lng === 'number' ? String(o.delivery_partner_lng) : '',
            markOut: o.order_status !== 'Out for Delivery' && o.order_status !== 'Delivered' && o.order_status !== 'Cancelled',
          };
        }
      }
      return next;
    });
  }

  useEffect(() => {
    loadOrders().catch(() => {});
  }, [refreshSignal]);

  function stopAllGpsWatches() {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (watchIntervalRef.current !== null) {
      window.clearInterval(watchIntervalRef.current);
      watchIntervalRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      stopAllGpsWatches();
    };
  }, []);

  const filtered = orders.filter((o) => statusFilter === 'All' || o.order_status === statusFilter);
  const statuses = ['Pending', 'Accepted', 'Processing', 'Out for Delivery', 'Delivered', 'Cancelled'];

  function updateDraft(orderId: number, patch: Partial<PartnerDraft>) {
    setPartnerDrafts((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || {
          name: '',
          phone: liveStatus?.settings?.phone || '9817041116',
          note: '',
          lat: '',
          lng: '',
          markOut: false,
        }),
        ...patch,
      },
    }));
  }

  async function updateOrder(orderId: number, orderStatus: string, paymentStatus?: string) {
    setFeedbackMap((prev) => ({ ...prev, [orderId]: '' }));
    try {
      await apiRequest(`/api/owner/orders/${orderId}/status`, {
        method: 'PUT',
        token,
        body: { orderStatus, paymentStatus },
      });
      await Promise.all([loadOrders(), onReloadOverview()]);
      setFeedbackMap((prev) => ({ ...prev, [orderId]: 'Order stage/payment updated!' }));
    } catch (err) {
      setFeedbackMap((prev) => ({
        ...prev,
        [orderId]: err instanceof Error ? err.message : 'Unable to update order.',
      }));
    }
  }

  async function captureOwnerGps(orderId: number) {
    setGpsLoadingId(orderId);
    setFeedbackMap((prev) => ({ ...prev, [orderId]: '' }));
    try {
      const point = await requestCurrentGpsLocation();
      updateDraft(orderId, {
        lat: String(point.lat),
        lng: String(point.lng),
        note: point.address || partnerDraftsRef.current[orderId]?.note || 'On the way to your location',
      });
      setFeedbackMap((prev) => ({
        ...prev,
        [orderId]: 'Live GPS detected! Click "Save & Share Partner Location" to push to customer.',
      }));
    } catch (err) {
      setFeedbackMap((prev) => ({
        ...prev,
        [orderId]: err instanceof Error ? err.message : 'Unable to fetch GPS.',
      }));
    } finally {
      setGpsLoadingId(null);
    }
  }

  async function saveDeliveryPartnerLocation(orderId: number, silent = false) {
    const draft = partnerDraftsRef.current[orderId];
    if (!draft) return;
    const trimmedLat = draft.lat.trim();
    const trimmedLng = draft.lng.trim();
    if ((trimmedLat && !trimmedLng) || (!trimmedLat && trimmedLng)) {
      if (!silent) {
        setFeedbackMap((prev) => ({
          ...prev,
          [orderId]: 'Please provide both Latitude and Longitude, or leave both blank.',
        }));
      }
      return;
    }
    if (trimmedLat && trimmedLng) {
      const latNum = Number(trimmedLat);
      const lngNum = Number(trimmedLng);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        if (!silent) {
          setFeedbackMap((prev) => ({
            ...prev,
            [orderId]: 'Invalid GPS coordinates. Use valid Latitude/Longitude or Detect GPS.',
          }));
        }
        return;
      }
    }
    if (!silent) setSavingLocId(orderId);
    try {
      await apiRequest(`/api/owner/orders/${orderId}/delivery-partner`, {
        method: 'PUT',
        token,
        body: {
          deliveryPartnerName: draft.name,
          deliveryPartnerPhone: draft.phone,
          deliveryPartnerLat: draft.lat,
          deliveryPartnerLng: draft.lng,
          deliveryPartnerLocationNote: draft.note,
          markOutForDelivery: draft.markOut,
          notifyCustomer: !silent,
        },
      });
      await Promise.all([loadOrders(), onReloadOverview()]);
      if (!silent) {
        setFeedbackMap((prev) => ({
          ...prev,
          [orderId]: 'Delivery partner details & live location shared with customer!',
        }));
      }
    } catch (err) {
      if (!silent) {
        setFeedbackMap((prev) => ({
          ...prev,
          [orderId]: err instanceof Error ? err.message : 'Failed to save delivery partner location.',
        }));
      }
    } finally {
      if (!silent) setSavingLocId(null);
    }
  }

  function pushLivePartnerCoords(orderId: number, lat: string, lng: string) {
    const draft = partnerDraftsRef.current[orderId];
    updateDraft(orderId, { lat, lng });
    apiRequest(`/api/owner/orders/${orderId}/delivery-partner`, {
      method: 'PUT',
      token,
      body: {
        deliveryPartnerName: draft?.name || 'Pawan Store Delivery',
        deliveryPartnerPhone: draft?.phone || liveStatus?.settings?.phone || '9817041116',
        deliveryPartnerLat: lat,
        deliveryPartnerLng: lng,
        deliveryPartnerLocationNote: draft?.note || 'Live on delivery route',
        markOutForDelivery: false,
        notifyCustomer: false,
      },
    })
      .then(() => loadOrders())
      .catch(() => {});
  }

  function toggleAutoLiveWatch(orderId: number) {
    if (watchOrderId === orderId) {
      stopAllGpsWatches();
      setWatchOrderId(null);
      setFeedbackMap((prev) => ({ ...prev, [orderId]: 'Stopped continuous live GPS broadcast.' }));
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedbackMap((prev) => ({ ...prev, [orderId]: 'Browser GPS is not supported here.' }));
      return;
    }

    stopAllGpsWatches();
    setWatchOrderId(orderId);
    let lastSentAt = 0;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        updateDraft(orderId, { lat, lng });
        if (now - lastSentAt >= 12000) {
          lastSentAt = now;
          pushLivePartnerCoords(orderId, lat, lng);
        }
      },
      (err) => {
        if (err.code === 1) {
          stopAllGpsWatches();
          setFeedbackMap((prev) => ({
            ...prev,
            [orderId]: 'Live GPS permission denied. Allow location or paste Google Maps link below.',
          }));
          setWatchOrderId(null);
          return;
        }
        // Fallback polling using low-accuracy geolocation if high-accuracy watchPosition times out
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        if (watchIntervalRef.current === null) {
          let consecutiveFailures = 0;
          watchIntervalRef.current = window.setInterval(() => {
            requestCurrentGpsLocation()
              .then((pt) => {
                consecutiveFailures = 0;
                pushLivePartnerCoords(orderId, String(pt.lat), String(pt.lng));
              })
              .catch((gpsErr) => {
                consecutiveFailures++;
                if (consecutiveFailures >= 3) {
                  stopAllGpsWatches();
                  setWatchOrderId(null);
                  setFeedbackMap((prev) => ({
                    ...prev,
                    [orderId]:
                      gpsErr instanceof Error
                        ? `${gpsErr.message} Auto-broadcast stopped — paste a Google Maps link or tap Store HQ Pin.`
                        : 'GPS signal unavailable indoors. Auto-broadcast stopped.',
                  }));
                }
              });
          }, 12000);
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 12000 }
    );
    setFeedbackMap((prev) => ({
      ...prev,
      [orderId]: 'Live GPS auto-broadcast enabled (updates customer map every ~12s).',
    }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Customer Orders &amp; Two-Way Live Delivery ({orders.length})
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {['All', ...statuses].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No orders in this status.
        </p>
      ) : (
        <div className="space-y-4">
          {filtered.map((o) => {
            const draft = partnerDrafts[o.id] || {
              name: o.delivery_partner_name || '',
              phone: o.delivery_partner_phone || liveStatus?.settings?.phone || '9817041116',
              note: o.delivery_partner_location_note || '',
              lat: typeof o.delivery_partner_lat === 'number' ? String(o.delivery_partner_lat) : '',
              lng: typeof o.delivery_partner_lng === 'number' ? String(o.delivery_partner_lng) : '',
              markOut: false,
            };
            const instructions = o.delivery_instructions || o.notes;
            const cleanCustomerPhone = (o.customer_phone || '').replace(/\D/g, '').slice(-10);

            return (
              <div key={o.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono font-bold text-slate-900">
                        {o.order_number} · {o.customer_name}
                      </p>
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-800">
                        +91 {cleanCustomerPhone}
                      </span>
                      {cleanCustomerPhone.length === 10 && (
                        <>
                          <a
                            href={`tel:+91${cleanCustomerPhone}`}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <PhoneCall className="h-3 w-3" />
                            <span>Call</span>
                          </a>
                          <a
                            href={`https://wa.me/91${cleanCustomerPhone}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>WhatsApp</span>
                          </a>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      {o.delivery_address}, {o.locality} - {o.pincode} · {new Date(o.created_at).toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-slate-500">
                      Payment:{' '}
                      <strong>{o.payment_method === 'UPI_DIRECT' ? 'FamPay UPI' : o.payment_method}</strong> (
                      {o.payment_status})
                      {o.upi_reference ? ` · FamPay UTR: ${o.upi_reference}` : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-mono text-lg font-extrabold text-blue-700">₹{o.total_amount.toFixed(2)}</p>
                    <button
                      type="button"
                      onClick={() => downloadOrderInvoicePdf(o, liveStatus?.settings)}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF Invoice</span>
                    </button>
                  </div>
                </div>

                {/* Customer Order Instructions */}
                {instructions && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                    <strong className="uppercase tracking-wide text-[11px]">Customer Order Instructions:</strong>{' '}
                    {instructions}
                  </div>
                )}

                {/* Order Line Items */}
                <div className="text-xs text-slate-700 space-y-1">
                  {(o.items || []).map((it) => (
                    <p key={it.id}>
                      {it.product_name} ({it.weight_label}) × {it.quantity} — ₹{it.line_total.toFixed(2)}
                    </p>
                  ))}
                </div>

                {/* Customer Live Location & Address (Visible to Store Owner) */}
                {(typeof o.customer_lat === 'number' && typeof o.customer_lng === 'number') || o.customer_location_note ? (
                  <div className="space-y-2">
                    {o.customer_location_note && !(typeof o.customer_lat === 'number') && (
                      <p className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-950">
                        <MapPin className="mr-1 inline h-3.5 w-3.5 text-blue-700" />
                        <strong>Customer Live Address Note:</strong> {o.customer_location_note}
                      </p>
                    )}
                    {typeof o.customer_lat === 'number' && typeof o.customer_lng === 'number' && (
                      <LiveLocationPreview
                        title="Customer Live Location & Address"
                        lat={o.customer_lat}
                        lng={o.customer_lng}
                        subtitle={o.customer_location_note || `${o.delivery_address}, ${o.locality} - ${o.pincode}`}
                        otherLat={o.delivery_partner_lat}
                        otherLng={o.delivery_partner_lng}
                        otherLabel="Delivery Partner"
                        heightClass="h-44"
                      />
                    )}
                  </div>
                ) : null}

                {/* Delivery Partner & Live GPS Sharing (Customer Sees Delivery Partner) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Truck className="h-4 w-4 text-blue-700" />
                      <span>Delivery Partner &amp; Live Location (Shared With Customer)</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={gpsLoadingId === o.id}
                        onClick={() => captureOwnerGps(o.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        <span>{gpsLoadingId === o.id ? 'Detecting GPS...' : 'Capture My GPS'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const shopPin = getStoreGpsPoint(liveStatus?.settings);
                          updateDraft(o.id, {
                            lat: String(shopPin.lat),
                            lng: String(shopPin.lng),
                            note:
                              draft.note ||
                              `At ${liveStatus?.settings?.store_name || 'Pawan Karyana Store'}, ${liveStatus?.settings?.address || 'Kaithal'}`,
                          });
                        }}
                        className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Store Pin (Exact Shop)
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAutoLiveWatch(o.id)}
                        className={`h-8 rounded-lg px-2.5 text-[11px] font-semibold ${
                          watchOrderId === o.id
                            ? 'bg-emerald-600 text-white'
                            : 'border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {watchOrderId === o.id ? 'Live GPS ON (Stop)' : 'Live GPS Auto-Track'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPartnerMapOrderId((prev) => (prev === o.id ? null : o.id))}
                        className="h-8 rounded-lg border border-blue-300 bg-white px-2.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        {partnerMapOrderId === o.id ? 'Hide Partner Map' : 'Pick on GPS Map'}
                      </button>
                    </div>
                  </div>

                  {partnerMapOrderId === o.id && (
                    <GpsLocationPicker
                      lat={draft.lat ? Number(draft.lat) : null}
                      lng={draft.lng ? Number(draft.lng) : null}
                      note={draft.note}
                      storeOrigin={getStoreGpsPoint(liveStatus?.settings)}
                      title="Pick Delivery Partner Live Pin on Kaithal Map"
                      subtitle="Tap anywhere on the map to set the delivery rider's live GPS pin, then click Save & Share Partner Location below."
                      previewTitle="Delivery Partner GPS Pin (Tap/Drag)"
                      onChange={(next) =>
                        updateDraft(o.id, {
                          lat: next.lat !== null ? String(next.lat) : '',
                          lng: next.lng !== null ? String(next.lng) : '',
                          note: next.note,
                        })
                      }
                    />
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => updateDraft(o.id, { name: e.target.value })}
                      placeholder="Partner Name (e.g. Ramesh)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    />
                    <input
                      type="tel"
                      maxLength={10}
                      value={draft.phone}
                      onChange={(e) => updateDraft(o.id, { phone: e.target.value.replace(/\D/g, '') })}
                      placeholder="Partner Phone (10 digits)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={draft.note}
                      onChange={(e) => updateDraft(o.id, { note: e.target.value })}
                      placeholder="Live location note (e.g. Jat School Gate 4)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs sm:col-span-2"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative flex-1 min-w-[200px]">
                      <Link2 className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={linkInputs[o.id] || ''}
                        onChange={(e) => setLinkInputs((prev) => ({ ...prev, [o.id]: e.target.value }))}
                        placeholder="Paste Google Maps link or lat,lng for partner..."
                        className="h-8 w-full rounded border border-slate-300 bg-white pr-2 pl-7 text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseLocationInput(linkInputs[o.id] || '');
                        if (!parsed) {
                          setFeedbackMap((prev) => ({
                            ...prev,
                            [o.id]: 'Invalid link/coordinates. Example: 29.7984, 76.4048',
                          }));
                          return;
                        }
                        updateDraft(o.id, { lat: String(parsed.lat), lng: String(parsed.lng) });
                        setLinkInputs((prev) => ({ ...prev, [o.id]: '' }));
                        setFeedbackMap((prev) => ({
                          ...prev,
                          [o.id]: 'Partner coordinates extracted! Click "Save & Share Partner Location".',
                        }));
                      }}
                      className="h-8 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Apply Link
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="text"
                      value={draft.lat}
                      onChange={(e) => updateDraft(o.id, { lat: e.target.value })}
                      placeholder="Partner Lat (e.g. 29.7984)"
                      className="h-8 w-36 rounded border border-slate-300 bg-white px-2 font-mono text-[11px]"
                    />
                    <input
                      type="text"
                      value={draft.lng}
                      onChange={(e) => updateDraft(o.id, { lng: e.target.value })}
                      placeholder="Partner Lng (e.g. 76.4048)"
                      className="h-8 w-36 rounded border border-slate-300 bg-white px-2 font-mono text-[11px]"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={draft.markOut}
                        onChange={(e) => updateDraft(o.id, { markOut: e.target.checked })}
                      />
                      <span>Set stage &ldquo;Out for Delivery&rdquo;</span>
                    </label>
                    <button
                      type="button"
                      disabled={savingLocId === o.id}
                      onClick={() => saveDeliveryPartnerLocation(o.id)}
                      className="ml-auto h-8 rounded-lg bg-slate-900 px-3 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
                    >
                      {savingLocId === o.id ? 'Sharing...' : 'Save & Share Partner Location'}
                    </button>
                  </div>

                  {feedbackMap[o.id] && (
                    <p className="text-[11px] font-semibold text-blue-800">{feedbackMap[o.id]}</p>
                  )}

                  {typeof o.delivery_partner_lat === 'number' && typeof o.delivery_partner_lng === 'number' && (
                    <LiveLocationPreview
                      title={`Active Partner Pin: ${o.delivery_partner_name || 'Delivery Partner'}`}
                      lat={o.delivery_partner_lat}
                      lng={o.delivery_partner_lng}
                      subtitle={
                        [
                          o.delivery_partner_location_note,
                          o.delivery_partner_updated_at ? `Updated ${o.delivery_partner_updated_at}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || undefined
                      }
                      otherLat={o.customer_lat}
                      otherLng={o.customer_lng}
                      otherLabel="Customer"
                      heightClass="h-36"
                    />
                  )}
                </div>

                {/* Order Stage & Payment Controls */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <span className="text-xs font-semibold text-slate-600">Order Stage:</span>
                  <select
                    value={o.order_status}
                    onChange={(e) => updateOrder(o.id, e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                  >
                    {statuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <span className="ml-2 text-xs font-semibold text-slate-600">Payment:</span>
                  <select
                    value={o.payment_status}
                    onChange={(e) => updateOrder(o.id, o.order_status, e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                  >
                    {['Pending', 'Paid', 'Failed', 'Refund Initiated', 'Refunded'].map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                  {o.payment_method === 'UPI_DIRECT' && o.payment_status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => updateOrder(o.id, o.order_status === 'Pending' ? 'Accepted' : o.order_status, 'Paid')}
                      className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Verify UPI &amp; Mark Paid
                    </button>
                  )}
                </div>

                {o.feedback && (
                  <div
                    className={`rounded-lg border p-3 text-xs space-y-1 ${
                      o.feedback.has_complaint === 1
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    <p className="font-bold">
                      Customer Delivered Rating: {o.feedback.overall_rating}/5 ★ (Delivery{' '}
                      {o.feedback.delivery_rating}/5 ★)
                    </p>
                    <p>&ldquo;{o.feedback.review_comment}&rdquo;</p>
                    {o.feedback.has_complaint === 1 && (
                      <p className="font-semibold text-red-800">
                        Complaint ({o.feedback.complaint_type}): {o.feedback.complaint_message}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OwnerPaymentsPanel({
  token,
  liveStatus,
  onReloadStoreInfo,
}: {
  token: string;
  liveStatus?: LiveStoreStatus | null;
  onReloadStoreInfo?: () => Promise<void>;
}) {
  const [payments, setPayments] = useState<
    Array<{
      id: number;
      order_number: string;
      customer_name: string;
      customer_phone: string;
      amount: number;
      method: string;
      provider: string;
      gateway_payment_id: string;
      status: string;
      refund_status: string;
      notes: string;
      created_at: string;
    }>
  >([]);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [primaryUpi, setPrimaryUpi] = useState(liveStatus?.settings?.upi_id || '9817041116@fam');
  const [backupUpi, setBackupUpi] = useState(liveStatus?.settings?.backup_upi_id || '');
  const [primaryQr, setPrimaryQr] = useState(liveStatus?.settings?.primary_qr_image || '');
  const [backupQr, setBackupQr] = useState(liveStatus?.settings?.backup_qr_image || '');
  const [previewQrUrl, setPreviewQrUrl] = useState('');
  const [savingUpi, setSavingUpi] = useState(false);

  useEffect(() => {
    if (liveStatus?.settings) {
      setPrimaryUpi(liveStatus.settings.upi_id || '9817041116@fam');
      setBackupUpi(liveStatus.settings.backup_upi_id || '');
      setPrimaryQr(liveStatus.settings.primary_qr_image || '');
      setBackupQr(liveStatus.settings.backup_qr_image || '');
    }
  }, [liveStatus?.settings]);

  useEffect(() => {
    const targetVpa = primaryUpi.trim();
    if (!targetVpa) {
      setPreviewQrUrl('');
      return;
    }
    QRCode.toDataURL(`upi://pay?pa=${encodeURIComponent(targetVpa)}&pn=Pawan%20Karyana%20Store&cu=INR`, {
      width: 180,
      margin: 3,
      errorCorrectionLevel: 'H',
    })
      .then(setPreviewQrUrl)
      .catch(() => setPreviewQrUrl(''));
  }, [primaryUpi]);

  async function loadPayments() {
    const res = await apiRequest<{ payments: typeof payments }>('/api/owner/payments', { token });
    setPayments(res.payments || []);
  }

  useEffect(() => {
    loadPayments().catch(() => setErrMsg('Unable to load payment records.'));
  }, []);

  function handleQrUpload(file: File, target: 'primary' | 'backup') {
    if (!file.type.startsWith('image/')) {
      setErrMsg('Please upload a valid QR image (JPG, PNG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.length > 900_000) {
        setErrMsg('QR image is too large (>700KB). Please crop or compress it first.');
        return;
      }
      setErrMsg('');
      if (target === 'primary') setPrimaryQr(dataUrl);
      else setBackupQr(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  async function saveUpiConfig(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    setSavingUpi(true);
    try {
      await apiRequest('/api/owner/store-status', {
        method: 'PUT',
        token,
        body: {
          upiId: primaryUpi.trim(),
          backupUpiId: backupUpi.trim(),
          primaryQrImage: primaryQr.trim(),
          backupQrImage: backupQr.trim(),
        },
      });
      if (onReloadStoreInfo) await onReloadStoreInfo();
      setMsg('UPI IDs & QR scanner settings saved live for customer checkout!');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save UPI settings.');
    } finally {
      setSavingUpi(false);
    }
  }

  async function updatePayment(id: number, status: string, refundStatus: string) {
    setMsg('');
    setErrMsg('');
    try {
      await apiRequest(`/api/owner/payments/${id}`, {
        method: 'PUT',
        token,
        body: { status, refundStatus },
      });
      await loadPayments();
      setMsg('Payment & refund status updated!');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update payment status.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-slate-900">Payment &amp; Refund Management</h2>
        {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
        {errMsg && <span className="text-xs font-semibold text-red-600">{errMsg}</span>}
      </div>

      {/* UPI Receiving Fix & Backup Bank UPI Setup */}
      <form onSubmit={saveUpiConfig} className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <h3 className="text-sm font-bold text-slate-900">
              UPI Receiving &amp; Bank Account Scanner Settings
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {primaryUpi.toLowerCase().endsWith('@fam') ? (
                <>
                  <strong className="text-red-700">Zaroori Notice (@fam limit):</strong> FamPay (<span className="font-mono">@fam</span>) ek prepaid wallet hai jisme daily/monthly receive limit poori hone par customer ko{' '}
                  <strong>&ldquo;Money not debited / Exceeded bank limit&rdquo;</strong> error aata hai. Apne normal{' '}
                  <strong>Bank Account UPI ID</strong> (jaise SBI/HDFC/PNB ka <span className="font-mono">@ybl, @oksbi, @okaxis, @paytm</span>) ko neeche daal kar{' '}
                  <strong>Set as Primary</strong> kar dein — sabhi customers ke paise seedhe bank me aane lagenge!
                </>
              ) : (
                <>
                  Customers seedhe aapke Primary UPI (<span className="font-mono font-bold">{primaryUpi}</span>) par scan karke pay kar sakte hain. Backup UPI rakhne se double safety milti hai.
                </>
              )}
            </p>
          </div>
          {previewQrUrl && (
            <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-center shadow-sm">
              <img
                src={previewQrUrl}
                alt={`Live UPI QR Preview ${primaryUpi}`}
                referrerPolicy="no-referrer"
                className="h-24 w-24 mx-auto"
              />
              <p className="mt-1 font-mono text-[10px] font-bold text-slate-700 truncate max-w-[110px]">
                {primaryUpi}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Primary Store UPI ID (Bank UPI Recommended)</label>
            <input
              type="text"
              required
              value={primaryUpi}
              onChange={(e) => setPrimaryUpi(e.target.value)}
              placeholder="e.g. 9817041116@ybl or pawan@oksbi"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs"
            />
            <div className="mt-2 flex items-center gap-2">
              <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                Upload Primary QR Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleQrUpload(f, 'primary');
                  }}
                />
              </label>
              {primaryQr && (
                <button
                  type="button"
                  onClick={() => setPrimaryQr('')}
                  className="text-[11px] font-semibold text-red-600 hover:underline"
                >
                  Clear Uploaded QR
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Backup Bank / Secondary UPI ID
            </label>
            <input
              type="text"
              value={backupUpi}
              onChange={(e) => setBackupUpi(e.target.value)}
              placeholder="e.g. 9817041116@ybl or shop@oksbi"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                Upload Backup QR
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleQrUpload(f, 'backup');
                  }}
                />
              </label>
              {backupUpi.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const oldPrimary = primaryUpi;
                    const oldPrimaryQr = primaryQr;
                    setPrimaryUpi(backupUpi);
                    setPrimaryQr(backupQr);
                    setBackupUpi(oldPrimary);
                    setBackupQr(oldPrimaryQr);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Make Backup Primary</span>
                </button>
              )}
              {backupQr && (
                <button
                  type="button"
                  onClick={() => setBackupQr('')}
                  className="text-[11px] font-semibold text-red-600 hover:underline"
                >
                  Remove Backup QR
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingUpi}
          className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
        >
          {savingUpi ? 'Saving UPI Settings...' : 'Save UPI & Scanner Settings'}
        </button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Order / Customer</th>
              <th className="px-4 py-3">Provider / Ref</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Payment Status</th>
              <th className="px-4 py-3">Refund Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <p className="font-mono font-bold text-slate-900">{p.order_number}</p>
                  <p className="text-slate-600">
                    {p.customer_name} ({p.customer_phone})
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-800">{p.provider}</p>
                  {p.gateway_payment_id && <p className="font-mono text-slate-500">{p.gateway_payment_id}</p>}
                </td>
                <td className="px-4 py-3 font-mono font-bold text-slate-900">₹{p.amount.toFixed(2)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) => updatePayment(p.id, e.target.value, p.refund_status)}
                      className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                    >
                      {['Pending', 'Pending Verification', 'Paid', 'Failed'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {p.status === 'Pending Verification' && (
                      <button
                        type="button"
                        onClick={() => updatePayment(p.id, 'Paid', p.refund_status)}
                        className="h-8 rounded bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Mark Paid
                      </button>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={p.refund_status}
                    onChange={(e) => updatePayment(p.id, p.status, e.target.value)}
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                  >
                    {['None', 'Requested', 'Processing', 'Refunded'].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OwnerDeliveryPanel({
  token,
  onReloadStoreInfo,
}: {
  token: string;
  onReloadStoreInfo: () => Promise<void>;
}) {
  const [settings, setSettings] = useState<DeliverySettings | null>(null);
  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [newPin, setNewPin] = useState('');
  const [newLocality, setNewLocality] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function loadDelivery() {
    const res = await apiRequest<{ settings: DeliverySettings; areas: DeliveryArea[] }>('/api/owner/delivery', { token });
    setSettings(res.settings);
    setAreas(res.areas || []);
  }

  useEffect(() => {
    loadDelivery().catch(() => setErrMsg('Unable to load delivery configuration.'));
  }, []);

  if (!settings) {
    return errMsg ? (
      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">{errMsg}</p>
    ) : (
      <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
    );
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavedMsg('');
    setErrMsg('');
    try {
      await apiRequest('/api/owner/delivery/settings', {
        method: 'PUT',
        token,
        body: {
          deliveryCharge: settings.delivery_charge,
          freeDeliveryMinOrder: settings.free_delivery_min_order,
          minOrderAmount: settings.min_order_amount,
          sameDayDelivery: settings.same_day_delivery === 1,
          deliveryAvailable: settings.delivery_available === 1,
          estimatedDeliveryText: settings.estimated_delivery_text,
          deliveryTimings: settings.delivery_timings,
        },
      });
      setSavedMsg('Delivery charges and settings updated!');
      await onReloadStoreInfo();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save delivery settings.');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form onSubmit={saveSettings} className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">Delivery Charges & Rules</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Charge (₹)</label>
            <input
              type="number"
              min={0}
              value={settings.delivery_charge}
              onChange={(e) => setSettings({ ...settings, delivery_charge: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Free Delivery Above (₹)</label>
            <input
              type="number"
              min={0}
              value={settings.free_delivery_min_order}
              onChange={(e) => setSettings({ ...settings, free_delivery_min_order: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Min Order Amount (₹)</label>
            <input
              type="number"
              min={0}
              value={settings.min_order_amount}
              onChange={(e) => setSettings({ ...settings, min_order_amount: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Estimated Delivery Time</label>
            <input
              type="text"
              value={settings.estimated_delivery_text}
              onChange={(e) => setSettings({ ...settings, estimated_delivery_text: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Timings</label>
            <input
              type="text"
              value={settings.delivery_timings}
              onChange={(e) => setSettings({ ...settings, delivery_timings: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.same_day_delivery === 1}
              onChange={(e) => setSettings({ ...settings, same_day_delivery: e.target.checked ? 1 : 0 })}
            />
            Same-Day Delivery Enabled
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.delivery_available === 1}
              onChange={(e) => setSettings({ ...settings, delivery_available: e.target.checked ? 1 : 0 })}
            />
            Delivery Available
          </label>
        </div>
        <button type="submit" className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white">
          Save Delivery Settings
        </button>
        {savedMsg && <p className="text-xs font-semibold text-emerald-700">{savedMsg}</p>}
        {errMsg && <p className="text-xs font-semibold text-red-600">{errMsg}</p>}
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Kaithal Delivery Areas & PIN Codes ({areas.length})
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrMsg('');
            setSavedMsg('');
            try {
              await apiRequest('/api/owner/delivery/areas', {
                method: 'POST',
                token,
                body: { pincode: newPin, locality: newLocality },
              });
              setNewPin('');
              setNewLocality('');
              setSavedMsg('Delivery area added!');
              await Promise.all([loadDelivery(), onReloadStoreInfo()]);
            } catch (err) {
              setErrMsg(err instanceof Error ? err.message : 'Unable to add delivery area.');
            }
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            type="text"
            required
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            placeholder="PIN (136027)"
            className="h-10 w-28 rounded-lg border border-slate-300 px-3 font-mono text-sm"
          />
          <input
            type="text"
            required
            value={newLocality}
            onChange={(e) => setNewLocality(e.target.value)}
            placeholder="Locality (e.g. Ashoka Garden Colony, Kaithal)"
            className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <button type="submit" className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white">
            Add Area
          </button>
        </form>

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {areas.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
              <span>
                <strong className="font-mono text-blue-700">{a.pincode}</strong> · {a.locality}
              </span>
              <button
                type="button"
                onClick={async () => {
                  setErrMsg('');
                  try {
                    await apiRequest(`/api/owner/delivery/areas/${a.id}`, { method: 'DELETE', token });
                    await Promise.all([loadDelivery(), onReloadStoreInfo()]);
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'Unable to remove area.');
                  }
                }}
                className="text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OwnerOffersPanel({
  token,
  categories,
  products,
  onReloadStoreInfo,
}: {
  token: string;
  categories: Category[];
  products: Product[];
  onReloadStoreInfo: () => Promise<void>;
}) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [offerType, setOfferType] = useState<Offer['offer_type']>('percentage');
  const [scope, setScope] = useState<'all' | 'category' | 'product'>('all');
  const [targetId, setTargetId] = useState('');
  const [discountValue, setDiscountValue] = useState(10);
  const [minPurchaseAmount, setMinPurchaseAmount] = useState(299);
  const [maxDiscount, setMaxDiscount] = useState(100);
  const [usageLimit, setUsageLimit] = useState(200);
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2027-12-31');
  const [description, setDescription] = useState('');
  const [offerMsg, setOfferMsg] = useState('');
  const [offerErr, setOfferErr] = useState('');

  async function loadOffers() {
    const res = await apiRequest<{ offers: Offer[] }>('/api/owner/offers', { token });
    setOffers(res.offers || []);
  }

  useEffect(() => {
    loadOffers().catch(() => setOfferErr('Unable to load offers.'));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setOfferMsg('');
    setOfferErr('');
    try {
      await apiRequest('/api/owner/offers', {
        method: 'POST',
        token,
        body: {
          title,
          code: code || null,
          offerType,
          scope,
          targetId: scope === 'all' ? null : targetId ? Number(targetId) : null,
          discountValue,
          minPurchaseAmount,
          maxDiscount,
          usageLimit,
          startDate,
          endDate,
          description,
        },
      });
      setTitle('');
      setCode('');
      setDescription('');
      setOfferMsg('Offer published live to storefront!');
      await Promise.all([loadOffers(), onReloadStoreInfo()]);
    } catch (err) {
      setOfferErr(err instanceof Error ? err.message : 'Unable to create offer.');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        <h2 className="font-display text-xl font-bold text-slate-900">Active & Scheduled Offers ({offers.length})</h2>
        {offers.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
            <div>
              <p className="text-sm font-bold text-slate-900">{o.title}</p>
              <p className="text-slate-600">
                Type: {o.offer_type} · Code: <strong className="font-mono">{o.code || 'Auto'}</strong> · Used {o.used_count}
                {o.usage_limit ? `/${o.usage_limit}` : ''}
              </p>
              <p className="text-slate-500">
                {o.start_date} to {o.end_date} · Min ₹{o.min_purchase_amount}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setOfferErr('');
                  try {
                    await apiRequest(`/api/owner/offers/${o.id}/toggle`, { method: 'PUT', token });
                    await Promise.all([loadOffers(), onReloadStoreInfo()]);
                  } catch (err) {
                    setOfferErr(err instanceof Error ? err.message : 'Unable to toggle offer.');
                  }
                }}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  o.is_active === 1 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {o.is_active === 1 ? 'Active' : 'Inactive'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOfferErr('');
                  try {
                    await apiRequest(`/api/owner/offers/${o.id}`, { method: 'DELETE', token });
                    await Promise.all([loadOffers(), onReloadStoreInfo()]);
                  } catch (err) {
                    setOfferErr(err instanceof Error ? err.message : 'Unable to delete offer.');
                  }
                }}
                className="text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 space-y-3 self-start">
        <h3 className="font-display text-base font-bold text-slate-900">Create Offer or Coupon</h3>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Offer Title (e.g. Diwali 15% Off)"
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Coupon Code (blank=auto)"
            className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs uppercase"
          />
          <select
            value={offerType}
            onChange={(e) => setOfferType(e.target.value as Offer['offer_type'])}
            className="h-10 rounded-lg border border-slate-300 px-2 text-xs"
          >
            <option value="percentage">Percentage Discount</option>
            <option value="fixed">Fixed Amount Off</option>
            <option value="bogo">Buy 1 Get 1 (Auto)</option>
            <option value="buy2get1">Buy 2 Get 1 (Auto)</option>
            <option value="festival">Festival Offer</option>
            <option value="first_order">First Order Discount</option>
            <option value="free_delivery">Free Delivery Coupon</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={scope}
            onChange={(e) => {
              const nextScope = e.target.value as 'all' | 'category' | 'product';
              setScope(nextScope);
              if (nextScope === 'category') {
                setTargetId(categories[0] ? String(categories[0].id) : '');
              } else if (nextScope === 'product') {
                setTargetId(products[0] ? String(products[0].id) : '');
              } else {
                setTargetId('');
              }
            }}
            className="h-10 rounded-lg border border-slate-300 px-2 text-xs"
          >
            <option value="all">Entire Store</option>
            <option value="category">Specific Category</option>
            <option value="product">Specific Product</option>
          </select>
          {scope === 'category' && (
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-2 text-xs"
            >
              <option value="">Pick Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {scope === 'product' && (
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-2 text-xs"
            >
              <option value="">Pick Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-slate-600">Discount (% or ₹)</label>
            <input
              type="number"
              value={discountValue}
              onChange={(e) => setDiscountValue(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-slate-600">Min Purchase (₹)</label>
            <input
              type="number"
              value={minPurchaseAmount}
              onChange={(e) => setMinPurchaseAmount(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-slate-600">Max Discount (₹)</label>
            <input
              type="number"
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-slate-600">Usage Limit</label>
            <input
              type="number"
              value={usageLimit}
              onChange={(e) => setUsageLimit(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2 font-mono"
            />
          </div>
          <div>
            <label className="text-slate-600">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2"
            />
          </div>
          <div>
            <label className="text-slate-600">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 h-9 w-full rounded border border-slate-300 px-2"
            />
          </div>
        </div>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description for customers..."
          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
        />
        <button type="submit" className="h-10 w-full rounded-lg bg-blue-700 text-xs font-semibold text-white">
          Publish Offer
        </button>
        {offerMsg && <p className="text-xs font-semibold text-emerald-700">{offerMsg}</p>}
        {offerErr && <p className="text-xs font-semibold text-red-600">{offerErr}</p>}
      </form>
    </div>
  );
}

export function OwnerScheduleAndSettingsPanel({
  token,
  liveStatus,
  mode,
  onReloadStoreInfo,
}: {
  token: string;
  liveStatus: LiveStoreStatus;
  mode: 'schedule' | 'holidays' | 'website';
  onReloadStoreInfo: () => Promise<void>;
}) {
  const s = liveStatus.settings;
  const [isOpen, setIsOpen] = useState(s.is_open === 1);
  const [paused, setPaused] = useState(s.online_orders_paused === 1);
  const [openTime, setOpenTime] = useState(s.opening_time);
  const [closeTime, setCloseTime] = useState(s.closing_time);
  const [weeklyHoliday, setWeeklyHoliday] = useState(s.weekly_holiday);
  const [sundayStatus, setSundayStatus] = useState(s.sunday_status);

  const [storeName, setStoreName] = useState(s.store_name);
  const [tagline, setTagline] = useState(s.tagline);
  const [phone, setPhone] = useState(s.phone);
  const [wa, setWa] = useState(s.whatsapp_number);
  const [upiId, setUpiId] = useState(s.upi_id);
  const [backupUpiId, setBackupUpiId] = useState(s.backup_upi_id || '');
  const [address, setAddress] = useState(s.address);
  const [storeLat, setStoreLat] = useState<number | null>(
    typeof s.store_lat === 'number' ? s.store_lat : 29.8012
  );
  const [storeLng, setStoreLng] = useState<number | null>(
    typeof s.store_lng === 'number' ? s.store_lng : 76.4118
  );
  const [gstin, setGstin] = useState(s.gstin);
  const [notice, setNotice] = useState(s.special_notice);
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [holidays, setHolidays] = useState<
    Array<{ id: number; date: string; title: string; type: string; special_opening_time: string; special_closing_time: string; is_closed: number }>
  >([]);
  const [hDate, setHDate] = useState('');
  const [hTitle, setHTitle] = useState('');
  const [hType, setHType] = useState<'special' | 'festival'>('festival');
  const [hClosed, setHClosed] = useState(true);
  const [hOpen, setHOpen] = useState('09:00');
  const [hClose, setHClose] = useState('14:00');
  const [hMsg, setHMsg] = useState('');

  // Keep local form synchronized whenever store settings reload from backend
  useEffect(() => {
    const next = liveStatus.settings;
    setIsOpen(next.is_open === 1);
    setPaused(next.online_orders_paused === 1);
    setOpenTime(next.opening_time);
    setCloseTime(next.closing_time);
    setWeeklyHoliday(next.weekly_holiday);
    setSundayStatus(next.sunday_status);
    setStoreName(next.store_name);
    setTagline(next.tagline);
    setPhone(next.phone);
    setWa(next.whatsapp_number);
    setUpiId(next.upi_id);
    setBackupUpiId(next.backup_upi_id || '');
    setAddress(next.address);
    setStoreLat(typeof next.store_lat === 'number' ? next.store_lat : 29.8012);
    setStoreLng(typeof next.store_lng === 'number' ? next.store_lng : 76.4118);
    setGstin(next.gstin);
    setNotice(next.special_notice);
  }, [liveStatus.settings]);

  async function loadHolidays() {
    const res = await apiRequest<{ holidays: typeof holidays }>('/api/owner/holidays', { token });
    setHolidays(res.holidays || []);
  }

  useEffect(() => {
    loadHolidays().catch(() => {});
  }, []);

  async function saveStoreSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    setErrMsg('');
    setSaving(true);
    try {
      await apiRequest('/api/owner/store-status', {
        method: 'PUT',
        token,
        body:
          mode === 'website'
            ? {
                storeName,
                tagline,
                phone,
                whatsappNumber: wa,
                upiId,
                backupUpiId,
                address,
                storeLat,
                storeLng,
                gstin,
                specialNotice: notice,
              }
            : {
                isOpen,
                onlineOrdersPaused: paused,
                openingTime: openTime,
                closingTime: closeTime,
                weeklyHoliday,
                sundayStatus,
              },
      });
      await onReloadStoreInfo();
      setSavedMsg('Store settings saved and reflected live on the website!');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save store settings.');
    } finally {
      setSaving(false);
    }
  }

  if (mode === 'website') {
    return (
      <div className="space-y-6">
        <form onSubmit={saveStoreSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Website & Store Settings</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Store Name</label>
              <input type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tagline</label>
              <input type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Inquiry Phone</label>
              <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">WhatsApp Number</label>
              <input type="text" value={wa} onChange={(e) => setWa(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Primary Store UPI ID</label>
              <input type="text" value={upiId} onChange={(e) => setUpiId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Backup Bank UPI ID (Optional)</label>
              <input type="text" value={backupUpiId} onChange={(e) => setBackupUpiId(e.target.value)} placeholder="e.g. 9817041116@ybl" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
              <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">Full Address</label>
                <button
                  type="button"
                  onClick={() =>
                    setAddress(
                      'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027'
                    )
                  }
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Fill Ashoka Garden Colony Address
                </button>
              </div>
              <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <GpsLocationPicker
                lat={storeLat}
                lng={storeLng}
                note={address}
                showStorePin={false}
                title="Exact Dukan GPS Location (Apni Dukan Ki Sahi Pin Set Karein)"
                subtitle="Google Maps link paste karein, 'Detect My Live GPS' dabayein, ya map par apni dukan ke gate/gali par tap karein aur niche Save dabayein."
                previewTitle="Pawan Karyana Store Exact Location Pin (Tap/Drag)"
                noteLabel="Store Address synced with Map"
                onChange={(next) => {
                  setStoreLat(next.lat);
                  setStoreLng(next.lng);
                  if (next.note && next.note !== address && !next.note.startsWith('Pinned at ')) {
                    setAddress(next.note);
                  }
                }}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Homepage Notice</label>
              <input type="text" value={notice} onChange={(e) => setNotice(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
            >
              {saving ? 'Saving...' : 'Save Website Settings'}
            </button>
            <button
              type="button"
              onClick={async () => {
                setErrMsg('');
                try {
                  const res = await fetch('/api/owner/backup', {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (!res.ok) throw new Error('Backup download failed.');
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'pawan-karyana-backup.json';
                  a.click();
                  URL.revokeObjectURL(url);
                } catch (err) {
                  setErrMsg(err instanceof Error ? err.message : 'Backup download failed.');
                }
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span>Download Full Database Backup (JSON)</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setErrMsg('');
                try {
                  const res = await fetch('/api/owner/export-project-zip', {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (!res.ok) throw new Error('ZIP export failed.');
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'pawan-karyana-store-render.zip';
                  a.click();
                  URL.revokeObjectURL(url);
                } catch (err) {
                  setErrMsg(err instanceof Error ? err.message : 'ZIP export failed.');
                }
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              <Download className="h-4 w-4" />
              <span>Download Render-Ready Project (.zip)</span>
            </button>
          </div>
          {savedMsg && <p className="text-xs font-semibold text-emerald-700">{savedMsg}</p>}
          {errMsg && <p className="text-xs font-semibold text-red-600">{errMsg}</p>}
        </form>
      </div>
    );
  }

  const timingsBlock = (
    <form onSubmit={saveStoreSettings} className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
      <h2 className="font-display text-xl font-bold text-slate-900">Store Timings &amp; Owner Open/Close Control</h2>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900">Master Store Open / Close Switch</p>
            <p className="text-xs text-slate-600">Strictly controlled by Owner only.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className={`h-10 rounded-lg px-4 text-xs font-bold text-white ${
              isOpen ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          >
            {isOpen ? 'STORE OPEN' : 'STORE CLOSED'}
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />
          Temporarily Pause Online Orders (Keep store info visible)
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Opening Time</label>
          <input type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Closing Time</label>
          <input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Sunday Status</label>
          <select value={sundayStatus} onChange={(e) => setSundayStatus(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
            <option value="Working">Sunday Working Day</option>
            <option value="Holiday">Sunday Holiday</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Weekly Holiday</label>
          <select value={weeklyHoliday} onChange={(e) => setWeeklyHoliday(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
            {['None', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="submit"
        disabled={saving}
        className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
      >
        {saving ? 'Saving...' : 'Save Timings & Status'}
      </button>
      {savedMsg && <p className="text-xs font-semibold text-emerald-700">{savedMsg}</p>}
      {errMsg && <p className="text-xs font-semibold text-red-600">{errMsg}</p>}
    </form>
  );

  const holidaysBlock = (
    <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
      <h2 className="font-display text-xl font-bold text-slate-900">Special &amp; Festival Holidays</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setHMsg('');
          setErrMsg('');
          try {
            await apiRequest('/api/owner/holidays', {
              method: 'POST',
              token,
              body: {
                date: hDate,
                title: hTitle,
                type: hType,
                isClosed: hClosed,
                specialOpeningTime: hClosed ? '' : hOpen,
                specialClosingTime: hClosed ? '' : hClose,
              },
            });
            setHDate('');
            setHTitle('');
            setHMsg('Holiday added to store schedule!');
            await Promise.all([loadHolidays(), onReloadStoreInfo()]);
          } catch (err) {
            setErrMsg(err instanceof Error ? err.message : 'Unable to save holiday.');
          }
        }}
        className="space-y-3 rounded-xl bg-slate-50 p-4"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input type="date" required value={hDate} onChange={(e) => setHDate(e.target.value)} className="h-10 rounded border border-slate-300 bg-white px-2 text-xs" />
          <input type="text" required value={hTitle} onChange={(e) => setHTitle(e.target.value)} placeholder="Holiday / Festival Name" className="h-10 rounded border border-slate-300 bg-white px-3 text-xs sm:col-span-2" />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select value={hType} onChange={(e) => setHType(e.target.value as 'special' | 'festival')} className="h-9 rounded border border-slate-300 bg-white px-2">
            <option value="festival">Festival Holiday</option>
            <option value="special">Special Holiday</option>
          </select>
          <label className="flex items-center gap-1.5 font-medium">
            <input type="checkbox" checked={hClosed} onChange={(e) => setHClosed(e.target.checked)} />
            Full Day Closed
          </label>
          {!hClosed && (
            <div className="flex items-center gap-1">
              <input type="time" value={hOpen} onChange={(e) => setHOpen(e.target.value)} className="h-9 rounded border border-slate-300 bg-white px-2" />
              <span>to</span>
              <input type="time" value={hClose} onChange={(e) => setHClose(e.target.value)} className="h-9 rounded border border-slate-300 bg-white px-2" />
            </div>
          )}
        </div>
        <button type="submit" className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white">
          Add Holiday
        </button>
        {hMsg && <p className="text-xs font-semibold text-emerald-700">{hMsg}</p>}
      </form>

      <div className="space-y-2">
        {holidays.length === 0 ? (
          <p className="text-xs text-slate-500">No upcoming holidays scheduled.</p>
        ) : (
          holidays.map((h) => (
            <div key={h.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
              <div>
                <p className="font-bold text-slate-900">
                  {h.date} · {h.title}
                </p>
                <p className="text-slate-500">
                  {h.is_closed === 1 ? 'Closed All Day' : `Special Hours: ${h.special_opening_time} - ${h.special_closing_time}`}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/owner/holidays/${h.id}`, { method: 'DELETE', token });
                  await Promise.all([loadHolidays(), onReloadStoreInfo()]);
                }}
                className="text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {mode === 'holidays' ? (
        <>
          {holidaysBlock}
          {timingsBlock}
        </>
      ) : (
        <>
          {timingsBlock}
          {holidaysBlock}
        </>
      )}
    </div>
  );
}

export function OwnerEngagementAndReportsPanel({
  token,
  section,
}: {
  token: string;
  section: 'customers' | 'reviews' | 'complaints' | 'reports';
}) {
  const [customers, setCustomers] = useState<
    Array<{ id: number; name: string; phone: string; email: string | null; order_count: number; total_spent: number }>
  >([]);
  const [reviews, setReviews] = useState<
    Array<{ id: number; product_name: string; customer_name: string; rating: number; comment: string; created_at: string }>
  >([]);
  const [orderFeedbacks, setOrderFeedbacks] = useState<
    Array<{
      id: number;
      order_number: string;
      customer_name: string;
      customer_phone: string;
      overall_rating: number;
      delivery_rating: number;
      review_comment: string;
      has_complaint: number;
      complaint_type: string;
      complaint_message: string;
      created_at: string;
    }>
  >([]);
  const [complaints, setComplaints] = useState<
    Array<{
      id: number;
      order_number?: string | null;
      customer_name: string;
      customer_phone: string;
      type: string;
      message: string;
      status: string;
      owner_response: string;
      created_at?: string;
    }>
  >([]);
  const [replyMap, setReplyMap] = useState<Record<number, string>>({});
  const [statusMap, setStatusMap] = useState<Record<number, string>>({});
  const [actionMsg, setActionMsg] = useState('');
  const [reports, setReports] = useState<{
    dailySales: Array<{ day: string; orders: number; revenue: number }>;
    topProducts: Array<{ product_name: string; weight_label: string; units_sold: number; revenue: number }>;
    paymentBreakdown: Array<{ payment_method: string; count: number; amount: number }>;
    auditLogs: Array<{ id: number; actor_name: string; action: string; entity_type: string; details: string; created_at: string }>;
  } | null>(null);
  const [loadErr, setLoadErr] = useState('');

  async function loadData() {
    setLoadErr('');
    if (section === 'customers') {
      const r = await apiRequest<{ customers: typeof customers }>('/api/owner/customers', { token });
      setCustomers(r.customers || []);
    } else if (section === 'reviews') {
      const r = await apiRequest<{ reviews: typeof reviews; orderFeedbacks?: typeof orderFeedbacks }>(
        '/api/owner/reviews',
        { token }
      );
      setReviews(r.reviews || []);
      setOrderFeedbacks(r.orderFeedbacks || []);
    } else if (section === 'complaints') {
      const r = await apiRequest<{ complaints: typeof complaints }>('/api/owner/complaints', { token });
      setComplaints(r.complaints || []);
    } else if (section === 'reports') {
      const r = await apiRequest<NonNullable<typeof reports>>('/api/owner/reports', { token });
      setReports(r);
    }
  }

  useEffect(() => {
    setActionMsg('');
    loadData().catch((err) => setLoadErr(err instanceof Error ? err.message : 'Unable to load data.'));
  }, [section]);

  if (loadErr) {
    return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">{loadErr}</p>;
  }

  if (section === 'customers') {
    return (
      <div className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-900">Registered Customers ({customers.length})</h2>
        {customers.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            No registered customers yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Total Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{c.phone}</td>
                    <td className="px-4 py-3">{c.order_count}</td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">₹{c.total_spent.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (section === 'reviews') {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Delivered Order Ratings ({orderFeedbacks.length})
          </h2>
          {orderFeedbacks.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
              No delivered order ratings submitted yet.
            </p>
          ) : (
            orderFeedbacks.map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                    <span className="font-mono">{f.order_number}</span> · Overall {f.overall_rating}/5 · Delivery{' '}
                    {f.delivery_rating}/5
                  </p>
                  <span className="text-xs text-slate-500">
                    {f.customer_name} (+91 {f.customer_phone})
                  </span>
                </div>
                <p className="text-slate-700">{f.review_comment}</p>
                {f.has_complaint === 1 && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">
                    <strong>Complaint ({f.complaint_type}):</strong> {f.complaint_message}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-slate-900">Product Reviews ({reviews.length})</h2>
            {actionMsg && <span className="text-xs font-semibold text-emerald-700">{actionMsg}</span>}
          </div>
          {reviews.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
              No product reviews yet.
            </p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <div>
                  <p className="font-bold text-slate-900">
                    {r.product_name} · {r.rating}/5 ★
                  </p>
                  <p className="mt-1 text-slate-700">{r.comment}</p>
                  <p className="mt-1 text-xs text-slate-500">By {r.customer_name}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setActionMsg('');
                    try {
                      await apiRequest(`/api/owner/reviews/${r.id}`, { method: 'DELETE', token });
                      setActionMsg('Product review deleted.');
                      await loadData();
                    } catch (err) {
                      setActionMsg(err instanceof Error ? err.message : 'Unable to delete review.');
                    }
                  }}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === 'complaints') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Customer Complaints &amp; Price Reports ({complaints.length})
          </h2>
          {actionMsg && <span className="text-xs font-semibold text-emerald-700">{actionMsg}</span>}
        </div>
        {complaints.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            No complaints reported.
          </p>
        ) : (
          complaints.map((c) => {
            const currentStatus = statusMap[c.id] ?? c.status;
            return (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {c.type} · {c.customer_name} ({c.customer_phone})
                    {c.order_number ? ` · Order ${c.order_number}` : ''}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-semibold ${
                      c.status === 'Resolved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : c.status === 'In Review'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <p className="text-slate-700">{c.message}</p>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={currentStatus}
                    onChange={(e) => setStatusMap({ ...statusMap, [c.id]: e.target.value })}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                  >
                    <option value="Open">Open</option>
                    <option value="In Review">In Review</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                  <input
                    type="text"
                    value={replyMap[c.id] ?? c.owner_response}
                    onChange={(e) => setReplyMap({ ...replyMap, [c.id]: e.target.value })}
                    placeholder="Write owner response..."
                    className="h-9 flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setActionMsg('');
                      try {
                        await apiRequest(`/api/owner/complaints/${c.id}`, {
                          method: 'PUT',
                          token,
                          body: { status: currentStatus, ownerResponse: replyMap[c.id] ?? c.owner_response },
                        });
                        setActionMsg(`Complaint #${c.id} updated (${currentStatus}).`);
                        await loadData();
                      } catch (err) {
                        setActionMsg(err instanceof Error ? err.message : 'Unable to save complaint response.');
                      }
                    }}
                    className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Save Response
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-base font-bold text-slate-900">Daily Sales Revenue</h3>
          <div className="mt-3 space-y-2 text-xs tabular-nums">
            {(reports?.dailySales || []).length === 0 ? (
              <p className="text-slate-500">No sales recorded yet.</p>
            ) : (
              (reports?.dailySales || []).map((d) => (
                <div key={d.day} className="flex justify-between border-b border-slate-100 py-1.5">
                  <span className="font-mono text-slate-700">{d.day}</span>
                  <span>{d.orders} orders</span>
                  <span className="font-mono font-bold text-blue-700">₹{d.revenue.toFixed(2)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-base font-bold text-slate-900">Top-Selling Products</h3>
          <div className="mt-3 space-y-2 text-xs tabular-nums">
            {(reports?.topProducts || []).length === 0 ? (
              <p className="text-slate-500">No product sales recorded yet.</p>
            ) : (
              (reports?.topProducts || []).map((tp, idx) => (
                <div key={idx} className="flex justify-between border-b border-slate-100 py-1.5">
                  <span className="truncate font-medium text-slate-900">
                    {tp.product_name} ({tp.weight_label})
                  </span>
                  <span>{tp.units_sold} sold</span>
                  <span className="font-mono font-bold text-slate-900">₹{tp.revenue.toFixed(2)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-base font-bold text-slate-900">Payment Mode Breakdown</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs tabular-nums">
          {(reports?.paymentBreakdown || []).length === 0 ? (
            <p className="text-slate-500">No payment records yet.</p>
          ) : (
            (reports?.paymentBreakdown || []).map((pm) => (
              <div key={pm.payment_method} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-700">
                  {pm.payment_method === 'UPI_DIRECT' ? 'FamPay / FamX UPI' : pm.payment_method}
                </p>
                <p className="mt-1 font-mono text-base font-bold text-blue-700">₹{Number(pm.amount || 0).toFixed(2)}</p>
                <p className="text-slate-500">{pm.count} order(s)</p>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-base font-bold text-slate-900">Owner Security &amp; Action Audit Log</h3>
        <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto text-xs">
          {(reports?.auditLogs || []).map((log) => (
            <div key={log.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5">
              <span>
                <strong className="font-mono text-blue-700">{log.action}</strong> · {log.details}
              </span>
              <span className="text-slate-500">{new Date(log.created_at).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
