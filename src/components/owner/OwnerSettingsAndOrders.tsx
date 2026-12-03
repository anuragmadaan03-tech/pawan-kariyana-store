import { Download, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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

export function OwnerOrdersPanel({
  token,
  liveStatus,
  onReloadOverview,
}: {
  token: string;
  liveStatus: LiveStoreStatus | null;
  onReloadOverview: () => Promise<void>;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');

  async function loadOrders() {
    const res = await apiRequest<{ orders: Order[] }>('/api/owner/orders', { token });
    setOrders(res.orders || []);
  }

  useEffect(() => {
    loadOrders().catch(() => {});
  }, []);

  const filtered = orders.filter((o) => statusFilter === 'All' || o.order_status === statusFilter);
  const statuses = ['Pending', 'Accepted', 'Processing', 'Out for Delivery', 'Delivered', 'Cancelled'];

  async function updateOrder(orderId: number, orderStatus: string, paymentStatus?: string) {
    await apiRequest(`/api/owner/orders/${orderId}/status`, {
      method: 'PUT',
      token,
      body: { orderStatus, paymentStatus },
    });
    await Promise.all([loadOrders(), onReloadOverview()]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Customer Orders ({orders.length})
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
        <div className="space-y-3">
          {filtered.map((o) => (
            <div key={o.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="font-mono font-bold text-slate-900">
                    {o.order_number} · {o.customer_name} ({o.customer_phone})
                  </p>
                  <p className="text-xs text-slate-600">
                    {o.delivery_address}, {o.locality} - {o.pincode} · {new Date(o.created_at).toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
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

              <div className="mt-3 text-xs text-slate-700 space-y-1">
                {(o.items || []).map((it) => (
                  <p key={it.id}>
                    {it.product_name} ({it.weight_label}) × {it.quantity} — ₹{it.line_total.toFixed(2)}
                  </p>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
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
                    Verify FamPay &amp; Mark Paid
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerPaymentsPanel({ token }: { token: string }) {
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

  async function loadPayments() {
    const res = await apiRequest<{ payments: typeof payments }>('/api/owner/payments', { token });
    setPayments(res.payments || []);
  }

  useEffect(() => {
    loadPayments().catch(() => {});
  }, []);

  async function updatePayment(id: number, status: string, refundStatus: string) {
    await apiRequest(`/api/owner/payments/${id}`, {
      method: 'PUT',
      token,
      body: { status, refundStatus },
    });
    await loadPayments();
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-slate-900">Payment & Refund Management</h2>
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

  async function loadDelivery() {
    const res = await apiRequest<{ settings: DeliverySettings; areas: DeliveryArea[] }>('/api/owner/delivery', { token });
    setSettings(res.settings);
    setAreas(res.areas || []);
  }

  useEffect(() => {
    loadDelivery().catch(() => {});
  }, []);

  if (!settings) return null;

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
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
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Kaithal Delivery Areas & PIN Codes ({areas.length})
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/api/owner/delivery/areas', {
              method: 'POST',
              token,
              body: { pincode: newPin, locality: newLocality },
            });
            setNewPin('');
            setNewLocality('');
            await Promise.all([loadDelivery(), onReloadStoreInfo()]);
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
            placeholder="Locality (e.g. Sector 21, Kaithal)"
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
                  await apiRequest(`/api/owner/delivery/areas/${a.id}`, { method: 'DELETE', token });
                  await Promise.all([loadDelivery(), onReloadStoreInfo()]);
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

  async function loadOffers() {
    const res = await apiRequest<{ offers: Offer[] }>('/api/owner/offers', { token });
    setOffers(res.offers || []);
  }

  useEffect(() => {
    loadOffers().catch(() => {});
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/owner/offers', {
      method: 'POST',
      token,
      body: {
        title,
        code: code || null,
        offerType,
        scope,
        targetId: targetId ? Number(targetId) : null,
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
    await Promise.all([loadOffers(), onReloadStoreInfo()]);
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
                  await apiRequest(`/api/owner/offers/${o.id}/toggle`, { method: 'PUT', token });
                  await Promise.all([loadOffers(), onReloadStoreInfo()]);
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
                  await apiRequest(`/api/owner/offers/${o.id}`, { method: 'DELETE', token });
                  await Promise.all([loadOffers(), onReloadStoreInfo()]);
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
            onChange={(e) => setScope(e.target.value as 'all' | 'category' | 'product')}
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
  mode: 'schedule' | 'website';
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
  const [address, setAddress] = useState(s.address);
  const [gstin, setGstin] = useState(s.gstin);
  const [notice, setNotice] = useState(s.special_notice);
  const [savedMsg, setSavedMsg] = useState('');

  const [holidays, setHolidays] = useState<
    Array<{ id: number; date: string; title: string; type: string; special_opening_time: string; special_closing_time: string; is_closed: number }>
  >([]);
  const [hDate, setHDate] = useState('');
  const [hTitle, setHTitle] = useState('');
  const [hType, setHType] = useState<'special' | 'festival'>('festival');
  const [hClosed, setHClosed] = useState(true);
  const [hOpen, setHOpen] = useState('09:00');
  const [hClose, setHClose] = useState('14:00');

  async function loadHolidays() {
    const res = await apiRequest<{ holidays: typeof holidays }>('/api/owner/holidays', { token });
    setHolidays(res.holidays || []);
  }

  useEffect(() => {
    loadHolidays().catch(() => {});
  }, []);

  async function saveStoreSettings(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/owner/store-status', {
      method: 'PUT',
      token,
      body: {
        isOpen,
        onlineOrdersPaused: paused,
        openingTime: openTime,
        closingTime: closeTime,
        weeklyHoliday,
        sundayStatus,
        storeName,
        tagline,
        phone,
        whatsappNumber: wa,
        upiId,
        address,
        gstin,
        specialNotice: notice,
      },
    });
    setSavedMsg('Store settings saved and reflected live on the website!');
    await onReloadStoreInfo();
  }

  if (mode === 'website') {
    return (
      <div className="space-y-6">
        <form onSubmit={saveStoreSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Website & Store Settings</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Store Name</label>
              <input type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tagline</label>
              <input type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Inquiry Phone</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">WhatsApp Number</label>
              <input type="text" value={wa} onChange={(e) => setWa(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Store UPI ID</label>
              <input type="text" value={upiId} onChange={(e) => setUpiId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
              <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Full Address</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Homepage Notice</label>
              <input type="text" value={notice} onChange={(e) => setNotice(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white">
              Save Website Settings
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/owner/backup', {
                  headers: { Authorization: `Bearer ${token}` },
                });
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'pawan-karyana-backup.json';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span>Download Full Database Backup (JSON)</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/owner/export-project-zip', {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'pawan-karyana-store-render.zip';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              <Download className="h-4 w-4" />
              <span>Download Render-Ready Project (.zip)</span>
            </button>
          </div>
          {savedMsg && <p className="text-xs font-semibold text-emerald-700">{savedMsg}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form onSubmit={saveStoreSettings} className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">Store Timings & Owner Open/Close Control</h2>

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
        <button type="submit" className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white">
          Save Timings & Status
        </button>
        {savedMsg && <p className="text-xs font-semibold text-emerald-700">{savedMsg}</p>}
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900">Special & Festival Holidays</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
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
            await Promise.all([loadHolidays(), onReloadStoreInfo()]);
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
        </form>

        <div className="space-y-2">
          {holidays.map((h) => (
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
          ))}
        </div>
      </div>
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
  const [complaints, setComplaints] = useState<
    Array<{ id: number; customer_name: string; customer_phone: string; type: string; message: string; status: string; owner_response: string }>
  >([]);
  const [replyMap, setReplyMap] = useState<Record<number, string>>({});
  const [reports, setReports] = useState<{
    dailySales: Array<{ day: string; orders: number; revenue: number }>;
    topProducts: Array<{ product_name: string; weight_label: string; units_sold: number; revenue: number }>;
    paymentBreakdown: Array<{ payment_method: string; count: number; amount: number }>;
    auditLogs: Array<{ id: number; actor_name: string; action: string; entity_type: string; details: string; created_at: string }>;
  } | null>(null);

  async function loadData() {
    if (section === 'customers') {
      const r = await apiRequest<{ customers: typeof customers }>('/api/owner/customers', { token });
      setCustomers(r.customers || []);
    } else if (section === 'reviews') {
      const r = await apiRequest<{ reviews: typeof reviews }>('/api/owner/reviews', { token });
      setReviews(r.reviews || []);
    } else if (section === 'complaints') {
      const r = await apiRequest<{ complaints: typeof complaints }>('/api/owner/complaints', { token });
      setComplaints(r.complaints || []);
    } else if (section === 'reports') {
      const r = await apiRequest<NonNullable<typeof reports>>('/api/owner/reports', { token });
      setReports(r);
    }
  }

  useEffect(() => {
    loadData().catch(() => {});
  }, [section]);

  if (section === 'customers') {
    return (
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
    );
  }

  if (section === 'reviews') {
    return (
      <div className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-900">Customer Product Reviews</h2>
        {reviews.map((r) => (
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
                await apiRequest(`/api/owner/reviews/${r.id}`, { method: 'DELETE', token });
                await loadData();
              }}
              className="text-slate-400 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (section === 'complaints') {
    return (
      <div className="space-y-3">
        <h2 className="font-display text-xl font-bold text-slate-900">Customer Complaints & Price Reports</h2>
        {complaints.length === 0 ? (
          <p className="text-sm text-slate-500">No complaints reported.</p>
        ) : (
          complaints.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">
                  {c.type} · {c.customer_name} ({c.customer_phone})
                </span>
                <span className="font-semibold text-blue-700">{c.status}</span>
              </div>
              <p className="text-slate-700">{c.message}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={replyMap[c.id] ?? c.owner_response}
                  onChange={(e) => setReplyMap({ ...replyMap, [c.id]: e.target.value })}
                  placeholder="Write owner response..."
                  className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/owner/complaints/${c.id}`, {
                      method: 'PUT',
                      token,
                      body: { status: 'Resolved', ownerResponse: replyMap[c.id] ?? c.owner_response },
                    });
                    await loadData();
                  }}
                  className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white"
                >
                  Mark Resolved
                </button>
              </div>
            </div>
          ))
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
            {(reports?.dailySales || []).map((d) => (
              <div key={d.day} className="flex justify-between border-b border-slate-100 py-1.5">
                <span className="font-mono text-slate-700">{d.day}</span>
                <span>{d.orders} orders</span>
                <span className="font-mono font-bold text-blue-700">₹{d.revenue.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-base font-bold text-slate-900">Top-Selling Products</h3>
          <div className="mt-3 space-y-2 text-xs tabular-nums">
            {(reports?.topProducts || []).map((tp, idx) => (
              <div key={idx} className="flex justify-between border-b border-slate-100 py-1.5">
                <span className="truncate font-medium text-slate-900">
                  {tp.product_name} ({tp.weight_label})
                </span>
                <span>{tp.units_sold} sold</span>
                <span className="font-mono font-bold text-slate-900">₹{tp.revenue.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-base font-bold text-slate-900">Owner Security & Action Audit Log</h3>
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
