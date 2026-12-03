import { Heart, Minus, Plus, Star } from 'lucide-react';
import { useState } from 'react';
import type { CartItemLocal, Product } from '../types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface ProductCardProps {
  product: Product;
  cartItems: CartItemLocal[];
  wishlistedIds: number[];
  onAddToCart: (productId: number, variantId: number) => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenDetail: (productId: number) => void;
}

export function ProductCard({
  product,
  cartItems,
  wishlistedIds,
  onAddToCart,
  onUpdateQty,
  onToggleWishlist,
  onOpenDetail,
}: ProductCardProps) {
  const variants = product.variants || [];
  const [selectedVariantId, setSelectedVariantId] = useState<number>(variants[0]?.id ?? 0);

  const activeVariant = variants.find((v) => v.id === selectedVariantId) || variants[0];
  if (!activeVariant) return null;

  const cartEntry = cartItems.find((c) => c.variantId === activeVariant.id);
  const qtyInCart = cartEntry?.quantity || 0;
  const isWishlisted = wishlistedIds.includes(product.id);

  const effectivePrice =
    activeVariant.discount_price &&
    activeVariant.discount_price > 0 &&
    activeVariant.discount_price < activeVariant.selling_price
      ? activeVariant.discount_price
      : activeVariant.selling_price;

  const hasDiscount = effectivePrice < activeVariant.selling_price;
  const savingsPct = hasDiscount
    ? Math.round(((activeVariant.selling_price - effectivePrice) / activeVariant.selling_price) * 100)
    : 0;

  const outOfStock = activeVariant.stock_qty <= 0;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div>
        {/* Product Image Container */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-xl bg-slate-50">
          <button
            type="button"
            onClick={() => onOpenDetail(product.id)}
            className="h-full w-full block text-left focus-visible:outline-none"
          >
            <ProductVisual
              imageUrl={product.image_url}
              name={product.name}
              categorySlug={product.category_slug}
              brand={product.brand}
              className="transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>

          <button
            type="button"
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            onClick={() => onToggleWishlist(product.id)}
            className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-lg border bg-white/95 backdrop-blur-sm transition-colors ${
              isWishlisted
                ? 'border-blue-200 text-blue-700'
                : 'border-slate-200 text-slate-400 hover:text-blue-700'
            }`}
          >
            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-blue-700' : ''}`} />
          </button>
        </div>

        {/* Clean Unboxed Metadata */}
        <div className="p-4 pb-2">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium uppercase tracking-wide">
              {product.brand || product.category_name}
            </span>
            {Number(product.avg_rating || 0) > 0 && (
              <span className="flex items-center gap-1 font-medium text-slate-700 shrink-0 tabular-nums">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {Number(product.avg_rating).toFixed(1)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(product.id)}
            className="mt-1 block text-left font-display text-base font-semibold leading-snug text-slate-900 hover:text-blue-700 line-clamp-2"
          >
            {product.name}
          </button>

          {/* Weight / Quantity Selector */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {variants.map((v) => {
              const selected = v.id === activeVariant.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
      </div>

      {/* Price & Add to Cart Row */}
      <div className="flex items-end justify-between gap-3 border-t border-slate-100 p-4 pt-3">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-slate-900 tabular-nums">₹{effectivePrice}</span>
            {hasDiscount && (
              <span className="text-xs text-slate-400 line-through tabular-nums">
                ₹{activeVariant.selling_price}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {outOfStock ? (
              <span className="font-medium text-red-600">Out of Stock</span>
            ) : hasDiscount ? (
              <span className="font-medium text-blue-700">Save {savingsPct}%</span>
            ) : (
              <span>{activeVariant.stock_qty} in stock</span>
            )}
          </p>
        </div>

        {outOfStock ? (
          <button
            type="button"
            disabled
            className="h-10 rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-xs font-semibold text-slate-400 cursor-not-allowed whitespace-nowrap shrink-0"
          >
            Out of Stock
          </button>
        ) : qtyInCart > 0 ? (
          <div className="flex h-10 items-center rounded-lg border border-blue-700 bg-blue-50">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => onUpdateQty(activeVariant.id, qtyInCart - 1)}
              className="flex h-full w-9 items-center justify-center text-blue-700 hover:bg-blue-100 rounded-l-lg"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-7 text-center text-sm font-bold text-blue-800 tabular-nums">
              {qtyInCart}
            </span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() =>
                qtyInCart < activeVariant.stock_qty && onUpdateQty(activeVariant.id, qtyInCart + 1)
              }
              className="flex h-full w-9 items-center justify-center text-blue-700 hover:bg-blue-100 rounded-r-lg"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAddToCart(product.id, activeVariant.id)}
            className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Add to Cart
          </button>
        )}
      </div>
    </article>
  );
}
