import { ArrowRight, CheckCircle2, Clock, MapPin, Phone, Search, ShieldCheck, Tag, Truck } from 'lucide-react';
import { useState } from 'react';
import { StoreLogoMark } from '../components/NavbarAndFooter.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { apiRequest } from '../lib/api.ts';
import type { AppPage, CartItemLocal, Category, Product, StoreInfoBundle } from '../types.ts';

interface HomePageProps {
  products: Product[];
  categories: Category[];
  storeInfo: StoreInfoBundle | null;
  cartItems: CartItemLocal[];
  wishlistedIds: number[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (page: AppPage, extra?: { categorySlug?: string; productId?: number }) => void;
  onAddToCart: (productId: number, variantId: number) => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
}

export function HomePage({
  products,
  categories,
  storeInfo,
  cartItems,
  wishlistedIds,
  searchQuery,
  onSearchChange,
  onNavigate,
  onAddToCart,
  onUpdateQty,
  onToggleWishlist,
}: HomePageProps) {
  const [showcaseTab, setShowcaseTab] = useState<'special' | 'bestseller' | 'recent'>('special');
  const [pinInput, setPinInput] = useState('136027');
  const [pinResult, setPinResult] = useState<{ eligible: boolean; message: string } | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const live = storeInfo?.liveStatus;
  const delivery = storeInfo?.deliverySettings;
  const offers = storeInfo?.activeOffers || [];
  const phone = live?.settings?.phone || '9817041116';
  const wa = live?.settings?.whatsapp_number || '9817041116';

  const specialProducts = products.filter((p) => p.is_special_offer === 1);
  const bestsellerProducts = products.filter((p) => p.is_bestseller === 1);
  const recentProducts = [...products].sort((a, b) => b.id - a.id);

  const displayedProducts = (
    showcaseTab === 'special'
      ? specialProducts.length > 0
        ? specialProducts
        : products
      : showcaseTab === 'bestseller'
        ? bestsellerProducts.length > 0
          ? bestsellerProducts
          : products
        : recentProducts
  ).slice(0, 6);

  async function handlePinCheck(e: React.FormEvent) {
    e.preventDefault();
    setCheckingPin(true);
    try {
      const data = await apiRequest<{ eligible: boolean; message: string }>(
        `/api/delivery/check?pincode=${encodeURIComponent(pinInput.trim())}`
      );
      setPinResult({ eligible: data.eligible, message: data.message });
    } catch (err) {
      setPinResult({
        eligible: false,
        message: err instanceof Error ? err.message : 'Unable to verify PIN code.',
      });
    } finally {
      setCheckingPin(false);
    }
  }

  return (
    <main className="bg-white">
      {/* Section 1: Storefront Split Hero */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <StoreLogoMark sizeClass="h-9 w-9" />
                  <p className="text-xs font-semibold tracking-wider text-blue-700 uppercase">
                    Ashoka Garden Colony, Kaithal · {live ? live.statusLabel : 'Open Now'}
                  </p>
                </div>
                <h1 className="mt-3 max-w-xl font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
                  Fresh daily groceries delivered across Kaithal.
                </h1>
                <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
                  Shop aged Basmati rice, chakki fresh atta, cold-pressed mustard oil, pure cow ghee, spices, and
                  household essentials directly from Pawan Karyana Store at honest mandi prices.
                </p>

                {live && !live.isOpenForOrders && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                    <p className="font-semibold">Store Currently Closed — {live.reason}</p>
                    <p className="mt-0.5 text-xs text-amber-800">{live.nextOpeningText}</p>
                  </div>
                )}

                {/* Search Box directly in Hero */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onNavigate('products');
                  }}
                  className="mt-6 flex max-w-lg items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => onSearchChange(e.target.value)}
                      placeholder="Search atta, rice, mustard oil, ghee, dal..."
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-11 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    Find Items
                  </button>
                </form>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('products')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
                  >
                    <span>Browse All Products</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href={`https://wa.me/91${wa}?text=${encodeURIComponent('Hello Pawan Karyana Store, I want to place a grocery order.')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <span>WhatsApp Order</span>
                  </a>
                  <a
                    href={`tel:+91${phone}`}
                    className="inline-flex h-11 items-center gap-1.5 px-2 text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4" />
                    <span>Call {phone}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Hero 16:9 Studio Image */}
            <div className="lg:col-span-6">
              <div className="h-full min-h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_grocery_store_1796309449548.jpg"
                  alt="Pawan Karyana Store pantry staples including aged Basmati rice, mustard oil, ghee, and whole spices"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Store Facts Strip below Hero */}
          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <Truck className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {delivery?.same_day_delivery ? 'Same-Day Kaithal Delivery' : 'Scheduled Local Delivery'}
                </p>
                <p className="text-xs text-slate-500">
                  {delivery?.estimated_delivery_text || '45–60 mins'} · Free above ₹
                  {delivery?.free_delivery_min_order ?? 499}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {live ? `Store ${live.statusLabel}` : 'Open Daily'}
                </p>
                <p className="text-xs text-slate-500">
                  {live ? live.reason : '8:00 AM – 9:30 PM'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">FamPay / FamX UPI &amp; COD</p>
                <p className="text-xs text-slate-500">
                  Verified checkout · UPI ID: <span className="font-mono">{live?.settings?.upi_id || '9817041116@fam'}</span>
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Ashoka Garden Colony, Kaithal</p>
                <p className="text-xs text-slate-500">
                  {live?.settings?.address ? 'Gali No. 9, Jat School Gate 4 · ' : ''}Inquiry: {phone}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Categories & Curated Product Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Shop Essential Groceries
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Select a pack weight (250g to 10kg) and add straight to your basket.
            </p>
          </div>

          {/* Interactive Showcase Tabs */}
          <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setShowcaseTab('special')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                showcaseTab === 'special'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today&apos;s Special Offers
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab('bestseller')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                showcaseTab === 'bestseller'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Best Sellers
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab('recent')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                showcaseTab === 'recent'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recently Added
            </button>
          </div>
        </div>

        {/* Quick Category Bar */}
        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('products', { categorySlug: cat.slug })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              {cat.name} ({cat.product_count})
            </button>
          ))}
        </div>

        {/* 3-Column Product Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              cartItems={cartItems}
              wishlistedIds={wishlistedIds}
              onAddToCart={onAddToCart}
              onUpdateQty={onUpdateQty}
              onToggleWishlist={onToggleWishlist}
              onOpenDetail={(id) => onNavigate('product-detail', { productId: id })}
            />
          ))}
        </div>

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-blue-700 px-6 text-sm font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
          >
            <span>View Full Grocery Catalogue ({products.length} Items)</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Section 3: Active Offers & Kaithal Delivery Area Checker */}
      <section className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Active Offers */}
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Active Store Offers & Coupons
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Apply these coupon codes in your shopping cart for instant savings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('offers')}
                  className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  All Offers
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {offers.slice(0, 4).map((offer) => (
                  <div
                    key={offer.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                        <Tag className="h-3.5 w-3.5" />
                        <span>{offer.offer_type.replace('_', ' ').toUpperCase()}</span>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900">
                        {offer.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {offer.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="font-mono text-xs font-bold text-slate-800">
                        {offer.code ? `Code: ${offer.code}` : 'Auto-applied in cart'}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {offer.min_purchase_amount > 0 ? `Min ₹${offer.min_purchase_amount}` : 'No min order'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Kaithal Delivery PIN Code Checker */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Check Kaithal Delivery Coverage
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Enter your 6-digit PIN code to verify same-day doorstep delivery availability and charges.
              </p>

              <form onSubmit={handlePinCheck} className="mt-4 flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter PIN (e.g. 136027)"
                  className="h-11 flex-1 rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={checkingPin}
                  className="h-11 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {checkingPin ? 'Checking...' : 'Check PIN'}
                </button>
              </form>

              {pinResult && (
                <div
                  className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3.5 text-sm ${
                    pinResult.eligible
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{pinResult.message}</span>
                </div>
              )}

              <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-600 space-y-1.5">
                <p>
                  Standard Delivery Charge:{' '}
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₹{delivery?.delivery_charge ?? 30}
                  </span>{' '}
                  · Free on orders above{' '}
                  <span className="font-semibold text-blue-700 tabular-nums">
                    ₹{delivery?.free_delivery_min_order ?? 499}
                  </span>
                </p>
                <p>
                  Delivery Hours: <span className="font-medium text-slate-800">{delivery?.delivery_timings || '8:00 AM – 9:30 PM'}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
