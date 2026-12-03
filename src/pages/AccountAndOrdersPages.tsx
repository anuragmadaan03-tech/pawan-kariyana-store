import { Bell, Download, Heart, LogOut, MapPin, Package, Printer, Search, Trash2, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductCard } from '../components/ProductCard.tsx';
import { apiRequest } from '../lib/api.ts';
import { downloadOrderInvoicePdf, printOrderInvoicePdf } from '../lib/invoicePdf.ts';
import type {
  AppPage,
  AuthUser,
  CartItemLocal,
  Order,
  Product,
  StoreInfoBundle,
} from '../types.ts';

export function MyAccountPage({
  user,
  token,
  storeInfo,
  cartItems,
  wishlistedIds,
  onAddToCart,
  onUpdateQty,
  onToggleWishlist,
  onLogout,
  onNavigate,
}: {
  user: AuthUser | null;
  token: string | null;
  storeInfo: StoreInfoBundle | null;
  cartItems: CartItemLocal[];
  wishlistedIds: number[];
  onAddToCart: (productId: number, variantId: number) => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
  onLogout: () => void;
  onNavigate: (page: AppPage, extra?: { productId?: number; trackNumber?: string }) => void;
}) {
  const [tab, setTab] = useState<'orders' | 'addresses' | 'wishlist' | 'payments' | 'complaints' | 'notifications'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<
    Array<{ id: number; label: string; recipient_name: string; phone: string; street: string; locality: string; pincode: string }>
  >([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [payments, setPayments] = useState<
    Array<{ id: number; order_number: string; amount: number; method: string; provider: string; status: string; refund_status: string; created_at: string }>
  >([]);
  const [complaints, setComplaints] = useState<
    Array<{ id: number; order_id: number | null; type: string; message: string; status: string; owner_response: string; created_at: string }>
  >([]);
  const [notifications, setNotifications] = useState<
    Array<{ id: number; title: string; message: string; is_read: number; created_at: string }>
  >([]);

  // New Address Form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrLocality, setAddrLocality] = useState('Model Town, Kaithal');
  const [addrPin, setAddrPin] = useState('136027');

  // New Complaint Form
  const [compType, setCompType] = useState('Delivery Issue');
  const [compOrderId, setCompOrderId] = useState('');
  const [compMsg, setCompMsg] = useState('');
  const [compFeedback, setCompFeedback] = useState('');

  async function loadAccountData() {
    if (!token) return;
    const [o, a, w, p, c, n] = await Promise.all([
      apiRequest<{ orders: Order[] }>('/api/customer/orders', { token }),
      apiRequest<{ addresses: typeof addresses }>('/api/customer/addresses', { token }),
      apiRequest<{ products: Product[] }>('/api/customer/wishlist', { token }),
      apiRequest<{ payments: typeof payments }>('/api/customer/payments', { token }),
      apiRequest<{ complaints: typeof complaints }>('/api/customer/complaints', { token }),
      apiRequest<{ notifications: typeof notifications }>('/api/customer/notifications', { token }),
    ]);
    setOrders(o.orders || []);
    setAddresses(a.addresses || []);
    setWishlistProducts(w.products || []);
    setPayments(p.payments || []);
    setComplaints(c.complaints || []);
    setNotifications(n.notifications || []);
  }

  useEffect(() => {
    loadAccountData().catch(() => {});
  }, [token, wishlistedIds.length]);

  if (!user || !token) {
    return (
      <main className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="text-slate-600">Please sign in to view your account.</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="mt-4 h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white"
        >
          Customer Sign In
        </button>
      </main>
    );
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/customer/addresses', {
      method: 'POST',
      token,
      body: { label: addrLabel, street: addrStreet, locality: addrLocality, pincode: addrPin, isDefault: true },
    });
    setAddrStreet('');
    await loadAccountData();
  }

  async function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setCompFeedback('');
    await apiRequest('/api/customer/complaints', {
      method: 'POST',
      token,
      body: { orderId: compOrderId || null, type: compType, message: compMsg },
    });
    setCompMsg('');
    setCompFeedback('Your report has been sent to Pawan Karyana Store.');
    await loadAccountData();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Welcome, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Mobile: <span className="font-mono font-semibold">+91 {user.phone}</span>
            {user.email ? ` · ${user.email}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
        {[
          { id: 'orders', label: `Orders (${orders.length})` },
          { id: 'addresses', label: `Saved Addresses (${addresses.length})` },
          { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})` },
          { id: 'payments', label: `Payments (${payments.length})` },
          { id: 'complaints', label: `Support & Reports (${complaints.length})` },
          { id: 'notifications', label: `Notifications (${notifications.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-blue-700 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'orders' && (
          <OrdersListView orders={orders} storeInfo={storeInfo} onNavigate={onNavigate} />
        )}

        {tab === 'addresses' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              {addresses.length === 0 ? (
                <p className="text-sm text-slate-500">No saved addresses yet.</p>
              ) : (
                addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start gap-3">
                      <MapPin className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-slate-900">{addr.label}</p>
                        <p className="text-sm text-slate-700">
                          {addr.street}, {addr.locality}, Kaithal - {addr.pincode}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">Phone: {addr.phone}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/customer/addresses/${addr.id}`, { method: 'DELETE', token });
                        await loadAccountData();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSaveAddress} className="rounded-xl border border-slate-200 bg-slate-50 p-5 lg:col-span-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">Add Kaithal Address</h2>
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Label (Home / Shop / Office)"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
              <input
                type="text"
                required
                value={addrStreet}
                onChange={(e) => setAddrStreet(e.target.value)}
                placeholder="House No., Street, Landmark"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
              <input
                type="text"
                required
                value={addrLocality}
                onChange={(e) => setAddrLocality(e.target.value)}
                placeholder="Locality (e.g. Model Town)"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
              <input
                type="text"
                required
                maxLength={6}
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN Code (136027)"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm"
              />
              <button
                type="submit"
                className="h-10 w-full rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Save Address
              </button>
            </form>
          </div>
        )}

        {tab === 'wishlist' && (
          <div>
            {wishlistProducts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                <Heart className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm text-slate-600">No saved favourite products yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {wishlistProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    cartItems={cartItems}
                    wishlistedIds={wishlistedIds}
                    onAddToCart={onAddToCart}
                    onUpdateQty={onUpdateQty}
                    onToggleWishlist={onToggleWishlist}
                    onOpenDetail={(id) => onNavigate('product-detail', { productId: id })}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Refund</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">{p.order_number}</td>
                    <td className="px-4 py-3 text-slate-700">{p.provider}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">₹{p.amount.toFixed(2)}</td>
                    <td className="px-4 py-3 font-semibold text-blue-700">{p.status}</td>
                    <td className="px-4 py-3 text-slate-600">{p.refund_status}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(p.created_at).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'complaints' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              {complaints.length === 0 ? (
                <p className="text-sm text-slate-500">No complaints or price reports submitted.</p>
              ) : (
                complaints.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{c.type}</span>
                      <span className="font-semibold text-blue-700">{c.status}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">{c.message}</p>
                    {c.owner_response && (
                      <p className="mt-2 rounded-lg bg-blue-50 p-2.5 text-xs text-blue-900">
                        <strong>Owner Response:</strong> {c.owner_response}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmitComplaint} className="rounded-xl border border-slate-200 bg-slate-50 p-5 lg:col-span-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">Report an Issue</h2>
              <select
                value={compType}
                onChange={(e) => setCompType(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Delivery Issue">Delivery Issue</option>
                <option value="Damaged Product">Damaged Product</option>
                <option value="Missing Item">Missing Item</option>
                <option value="Incorrect Price">Report Incorrect Price</option>
              </select>
              <select
                value={compOrderId}
                onChange={(e) => setCompOrderId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Select Order (Optional)</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} (₹{o.total_amount})
                  </option>
                ))}
              </select>
              <textarea
                required
                rows={3}
                value={compMsg}
                onChange={(e) => setCompMsg(e.target.value)}
                placeholder="Describe the item, price discrepancy, or delivery issue..."
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
              />
              <button type="submit" className="h-10 w-full rounded-lg bg-blue-700 text-xs font-semibold text-white">
                Submit Report
              </button>
              {compFeedback && <p className="text-xs font-medium text-emerald-700">{compFeedback}</p>}
            </form>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Bell className="mt-0.5 h-4 w-4 text-blue-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function OrdersListView({
  orders,
  storeInfo,
  onNavigate,
}: {
  orders: Order[];
  storeInfo: StoreInfoBundle | null;
  onNavigate: (page: AppPage, extra?: { trackNumber?: string }) => void;
}) {
  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center">
        <Package className="mx-auto h-7 w-7 text-slate-400" />
        <p className="mt-2 font-display text-base font-semibold text-slate-900">No orders placed yet</p>
        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="mt-4 h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white"
        >
          Start Grocery Shopping
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <div key={order.id} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <p className="font-mono text-sm font-bold text-slate-900">{order.order_number}</p>
              <p className="text-xs text-slate-500">
                {new Date(order.created_at).toLocaleString('en-IN')} · {order.payment_method} ({order.payment_status})
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-blue-700 uppercase">{order.order_status}</span>
              <span className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                ₹{order.total_amount.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-1 text-sm text-slate-700">
            {(order.items || []).map((it) => (
              <p key={it.id}>
                {it.product_name} ({it.weight_label}) × {it.quantity} — ₹{it.line_total.toFixed(2)}
              </p>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadOrderInvoicePdf(order, storeInfo?.liveStatus?.settings)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => printOrderInvoicePdf(order, storeInfo?.liveStatus?.settings)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track-order', { trackNumber: order.order_number })}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-semibold text-blue-700"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Track Order</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MyOrdersPage({
  user,
  token,
  storeInfo,
  onNavigate,
}: {
  user: AuthUser | null;
  token: string | null;
  storeInfo: StoreInfoBundle | null;
  onNavigate: (page: AppPage, extra?: { trackNumber?: string }) => void;
}) {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (token) {
      apiRequest<{ orders: Order[] }>('/api/customer/orders', { token })
        .then((d) => setOrders(d.orders || []))
        .catch(() => {});
    }
  }, [token]);

  if (!user || !token) {
    return (
      <main className="mx-auto max-w-md px-4 py-12 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">My Orders</h1>
        <p className="mt-2 text-sm text-slate-600">Sign in to view all your orders and download invoices.</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="mt-4 h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 font-display text-2xl font-bold text-slate-900 sm:text-3xl">My Orders</h1>
      <OrdersListView orders={orders} storeInfo={storeInfo} onNavigate={onNavigate} />
    </main>
  );
}

export function OrderTrackingPage({
  initialOrderNumber,
  storeInfo,
}: {
  initialOrderNumber: string;
  storeInfo: StoreInfoBundle | null;
}) {
  const [query, setQuery] = useState(initialOrderNumber);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function lookup(orderNum: string) {
    if (!orderNum.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ order: Order }>(`/api/orders/track/${encodeURIComponent(orderNum.trim())}`);
      setOrder(data.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialOrderNumber) {
      setQuery(initialOrderNumber);
      lookup(initialOrderNumber);
    }
  }, [initialOrderNumber]);

  const stages = ['Pending', 'Accepted', 'Processing', 'Out for Delivery', 'Delivered'];
  const currentIdx = order ? stages.indexOf(order.order_status) : -1;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">Track Your Order</h1>
      <p className="mt-1 text-sm text-slate-600">
        Enter your Pawan Karyana Store Order Number (e.g. PKS-...) for live status updates.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(query);
        }}
        className="mt-5 flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder="Enter Order Number (e.g. PKS-12345678)"
            className="h-11 w-full rounded-lg border border-slate-300 pr-3 pl-10 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-11 rounded-lg bg-blue-700 px-6 text-sm font-semibold text-white hover:bg-blue-800"
        >
          {loading ? 'Searching...' : 'Track'}
        </button>
      </form>

      {error && <p className="mt-4 text-sm font-medium text-red-600">{error}</p>}

      {order && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="font-mono text-base font-bold text-slate-900">{order.order_number}</p>
              <p className="text-xs text-slate-500">
                {order.customer_name} · {order.delivery_address}, {order.pincode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadOrderInvoicePdf(order, storeInfo?.liveStatus?.settings)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Invoice</span>
            </button>
          </div>

          {order.order_status === 'Cancelled' ? (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
              This order has been Cancelled. Payment status: {order.payment_status}.
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-5">
              {stages.map((stage, i) => {
                const reached = i <= currentIdx;
                return (
                  <div
                    key={stage}
                    className={`rounded-xl border p-3 text-center text-xs font-semibold ${
                      reached
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    {stage}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-sm">
            <p className="font-semibold text-slate-900">Items ({order.items?.length || 0})</p>
            <div className="mt-2 space-y-1 text-slate-600">
              {(order.items || []).map((it) => (
                <div key={it.id} className="flex justify-between tabular-nums">
                  <span>
                    {it.product_name} ({it.weight_label}) × {it.quantity}
                  </span>
                  <span className="font-semibold text-slate-900">₹{it.line_total.toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 font-bold text-slate-900 tabular-nums">
              <span>Total Paid / Payable</span>
              <span className="text-blue-700">₹{order.total_amount.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
