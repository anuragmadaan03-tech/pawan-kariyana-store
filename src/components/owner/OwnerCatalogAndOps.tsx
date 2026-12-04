import { CheckSquare, ClipboardList, Mic, MicOff, Plus, Search, Sparkles, Table, Trash2, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { inferGroceryCategory } from '../../lib/offlineBillOcr.ts';
import type { Category, Product } from '../../types.ts';

interface BulkDraftRow {
  name: string;
  brand: string;
  categoryId: number;
  weightLabel: string;
  purchasePrice: string;
  sellingPrice: string;
  discountPrice: string;
  stockQty: string;
}

const KIRANA_STARTER_TEMPLATES: Array<{
  name: string;
  brand: string;
  weightLabel: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQty: number;
}> = [
  { name: 'Chakki Fresh Atta', brand: 'Aashirvaad', weightLabel: '5kg', purchasePrice: 205, sellingPrice: 235, stockQty: 20 },
  { name: 'Chakki Fresh Atta', brand: 'Aashirvaad', weightLabel: '10kg', purchasePrice: 395, sellingPrice: 445, stockQty: 15 },
  { name: 'Besan Fine Gram Flour', brand: 'Fortune', weightLabel: '500g', purchasePrice: 52, sellingPrice: 65, stockQty: 25 },
  { name: 'Sooji / Rava Fine', brand: 'Rajdhani', weightLabel: '500g', purchasePrice: 28, sellingPrice: 35, stockQty: 25 },
  { name: 'Basmati Rice Everyday', brand: 'India Gate', weightLabel: '1kg', purchasePrice: 88, sellingPrice: 108, stockQty: 30 },
  { name: 'Parmal White Rice', brand: 'Local Mandi', weightLabel: '1kg', purchasePrice: 42, sellingPrice: 52, stockQty: 40 },
  { name: 'Toor / Arhar Dal Unpolished', brand: 'Tata Sampann', weightLabel: '1kg', purchasePrice: 152, sellingPrice: 175, stockQty: 25 },
  { name: 'Moong Dal Dhuli Yellow', brand: 'Tata Sampann', weightLabel: '1kg', purchasePrice: 122, sellingPrice: 142, stockQty: 25 },
  { name: 'Chana Dal Premium', brand: 'Mandi Fresh', weightLabel: '1kg', purchasePrice: 84, sellingPrice: 98, stockQty: 30 },
  { name: 'Kala Chana Desi', brand: 'Mandi Fresh', weightLabel: '1kg', purchasePrice: 78, sellingPrice: 92, stockQty: 25 },
  { name: 'Kabuli Chole White', brand: 'Mandi Fresh', weightLabel: '1kg', purchasePrice: 132, sellingPrice: 155, stockQty: 20 },
  { name: 'Rajma Chitra Jammu', brand: 'Mandi Fresh', weightLabel: '1kg', purchasePrice: 138, sellingPrice: 160, stockQty: 20 },
  { name: 'Kachi Ghani Mustard Oil', brand: 'Fortune', weightLabel: '1L', purchasePrice: 138, sellingPrice: 158, stockQty: 30 },
  { name: 'Sunlite Refined Sunflower Oil', brand: 'Fortune', weightLabel: '1L', purchasePrice: 124, sellingPrice: 142, stockQty: 25 },
  { name: 'Soyabean Refined Oil', brand: 'Soyalite', weightLabel: '1L', purchasePrice: 118, sellingPrice: 135, stockQty: 25 },
  { name: 'Pure Desi Cow Ghee', brand: 'Amul', weightLabel: '500ml', purchasePrice: 295, sellingPrice: 325, stockQty: 15 },
  { name: 'Desi Ghee Pouch', brand: 'Vita / Verka', weightLabel: '1L', purchasePrice: 550, sellingPrice: 605, stockQty: 12 },
  { name: 'Refined Sugar / Cheeni', brand: 'Loose Fresh', weightLabel: '1kg', purchasePrice: 41, sellingPrice: 46, stockQty: 60 },
  { name: 'Desi Gud / Jaggery', brand: 'Mandi Pure', weightLabel: '1kg', purchasePrice: 52, sellingPrice: 65, stockQty: 25 },
  { name: 'Iodized Salt', brand: 'Tata Salt', weightLabel: '1kg', purchasePrice: 24, sellingPrice: 28, stockQty: 50 },
  { name: 'Tata Tea Gold', brand: 'Tata Tea', weightLabel: '250g', purchasePrice: 125, sellingPrice: 145, stockQty: 25 },
  { name: 'Red Label Tea', brand: 'Brooke Bond', weightLabel: '250g', purchasePrice: 118, sellingPrice: 135, stockQty: 25 },
  { name: 'Haldi Turmeric Powder', brand: 'MDH', weightLabel: '100g', purchasePrice: 32, sellingPrice: 40, stockQty: 35 },
  { name: 'Deggi Mirch / Chilli Powder', brand: 'MDH', weightLabel: '100g', purchasePrice: 68, sellingPrice: 82, stockQty: 30 },
  { name: 'Coriander / Dhaniya Powder', brand: 'Everest', weightLabel: '100g', purchasePrice: 32, sellingPrice: 40, stockQty: 35 },
  { name: 'Garam Masala', brand: 'MDH', weightLabel: '100g', purchasePrice: 74, sellingPrice: 88, stockQty: 25 },
  { name: 'Sabut Jeera / Cumin', brand: 'Mandi Fresh', weightLabel: '200g', purchasePrice: 88, sellingPrice: 105, stockQty: 25 },
  { name: 'Peanut Butter Creamy', brand: 'Pintola', weightLabel: '350g', purchasePrice: 145, sellingPrice: 175, stockQty: 12 },
  { name: 'Maggi 2-Minute Masala Noodles', brand: 'Nestle', weightLabel: '280g', purchasePrice: 50, sellingPrice: 56, stockQty: 40 },
  { name: 'Parle-G Gold Biscuits', brand: 'Parle', weightLabel: '250g', purchasePrice: 22, sellingPrice: 25, stockQty: 50 },
  { name: '20-20 Cashew Cookies', brand: 'Parle', weightLabel: '150g', purchasePrice: 21, sellingPrice: 25, stockQty: 35 },
  { name: 'Good Day Butter Cookies', brand: 'Britannia', weightLabel: '200g', purchasePrice: 34, sellingPrice: 40, stockQty: 30 },
  { name: 'Aloo Bhujia Namkeen', brand: 'Haldiram', weightLabel: '200g', purchasePrice: 42, sellingPrice: 50, stockQty: 30 },
  { name: '7 Up Lemon Pet Bottle', brand: 'PepsiCo', weightLabel: '2L', purchasePrice: 82, sellingPrice: 95, stockQty: 18 },
  { name: 'Pasteurised Butter', brand: 'Amul', weightLabel: '100g', purchasePrice: 54, sellingPrice: 58, stockQty: 20 },
  { name: 'Surf Excel Easy Wash', brand: 'HUL', weightLabel: '1kg', purchasePrice: 118, sellingPrice: 135, stockQty: 25 },
  { name: 'Vim Dishwash Bar', brand: 'HUL', weightLabel: '300g', purchasePrice: 26, sellingPrice: 30, stockQty: 40 },
  { name: 'Lifebuoy Total Soap (Pack of 4)', brand: 'HUL', weightLabel: '500g', purchasePrice: 118, sellingPrice: 135, stockQty: 20 },
  { name: 'Colgate Strong Teeth Toothpaste', brand: 'Colgate', weightLabel: '200g', purchasePrice: 102, sellingPrice: 118, stockQty: 25 },
  { name: 'Harpic Power Plus Toilet Cleaner', brand: 'Reckitt', weightLabel: '500ml', purchasePrice: 92, sellingPrice: 105, stockQty: 20 },
];

function makeBlankBulkRow(defaultCatId: number): BulkDraftRow {
  return {
    name: '',
    brand: '',
    categoryId: defaultCatId,
    weightLabel: '1kg',
    purchasePrice: '',
    sellingPrice: '',
    discountPrice: '',
    stockQty: '20',
  };
}

function parseQuickListLines(raw: string, categories: Category[]): BulkDraftRow[] {
  const defaultCatId = categories[0]?.id || 1;
  const lines = raw
    .split(/[\r\n,;]+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const rows: BulkDraftRow[] = [];
  for (const line of lines) {
    let working = line.replace(/(?:₹|rs\.?|inr)\s*/gi, ' ').replace(/\s+/g, ' ').trim();

    // Extract weight/pack e.g. 1kg, 500g, 1L, 350g, 250ml, 1pc
    let weightLabel = '1kg';
    const wMatch = working.match(/\b(\d+(?:\.\d+)?)\s*(kg|gms|gm|g|ltr|litre|litres|l|ml|pcs|pc|pkt|pkts)\b/i);
    if (wMatch) {
      let unit = wMatch[2].toLowerCase();
      if (unit === 'gm' || unit === 'gms') unit = 'g';
      if (unit === 'ltr' || unit === 'litre' || unit === 'litres') unit = 'l';
      if (unit === 'pcs') unit = 'pc';
      weightLabel = `${wMatch[1]}${unit}`;
      working = working.replace(wMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }

    // Extract trailing price & optional stock qty: e.g. "Tata Salt 28 20" or "Atta 240"
    let sellingPrice = '';
    let stockQty = '20';
    const nums = [...working.matchAll(/(?:^|\s)(?:x|qty)?\s*(\d+(?:\.\d{1,2})?)\s*$/i)];
    if (nums.length > 0) {
      const tailMatch = working.match(/\s+((?:\d+(?:\.\d{1,2})?\s*)+)$/);
      if (tailMatch) {
        const tailNums = [...tailMatch[1].matchAll(/\d+(?:\.\d{1,2})?/g)].map((m) => Number(m[0]));
        working = working.slice(0, tailMatch.index).trim();
        if (tailNums.length >= 2) {
          sellingPrice = String(tailNums[0]);
          stockQty = String(Math.max(0, Math.round(tailNums[1])));
        } else if (tailNums.length === 1) {
          sellingPrice = String(tailNums[0]);
        }
      }
    }

    const cleanName = working.replace(/[-–:]+$/, '').trim();
    if (!cleanName) continue;
    const inferred = inferGroceryCategory(cleanName, categories);
    const sellNum = Number(sellingPrice) || 0;
    rows.push({
      name: cleanName,
      brand: '',
      categoryId: inferred.categoryId ?? defaultCatId,
      weightLabel,
      purchasePrice: sellNum > 0 ? String(Math.round(sellNum * 0.85)) : '',
      sellingPrice,
      discountPrice: '',
      stockQty,
    });
  }
  return rows;
}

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
  const defaultCatId = categories[0]?.id || 1;
  const [addMode, setAddMode] = useState<'none' | 'bulk' | 'list' | 'starter' | 'manual'>('bulk');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [prodMsg, setProdMsg] = useState('');
  const [prodErr, setProdErr] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Fast Bulk Grid state
  const [bulkRows, setBulkRows] = useState<BulkDraftRow[]>(() =>
    Array.from({ length: 5 }, () => makeBlankBulkRow(defaultCatId))
  );
  const [savingBulk, setSavingBulk] = useState(false);

  // Paste / Speak List state
  const [quickListText, setQuickListText] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);

  // 1-Tap Kirana Starter Pack state
  const [starterSearch, setStarterSearch] = useState('');
  const [starterSelected, setStarterSelected] = useState<Record<number, boolean>>({});
  const [starterOverrides, setStarterOverrides] = useState<
    Record<number, { sellingPrice: number; stockQty: number }>
  >({});

  // Manual single-product detailed form state
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState<number>(defaultCatId);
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

  useEffect(() => {
    return () => {
      try {
        speechRecRef.current?.stop?.();
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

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
    setAddMode('manual');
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
    setAddMode('manual');
  }

  async function handleSaveManual(e: React.FormEvent) {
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
      setAddMode('none');
      setEditingId(null);
      await onReload();
    } catch (err) {
      setProdErr(err instanceof Error ? err.message : 'Unable to save product.');
    }
  }

  async function handleSaveBulkRows() {
    setProdErr('');
    setProdMsg('');
    const ready = bulkRows.filter((r) => r.name.trim().length >= 2 && Number(r.sellingPrice) > 0);
    if (ready.length === 0) {
      setProdErr('Kam se kam 1 product ka Name aur Sell Price (₹) bharein.');
      return;
    }
    setSavingBulk(true);
    try {
      const res = await apiRequest<{ createdCount: number }>('/api/owner/products/bulk', {
        method: 'POST',
        token,
        body: {
          items: ready.map((r) => ({
            name: r.name.trim(),
            brand: r.brand.trim(),
            categoryId: r.categoryId || defaultCatId,
            weightLabel: r.weightLabel.trim() || '1kg',
            purchasePrice: Number(r.purchasePrice) || Math.round(Number(r.sellingPrice) * 0.85),
            sellingPrice: Number(r.sellingPrice),
            discountPrice: r.discountPrice ? Number(r.discountPrice) : null,
            stockQty: Math.max(0, Math.round(Number(r.stockQty) || 0)),
          })),
        },
      });
      setProdMsg(`Shabash! ${res.createdCount} naye product(s) ek saath shop me add ho gaye!`);
      setBulkRows(Array.from({ length: 5 }, () => makeBlankBulkRow(defaultCatId)));
      await onReload();
    } catch (err) {
      setProdErr(err instanceof Error ? err.message : 'Bulk add failed.');
    } finally {
      setSavingBulk(false);
    }
  }

  function toggleVoiceDictation() {
    setProdErr('');
    if (listeningVoice) {
      try {
        speechRecRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListeningVoice(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setProdErr('Voice typing is browser me supported nahi hai — niche box me seedha list type ya paste karein.');
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let spoken = '';
      for (let i = 0; i < event.results.length; i++) {
        spoken += ' ' + (event.results[i]?.[0]?.transcript || '');
      }
      const cleanSpoken = spoken.trim();
      if (cleanSpoken) {
        setQuickListText((prev) => (prev ? `${prev}\n${cleanSpoken}` : cleanSpoken));
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    speechRecRef.current = rec;
    setListeningVoice(true);
    rec.start();
  }

  function handleConvertQuickListToGrid() {
    setProdErr('');
    const parsed = parseQuickListLines(quickListText, categories);
    if (parsed.length === 0) {
      setProdErr('Kam se kam 1 line likhein, jaise: "Tata Salt 1kg 28 20" ya "Cheeni 1kg 45 30".');
      return;
    }
    setBulkRows(parsed);
    setAddMode('bulk');
    setProdMsg(`${parsed.length} item(s) table me ready hain — price check karke "Save All Products" dabayein!`);
  }

  async function handleAddSelectedStarters() {
    setProdErr('');
    setProdMsg('');
    const chosen = KIRANA_STARTER_TEMPLATES.map((tpl, idx) => ({ tpl, idx })).filter(
      ({ idx }) => Boolean(starterSelected[idx])
    );
    if (chosen.length === 0) {
      setProdErr('Kam se kam 1 popular item par tick lagayein.');
      return;
    }
    setSavingBulk(true);
    try {
      const res = await apiRequest<{ createdCount: number }>('/api/owner/products/bulk', {
        method: 'POST',
        token,
        body: {
          items: chosen.map(({ tpl, idx }) => {
            const ov = starterOverrides[idx];
            const cat = inferGroceryCategory(tpl.name, categories);
            return {
              name: tpl.name,
              brand: tpl.brand,
              categoryId: cat.categoryId ?? defaultCatId,
              weightLabel: tpl.weightLabel,
              purchasePrice: tpl.purchasePrice,
              sellingPrice: ov?.sellingPrice ?? tpl.sellingPrice,
              stockQty: ov?.stockQty ?? tpl.stockQty,
            };
          }),
        },
      });
      setStarterSelected({});
      setProdMsg(`${res.createdCount} popular kirana item(s) seedhe shop me add ho gaye!`);
      await onReload();
    } catch (err) {
      setProdErr(err instanceof Error ? err.message : 'Unable to add selected starter items.');
    } finally {
      setSavingBulk(false);
    }
  }

  const existingNamesSet = new Set(products.map((p) => p.name.trim().toLowerCase()));
  const filteredStarters = KIRANA_STARTER_TEMPLATES.map((tpl, idx) => ({ tpl, idx })).filter(({ tpl }) => {
    const q = starterSearch.trim().toLowerCase();
    return !q || tpl.name.toLowerCase().includes(q) || tpl.brand.toLowerCase().includes(q);
  });

  const filteredCatalog = products.filter((p) => {
    const q = catalogSearch.trim().toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.category_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Product Catalogue ({products.length})
          </h2>
          <p className="text-xs text-slate-600">
            Fast Bulk Table, WhatsApp/Voice List, 1-Tap Kirana Pack ya Manual Form se turant product jodein.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAddMode(addMode === 'bulk' ? 'none' : 'bulk')}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              addMode === 'bulk'
                ? 'bg-emerald-600 text-white'
                : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <Table className="h-4 w-4" />
            <span>Fast Bulk Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setAddMode(addMode === 'list' ? 'none' : 'list')}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              addMode === 'list'
                ? 'bg-blue-700 text-white'
                : 'border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Paste / Speak List</span>
          </button>
          <button
            type="button"
            onClick={() => setAddMode(addMode === 'starter' ? 'none' : 'starter')}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              addMode === 'starter'
                ? 'bg-amber-600 text-white'
                : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <Zap className="h-4 w-4" />
            <span>1-Tap Kirana Pack</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (addMode === 'manual' && !editingId) {
                setAddMode('none');
              } else {
                openNewForm();
              }
            }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              addMode === 'manual'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Manual 1-by-1</span>
          </button>
        </div>
      </div>

      {prodMsg && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">{prodMsg}</p>}
      {prodErr && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{prodErr}</p>}

      {/* MODE 1: Fast Bulk Excel-Style Multi-Row Grid */}
      {addMode === 'bulk' && (
        <div className="rounded-xl border border-emerald-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <span>Fast Bulk Product Entry (Ek Saath 5–20 Items Add Karein)</span>
              </h3>
              <p className="text-xs text-slate-600">
                Sirf Product Name, Pack, Sell ₹ aur Stock daalein — Category naam likhte hi apne-aap select ho jayegi.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setBulkRows((prev) => [...prev, ...Array.from({ length: 5 }, () => makeBlankBulkRow(defaultCatId))])
                }
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                + 5 More Rows
              </button>
              <button
                type="button"
                disabled={savingBulk}
                onClick={handleSaveBulkRows}
                className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {savingBulk ? 'Saving...' : 'Save All Products'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-2.5 py-2.5">#</th>
                  <th className="px-2.5 py-2.5">Product Name *</th>
                  <th className="px-2.5 py-2.5">Brand</th>
                  <th className="px-2.5 py-2.5">Category</th>
                  <th className="px-2.5 py-2.5">Pack</th>
                  <th className="px-2.5 py-2.5">Buy ₹</th>
                  <th className="px-2.5 py-2.5">Sell ₹ *</th>
                  <th className="px-2.5 py-2.5">Offer ₹</th>
                  <th className="px-2.5 py-2.5">Stock Qty</th>
                  <th className="px-2 py-2.5">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bulkRows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-2.5 py-2 font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          const inferred = val.trim().length >= 3 ? inferGroceryCategory(val, categories) : null;
                          setBulkRows((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    name: val,
                                    categoryId: inferred?.categoryId ?? r.categoryId,
                                  }
                                : r
                            )
                          );
                        }}
                        placeholder="e.g. Tata Salt / Peanut Butter"
                        className="h-9 w-48 rounded border border-slate-300 px-2.5 text-xs font-medium"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.brand}
                        onChange={(e) =>
                          setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, brand: e.target.value } : r)))
                        }
                        placeholder="Optional"
                        className="h-9 w-24 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={row.categoryId}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, categoryId: Number(e.target.value) } : r))
                          )
                        }
                        className="h-9 w-36 rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.weightLabel}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, weightLabel: e.target.value } : r))
                          )
                        }
                        placeholder="1kg / 500g"
                        className="h-9 w-20 rounded border border-slate-300 px-2 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={row.purchasePrice}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, purchasePrice: e.target.value } : r))
                          )
                        }
                        placeholder="Auto"
                        className="h-9 w-20 rounded border border-slate-300 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={1}
                        value={row.sellingPrice}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, sellingPrice: e.target.value } : r))
                          )
                        }
                        placeholder="₹"
                        className="h-9 w-20 rounded border border-blue-300 px-2 font-mono text-xs font-bold"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={row.discountPrice}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, discountPrice: e.target.value } : r))
                          )
                        }
                        placeholder="Opt"
                        className="h-9 w-20 rounded border border-slate-300 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        value={row.stockQty}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && idx === bulkRows.length - 1) {
                            e.preventDefault();
                            setBulkRows((prev) => [...prev, makeBlankBulkRow(defaultCatId)]);
                          }
                        }}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, stockQty: e.target.value } : r))
                          )
                        }
                        className="h-9 w-16 rounded border border-slate-300 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        disabled={bulkRows.length <= 1}
                        onClick={() => setBulkRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE 2: Paste WhatsApp / Parchi List or Speak Items */}
      {addMode === 'list' && (
        <div className="rounded-xl border border-blue-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Paste List or Bolkar Likhein (WhatsApp / Voice Quick Add)
              </h3>
              <p className="text-xs text-slate-600">
                Har line me item likhein: <span className="font-mono font-semibold">Item Name + Pack + Sell ₹ + Stock</span> (jaise: <span className="font-mono">Pintola Peanut Butter 350g 175 12</span>).
              </p>
            </div>
            <button
              type="button"
              onClick={toggleVoiceDictation}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold ${
                listeningVoice
                  ? 'bg-red-600 text-white'
                  : 'border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
              }`}
            >
              {listeningVoice ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{listeningVoice ? 'Stop Listening' : 'Speak Items (Voice)'}</span>
            </button>
          </div>

          <textarea
            rows={6}
            value={quickListText}
            onChange={(e) => setQuickListText(e.target.value)}
            placeholder={`Tata Salt 1kg 28 30\nPintola Peanut Butter Creamy 350g 175 12\nFortune Mustard Oil 1L 158 20\nAashirvaad Atta 5kg 235 15`}
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs focus:border-blue-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setQuickListText(
                  'Tata Salt 1kg 28 30\nPintola Peanut Butter Creamy 350g 175 12\nFortune Mustard Oil 1L 158 20\nParle-G Gold Biscuits 250g 25 50'
                )
              }
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Fill Sample List
            </button>
            <button
              type="button"
              onClick={handleConvertQuickListToGrid}
              className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Convert List to Fast Table →
            </button>
          </div>
        </div>
      )}

      {/* MODE 3: 1-Tap Kirana Starter Pack */}
      {addMode === 'starter' && (
        <div className="rounded-xl border border-amber-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                1-Tap Popular Kirana Items ({KIRANA_STARTER_TEMPLATES.length} Ready Items)
              </h3>
              <p className="text-xs text-slate-600">
                Jo item apni dukan me chahiye un par tick lagayein, rate/stock adjust karein aur ek click me add karein.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: Record<number, boolean> = {};
                  KIRANA_STARTER_TEMPLATES.forEach((tpl, idx) => {
                    if (!existingNamesSet.has(tpl.name.trim().toLowerCase())) {
                      next[idx] = true;
                    }
                  });
                  setStarterSelected(next);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Tick All New Items</span>
              </button>
              <button
                type="button"
                disabled={savingBulk}
                onClick={handleAddSelectedStarters}
                className="h-9 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {savingBulk
                  ? 'Adding...'
                  : `Add Selected (${Object.values(starterSelected).filter(Boolean).length})`}
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={starterSearch}
              onChange={(e) => setStarterSearch(e.target.value)}
              placeholder="Search starter items (e.g. Atta, Dal, Oil, Peanut Butter, Maggi, Tea)..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pr-3 pl-9 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStarters.map(({ tpl, idx }) => {
              const checked = Boolean(starterSelected[idx]);
              const alreadyExists = existingNamesSet.has(tpl.name.trim().toLowerCase());
              const ov = starterOverrides[idx];
              const sellVal = ov?.sellingPrice ?? tpl.sellingPrice;
              const stockVal = ov?.stockQty ?? tpl.stockQty;
              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 text-xs transition-colors ${
                    checked ? 'border-amber-500 bg-amber-50/70' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setStarterSelected((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 truncate">
                        {tpl.name} ({tpl.weightLabel})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {tpl.brand} {alreadyExists ? '· Already in Shop' : ''}
                      </p>
                    </div>
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[11px] text-slate-600">
                      <span>Sell ₹</span>
                      <input
                        type="number"
                        min={1}
                        value={sellVal}
                        onChange={(e) =>
                          setStarterOverrides((prev) => ({
                            ...prev,
                            [idx]: { sellingPrice: Number(e.target.value), stockQty: stockVal },
                          }))
                        }
                        className="h-7 w-16 rounded border border-slate-300 bg-white px-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-slate-600">
                      <span>Stock</span>
                      <input
                        type="number"
                        min={0}
                        value={stockVal}
                        onChange={(e) =>
                          setStarterOverrides((prev) => ({
                            ...prev,
                            [idx]: { sellingPrice: sellVal, stockQty: Number(e.target.value) },
                          }))
                        }
                        className="h-7 w-14 rounded border border-slate-300 bg-white px-1.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODE 4: Detailed Manual 1-by-1 Product Add / Edit Form */}
      {addMode === 'manual' && (
        <form onSubmit={handleSaveManual} className="rounded-xl border border-blue-200 bg-slate-50 p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            {editingId ? 'Edit Product' : 'Add 1 Product (Full Details)'}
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
              <p className="text-xs font-bold text-slate-700 uppercase">Pack Weights &amp; Pricing</p>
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
              onClick={() => {
                setAddMode('none');
                setEditingId(null);
              }}
              className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search Bar for Existing Catalogue */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={catalogSearch}
          onChange={(e) => setCatalogSearch(e.target.value)}
          placeholder="Search shop products by name, brand, or category..."
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Variants &amp; Rates (Buy / Sell / Offer)</th>
              <th className="px-4 py-3">GST / Expiry</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCatalog.map((p) => (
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
