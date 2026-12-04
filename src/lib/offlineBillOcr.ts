import Tesseract from 'tesseract.js';
import type { Category, Product, ProductVariant } from '../types.ts';

export interface ScannedItemDraft {
  extractedName: string;
  brand: string;
  categoryId?: number | null;
  categorySuggestion: string;
  weightLabel: string;
  quantity: number;
  purchaseRate: number;
  gstPercent: number;
  discountAmount: number;
  lineTotal: number;
  matchedProductId: number | null;
  matchedVariantId: number | null;
  matchedProductName: string | null;
  matchedWeightLabel: string | null;
  currentStock: number | null;
  actionType: 'update_existing' | 'create_new';
  suggestedSellingPrice: number;
  included: boolean;
}

export interface ScannedBillDraft {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  gstTotal: number;
  discountTotal: number;
  totalAmount: number;
  items: ScannedItemDraft[];
}

export interface OfflineBillScanResult extends ScannedBillDraft {
  rawText: string;
  confidence: number;
}

const STOP_WORDS = new Set([
  'pack',
  'pouch',
  'bottle',
  'jar',
  'box',
  'tin',
  'sachet',
  'bag',
  'pkt',
  'pcs',
  'pc',
  'unit',
  'units',
  'fresh',
  'pure',
  'best',
  'premium',
  'classic',
  'special',
  'gold',
  'super',
  'natural',
  'original',
  'indian',
  'desi',
  'new',
  'and',
  'with',
  'for',
  'the',
  'mrp',
  'hsn',
  'gst',
]);

function extractMeaningfulTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\b\d+\s*(?:kg|g|gm|gms|ml|l|ltr|litre|litres|pc|pcs|pkt|pkts)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !STOP_WORDS.has(t));
}

function normalizeWeight(weight: string): string {
  const cleaned = weight.toLowerCase().replace(/\s+/g, '');
  const m = cleaned.match(/^(\d+(?:\.\d+)?)(kg|gm|gms|g|ltr|litre|litres|l|ml|pcs|pc)$/);
  if (!m) return cleaned;
  const num = Number(m[1]);
  let unit = m[2];
  if (unit === 'gm' || unit === 'gms') unit = 'g';
  if (unit === 'ltr' || unit === 'litre' || unit === 'litres') unit = 'l';
  if (unit === 'pcs') unit = 'pc';
  if (unit === 'kg') return `${Math.round(num * 1000)}g`;
  if (unit === 'l') return `${Math.round(num * 1000)}ml`;
  return `${num}${unit}`;
}

export function matchLocalCatalogVariant(
  itemName: string,
  weightLabel: string,
  products: Product[] = []
): { product: Product; variant: ProductVariant } | null {
  const itemTokens = extractMeaningfulTokens(itemName);
  if (itemTokens.length === 0) return null;

  const normWeight = normalizeWeight(weightLabel);
  let best: { product: Product; variant: ProductVariant; score: number } | null = null;

  for (const product of products) {
    if (!product.variants || product.variants.length === 0) continue;
    const prodTokens = extractMeaningfulTokens(`${product.brand || ''} ${product.name}`);
    if (prodTokens.length === 0) continue;

    let itemHits = 0;
    for (const it of itemTokens) {
      if (prodTokens.some((pt) => pt === it || (pt.length >= 4 && it.length >= 4 && (pt.includes(it) || it.includes(pt))))) {
        itemHits++;
      }
    }

    let prodHits = 0;
    for (const pt of prodTokens) {
      if (itemTokens.some((it) => it === pt || (pt.length >= 4 && it.length >= 4 && (pt.includes(it) || it.includes(pt))))) {
        prodHits++;
      }
    }

    const itemRecall = itemHits / itemTokens.length;
    const prodRecall = prodHits / prodTokens.length;
    const harmonic = itemRecall + prodRecall > 0 ? (2 * itemRecall * prodRecall) / (itemRecall + prodRecall) : 0;

    // Require strong mutual overlap so e.g. "Peanut Butter" never false-matches "Amul Butter" or "Dal"
    const matchesStrong =
      (itemTokens.length === 1 && prodTokens.length === 1 && itemHits === 1) ||
      (Math.min(itemHits, prodHits) >= 2 && Math.max(itemRecall, prodRecall) >= 0.65 && harmonic >= 0.6);

    if (!matchesStrong) continue;

    let chosenVariant =
      product.variants.find((v) => normWeight && normalizeWeight(v.weight_label) === normWeight) || null;
    if (!chosenVariant && !normWeight) {
      chosenVariant = product.variants[0];
    } else if (!chosenVariant && product.variants.length === 1) {
      chosenVariant = product.variants[0];
    }

    if (!chosenVariant) continue;

    const score = harmonic + (normalizeWeight(chosenVariant.weight_label) === normWeight ? 0.15 : 0);
    if (!best || score > best.score) {
      best = { product, variant: chosenVariant, score };
    }
  }

  return best ? { product: best.product, variant: best.variant } : null;
}

export function inferGroceryCategory(
  itemName: string,
  categories: Category[]
): { categoryId: number | null; categoryName: string } {
  const lower = itemName.toLowerCase();

  const rules: Array<{ keywords: string[]; categoryTerms: string[]; fallback: string }> = [
    {
      keywords: ['peanut butter', 'jam', 'honey', 'cornflakes', 'oats', 'muesli', 'biscuit', 'cookie', 'chips', 'namkeen', 'bhujia', 'mixture', 'wafer', 'chocolate', 'maggi', 'noodle', 'pasta', 'vermicelli', 'ketchup', 'sauce', 'pickle', 'achar', 'up', 'cola'],
      categoryTerms: ['snack', 'biscuit', 'packaged', 'breakfast', 'instant', 'grocery'],
      fallback: 'Snacks & Biscuits',
    },
    {
      keywords: ['milk', 'dahi', 'curd', 'paneer', 'cheese', 'butter', 'lassi', 'bread', 'cream'],
      categoryTerms: ['dairy', 'breakfast', 'milk'],
      fallback: 'Dairy & Breakfast',
    },
    {
      keywords: ['atta', 'flour', 'maida', 'besan', 'sooji', 'suji', 'rava', 'daliya'],
      categoryTerms: ['atta', 'flour', 'grain'],
      fallback: 'Atta & Flour',
    },
    {
      keywords: ['rice', 'basmati', 'poha', 'sabudana', 'wheat', 'chawal'],
      categoryTerms: ['rice', 'grain'],
      fallback: 'Rice & Grains',
    },
    {
      keywords: ['dal', 'toor', 'moong', 'masoor', 'urad', 'chana', 'rajma', 'chole', 'kabuli', 'pulses'],
      categoryTerms: ['dal', 'pulse'],
      fallback: 'Pulses & Dal',
    },
    {
      keywords: ['oil', 'mustard', 'sunflower', 'soyabean', 'groundnut', 'ghee', 'vanaspati', 'refined'],
      categoryTerms: ['oil', 'ghee'],
      fallback: 'Cooking Oils & Ghee',
    },
    {
      keywords: ['masala', 'haldi', 'turmeric', 'mirch', 'chilli', 'jeera', 'cumin', 'dhaniya', 'coriander', 'garam', 'pepper', 'cardamom', 'elaichi', 'clove', 'laung', 'salt', 'namak', 'hing'],
      categoryTerms: ['spice', 'masala'],
      fallback: 'Spices & Masala',
    },
    {
      keywords: ['sugar', 'cheeni', 'jaggery', 'gud', 'dry fruit', 'almond', 'badam', 'cashew', 'kaju', 'raisin', 'kishmish'],
      categoryTerms: ['sugar', 'dry fruit', 'staple', 'grocery'],
      fallback: 'Rice & Grains',
    },
    {
      keywords: ['tea', 'chai', 'coffee', 'juice', 'soda', 'drink', 'bournvita', 'horlicks'],
      categoryTerms: ['beverage', 'tea', 'drink'],
      fallback: 'Beverages',
    },
    {
      keywords: ['soap', 'detergent', 'surf', 'washing', 'shampoo', 'toothpaste', 'brush', 'cleaner', 'harpic', 'vim', 'dishwash', 'phenyl', 'sanitizer', 'lotion', 'powder'],
      categoryTerms: ['household', 'clean', 'personal', 'care'],
      fallback: 'Household & Cleaning',
    },
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const cat = categories.find((c) => {
        const cn = c.name.toLowerCase();
        return rule.categoryTerms.some((term) => cn.includes(term));
      });
      if (cat) {
        return { categoryId: cat.id, categoryName: cat.name };
      }
      return { categoryId: categories[0]?.id ?? null, categoryName: rule.fallback };
    }
  }

  return {
    categoryId: categories[0]?.id ?? null,
    categoryName: categories[0]?.name || 'Grocery & Staples',
  };
}

/**
 * Upscale + contrast-normalize + illumination-flatten a phone bill image into crisp grayscale on white paper
 * so faint/small rows are preserved cleanly for Tesseract LSTM without dropping light text.
 */
export async function preprocessBillImageForOcr(dataUrl: string): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve(dataUrl);
          return;
        }

        // Upscale phone camera photos to ~2000px wide (cap at 2600px on either axis)
        let scale = srcW < 1800 ? 2000 / srcW : 1;
        if (srcW * scale > 2600) scale = 2600 / srcW;
        if (srcH * scale > 2600) scale = 2600 / srcH;
        scale = Math.max(1, scale);

        const w = Math.round(srcW * scale);
        const h = Math.round(srcH * scale);

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const n = w * h;
        const gray = new Uint8Array(n);
        const hist = new Uint32Array(256);

        for (let i = 0; i < n; i++) {
          const idx = i * 4;
          const lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
          gray[i] = lum;
          hist[lum]++;
        }

        // 2nd–98th percentile stretch preserves thin strokes on thermal / mobile bill photos
        let low = 0;
        let high = 255;
        let acc = 0;
        const lowTarget = n * 0.02;
        const highTarget = n * 0.98;
        for (let v = 0; v < 256; v++) {
          acc += hist[v];
          if (acc < lowTarget) low = v;
          if (acc <= highTarget) high = v;
        }
        const span = Math.max(18, high - low);

        const stretched = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          stretched[i] = Math.max(0, Math.min(255, Math.round(((gray[i] - low) * 255) / span)));
        }

        // Integral image for gentle local background flattening (keeps faint ink intact!)
        const integral = new Float64Array((w + 1) * (h + 1));
        for (let y = 1; y <= h; y++) {
          let rowSum = 0;
          const srcRow = (y - 1) * w;
          const intRow = y * (w + 1);
          const prevRow = (y - 1) * (w + 1);
          for (let x = 1; x <= w; x++) {
            rowSum += stretched[srcRow + x - 1];
            integral[intRow + x] = integral[prevRow + x] + rowSum;
          }
        }

        const radius = Math.max(14, Math.round(Math.min(w, h) * 0.02));
        for (let y = 0; y < h; y++) {
          const y1 = Math.max(0, y - radius);
          const y2 = Math.min(h - 1, y + radius);
          for (let x = 0; x < w; x++) {
            const x1 = Math.max(0, x - radius);
            const x2 = Math.min(w - 1, x + radius);
            const area = (x2 - x1 + 1) * (y2 - y1 + 1);
            const sum =
              integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
              integral[y1 * (w + 1) + (x2 + 1)] -
              integral[(y2 + 1) * (w + 1) + x1] +
              integral[y1 * (w + 1) + x1];
            const localMean = sum / area;
            const px = stretched[y * w + x];

            // Soft illumination-normalized grayscale: paper becomes white, even faint ink stays crisp dark gray/black
            const diff = localMean - px;
            const outVal =
              diff <= 4 && px > 150
                ? 255
                : Math.max(0, Math.min(255, Math.round(255 - Math.max(0, diff) * 3.6 - Math.max(0, 145 - px) * 0.9)));

            const idx = (y * w + x) * 4;
            data[idx] = outVal;
            data[idx + 1] = outVal;
            data[idx + 2] = outVal;
            data[idx + 3] = 255;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function cleanGroceryOcrName(rawName: string): string {
  let s = rawName
    .replace(/^[|\[\](){}_*~`.,:;/-]+\s*/, '')
    .replace(/\s+[|\[\](){}_*~`.,:;/-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Fix only unambiguous alphanumeric OCR glitches inside grocery words
  s = s
    .replace(/\b0il\b/gi, 'Oil')
    .replace(/\bGhe3\b/gi, 'Ghee')
    .replace(/\b8utter\b/gi, 'Butter')
    .replace(/\bPean[uv]t\b/gi, 'Peanut')
    .replace(/\bCre[ao]my\b/gi, 'Creamy')
    .replace(/\bCr[uv]nchy\b/gi, 'Crunchy');

  return s.replace(/\s+/g, ' ').trim();
}

function stripTableBorders(line: string): string {
  return line.replace(/[|¦\[\]{}_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function isGibberishOrMetadataLine(line: string): boolean {
  const trimmed = stripTableBorders(line);
  if (trimmed.length < 4) return true;

  // Reject invoice header/footer/metadata lines including common Tesseract misreads of billing fields
  if (
    /\b(tax\s*invoice|bill\s*of\s*supply|cash\s*memo|proforma\s*invoice|quotation|particulars|description\s*of\s*goods|item\s*description|s\.?\s*no|sr\.?\s*no|hsn\s*\/?\s*sac|gstin|uin\s*no|pan\s*no|fssai|cgst|sgst|igst|utgst|round\s*off|sub\s*total|subtotal|grand\s*total|net\s*amount|net\s*payable|total\s*amount|total\s*qty|bill\s*total|balance\s*due|amount\s*in\s*words|terms\s*&|e\.?\s*&\s*o\.?\s*e|authorised|authorized|signatory|for\s+.*traders|bank\s*name|ifsc|a\/c\s*no|account\s*no|upi\s*id|thank\s*you|visit\s*again|invoice\s*no|invoice\s*date|inv\.?\s*no|bill\s*no|bill\s*date|challan\s*no|order\s*no|ref\.?\s*no|po\s*no|lr\s*no|vehicle\s*no|dispatch\s*through|transport|transy|vehicle|station|haryana|kaithal|delhi|punjab|buyer|consignee|bill\s*to|ship\s*to|deliver\s*to|state\s*code|cash\s*cf|email|e-mail|jurisdiction|subject\s*to|received\s*in\s*good|duplicate\s*for|original\s*for|triplicate)\b/i.test(
      trimmed
    ) ||
    /\b(date|dated|mob|mobile|phone|ph|tel|email|gstin|pan|dl\s*no)\s*[:.-]/i.test(trimmed) ||
    /@|www\.|https?:\/\//i.test(trimmed)
  ) {
    return true;
  }

  // Reject lines dominated by stray non-text punctuation after stripping table borders
  const alphaCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
  const symbolCount = (trimmed.match(/[^a-zA-Z0-9\s.,/-]/g) || []).length;
  if (alphaCount < 3 || symbolCount > Math.max(3, alphaCount * 0.5)) {
    return true;
  }

  return false;
}

const METADATA_WORD_BLOCKLIST = new Set([
  'email',
  'transy',
  'transport',
  'vehicle',
  'station',
  'haryana',
  'kaithal',
  'cash',
  'gst',
  'cgst',
  'sgst',
  'igst',
  'total',
  'subtotal',
  'amount',
  'rate',
  'qty',
  'hsn',
  'sac',
  'invoice',
  'date',
  'dated',
  'phone',
  'mobile',
  'bank',
  'ifsc',
  'signatory',
  'traders',
  'enterprises',
  'agencies',
  'agency',
  'company',
  'pvt',
  'ltd',
  'llp',
  'india',
  'state',
  'code',
  'page',
]);

function isReadableProductName(name: string): boolean {
  const rawTokens = name
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (rawTokens.length === 0) return false;

  // Block Tesseract fragment soup like "Ww a", "BY Po", "r JA", "p VR", "ey re", "RALTS so swoops pt A"
  const tinyTokens = rawTokens.filter((w) => w.replace(/[^a-zA-Z]/g, '').length <= 2);
  if (rawTokens.length >= 2 && tinyTokens.length / rawTokens.length > 0.5) {
    return false;
  }

  const alphaWords = rawTokens
    .map((w) => w.replace(/[^a-zA-Z]/g, ''))
    .filter((w) => w.length >= 2 && !METADATA_WORD_BLOCKLIST.has(w.toLowerCase()));
  if (alphaWords.length === 0) return false;

  // Block stray 1-letter trailing noise words combined with mostly non-grocery words (e.g. "RALTS so swoops pt A")
  const singleCharWords = rawTokens.filter((w) => /^[a-zA-Z]$/.test(w)).length;
  if (singleCharWords >= 1 && tinyTokens.length >= 2) {
    return false;
  }

  // Require at least ONE real grocery-length word (>=4 letters with vowel) OR TWO >=3-letter vowel words
  const strongWords = alphaWords.filter((w) => w.length >= 4 && /[aeiouyAEIOUY]/.test(w));
  const mediumVowelWords = alphaWords.filter((w) => w.length >= 3 && /[aeiouyAEIOUY]/.test(w));
  if (strongWords.length === 0 && mediumVowelWords.length < 2) {
    return false;
  }

  // Reject ALL-CAPS gibberish tokens with <= 1 vowel for 5+ letters (e.g. RALTS, BXRTL)
  const badCapsRatio = alphaWords.some(
    (w) => w.length >= 5 && w === w.toUpperCase() && (w.match(/[AEIOUY]/g) || []).length <= 1
  );
  if (badCapsRatio && alphaWords.length <= 3) {
    return false;
  }

  // Reject random consonant-heavy gibberish tokens
  const totalLetters = alphaWords.join('').length;
  const totalVowels = (alphaWords.join('').match(/[aeiouyAEIOUY]/g) || []).length;
  if (totalLetters < 4 || totalVowels / totalLetters < 0.22) {
    return false;
  }

  return true;
}

function normalizeDateToIso(dateStr: string): string | null {
  const m = dateStr.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (!m) return null;
  const d = m[1].padStart(2, '0');
  const mo = m[2].padStart(2, '0');
  let y = m[3];
  if (y.length === 2) y = `20${y}`;
  const numY = Number(y);
  const numM = Number(mo);
  const numD = Number(d);
  if (numY < 2000 || numY > 2100 || numM < 1 || numM > 12 || numD < 1 || numD > 31) return null;
  return `${y}-${mo}-${d}`;
}

/**
 * Extract trailing numeric table columns from the RIGHT side of an invoice line
 * so numbers inside product names (e.g. "7 Up", "5 Star", "20-20 Biscuit") remain intact.
 */
function splitProductAndTrailingNumbers(line: string): {
  namePart: string;
  trailingNumbers: Array<{ raw: string; val: number; isInt: boolean; digitsOnly: string }>;
} {
  // Match a sequence of numeric/price/percent tokens at the end of the line (with optional spaces, commas, decimals, ₹, Rs)
  const clusterMatch = line.match(
    /(?:^|\s)((?:(?:₹|rs\.?|inr)?\s*\d+(?:,\d{3})*(?:\.\d{1,2})?\s*%?\s*)+)$/i
  );

  if (!clusterMatch) {
    return { namePart: line, trailingNumbers: [] };
  }

  const clusterStart = (clusterMatch.index ?? line.length) + (clusterMatch[0].startsWith(' ') ? 1 : 0);
  const namePart = line.slice(0, clusterStart).trim();
  const numRegion = clusterMatch[1];

  const matches = [...numRegion.matchAll(/\d+(?:,\d{3})*(?:\.\d{1,2})?/g)];
  const trailingNumbers = matches.map((m) => ({
    raw: m[0],
    val: Number(m[0].replace(/,/g, '')),
    isInt: !m[0].includes('.'),
    digitsOnly: m[0].replace(/,/g, ''),
  }));

  return { namePart, trailingNumbers };
}

export function parseIndianBillText(
  rawText: string,
  products: Product[] = [],
  categories: Category[] = []
): ScannedBillDraft {
  const normalizedLines = rawText
    .split(/\r?\n/)
    .map((l) => stripTableBorders(l))
    .filter((l) => l.length > 0);

  // Merge wrapped 2-line items where line[i] is a text-only product name and line[i+1] holds numbers/prices (and optional unit words like g/kg/pkts/pcs)
  const mergedLines: string[] = [];
  for (let i = 0; i < normalizedLines.length; i++) {
    const curr = normalizedLines[i];
    const next = normalizedLines[i + 1];
    const nextWithoutUnits = next
      ? next.replace(/\b(kg|gm|gms|ltr|litre|litres|ml|pcs|pc|pkt|pkts|pack|box|nos|no|rs|inr)\b/gi, ' ')
      : '';
    if (
      next &&
      !isGibberishOrMetadataLine(curr) &&
      /[a-zA-Z]{3,}/.test(curr) &&
      !/\d+(?:\.\d{1,2})?\s+\d+(?:\.\d{1,2})?/.test(curr) &&
      !/[a-zA-Z]{4,}/.test(nextWithoutUnits) &&
      /\d/.test(next)
    ) {
      mergedLines.push(`${curr} ${next}`);
      i++;
      continue;
    }
    mergedLines.push(curr);
  }

  // 1. Metadata extraction
  let supplierName = 'Wholesaler Supplier';
  for (const l of mergedLines.slice(0, 6)) {
    if (
      l.length >= 4 &&
      !/tax\s*invoice|cash\s*memo|bill|gstin|phone|mob|invoice\s*no|date/i.test(l) &&
      /[a-zA-Z]{3,}/.test(l)
    ) {
      supplierName = l.replace(/[^a-zA-Z0-9\s&.,'-]/g, '').trim().slice(0, 60) || supplierName;
      break;
    }
  }

  let invoiceNumber = `PUR-${Date.now().toString().slice(-6)}`;
  for (const l of mergedLines.slice(0, 15)) {
    const invM = l.match(/(?:invoice|inv|bill)\s*(?:no|num|number|#)?\s*[:.-]?\s*([A-Z0-9/-]{3,20})/i);
    if (invM && /\d/.test(invM[1])) {
      invoiceNumber = invM[1].toUpperCase();
      break;
    }
  }

  let invoiceDate = new Date().toISOString().slice(0, 10);
  for (const l of mergedLines.slice(0, 18)) {
    const iso = normalizeDateToIso(l);
    if (iso) {
      invoiceDate = iso;
      break;
    }
  }

  let detectedGrandTotal = 0;
  let detectedGstTotal = 0;
  for (const l of mergedLines) {
    if (/\b(grand\s*total|net\s*payable|net\s*amount|bill\s*total|total\s*amount)\b/i.test(l)) {
      const nums = l.match(/\d+(?:,\d{3})*(?:\.\d{1,2})?/g);
      if (nums && nums.length > 0) {
        const val = Number(nums[nums.length - 1].replace(/,/g, ''));
        if (val > 0) detectedGrandTotal = val;
      }
    } else if (/\b(cgst|sgst|igst|total\s*gst|tax\s*amount)\b/i.test(l)) {
      const nums = l.match(/\d+(?:,\d{3})*(?:\.\d{1,2})?/g);
      if (nums && nums.length > 0) {
        const val = Number(nums[nums.length - 1].replace(/,/g, ''));
        if (val > 0 && val < 50000) detectedGstTotal += val;
      }
    }
  }

  // 2. Line-by-line product extraction
  const parsedItems: ScannedItemDraft[] = [];

  for (const rawLine of mergedLines) {
    if (isGibberishOrMetadataLine(rawLine)) continue;
    if (!/\d/.test(rawLine)) continue;

    // Extract pack size / weight FIRST (handles "350g", "1kg", "500ml", "1L" — avoid consuming quantity units like "6 pcs" before extracting pack size!)
    const weightRegex = /\b(\d+(?:\.\d+)?)\s*(kg|gms|gm|g|ltr|litre|litres|l|ml)\b/i;
    const packUnitFallbackRegex = /\b(\d+(?:\.\d+)?)\s*(pcs|pc|pkt|pkts)\b/i;
    const weightMatch = rawLine.match(weightRegex);
    let weightLabel = '1pc';
    let working = rawLine;
    if (weightMatch) {
      let unit = weightMatch[2].toLowerCase();
      if (unit === 'gm' || unit === 'gms') unit = 'g';
      if (unit === 'ltr' || unit === 'litre' || unit === 'litres') unit = 'l';
      weightLabel = `${weightMatch[1]}${unit}`;
      working = working.replace(weightMatch[0], ' ');
      // Also strip quantity unit words (pcs, pc, pkt, box, nos) so "6 pcs 185.00 1110.00" yields clean trailing columns [6, 185, 1110]
      working = working.replace(/\b(pcs|pc|pkt|pkts|box|boxes|nos|no|units|unit|qty)\b/gi, ' ');
    } else {
      const packMatch = rawLine.match(packUnitFallbackRegex);
      if (packMatch) {
        // Treat standalone "N pcs" as quantity if there are 2+ numbers following it; only use as weightLabel if it's the pack size
        working = working.replace(/\b(pcs|pc|pkt|pkts|box|boxes|nos|no|units|unit|qty)\b/gi, ' ');
      }
    }

    // Extract GST% if explicitly written like "5%", "12%", "18%", "28%"
    let gstPercent = 0;
    const gstMatch = working.match(/\b(0|5|12|18|28)\s*%/);
    if (gstMatch) {
      gstPercent = Number(gstMatch[1]);
      working = working.replace(gstMatch[0], ' ');
    }

    // Strip leading serial number e.g. "1 ", "01.", "2)" ONLY when followed by item text
    working = working.replace(/^\s*\d{1,3}\s*[.):-]?\s+(?=[A-Za-z0-9])/, '');

    // Strip ₹ / Rs. currency markers and clean extra spaces
    working = working.replace(/(?:₹|rs\.?|inr)\s*/gi, ' ').replace(/\s+/g, ' ').trim();

    let { namePart, trailingNumbers } = splitProductAndTrailingNumbers(working);

    // Fallback: if trailing cluster missed numbers because text like "PCS" or "KG" appeared after qty
    if (trailingNumbers.length === 0) {
      const rawNumMatches = [...working.matchAll(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g)];
      if (rawNumMatches.length === 0) continue;
      const firstColIndex = rawNumMatches[0].index ?? working.length;
      namePart = working.slice(0, firstColIndex).trim();
      trailingNumbers = rawNumMatches.map((m) => ({
        raw: m[0],
        val: Number(m[0].replace(/,/g, '')),
        isInt: !m[0].includes('.'),
        digitsOnly: m[0].replace(/,/g, ''),
      }));
    }

    if (namePart.replace(/[^a-zA-Z]/g, '').length < 3) {
      namePart = working.replace(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g, ' ').trim();
    }

    const cleanedName = cleanGroceryOcrName(namePart);
    if (!isReadableProductName(cleanedName)) continue;

    // Filter out HSN/SAC/barcode/phone numbers (6+ digit integers, years, or 4-digit HSN before 2+ price cols)
    const priceCols: number[] = [];
    for (let i = 0; i < trailingNumbers.length; i++) {
      const tok = trailingNumbers[i];
      if (!Number.isFinite(tok.val)) continue;
      if (tok.isInt && tok.digitsOnly.length >= 6) continue;
      if (tok.isInt && tok.digitsOnly.length === 4 && trailingNumbers.length - i >= 3 && tok.val >= 1000) continue;
      priceCols.push(tok.val);
    }

    if (priceCols.length === 0) continue;
    // Skip single bare 4-digit year integer (e.g. "2026")
    if (priceCols.length === 1 && priceCols[0] >= 2020 && priceCols[0] <= 2099 && Number.isInteger(priceCols[0])) {
      continue;
    }

    let qty = 1;
    let purchaseRate = 0;
    let lineTotal = 0;

    if (priceCols.length >= 3) {
      const candidateTotal = priceCols[priceCols.length - 1];
      let foundTriplet = false;

      for (let qIdx = 0; qIdx < priceCols.length - 2; qIdx++) {
        const q = priceCols[qIdx];
        if (q <= 0 || q > 500 || Math.abs(q - Math.round(q)) > 0.01) continue;
        for (let rIdx = priceCols.length - 2; rIdx > qIdx; rIdx--) {
          const r = priceCols[rIdx];
          if (r <= 0 || r > 25000) continue;
          const expected = q * r;
          const diffRatio = Math.abs(expected - candidateTotal) / Math.max(1, candidateTotal);
          if (diffRatio <= 0.25) {
            qty = Math.round(q);
            purchaseRate = r;
            lineTotal = candidateTotal;
            foundTriplet = true;
            break;
          }
        }
        if (foundTriplet) break;
      }

      if (!foundTriplet) {
        const q = priceCols[0] > 0 && priceCols[0] <= 200 ? Math.round(priceCols[0]) : 1;
        qty = q;
        lineTotal = candidateTotal;
        const rateCandidate = priceCols[priceCols.length - 2];
        purchaseRate =
          rateCandidate > 0 && rateCandidate <= 25000 && Math.abs(qty * rateCandidate - lineTotal) <= lineTotal * 0.35
            ? rateCandidate
            : Number((lineTotal / qty).toFixed(2));
      }
    } else if (priceCols.length === 2) {
      const [first, second] = priceCols;
      if (first >= 1 && first <= 200 && Math.abs(first - Math.round(first)) < 0.01 && second > 0 && second <= 25000) {
        qty = Math.round(first);
        purchaseRate = second;
        lineTotal = Number((qty * purchaseRate).toFixed(2));
      } else {
        qty = 1;
        purchaseRate = second > 0 ? second : first > 0 && second !== 0 ? first : 0;
        lineTotal = purchaseRate;
      }
    } else {
      qty = 1;
      purchaseRate = priceCols[0];
      lineTotal = priceCols[0];
    }

    if (purchaseRate <= 0 && lineTotal > 0) {
      purchaseRate = Number((lineTotal / qty).toFixed(2));
    }
    if (qty < 1 || qty > 500 || purchaseRate <= 0 || purchaseRate > 25000) continue;

    const matched = matchLocalCatalogVariant(cleanedName, weightLabel, products);
    const inferredCat = inferGroceryCategory(cleanedName, categories);

    parsedItems.push({
      extractedName: cleanedName.slice(0, 75),
      brand: matched?.product.brand || '',
      categoryId: matched?.product.category_id ?? inferredCat.categoryId,
      categorySuggestion: matched?.product.category_name || inferredCat.categoryName,
      weightLabel: matched?.variant.weight_label || weightLabel,
      quantity: qty,
      purchaseRate: Number(purchaseRate.toFixed(2)),
      gstPercent: matched?.product.gst_percent ?? gstPercent,
      discountAmount: 0,
      lineTotal: Number((lineTotal || qty * purchaseRate).toFixed(2)),
      matchedProductId: matched?.product.id ?? null,
      matchedVariantId: matched?.variant.id ?? null,
      matchedProductName: matched?.product.name ?? null,
      matchedWeightLabel: matched?.variant.weight_label ?? null,
      currentStock: matched?.variant.stock_qty ?? null,
      actionType: matched ? 'update_existing' : 'create_new',
      suggestedSellingPrice: matched ? matched.variant.selling_price : Math.ceil(purchaseRate * 1.18),
      included: true,
    });
  }

  const itemsSum = Number(parsedItems.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const totalAmount = detectedGrandTotal > 0 ? detectedGrandTotal : itemsSum;

  return {
    supplierName,
    invoiceNumber,
    invoiceDate,
    subtotal: itemsSum,
    gstTotal: Number(detectedGstTotal.toFixed(2)),
    discountTotal: 0,
    totalAmount,
    items: parsedItems,
  };
}

export async function runOfflineBillScan(
  filePreview: string,
  products: Product[],
  categories: Category[] = []
): Promise<OfflineBillScanResult> {
  const processedImage = await preprocessBillImageForOcr(filePreview);
  const worker = await Tesseract.createWorker('eng');
  try {
    // Pass 1: AUTO page segmentation preserves full multi-row tables without skipping lines
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.AUTO,
      preserve_interword_spaces: '1',
    });
    const res1 = await worker.recognize(processedImage);
    const raw1 = res1.data.text || '';
    const conf1 = Math.round(Number(res1.data.confidence || 0));
    const draft1 = parseIndianBillText(raw1, products, categories);

    // Pass 2 fallback if Pass 1 extracted fewer than 3 items (e.g. dense single-column bill)
    if (draft1.items.length < 3) {
      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
        preserve_interword_spaces: '1',
      });
      const res2 = await worker.recognize(filePreview);
      const raw2 = res2.data.text || '';
      const conf2 = Math.round(Number(res2.data.confidence || 0));
      const draft2 = parseIndianBillText(raw2, products, categories);
      if (draft2.items.length > draft1.items.length) {
        return { ...draft2, rawText: raw2, confidence: conf2 };
      }
    }

    return {
      ...draft1,
      rawText: raw1,
      confidence: conf1,
    };
  } finally {
    await worker.terminate();
  }
}
