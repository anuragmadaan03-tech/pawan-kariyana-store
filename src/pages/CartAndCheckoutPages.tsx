import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minus,
  PhoneCall,
  Plus,
  Printer,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { DeliveredFeedbackCard } from '../components/DeliveredFeedbackCard.tsx';
import { GpsLocationPicker, LiveLocationPreview, getStoreGpsPoint } from '../components/LiveLocationMap.tsx';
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

const OFFICIAL_FAMX_SCANNER_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-04_at_1.55.06_PM_39443929.jpeg';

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
  const [locality, setLocality] = useState('Ashoka Garden Colony, Kaithal');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [customerLocationNote, setCustomerLocationNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI_DIRECT' | 'COD'>('UPI_DIRECT');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Saved addresses & compulsory delivered order check for logged-in user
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
  const [pendingFeedbackOrder, setPendingFeedbackOrder] = useState<Order | null>(null);

  // FamPay / Bank UPI modal state
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [upiPayMode, setUpiPayMode] = useState<'full' | 'split2' | 'partial_cod'>('full');
  const [upiRefInput, setUpiRefInput] = useState('');
  const [upiRef2Input, setUpiRef2Input] = useState('');
  const [partialUpiAmtInput, setPartialUpiAmtInput] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [qrTab, setQrTab] = useState<'static' | 'scanner'>('static');
  const [selectedUpiAccount, setSelectedUpiAccount] = useState<'primary' | 'backup'>('primary');
  const [showFullScanner, setShowFullScanner] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmt, setCopiedAmt] = useState(false);

  const upiId = storeInfo?.liveStatus?.settings?.upi_id || '9817041116@fam';
  const backupUpiId = storeInfo?.liveStatus?.settings?.backup_upi_id?.trim() || '';
  const primaryQrSrc = storeInfo?.liveStatus?.settings?.primary_qr_image?.trim() || OFFICIAL_FAMX_SCANNER_SRC;
  const backupQrSrc = storeInfo?.liveStatus?.settings?.backup_qr_image?.trim() || '';

  // Automatically prefer regular bank UPI ID if configured when primary is @fam prepaid wallet
  useEffect(() => {
    if (backupUpiId && upiId.toLowerCase().endsWith('@fam')) {
      setSelectedUpiAccount('backup');
    }
  }, [backupUpiId, upiId]);

  const activeUpiId = selectedUpiAccount === 'backup' && backupUpiId ? backupUpiId : upiId;
  const activeUploadedQr =
    selectedUpiAccount === 'backup' ? backupQrSrc : primaryQrSrc;
  const isFamWallet = activeUpiId.toLowerCase().endsWith('@fam');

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

      apiRequest<{ orders: Order[] }>('/api/customer/orders', { token })
        .then((d) => {
          const unratedDelivered = (d.orders || []).find(
            (o) => o.order_status === 'Delivered' && !o.feedback
          );
          setPendingFeedbackOrder(unratedDelivered || null);
        })
        .catch(() => {});
    } else {
      setPendingFeedbackOrder(null);
    }
  }, [token]);

  // Static VPA QR without pre-filled &am= or &tn= avoids NPCI unsigned dynamic-QR/intent rejections on P2P VPAs
  const staticUpiPayload = activeUpiId
    ? `upi://pay?pa=${encodeURIComponent(activeUpiId)}&pn=${encodeURIComponent(
        storeInfo?.liveStatus?.settings?.store_name || 'Pawan Karyana Store'
      )}&cu=INR`
    : '';

  useEffect(() => {
    if (!staticUpiPayload) {
      setUpiQrDataUrl('');
      return;
    }
    QRCode.toDataURL(staticUpiPayload, {
      width: 280,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => setUpiQrDataUrl(url))
      .catch(() => setUpiQrDataUrl(''));
  }, [staticUpiPayload]);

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
                {confirmedOrder.payment_method === 'UPI_DIRECT'
                  ? `UPI (${activeUpiId})`
                  : confirmedOrder.payment_method}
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

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (pendingFeedbackOrder) {
      setErrorMsg(
        `Please complete the compulsory rating & complaint check for delivered order ${pendingFeedbackOrder.order_number} first.`
      );
      return;
    }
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
        body: {
          orderId: pendingOrder.id,
          upiReference: upiRefInput,
          upiReference2: upiPayMode === 'split2' ? upiRef2Input : undefined,
          paymentSplitMode: upiPayMode,
          partialUpiAmount: upiPayMode === 'partial_cod' ? Number(partialUpiAmtInput) : undefined,
          paidToUpi: activeUpiId,
        },
      });
      onClearCart();
      setPendingOrder(null);
      setConfirmedOrder(resp.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit UPI UTR reference.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchPendingToCod() {
    if (!pendingOrder) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const resp = await apiRequest<{ order: Order }>('/api/payments/switch-to-cod', {
        method: 'POST',
        token,
        body: { orderId: pendingOrder.id, customerPhone: phone || pendingOrder.customer_phone },
      });
      onClearCart();
      setPendingOrder(null);
      setConfirmedOrder(resp.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to switch order to Cash on Delivery.');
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

      {/* Compulsory Delivered-Order Rating & Complaint Gate */}
      {pendingFeedbackOrder && (
        <div className="mt-5">
          <DeliveredFeedbackCard
            order={pendingFeedbackOrder}
            token={token}
            user={user}
            onSubmitted={() => setPendingFeedbackOrder(null)}
          />
        </div>
      )}

      {/* Full-Screen Scanner Lightbox */}
      {showFullScanner && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/75 p-4">
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2">
              <p className="text-sm font-bold text-slate-900">Pawan Karyana Store · UPI QR ({activeUpiId})</p>
              <button
                type="button"
                onClick={() => setShowFullScanner(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {activeUploadedQr ? (
              <img
                src={activeUploadedQr}
                alt={`Pawan Karyana Store UPI Scanner ${activeUpiId}`}
                referrerPolicy="no-referrer"
                className="w-full rounded-xl border border-slate-200 object-contain max-h-[70vh]"
              />
            ) : (
              upiQrDataUrl && (
                <img
                  src={upiQrDataUrl}
                  alt={`Standard UPI QR for ${activeUpiId}`}
                  referrerPolicy="no-referrer"
                  className="mx-auto w-64 rounded-xl border border-slate-200 bg-white p-3"
                />
              )
            )}
            <p className="mt-2 text-center font-mono text-xs font-bold text-blue-800">{activeUpiId}</p>
          </div>
        </div>
      )}

      {/* UPI / FamPay Confirmation Modal */}
      {pendingOrder && paymentMethod === 'UPI_DIRECT' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/55 p-4">
          <div className="my-4 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Pay Bill via UPI ({activeUpiId})
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Order <span className="font-mono font-semibold">{pendingOrder.order_number}</span> · Pay Exactly:{' '}
                  <strong className="text-blue-700 tabular-nums">₹{pendingOrder.total_amount.toFixed(2)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(pendingOrder.total_amount.toFixed(2));
                  setCopiedAmt(true);
                  setTimeout(() => setCopiedAmt(false), 1500);
                }}
                className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copiedAmt ? 'Amount Copied' : `Copy ₹${pendingOrder.total_amount.toFixed(2)}`}
              </button>
            </div>

            {backupUpiId && (
              <div className="mt-3 flex gap-1.5 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSelectedUpiAccount('primary')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 transition-colors ${
                    selectedUpiAccount === 'primary'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Primary UPI ({upiId})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedUpiAccount('backup')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 transition-colors ${
                    selectedUpiAccount === 'backup'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bank Backup UPI
                </button>
              </div>
            )}

            <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center">
              <div className="mb-3 inline-flex rounded-lg border border-blue-200 bg-white p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setQrTab('static')}
                  className={`rounded-md px-3 py-1 ${
                    qrTab === 'static' ? 'bg-blue-700 text-white' : 'text-slate-600'
                  }`}
                >
                  Clear High-Contrast QR
                </button>
                <button
                  type="button"
                  onClick={() => setQrTab('scanner')}
                  className={`rounded-md px-3 py-1 ${
                    qrTab === 'scanner' ? 'bg-blue-700 text-white' : 'text-slate-600'
                  }`}
                >
                  Store Photo Scanner
                </button>
              </div>

              {qrTab === 'static' ? (
                upiQrDataUrl && (
                  <div className="flex flex-col items-center">
                    <div className="rounded-xl border-2 border-slate-900 bg-white p-2.5 shadow-sm">
                      <img
                        src={upiQrDataUrl}
                        alt={`Standard Static UPI QR for ${activeUpiId}`}
                        referrerPolicy="no-referrer"
                        className="h-44 w-44"
                      />
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-slate-700">
                      Scan &amp; enter amount <span className="font-mono text-blue-800">₹{pendingOrder.total_amount.toFixed(2)}</span> in PhonePe / GPay / Paytm / FamPay
                    </p>
                  </div>
                )
              ) : activeUploadedQr ? (
                <div className="flex flex-col items-center">
                  <div className="w-56 overflow-hidden rounded-xl border-2 border-slate-900 bg-slate-950 p-1.5 shadow-md">
                    <img
                      src={activeUploadedQr}
                      alt={`Store UPI Scanner ${activeUpiId}`}
                      referrerPolicy="no-referrer"
                      className="max-h-64 w-full rounded-lg object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFullScanner(true)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>View Full Scanner Screen</span>
                  </button>
                </div>
              ) : (
                <p className="py-6 text-xs text-slate-600">
                  No uploaded photo scanner for this backup UPI — use Clear High-Contrast QR or copy UPI ID below.
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <span className="rounded bg-white px-2.5 py-1 font-mono text-sm font-bold text-blue-800 border border-blue-200">
                  {activeUpiId}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeUpiId);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 1500);
                  }}
                  className="rounded border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                >
                  <Copy className="inline h-3.5 w-3.5 mr-1" />
                  {copiedUpi ? 'Copied UPI' : 'Copy UPI ID'}
                </button>
                {upiQrDataUrl && (
                  <a
                    href={upiQrDataUrl}
                    download={`pawan-karyana-qr-${activeUpiId}.png`}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Save QR</span>
                  </a>
                )}
              </div>

              {staticUpiPayload && (
                <div className="mt-2.5">
                  <a
                    href={staticUpiPayload}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open UPI App (PhonePe / GPay / Paytm / FamPay)</span>
                  </a>
                </div>
              )}

              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-left text-[11px] leading-relaxed text-amber-950">
                <strong>&ldquo;Money not debited / Bank limit exceeded&rdquo; dikhe to kya karein?</strong>
                <br />
                {isFamWallet && backupUpiId ? (
                  <>
                    1) Upar <strong>Bank Backup UPI ({backupUpiId})</strong> chunein (FamPay wallet limit nahi lagegi).
                    <br />
                  </>
                ) : isFamWallet ? (
                  <>
                    1) <strong>@fam</strong> wallet par kai baar bank receive limit hoti hai — agar payment fail ho to turant niche <strong>Cash / Pay at Doorstep (COD)</strong> button dabayein!
                    <br />
                  </>
                ) : (
                  <>
                    1) <strong>Copy UPI ID</strong> karke PhonePe / GPay me <em>&ldquo;Pay to UPI ID&rdquo;</em> karein.
                    <br />
                  </>
                )}
                2) Bade bill par <strong>2 Small Parts</strong> ya <strong>Small UPI + COD</strong> chunein, ya 1 click me COD par switch karein.
              </div>
            </div>

            <form onSubmit={handleUpiDirectSubmit} className="mt-4 space-y-3">
              {/* Split / Smaller Amount Payment Selector */}
              <div>
                <p className="mb-1 text-[11px] font-semibold text-slate-700">Payment Mode:</p>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setUpiPayMode('full')}
                    className={`rounded-md py-1.5 px-1 ${
                      upiPayMode === 'full' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Full (1 UTR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpiPayMode('split2')}
                    className={`rounded-md py-1.5 px-1 ${
                      upiPayMode === 'split2' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    2 Small Parts
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpiPayMode('partial_cod');
                      if (!partialUpiAmtInput && pendingOrder.total_amount > 500) {
                        setPartialUpiAmtInput(String(Math.min(1000, Math.floor(pendingOrder.total_amount / 2))));
                      }
                    }}
                    className={`rounded-md py-1.5 px-1 ${
                      upiPayMode === 'partial_cod' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Small UPI + COD
                  </button>
                </div>
              </div>

              {upiPayMode === 'split2' && (
                <p className="rounded-lg bg-blue-50 px-3 py-2 text-[11px] text-blue-900">
                  Pay ₹{pendingOrder.total_amount.toFixed(2)} in 2 smaller transfers (e.g. ₹
                  {Math.floor(pendingOrder.total_amount / 2)} + ₹
                  {(pendingOrder.total_amount - Math.floor(pendingOrder.total_amount / 2)).toFixed(2)}) and enter both
                  UTR numbers below.
                </p>
              )}

              {upiPayMode === 'partial_cod' && (
                <div className="space-y-1.5 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-950">
                  <label className="block text-[11px] font-semibold">
                    Smaller Amount Paid Now via UPI (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={Math.max(1, pendingOrder.total_amount - 1)}
                    step="0.01"
                    value={partialUpiAmtInput}
                    onChange={(e) => setPartialUpiAmtInput(e.target.value)}
                    placeholder="e.g. 1000"
                    className="h-9 w-full rounded border border-emerald-300 bg-white px-2.5 font-mono text-xs"
                  />
                  {Number(partialUpiAmtInput) > 0 && Number(partialUpiAmtInput) < pendingOrder.total_amount && (
                    <p className="text-[11px] font-semibold text-emerald-800">
                      Remaining Cash on Delivery: ₹
                      {(pendingOrder.total_amount - Number(partialUpiAmtInput)).toFixed(2)}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {upiPayMode === 'split2'
                    ? '1st Payment 12-Digit UTR Reference ID *'
                    : 'Enter 12-Digit UPI UTR Reference ID (After Successful Payment)'}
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

              {upiPayMode === 'split2' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    2nd Payment 12-Digit UTR Reference ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={upiRef2Input}
                    onChange={(e) => setUpiRef2Input(e.target.value)}
                    placeholder="e.g. 432198765999"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              {errorMsg && <p className="text-xs font-semibold text-red-600">{errorMsg}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 flex-1 rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400"
                >
                  {submitting ? 'Submitting...' : 'Confirm UTR & Place Order'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOrder(null)}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"
                >
                  Close
                </button>
              </div>
            </form>

            <div className="mt-3 border-t border-slate-200 pt-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleSwitchPendingToCod}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
              >
                <Truck className="h-4 w-4 text-emerald-700" />
                <span>UPI Payment Failed? Switch to Cash on Delivery (COD)</span>
              </button>
            </div>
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
            <div className="mt-5">
              <GpsLocationPicker
                lat={customerLat}
                lng={customerLng}
                note={customerLocationNote}
                storeOrigin={getStoreGpsPoint(storeInfo?.liveStatus?.settings)}
                onChange={(next) => {
                  setCustomerLat(next.lat);
                  setCustomerLng(next.lng);
                  setCustomerLocationNote(next.note);
                }}
              />
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">2. Payment Method</h2>
            <div className="mt-4 space-y-3">
              <div
                className={`rounded-xl border p-4 ${
                  paymentMethod === 'UPI_DIRECT'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <label className="flex cursor-pointer items-start gap-3">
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
                        FamPay / FamX UPI Scanner ({upiId}) — 0% Fee
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Scan our official FamX QR below or pay via FamPay, GPay, PhonePe, Paytm to{' '}
                      <span className="font-mono font-semibold">{upiId}</span> and enter your UTR number.
                    </p>
                  </div>
                </label>

                {paymentMethod === 'UPI_DIRECT' && (
                  <div className="mt-4 space-y-3">
                    {backupUpiId && (
                      <div className="flex gap-1.5 rounded-lg bg-white p-1 text-xs font-semibold border border-blue-200">
                        <button
                          type="button"
                          onClick={() => setSelectedUpiAccount('primary')}
                          className={`flex-1 rounded-md px-2.5 py-1.5 ${
                            selectedUpiAccount === 'primary'
                              ? 'bg-blue-700 text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Primary ({upiId})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedUpiAccount('backup')}
                          className={`flex-1 rounded-md px-2.5 py-1.5 ${
                            selectedUpiAccount === 'backup'
                              ? 'bg-emerald-700 text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Backup Bank ({backupUpiId})
                        </button>
                      </div>
                    )}
                    <div className="flex flex-col items-center gap-4 rounded-xl border border-blue-200 bg-white p-4 sm:flex-row">
                      {upiQrDataUrl ? (
                        <div className="w-40 shrink-0 rounded-xl border border-slate-300 bg-white p-2 shadow-sm text-center">
                          <img
                            src={upiQrDataUrl}
                            alt={`Standard Static UPI QR ${activeUpiId}`}
                            referrerPolicy="no-referrer"
                            className="h-36 w-36 mx-auto"
                          />
                          <p className="mt-1 text-[10px] font-semibold text-slate-500">Static UPI QR (All Apps)</p>
                        </div>
                      ) : (
                        activeUploadedQr && (
                          <div className="w-44 shrink-0 overflow-hidden rounded-xl border border-slate-900 bg-slate-950 p-1 shadow-sm">
                            <img
                              src={activeUploadedQr}
                              alt={`Pawan Karyana Store UPI Scanner ${activeUpiId}`}
                              referrerPolicy="no-referrer"
                              className="max-h-48 w-full rounded object-contain"
                            />
                          </div>
                        )
                      )}
                      <div className="flex-1 space-y-2 text-center sm:text-left">
                        <p className="text-xs font-bold uppercase tracking-wide text-blue-800">
                          {selectedUpiAccount === 'backup' && backupUpiId
                            ? 'Backup Bank UPI Scanner'
                            : 'Store UPI & FamX Scanner'}
                        </p>
                        <p className="text-xs text-slate-600">
                          Click <strong>Pay &amp; Confirm</strong>, then scan this clean QR or copy the UPI ID into
                          PhonePe / GPay / Paytm / FamPay and enter your 12-digit UTR (or switch to COD anytime).
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                          <span className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-900">
                            {activeUpiId}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(activeUpiId);
                              setCopiedUpi(true);
                              setTimeout(() => setCopiedUpi(false), 1500);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedUpi ? 'Copied UPI' : 'Copy UPI ID'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowFullScanner(true)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Maximize2 className="h-3 w-3" />
                            <span>View Photo QR</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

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
              disabled={
                submitting ||
                Boolean(pendingFeedbackOrder) ||
                !quote ||
                !quote.deliveryEligible ||
                quote.errors.length > 0
              }
              className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Processing...'
                  : pendingFeedbackOrder
                    ? 'Submit Delivered Order Rating Above First'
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
