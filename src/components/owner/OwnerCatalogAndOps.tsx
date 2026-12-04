import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import type { Category, Product } from '../../types.ts';

export function OwnerProductsPanel({
  token,
  products,
  categories,
  onReload,
}: {
  token: string;
  products: Product[];
  categories: Category[];
  onReload: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [prodMsg, setProdMsg] = useState('');
  const [prodErr, setProdErr] = useState('');

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id || 1);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [gstPercent, setGstPercent] = useState(5);
  const [expiryDate, setExpiryDate] = useState('2027-06-30');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isSpecialOffer, setIsSpecialOffer] = useState(false);

  const [variants, setVariants] = useState<
    Array<{
      id?: number;
      weightLabel: string;
      sku: string;
      purchasePrice: number;
      sellingPrice: number;
      discountPrice: string;
      stockQty: number;
      lowStockThreshold: number;
    }>
  >([
    { weightLabel: '1kg', sku: '', purchasePrice: 80, sellingPrice: 110, discountPrice: '99', stockQty: 25, lowStockThreshold: 10 },
  ]);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  function openNewForm() {
    setProdErr('');
    setEditingId(null);
    setName('');
    setBrand('');
    setCategoryId(categories[0]?.id || 1);
    setDescription('');
    setImageUrl('');
    setGstPercent(5);
    setExpiryDate('2027-06-30');
    setIsFeatured(false);
    setIsBestseller(false);
    setIsSpecialOffer(false);
    setVariants([
      { weightLabel: '1kg', sku: '', purchasePrice: 80, sellingPrice: 110, discountPrice: '99', stockQty: 25, lowStockThreshold: 10 },
    ]);
    setShowForm(true);
  }

  function openEditForm(p: Product) {
    setProdErr('');
    setEditingId(p.id);
    setName(p.name);
    setBrand(p.brand);
    setCategoryId(p.category_id);
    setDescription(p.description);
    setImageUrl(p.image_url);
    setGstPercent(p.gst_percent);
    setExpiryDate(p.expiry_date || '');
    setIsFeatured(p.is_featured === 1);
    setIsBestseller(p.is_bestseller === 1);
    setIsSpecialOffer(p.is_special_offer === 1);
    setVariants(
      p.variants.map((v) => ({
        id: v.id,
        weightLabel: v.weight_label,
        sku: v.sku || '',
        purchasePrice: Number(v.purchase_price || 0),
        sellingPrice: v.selling_price,
        discountPrice: v.discount_price ? String(v.discount_price) : '',
        stockQty: v.stock_qty,
        lowStockThreshold: v.low_stock_threshold,
      }))
    );
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setProdErr('');
    setProdMsg('');
    const payload = {
      name,
      brand,
      categoryId,
      description,
      imageUrl,
      gstPercent,
      expiryDate,
      isFeatured,
      isBestseller,
      isSpecialOffer,
      variants: variants.map((v) => ({
        ...v,
        discountPrice: v.discountPrice ? Number(v.discountPrice) : null,
      })),
    };
    try {
      if (editingId) {
        await apiRequest(`/api/owner/products/${editingId}`, { method: 'PUT', token, body: payload });
        setProdMsg(`Updated "${name}" successfully!`);
      } else {
        await apiRequest('/api/owner/products', { method: 'POST', token, body: payload });
        setProdMsg(`Added "${name}" to catalogue!`);
      }
      setShowForm(false);
      await onReload();
    } catch (err) {
      setProdErr(err instanceof Error ? err.message : 'Unable to save product.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Product Catalogue ({products.length})
        </h2>
        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Product</span>
        </button>
      </div>

      {prodMsg && <p className="text-xs font-semibold text-emerald-700">{prodMsg}</p>}
      {prodErr && <p className="text-xs font-semibold text-red-600">{prodErr}</p>}

      {showForm && (
        <form onSubmit={handleSave} className="rounded-xl border border-blue-200 bg-slate-50 p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            {editingId ? 'Edit Product' : 'Add New Product'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product Name *"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Brand Name"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            />
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={gstPercent}
              onChange={(e) => setGstPercent(Number(e.target.value))}
              placeholder="GST %"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            />
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Image URL or Upload →"
                className="h-10 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
              <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setImageUrl(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Product description..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
          />

          <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
              Featured
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isBestseller} onChange={(e) => setIsBestseller(e.target.checked)} />
              Best Seller
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isSpecialOffer} onChange={(e) => setIsSpecialOffer(e.target.checked)} />
              Today&apos;s Special Offer
            </label>
          </div>

          {/* Multi-weight Variants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700 uppercase">Pack Weights & Pricing</p>
              <button
                type="button"
                onClick={() =>
                  setVariants([
                    ...variants,
                    { weightLabel: '5kg', sku: '', purchasePrice: 0, sellingPrice: 0, discountPrice: '', stockQty: 0, lowStockThreshold: 10 },
                  ])
                }
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                + Add Weight Option
              </button>
            </div>
            {variants.map((v, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-7">
                <input
                  type="text"
                  value={v.weightLabel}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, weightLabel: e.target.value };
                    setVariants(next);
                  }}
                  placeholder="250g/1kg"
                  className="h-9 rounded border border-slate-300 px-2 text-xs"
                />
                <input
                  type="number"
                  value={v.purchasePrice}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, purchasePrice: Number(e.target.value) };
                    setVariants(next);
                  }}
                  placeholder="Purchase ₹"
                  className="h-9 rounded border border-slate-300 px-2 font-mono text-xs"
                />
                <input
                  type="number"
                  value={v.sellingPrice}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, sellingPrice: Number(e.target.value) };
                    setVariants(next);
                  }}
                  placeholder="MRP/Sell ₹"
                  className="h-9 rounded border border-slate-300 px-2 font-mono text-xs"
                />
                <input
                  type="number"
                  value={v.discountPrice}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, discountPrice: e.target.value };
                    setVariants(next);
                  }}
                  placeholder="Offer ₹"
                  className="h-9 rounded border border-slate-300 px-2 font-mono text-xs"
                />
                <input
                  type="number"
                  value={v.stockQty}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, stockQty: Number(e.target.value) };
                    setVariants(next);
                  }}
                  placeholder="Stock"
                  className="h-9 rounded border border-slate-300 px-2 font-mono text-xs"
                />
                <input
                  type="text"
                  value={v.sku}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, sku: e.target.value };
                    setVariants(next);
                  }}
                  placeholder="SKU"
                  className="h-9 rounded border border-slate-300 px-2 text-xs"
                />
                <button
                  type="button"
                  disabled={variants.length === 1}
                  onClick={() => setVariants(variants.filter((_, i) => i !== idx))}
                  className="h-9 rounded border border-red-200 text-xs font-semibold text-red-600 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <button type="submit" className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white">
              Save Product
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Variants & Rates (Buy / Sell / Offer)</th>
              <th className="px-4 py-3">GST / Expiry</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-slate-500">{p.brand}</p>
                </td>
                <td className="px-4 py-3 text-slate-700">{p.category_name}</td>
                <td className="px-4 py-3">
                  <div className="space-y-1">
                    {p.variants.map((v) => (
                      <div key={v.id} className="font-mono text-slate-700">
                        <strong>{v.weight_label}:</strong> Buy ₹{v.purchase_price ?? 0} · Sell ₹{v.selling_price}
                        {v.discount_price ? ` · Offer ₹${v.discount_price}` : ''} · Qty {v.stock_qty}
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {p.gst_percent}% GST
                  {p.expiry_date ? <div>Exp: {p.expiry_date}</div> : null}
                </td>
                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEditForm(p)}
                    className="rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setProdErr('');
                      setProdMsg('');
                      try {
                        await apiRequest(`/api/owner/products/${p.id}`, { method: 'DELETE', token });
                        setProdMsg(`Removed "${p.name}".`);
                        await onReload();
                      } catch (err) {
                        setProdErr(err instanceof Error ? err.message : 'Unable to delete product.');
                      }
                    }}
                    className="rounded border border-red-200 px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OwnerCategoriesPanel({
  token,
  categories,
  onReload,
}: {
  token: string;
  categories: Category[];
  onReload: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      if (editingId) {
        await apiRequest(`/api/owner/categories/${editingId}`, {
          method: 'PUT',
          token,
          body: { name, description },
        });
        setSuccessMsg(`Category "${name}" updated!`);
        setEditingId(null);
      } else {
        await apiRequest('/api/owner/categories', { method: 'POST', token, body: { name, description } });
        setSuccessMsg(`Category "${name}" created!`);
      }
      setName('');
      setDescription('');
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        <h2 className="font-display text-xl font-bold text-slate-900">Categories ({categories.length})</h2>
        {categories.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <p className="font-semibold text-slate-900">{c.name}</p>
              <p className="text-xs text-slate-500">{c.description} · {c.product_count} products</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setEditingId(c.id);
                  setName(c.name);
                  setDescription(c.description || '');
                }}
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  setError('');
                  setSuccessMsg('');
                  try {
                    await apiRequest(`/api/owner/categories/${c.id}`, { method: 'DELETE', token });
                    setSuccessMsg(`Deleted category "${c.name}".`);
                    await onReload();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Delete failed');
                  }
                }}
                className="text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {error && <p className="text-xs font-medium text-red-600">{error}</p>}
        {successMsg && <p className="text-xs font-medium text-emerald-700">{successMsg}</p>}
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 space-y-3 self-start">
        <h3 className="font-display text-base font-bold text-slate-900">
          {editingId ? 'Edit Category' : 'Add Category'}
        </h3>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category Name"
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
        />
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description..."
          className="w-full rounded-lg border border-slate-300 p-3 text-sm"
        />
        <div className="flex gap-2">
          <button type="submit" className="h-10 flex-1 rounded-lg bg-blue-700 text-xs font-semibold text-white">
            {editingId ? 'Save Category Changes' : 'Create Category'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setName('');
                setDescription('');
              }}
              className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export function OwnerPricePanel({
  token,
  products,
  onReload,
}: {
  token: string;
  products: Product[];
  onReload: () => Promise<void>;
}) {
  const [selectedVariantIds, setSelectedVariantIds] = useState<number[]>([]);
  const [pctChange, setPctChange] = useState<number>(5);
  const [reason, setReason] = useState('Mandi wholesale rate revision');
  const [draftEdits, setDraftEdits] = useState<Record<number, { sell: number; disc: string }>>({});
  const [history, setHistory] = useState<
    Array<{
      id: number;
      product_name: string;
      weight_label: string;
      old_selling_price: number;
      new_selling_price: number;
      reason: string;
      created_at: string;
    }>
  >([]);
  const [msg, setMsg] = useState('');

  async function loadHistory() {
    const res = await apiRequest<{ history: typeof history }>('/api/owner/price-history', { token });
    setHistory(res.history || []);
  }

  useEffect(() => {
    loadHistory().catch(() => {});
  }, []);

  const flatVariants = products.flatMap((p) =>
    p.variants.map((v) => ({
      ...v,
      productName: p.name,
    }))
  );

  function applyPercentagePreview(direction: 1 | -1) {
    const targets = selectedVariantIds.length > 0 ? selectedVariantIds : flatVariants.map((v) => v.id);
    const next: Record<number, { sell: number; disc: string }> = { ...draftEdits };
    for (const v of flatVariants) {
      if (!targets.includes(v.id)) continue;
      const factor = 1 + (direction * pctChange) / 100;
      const newSell = Math.max(1, Math.round(v.selling_price * factor));
      const newDisc = v.discount_price ? String(Math.max(1, Math.round(v.discount_price * factor))) : '';
      next[v.id] = { sell: newSell, disc: newDisc };
    }
    setDraftEdits(next);
  }

  async function approveAndSavePrices() {
    setMsg('');
    const updates = Object.entries(draftEdits).map(([vid, vals]) => ({
      variantId: Number(vid),
      newSellingPrice: vals.sell,
      newDiscountPrice: vals.disc ? Number(vals.disc) : null,
    }));
    if (updates.length === 0) return;
    try {
      await apiRequest('/api/owner/prices/bulk-update', {
        method: 'POST',
        token,
        body: { updates, reason },
      });
      setDraftEdits({});
      setSelectedVariantIds([]);
      setMsg(`Approved & saved ${updates.length} price update(s).`);
      await Promise.all([loadHistory(), onReload()]);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to save price updates.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-xl font-bold text-slate-900">Price Management</h2>
        <p className="mt-1 text-sm text-slate-600">
          Preview individual or bulk percentage price adjustments. No selling price changes until you approve and save.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Percentage %:</span>
            <input
              type="number"
              min={1}
              max={100}
              value={pctChange}
              onChange={(e) => setPctChange(Number(e.target.value))}
              className="h-9 w-20 rounded border border-slate-300 bg-white px-2 font-mono text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => applyPercentagePreview(1)}
            className="h-9 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700"
          >
            Preview +{pctChange}% Increase
          </button>
          <button
            type="button"
            onClick={() => applyPercentagePreview(-1)}
            className="h-9 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800"
          >
            Preview -{pctChange}% Decrease
          </button>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for price change"
            className="h-9 flex-1 min-w-[180px] rounded border border-slate-300 bg-white px-3 text-xs"
          />
          {Object.keys(draftEdits).length > 0 && (
            <button
              type="button"
              onClick={approveAndSavePrices}
              className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Approve & Save ({Object.keys(draftEdits).length})
            </button>
          )}
        </div>

        {msg && <p className="mt-3 text-xs font-semibold text-emerald-700">{msg}</p>}

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-2.5">Select</th>
                <th className="px-3 py-2.5">Product · Weight</th>
                <th className="px-3 py-2.5">Old Sell ₹</th>
                <th className="px-3 py-2.5">New Sell ₹</th>
                <th className="px-3 py-2.5">New Offer ₹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flatVariants.map((v) => {
                const draft = draftEdits[v.id];
                return (
                  <tr key={v.id}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedVariantIds.includes(v.id)}
                        onChange={(e) =>
                          setSelectedVariantIds((prev) =>
                            e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {v.productName} ({v.weight_label})
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-500">₹{v.selling_price}</td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={draft ? draft.sell : v.selling_price}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [v.id]: {
                              sell: Number(e.target.value),
                              disc: prev[v.id]?.disc ?? (v.discount_price ? String(v.discount_price) : ''),
                            },
                          }))
                        }
                        className="h-8 w-24 rounded border border-slate-300 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={draft ? draft.disc : v.discount_price ?? ''}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [v.id]: {
                              sell: prev[v.id]?.sell ?? v.selling_price,
                              disc: e.target.value,
                            },
                          }))
                        }
                        placeholder="Optional"
                        className="h-8 w-24 rounded border border-slate-300 px-2 font-mono text-xs"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Price Change History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-lg font-bold text-slate-900">Price Change History</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2">Old → New Price</th>
                <th className="py-2">Reason</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2 font-medium text-slate-900">
                    {h.product_name} ({h.weight_label})
                  </td>
                  <td className="py-2 font-mono">
                    ₹{h.old_selling_price} → <strong className="text-blue-700">₹{h.new_selling_price}</strong>
                  </td>
                  <td className="py-2 text-slate-600">{h.reason}</td>
                  <td className="py-2 text-slate-500">{new Date(h.created_at).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function OwnerInventoryPanel({
  token,
  onReload,
}: {
  token: string;
  onReload: () => Promise<void>;
}) {
  const [items, setItems] = useState<
    Array<{
      id: number;
      product_name: string;
      weight_label: string;
      category_name: string;
      stock_qty: number;
      low_stock_threshold: number;
      expiry_date: string;
    }>
  >([]);
  const [ledger, setLedger] = useState<
    Array<{ id: number; product_name: string; weight_label: string; change_qty: number; reason: string; reference_id: string; created_at: string }>
  >([]);
  const [adjustMap, setAdjustMap] = useState<Record<number, number>>({});
  const [stockMsg, setStockMsg] = useState('');
  const [stockErr, setStockErr] = useState('');

  async function loadInventory() {
    const res = await apiRequest<{ items: typeof items; ledger: typeof ledger }>('/api/owner/inventory', { token });
    setItems(res.items || []);
    setLedger(res.ledger || []);
  }

  useEffect(() => {
    loadInventory().catch(() => setStockErr('Unable to load inventory.'));
  }, []);

  const lowStock = items.filter((i) => i.stock_qty > 0 && i.stock_qty <= i.low_stock_threshold);
  const outOfStock = items.filter((i) => i.stock_qty === 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Stocked SKUs</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{items.length}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-semibold text-amber-800">Low-Stock Alerts</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-900 tabular-nums">{lowStock.length}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-xs font-semibold text-red-700">Out-of-Stock Alerts</p>
          <p className="mt-1 font-mono text-2xl font-bold text-red-800 tabular-nums">{outOfStock.length}</p>
        </div>
      </div>

      {stockMsg && <p className="text-xs font-semibold text-emerald-700">{stockMsg}</p>}
      {stockErr && <p className="text-xs font-semibold text-red-600">{stockErr}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Current Stock</th>
              <th className="px-4 py-3">Adjust Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it) => (
              <tr key={it.id}>
                <td className="px-4 py-2.5 font-semibold text-slate-900">
                  {it.product_name} ({it.weight_label})
                </td>
                <td className="px-4 py-2.5 text-slate-600">{it.category_name}</td>
                <td className="px-4 py-2.5 text-slate-600">{it.expiry_date || '—'}</td>
                <td className="px-4 py-2.5 font-mono font-bold">
                  <span
                    className={
                      it.stock_qty === 0
                        ? 'text-red-600'
                        : it.stock_qty <= it.low_stock_threshold
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }
                  >
                    {it.stock_qty}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={adjustMap[it.id] ?? it.stock_qty}
                      onChange={(e) => setAdjustMap({ ...adjustMap, [it.id]: Number(e.target.value) })}
                      className="h-8 w-20 rounded border border-slate-300 px-2 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setStockMsg('');
                        setStockErr('');
                        try {
                          const newQty = adjustMap[it.id] ?? it.stock_qty;
                          await apiRequest('/api/owner/inventory/adjust', {
                            method: 'POST',
                            token,
                            body: {
                              variantId: it.id,
                              newStockQty: newQty,
                              reason: 'Manual count update',
                            },
                          });
                          setStockMsg(`Updated stock for ${it.product_name} (${it.weight_label}) to ${newQty}.`);
                          await Promise.all([loadInventory(), onReload()]);
                        } catch (err) {
                          setStockErr(err instanceof Error ? err.message : 'Unable to update stock.');
                        }
                      }}
                      className="h-8 rounded bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      Save
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-base font-bold text-slate-900">Recent Stock Movement Ledger</h3>
        <div className="mt-3 space-y-1.5 text-xs">
          {ledger.slice(0, 20).map((l) => (
            <div key={l.id} className="flex justify-between border-b border-slate-100 py-1.5 tabular-nums">
              <span>
                <strong>{l.product_name} ({l.weight_label})</strong> · {l.reason}{' '}
                {l.reference_id ? `(${l.reference_id})` : ''}
              </span>
              <span className={`font-mono font-bold ${l.change_qty >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {l.change_qty >= 0 ? `+${l.change_qty}` : l.change_qty}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
