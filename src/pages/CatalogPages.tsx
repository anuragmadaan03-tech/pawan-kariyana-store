import { ArrowLeft, Copy, Heart, Minus, Plus, Search, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { apiRequest } from '../lib/api.ts';
import type { AppPage, AuthUser, CartItemLocal, Category, Offer, Product } from '../types.ts';

export function AllProductsPage({
  products,
  categories,
  initialCategorySlug,
  searchQuery,
  onSearchChange,
  cartItems,
  wishlistedIds,
  onAddToCart,
  onUpdateQty,
  onToggleWishlist,
  onNavigate,
}: {
  products: Product[];
  categories: Category[];
  initialCategorySlug: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartItems: CartItemLocal[];
  wishlistedIds: number[];
  onAddToCart: (productId: number, variantId: number) => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
  onNavigate: (page: AppPage, extra?: { productId?: number; categorySlug?: string }) => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategorySlug || 'all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategorySlug || 'all');
  }, [initialCategorySlug]);

  const filtered = products
    .filter((p) => {
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      if (inStockOnly && !p.variants.some((v) => v.stock_qty > 0)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category_name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const priceA = a.variants[0]?.discount_price || a.variants[0]?.selling_price || 0;
      const priceB = b.variants[0]?.discount_price || b.variants[0]?.selling_price || 0;
      if (sortBy === 'price_asc') return priceA - priceB;
      if (sortBy === 'price_desc') return priceB - priceA;
      return b.is_featured - a.is_featured || b.id - a.id;
    });

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            All Grocery Products
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Showing {filtered.length} product{filtered.length === 1 ? '' : 's'} available at Pawan Karyana Store
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products..."
              className="h-10 w-56 rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            In Stock Only
          </label>
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'bg-blue-700 text-white'
              : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === cat.slug
                ? 'bg-blue-700 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-12 rounded-xl border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="font-display text-lg font-semibold text-slate-900">No matching products found</p>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing your search or switching category filters.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              setSelectedCategory('all');
              setInStockOnly(false);
            }}
            className="mt-4 h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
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
      )}
    </main>
  );
}

export function CategoriesPage({
  categories,
  onSelectCategory,
}: {
  categories: Category[];
  onSelectCategory: (slug: string) => void;
}) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Grocery Categories
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse aisles curated for daily Indian home kitchens in Kaithal.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.slug)}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-blue-700 tabular-nums">
                {cat.product_count} Products
              </p>
              <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">{cat.name}</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{cat.description}</p>
            </div>
            <span className="mt-4 text-xs font-semibold text-blue-700">Browse aisle →</span>
          </button>
        ))}
      </div>
    </main>
  );
}

export function ProductDetailPage({
  productId,
  user,
  token,
  cartItems,
  wishlistedIds,
  onAddToCart,
  onUpdateQty,
  onToggleWishlist,
  onBack,
}: {
  productId: number;
  user: AuthUser | null;
  token: string | null;
  cartItems: CartItemLocal[];
  wishlistedIds: number[];
  onAddToCart: (productId: number, variantId: number) => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
  onBack: () => void;
}) {
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(0);

  // Review state
  const [reviewerName, setReviewerName] = useState(user?.name || '');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  async function loadDetail() {
    setLoading(true);
    try {
      const data = await apiRequest<{ product: Product }>(`/api/products/${productId}`);
      setProduct(data.product);
      setSelectedVariantId(data.product.variants[0]?.id ?? 0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [productId]);

  useEffect(() => {
    if (user?.name) {
      setReviewerName((prev) => prev || user.name);
    }
  }, [user?.name]);

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="h-96 animate-pulse rounded-xl bg-slate-100" />
      </main>
    );
  }

  if (!product) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-slate-600">Product not found.</p>
        <button type="button" onClick={onBack} className="mt-4 text-sm font-semibold text-blue-700">
          ← Back to products
        </button>
      </main>
    );
  }

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  if (!activeVariant) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-slate-600">No pack variants available for this product yet.</p>
        <button type="button" onClick={onBack} className="mt-4 text-sm font-semibold text-blue-700">
          ← Back to products
        </button>
      </main>
    );
  }
  const effectivePrice =
    activeVariant.discount_price &&
    activeVariant.discount_price > 0 &&
    activeVariant.discount_price < activeVariant.selling_price
      ? activeVariant.discount_price
      : activeVariant.selling_price;
  const qtyInCart = cartItems.find((c) => c.variantId === activeVariant.id)?.quantity || 0;
  const isWishlisted = wishlistedIds.includes(product.id);

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewMsg('');
    try {
      await apiRequest('/api/customer/reviews', {
        method: 'POST',
        token,
        body: {
          productId: product!.id,
          customerName: reviewerName || user?.name,
          rating,
          comment,
        },
      });
      setComment('');
      setReviewMsg('Thank you! Your review has been published.');
      await loadDetail();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Unable to submit review.');
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-700"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Products</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            <ProductVisual
              imageUrl={product.image_url}
              name={product.name}
              categorySlug={product.category_slug}
              brand={product.brand}
            />
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wide text-blue-700">
                {product.category_name}
              </span>
              {product.brand && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.brand}</span>
                </>
              )}
              {Number(product.avg_rating || 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {Number(product.avg_rating).toFixed(1)} ({product.review_count})
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {product.name}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{product.description}</p>

            {/* Pack Sizes */}
            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Select Pack Size / Weight
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const selected = v.id === activeVariant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                        selected
                          ? 'bg-blue-700 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300'
                      }`}
                    >
                      {v.weight_label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Price & Tax Info */}
            <div className="mt-6 flex items-baseline gap-3 border-t border-slate-100 pt-5">
              <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                ₹{effectivePrice}
              </span>
              {effectivePrice < activeVariant.selling_price && (
                <span className="text-base text-slate-400 line-through tabular-nums">
                  ₹{activeVariant.selling_price}
                </span>
              )}
              <span className="text-xs text-slate-500">
                (Inclusive of {product.gst_percent}% GST)
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                Availability:{' '}
                {activeVariant.stock_qty > 0 ? (
                  <strong className="text-emerald-700">{activeVariant.stock_qty} units in stock</strong>
                ) : (
                  <strong className="text-red-600">Out of Stock</strong>
                )}
              </span>
              {product.expiry_date && (
                <span>
                  Best Before: <strong className="text-slate-800">{product.expiry_date}</strong>
                </span>
              )}
              <span>SKU: {activeVariant.sku || `PKS-${activeVariant.id}`}</span>
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {activeVariant.stock_qty <= 0 ? (
                <button
                  type="button"
                  disabled
                  className="h-11 flex-1 rounded-lg bg-slate-100 px-6 text-sm font-semibold text-slate-400 cursor-not-allowed"
                >
                  Currently Out of Stock
                </button>
              ) : qtyInCart > 0 ? (
                <div className="flex h-11 items-center rounded-lg border border-blue-700 bg-blue-50">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(activeVariant.id, qtyInCart - 1)}
                    className="flex h-full w-11 items-center justify-center text-blue-700 hover:bg-blue-100 rounded-l-lg"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-sm font-bold text-blue-900 tabular-nums">
                    {qtyInCart}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      qtyInCart < activeVariant.stock_qty && onUpdateQty(activeVariant.id, qtyInCart + 1)
                    }
                    className="flex h-full w-11 items-center justify-center text-blue-700 hover:bg-blue-100 rounded-r-lg"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddToCart(product.id, activeVariant.id)}
                  className="h-11 flex-1 rounded-lg bg-blue-700 px-6 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
                >
                  Add to Cart · ₹{effectivePrice}
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className={`flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors ${
                  isWishlisted
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-blue-700' : ''}`} />
                <span>{isWishlisted ? 'Saved' : 'Wishlist'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-12 border-t border-slate-200 pt-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Customer Reviews ({product.reviews?.length || 0})
            </h2>
            {(!product.reviews || product.reviews.length === 0) ? (
              <p className="mt-3 text-sm text-slate-500">
                No reviews yet. Be the first Kaithal customer to review this item.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {product.reviews.map((rev) => (
                  <div key={rev.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{rev.customer_name}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <form onSubmit={handleSubmitReview} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <h3 className="font-display text-base font-bold text-slate-900">Write a Review</h3>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  required
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Your Name"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value={5}>5 Stars — Excellent Quality</option>
                  <option value={4}>4 Stars — Very Good</option>
                  <option value={3}>3 Stars — Good</option>
                  <option value={2}>2 Stars — Fair</option>
                  <option value={1}>1 Star — Needs Improvement</option>
                </select>
                <textarea
                  required
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share freshness, packaging, or price feedback..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-10 w-full rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Submit Review
                </button>
                {reviewMsg && <p className="text-xs font-medium text-blue-700">{reviewMsg}</p>}
              </div>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}

export function OffersPage({
  offers,
  onApplyCoupon,
}: {
  offers: Offer[];
  onApplyCoupon: (code: string) => void;
}) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Store Offers, Coupons & Festival Deals
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          All active offers managed by Pawan Karyana Store. Copy a coupon code or apply it directly to your cart.
        </p>
      </div>

      {offers.length === 0 ? (
        <p className="mt-8 text-sm text-slate-500">No active offers right now. Check back soon!</p>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => (
            <div
              key={offer.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">
                  {offer.offer_type.replace('_', ' ')}
                </p>
                <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">{offer.title}</h2>
                <p className="mt-2 text-sm text-slate-600">{offer.description}</p>
                <div className="mt-4 space-y-1 text-xs text-slate-500 tabular-nums">
                  {offer.min_purchase_amount > 0 && <p>Minimum Purchase: ₹{offer.min_purchase_amount}</p>}
                  {offer.max_discount > 0 && <p>Maximum Discount: ₹{offer.max_discount}</p>}
                  <p>
                    Valid: {offer.start_date} to {offer.end_date}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                {offer.code ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(offer.code || '');
                        setCopiedId(offer.id);
                        setTimeout(() => setCopiedId(null), 1800);
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-900 hover:bg-slate-100"
                    >
                      <span>{offer.code}</span>
                      <Copy className="h-3.5 w-3.5 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyCoupon(offer.code!)}
                      className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      {copiedId === offer.id ? 'Copied!' : 'Apply in Cart'}
                    </button>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700">
                    Automatically applied in Cart when eligible
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
