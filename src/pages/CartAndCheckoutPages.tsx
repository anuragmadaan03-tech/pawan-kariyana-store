import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LocateFixed,
  MapPin,
  Minus,
  PhoneCall,
  Plus,
  Printer,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { LiveLocationPreview, requestCurrentGpsLocation } from '../components/LiveLocationMap.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { apiRequest } from '../lib/api.ts';
import { downloadOrderInvoicePdf, printOrderInvoicePdf } from '../lib/invoicePdf.ts';
import type {
  AppPage,
  AuthUser,
  CartItemLocal,
  CartQuote,
  Order,
  StoreInfoBundle,
} from '../types.ts';

interface CartPageProps {
  cartItems: CartItemLocal[];
  quote: CartQuote | null;
  couponCode: string;
  onCouponChange: (c: string) => void;
  pincode: string;
  onPincodeChange: (p: string) => void;
  storeInfo: StoreInfoBundle | null;
  onUpdateQty: (variantId: number, qty: number) => void;
  onClearCart: () => void;
  onNavigate: (page: AppPage) => void;
}

export function CartPage({
  cartItems,
  quote,
  couponCode,
  onCouponChange,
  pincode,
  onPincodeChange,
  storeInfo,
  onUpdateQty,
  onClearCart,
  onNavigate,
}: CartPageProps) {
  const [draftCoupon, setDraftCoupon] = useState(couponCode);
  const live = storeInfo?.liveStatus;
  const activeCoupons = (storeInfo?.activeOffers || []).filter((o) => Boolean(o.code));

  useEffect(() => {
    setDraftCoupon(couponCode);
  }, [couponCode]);

  if (cartItems.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">Your Shopping Cart is Empty</h1>
        <p className="mt-2 text-sm text-slate-600">
          Add atta, basmati rice, cooking oils, dals, or spices from our store catalogue.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="mt-6 h-11 rounded-lg bg-blue-700 px-6 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Browse Groceries
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">Shopping Cart</h1>
          <p className="mt-1 text-sm text-slate-600">
            Quantities, discounts, and Kaithal delivery fees update automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={onClearCart}
          className="text-xs font-semibold text-slate-500 hover:text-red-600"
        >
          Clear Cart
        </button>
      </div>

      {live && !live.isOpenForOrders && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Store Closed: {live.reason}</p>
          <p className="mt-0.5 text-xs">{live.nextOpeningText}</p>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Cart Line Items */}
        <div className="space-y-4 lg:col-span-8">
          {(quote?.lineItems || []).map((item) => (
            <div
              key={item.variantId}
              className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-4">
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <ProductVisual imageUrl={item.imageUrl} name={item.productName} brand={item.brand} />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase">
                    {item.brand || 'Pawan Karyana'} · {item.weightLabel}
                  </p>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    {item.productName}
                  </h2>
                  <div className="mt-1 flex items-center gap-2 text-sm tabular-nums">
                    <span className="font-bold text-slate-900">₹{item.unitPrice}</span>
                    {item.unitPrice < item.mrp && (
                      <span className="text-xs text-slate-400 line-through">₹{item.mrp}</span>
                    )}
                    <span className="text-xs text-slate-500">· GST {item.gstPercent}% incl.</span>
                  </div>
                  {item.autoOfferTitle && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      Offer applied: {item.autoOfferTitle} (-₹{item.autoOfferDiscount})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="flex h-10 items-center rounded-lg border border-slate-300">
                  <button
                    type="button"
                    aria-label="Decrease"
                    onClick={() => onUpdateQty(item.variantId, item.quantity - 1)}
                    className="flex h-full w-9 items-center justify-center text-slate-700 hover:bg-slate-50 rounded-l-lg"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold text-slate-900 tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase"
                    onClick={() =>
                      item.quantity < item.availableStock && onUpdateQty(item.variantId, item.quantity + 1)
                    }
                    className="flex h-full w-9 items-center justify-center text-slate-700 hover:bg-slate-50 rounded-r-lg"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="w-20 text-right tabular-nums">
                  <p className="text-base font-bold text-slate-900">₹{item.lineTotal}</p>
                </div>

                <button
                  type="button"
                  aria-label="Remove item"
                  onClick={() => onUpdateQty(item.variantId, 0)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Bill Summary & Coupon Panel */}
        <aside className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="font-display text-lg font-bold text-slate-900">Bill Summary</h2>

            {/* Delivery PIN */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                Delivery PIN Code (Kaithal)
              </label>
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => onPincodeChange(e.target.value.replace(/\D/g, ''))}
                placeholder="136027"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {quote?.deliveryAreaMessage && (
                <p
                  className={`mt-1.5 text-xs ${
                    quote.deliveryEligible ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {quote.deliveryAreaMessage}
                </p>
              )}
            </div>

            {/* Coupon Box */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">Apply Coupon Code</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={draftCoupon}
                  onChange={(e) => setDraftCoupon(e.target.value.toUpperCase())}
                  placeholder="e.g. WELCOME50"
                  className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onCouponChange(draftCoupon)}
                  className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Apply
                </button>
              </div>
              {quote?.couponMessage && (
                <p
                  className={`mt-1.5 text-xs font-medium ${
                    quote.appliedCoupon ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {quote.couponMessage}
                </p>
              )}
              {activeCoupons.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeCoupons.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setDraftCoupon(c.code || '');
                        onCouponChange(c.code || '');
                      }}
                      className="rounded border border-blue-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Totals Breakdown */}
            {quote && (
              <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>MRP Total</span>
                  <span>₹{quote.mrpTotal.toFixed(2)}</span>
                </div>
                {quote.itemSavings > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Product Discounts</span>
                    <span>- ₹{quote.itemSavings.toFixed(2)}</span>
                  </div>
                )}
                {quote.autoOfferDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Special Offer Savings</span>
                    <span>- ₹{quote.autoOfferDiscount.toFixed(2)}</span>
                  </div>
                )}
                {quote.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Coupon ({quote.appliedCoupon})</span>
                    <span>- ₹{quote.couponDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Included GST</span>
                  <span>₹{quote.gstAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span>
                    {quote.deliveryCharge === 0 ? (
                      <strong className="text-emerald-700">FREE</strong>
                    ) : (
                      `₹${quote.deliveryCharge.toFixed(2)}`
                    )}
                  </span>
                </div>

                {quote.freeDeliveryRemaining > 0 && (
                  <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-800">
                    Add ₹{quote.freeDeliveryRemaining.toFixed(0)} more to unlock Free Delivery (above ₹
                    {quote.deliverySettings.free_delivery_min_order}).
                  </p>
                )}

                <div className="flex justify-between border-t border-slate-300 pt-3 text-base font-extrabold text-slate-900">
                  <span>Final Bill Amount</span>
                  <span className="text-blue-700">₹{quote.grandTotal.toFixed(2)}</span>
                </div>
              </div>
            )}

            {quote && quote.errors.length > 0 && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {quote.errors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            )}

            {(() => {
              const ownerHardClosed = live
                ? !live.isOpenForOrders && !live.reason.startsWith('Store hours are')
                : false;
              const afterHoursOnly = live
                ? !live.isOpenForOrders && live.reason.startsWith('Store hours are')
                : false;
              const disabledReason =
                quote && quote.errors.length > 0
                  ? quote.errors[0]
                  : quote && !quote.deliveryEligible
                    ? quote.deliveryAreaMessage || 'Delivery is unavailable for this PIN code.'
                    : ownerHardClosed
                      ? `${live?.reason || 'Store is currently closed.'} ${live?.nextOpeningText || ''}`.trim()
                      : '';
              const isDisabled = Boolean(disabledReason);

              return (
                <>
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onNavigate('checkout')}
                    className="mt-5 h-11 w-full rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                  >
                    {ownerHardClosed
                      ? `Store Closed · ${live?.nextOpeningText || 'Check Store Hours'}`
                      : 'Proceed to Checkout'}
                  </button>
                  {disabledReason && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                      {disabledReason}
                    </p>
                  )}
                  {afterHoursOnly && !disabledReason && (
                    <p className="mt-2 rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-xs font-medium text-blue-900">
                      Outside daily shop hours ({live?.reason}). You can still proceed to checkout to schedule delivery for the next opening slot.
                    </p>
                  )}
                </>
              );
            })()}
          </div>
        </aside>
      </div>
    </main>
  );
}

interface CheckoutPageProps {
  cartItems: CartItemLocal[];
  quote: CartQuote | null;
  couponCode: string;
  pincode: string;
  onPincodeChange: (p: string) => void;
  user: AuthUser | null;
  token: string | null;
  storeInfo: StoreInfoBundle | null;
  onClearCart: () => void;
  onNavigate: (page: AppPage, extra?: { trackNumber?: string }) => void;
}

export function CheckoutPage({
  cartItems,
  quote,
  couponCode,
  pincode,
  onPincodeChange,
  user,
  token,
  storeInfo,
  onClearCart,
  onNavigate,
}: CheckoutPageProps) {
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [street, setStreet] = useState('');
  const [locality, setLocality] = useState('Model Town, Kaithal');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [customerLocationNote, setCustomerLocationNote] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI_DIRECT' | 'COD'>('UPI_DIRECT');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Saved addresses for logged-in user
  const [savedAddresses, setSavedAddresses] = useState<
    Array<{
      id: number;
      label: string;
      recipient_name: string;
      phone: string;
      street: string;
      locality: string;
      pincode: string;
    }>
  >([]);

  // FamPay UPI modal state
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [upiRefInput, setUpiRefInput] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const upiId = storeInfo?.liveStatus?.settings?.upi_id || '9817041116@fam';

  useEffect(() => {
    if (token) {
      apiRequest<{ addresses: typeof savedAddresses }>('/api/customer/addresses', { token })
        .then((d) => {
          setSavedAddresses(d.addresses || []);
          if (d.addresses?.[0] && !street) {
            setName(d.addresses[0].recipient_name);
            setPhone(d.addresses[0].phone);
            setStreet(d.addresses[0].street);
            setLocality(d.addresses[0].locality);
            onPincodeChange(d.addresses[0].pincode);
          }
        })
        .catch(() => {});
    }
  }, [token]);

  const upiDeepLink = pendingOrder
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('Pawan Karyana Store')}&am=${pendingOrder.total_amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(pendingOrder.order_number)}`
    : '';

  useEffect(() => {
    if (!upiDeepLink) {
      setUpiQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiDeepLink, { width: 210, margin: 1 })
      .then((url) => setUpiQrDataUrl(url))
      .catch(() => setUpiQrDataUrl(''));
  }, [upiDeepLink]);

  if (confirmedOrder) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-7 w-7 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
                Order Confirmed
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                Thank you, {confirmedOrder.customer_name}!
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Order <span className="font-mono font-bold text-slate-900">{confirmedOrder.order_number}</span>{' '}
                · Invoice <span className="font-mono font-semibold">{confirmedOrder.invoice_number}</span>
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-4 tabular-nums">
            <div>
              <p className="text-xs text-slate-500">Order Total</p>
              <p className="font-bold text-slate-900">₹{confirmedOrder.total_amount.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Contact Number</p>
              <p className="font-mono font-semibold text-slate-900">+91 {confirmedOrder.customer_phone}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment Method</p>
              <p className="font-semibold text-slate-900">
                {confirmedOrder.payment_method === 'UPI_DIRECT' ? `FamPay UPI (${upiId})` : confirmedOrder.payment_method}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Order Status</p>
              <p className="font-semibold text-slate-900">{confirmedOrder.order_status}</p>
            </div>
          </div>

          {(confirmedOrder.delivery_instructions || confirmedOrder.notes) && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950">
              <strong>Your Order Instructions:</strong> {confirmedOrder.delivery_instructions || confirmedOrder.notes}
            </div>
          )}

          {typeof confirmedOrder.customer_lat === 'number' && typeof confirmedOrder.customer_lng === 'number' && (
            <div className="mt-4">
              <LiveLocationPreview
                title="Shared Delivery Location Pin"
                lat={confirmedOrder.customer_lat}
                lng={confirmedOrder.customer_lng}
                subtitle={confirmedOrder.customer_location_note || confirmedOrder.delivery_address}
                heightClass="h-40"
              />
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadOrderInvoicePdf(confirmedOrder, storeInfo?.liveStatus?.settings)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-4 w-4" />
              <span>Download PDF Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => printOrderInvoicePdf(confirmedOrder, storeInfo?.liveStatus?.settings)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track-order', { trackNumber: confirmedOrder.order_number })}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Truck className="h-4 w-4" />
              <span>Track Order Live</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (cartItems.length === 0 && !pendingOrder) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-slate-600">No items in cart to checkout.</p>
        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="mt-4 h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white"
        >
          Shop Groceries
        </button>
      </main>
    );
  }

  async function handleShareCustomerGps() {
    setGpsError('');
    setGpsLoading(true);
    try {
      const point = await requestCurrentGpsLocation();
      setCustomerLat(point.lat);
      setCustomerLng(point.lng);
      if (point.address) {
        setCustomerLocationNote(point.address);
      }
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Could not detect GPS location.');
    } finally {
      setGpsLoading(false);
    }
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const created = await apiRequest<{ order: Order }>('/api/orders/place', {
        method: 'POST',
        token,
        body: {
          items: cartItems.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
          couponCode,
          customerName: name,
          customerPhone: phone,
          deliveryAddress: street,
          pincode,
          locality,
          paymentMethod,
          notes: deliveryInstructions,
          deliveryInstructions,
          customerLat,
          customerLng,
          customerLocationNote,
        },
      });

      if (paymentMethod === 'COD') {
        onClearCart();
        setConfirmedOrder(created.order);
        return;
      }

      // FamPay / Direct UPI to 9817041116@fam
      setPendingOrder(created.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpiDirectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingOrder) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const resp = await apiRequest<{ order: Order }>('/api/payments/upi-direct/submit', {
        method: 'POST',
        token,
        body: { orderId: pendingOrder.id, upiReference: upiRefInput },
      });
      onClearCart();
      setPendingOrder(null);
      setConfirmedOrder(resp.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit FamPay UTR reference.');
    } finally {
      setSubmitting(false);
    }
  }

  const live = storeInfo?.liveStatus;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">Checkout &amp; FamPay Payment</h1>
        <button
          type="button"
          onClick={() => onNavigate('cart')}
          className="text-xs font-semibold text-blue-700 hover:underline"
        >
          ← Back to Cart
        </button>
      </div>

      {live && !live.isOpenForOrders && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">Store Hours Notice: {live.reason}</p>
          <p className="mt-0.5">{live.nextOpeningText}</p>
        </div>
      )}

      {/* FamPay UPI (9817041116@fam) Confirmation Modal */}
      {pendingOrder && paymentMethod === 'UPI_DIRECT' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Pay via FamPay UPI ({upiId})
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Order <span className="font-mono font-semibold">{pendingOrder.order_number}</span> · Amount:{' '}
              <strong className="text-blue-700 tabular-nums">₹{pendingOrder.total_amount.toFixed(2)}</strong>
            </p>

            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center">
              <p className="text-xs font-semibold text-slate-700">Scan QR or Pay Official Store FamPay ID</p>
              {upiQrDataUrl && (
                <div className="mt-2.5 flex justify-center">
                  <img
                    src={upiQrDataUrl}
                    alt={`FamPay UPI QR code for ${upiId}`}
                    className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2"
                  />
                </div>
              )}
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <span className="font-mono text-base font-bold text-blue-800">{upiId}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(upiId);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 1500);
                  }}
                  className="rounded border border-blue-200 bg-white px-2 py-1 text-xs font-semibold text-blue-700"
                >
                  <Copy className="inline h-3.5 w-3.5 mr-1" />
                  {copiedUpi ? 'Copied' : 'Copy'}
                </button>
              </div>
              <a
                href={upiDeepLink}
                className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Smartphone className="h-4 w-4" />
                <span>Open FamPay / GPay / PhonePe / Paytm</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-2 text-[11px] text-slate-500">
                0% fee · Pay directly via FamPay or any UPI app into {upiId}
              </p>
            </div>

            <form onSubmit={handleUpiDirectSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Enter 12-Digit FamPay / UPI UTR Reference ID
                </label>
                <input
                  type="text"
                  required
                  value={upiRefInput}
                  onChange={(e) => setUpiRefInput(e.target.value)}
                  placeholder="e.g. 432198765432"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 flex-1 rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {submitting ? 'Submitting...' : 'Confirm FamPay UTR & Place Order'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOrder(null)}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Saved Address Quick Pick */}
          {savedAddresses.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-700 uppercase">Saved Addresses</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setName(addr.recipient_name);
                      setPhone(addr.phone);
                      setStreet(addr.street);
                      setLocality(addr.locality);
                      onPincodeChange(addr.pincode);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs hover:border-blue-500"
                  >
                    <p className="font-semibold text-slate-900">{addr.label}</p>
                    <p className="text-slate-500">
                      {addr.street}, {addr.locality} ({addr.pincode})
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Delivery, Contact & Live Location Details */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">1. Contact, Address &amp; Order Instructions</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <PhoneCall className="h-3.5 w-3.5 text-blue-700" />
                  <span>Customer Contact Number (10-Digit Mobile) *</span>
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="9817041116"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Store owner &amp; delivery partner will call/WhatsApp on this number.
                </p>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  House / Shop No., Street &amp; Landmark *
                </label>
                <input
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="e.g. House 42, Near Hanuman Mandir"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Locality / Sector *</label>
                <input
                  type="text"
                  required
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  placeholder="Model Town, Kaithal"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">PIN Code *</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => onPincodeChange(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Order &amp; Delivery Instructions (For Store Owner &amp; Delivery Partner)
                </label>
                <textarea
                  rows={2}
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  placeholder="e.g. Call before reaching gate, ring bell twice, pack oil & atta separately..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Two-Way Live Location Sharing Box */}
            <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <MapPin className="h-4 w-4 text-blue-700" />
                    <span>Live GPS Location &amp; Address (Two-Way Live Tracking)</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Share your live GPS pin so store &amp; delivery partner find you easily — and you can track the delivery partner live after placing the order.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={handleShareCustomerGps}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    <span>{gpsLoading ? 'Detecting GPS...' : customerLat !== null ? 'Refresh Live GPS' : 'Share Live GPS'}</span>
                  </button>
                  {customerLat !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerLat(null);
                        setCustomerLng(null);
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Live Address / GPS Landmark Note
                </label>
                <input
                  type="text"
                  value={customerLocationNote}
                  onChange={(e) => setCustomerLocationNote(e.target.value)}
                  placeholder="Auto-filled from GPS or type exact gate / gali / shop landmark"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              {gpsError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                  {gpsError}
                </p>
              )}

              {customerLat !== null && customerLng !== null && (
                <LiveLocationPreview
                  title="Your Live Delivery Pin (Visible to Store & Delivery Partner)"
                  lat={customerLat}
                  lng={customerLng}
                  subtitle={customerLocationNote || `${street} ${locality}`.trim()}
                  heightClass="h-44"
                />
              )}
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">2. Payment Method</h2>
            <div className="mt-4 space-y-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                  paymentMethod === 'UPI_DIRECT'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="pay_method"
                  checked={paymentMethod === 'UPI_DIRECT'}
                  onChange={() => setPaymentMethod('UPI_DIRECT')}
                  className="mt-1 text-blue-700"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-blue-700" />
                    <span className="font-semibold text-slate-900">
                      FamPay UPI QR ({upiId}) — 0% Fee
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Scan FamPay QR or pay directly via FamPay, Google Pay, PhonePe, Paytm, or BHIM to{' '}
                    <span className="font-mono font-semibold">{upiId}</span> and enter your UTR number.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                  paymentMethod === 'COD'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="pay_method"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 text-blue-700"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-blue-700" />
                    <span className="font-semibold text-slate-900">Cash on Delivery (COD)</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Pay cash or scan store FamPay UPI QR when groceries arrive at your Kaithal doorstep.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Final Bill Column */}
        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Order Summary</h2>
            <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1 text-sm">
              {(quote?.lineItems || []).map((li) => (
                <div key={li.variantId} className="flex justify-between gap-2 text-slate-700">
                  <span className="truncate">
                    {li.productName} ({li.weightLabel}) × {li.quantity}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    ₹{li.lineTotal.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {quote && (
              <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Items Total</span>
                  <span>₹{quote.subtotal.toFixed(2)}</span>
                </div>
                {quote.autoOfferDiscount + quote.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Offer & Coupon Savings</span>
                    <span>- ₹{(quote.autoOfferDiscount + quote.couponDiscount).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Included GST</span>
                  <span>₹{quote.gstAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Charge</span>
                  <span>{quote.deliveryCharge === 0 ? 'FREE' : `₹${quote.deliveryCharge.toFixed(2)}`}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-3 text-base font-extrabold text-slate-900">
                  <span>Total Payable</span>
                  <span className="text-blue-700">₹{quote.grandTotal.toFixed(2)}</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !quote || !quote.deliveryEligible || quote.errors.length > 0}
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Processing...'
                  : paymentMethod === 'COD'
                    ? `Place COD Order · ₹${quote?.grandTotal.toFixed(2)}`
                    : `Pay ₹${quote?.grandTotal.toFixed(2)} & Confirm`}
              </span>
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}
