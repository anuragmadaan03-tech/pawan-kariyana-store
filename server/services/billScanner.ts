import { GoogleGenAI, Type } from '@google/genai';
import { db } from '../db.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ScannedBillItem {
  extractedName: string;
  brand: string;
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
}

export interface ScannedBillResult {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  gstTotal: number;
  discountTotal: number;
  totalAmount: number;
  items: ScannedBillItem[];
}

const STOP_WORDS = new Set([
  'pack',
  'pouch',
  'bottle',
  'jar',
  'box',
  'tin',
  'carton',
  'pcs',
  'pc',
  'pkt',
  'fresh',
  'pure',
  'premium',
  'classic',
  'natural',
  'organic',
  'special',
  'new',
  'india',
  'indian',
]);

function normalizeToken(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeaningfulTokens(str: string): string[] {
  return normalizeToken(str)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+(?:kg|g|gm|ml|l|ltr|pc|pcs)?$/.test(t));
}

function findBestCatalogMatch(extractedName: string, weightLabel: string) {
  const catalogRows = db
    .prepare(
      `
    SELECT pv.id as variant_id, pv.product_id, pv.weight_label, pv.selling_price, pv.purchase_price, pv.stock_qty,
           p.name as product_name, p.brand, c.name as category_name
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
  `
    )
    .all() as Array<{
    variant_id: number;
    product_id: number;
    weight_label: string;
    selling_price: number;
    purchase_price: number;
    stock_qty: number;
    product_name: string;
    brand: string;
    category_name: string;
  }>;

  const normExtracted = normalizeToken(extractedName);
  const targetTokens = extractMeaningfulTokens(extractedName);
  const normWeight = normalizeToken(weightLabel).replace(/\s+/g, '');

  if (targetTokens.length === 0) return null;

  let bestScore = 0;
  let bestRow: (typeof catalogRows)[number] | null = null;

  for (const row of catalogRows) {
    const candidateFull = normalizeToken(`${row.brand} ${row.product_name}`);
    const candidateNameOnly = normalizeToken(row.product_name);
    const candidateTokens = new Set(extractMeaningfulTokens(`${row.brand} ${row.product_name}`));

    // Exact or strong full-name containment
    const exactMatch =
      candidateNameOnly === normExtracted ||
      (normExtracted.length >= 6 &&
        (candidateNameOnly.includes(normExtracted) || normExtracted.includes(candidateNameOnly)));

    let matches = 0;
    for (const token of targetTokens) {
      if (candidateTokens.has(token)) matches++;
    }

    const recall = matches / targetTokens.length;
    const candidateNameTokens = extractMeaningfulTokens(row.product_name);
    const precision = candidateNameTokens.length > 0 ? matches / candidateNameTokens.length : 0;
    const harmonic = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

    // Require high bidirectional match when multi-word (prevents "Peanut Butter" matching "Amul Butter" or "Dal")
    const passesThreshold =
      exactMatch ||
      (targetTokens.length >= 2 ? matches >= 2 && recall >= 0.65 && harmonic >= 0.6 : recall === 1 && precision >= 0.5);

    if (!passesThreshold) continue;

    const rowWeight = normalizeToken(row.weight_label).replace(/\s+/g, '');
    const weightCompatible = !normWeight || !rowWeight || normWeight === rowWeight;
    if (!weightCompatible && !exactMatch) continue;

    const weightBonus = normWeight && rowWeight === normWeight ? 0.35 : 0;
    const brandBonus = candidateFull === normExtracted ? 0.2 : 0;
    const score = harmonic + weightBonus + brandBonus + (exactMatch ? 0.5 : 0);

    if (score > bestScore) {
      bestScore = score;
      bestRow = row;
    }
  }

  return bestRow;
}

export async function analyzePurchaseInvoice(base64Data: string, mimeType: string): Promise<ScannedBillResult> {
  const ai = getGeminiClient();

  const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mimeType)
    ? mimeType
    : 'image/jpeg';

  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;

  const activeCategories = db
    .prepare('SELECT name FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all() as Array<{ name: string }>;
  const categoryListText =
    activeCategories.map((c) => c.name).join(', ') ||
    'Atta & Flours, Rice & Grains, Cooking Oils & Ghee, Dals & Pulses, Spices & Masala, Dairy, Tea & Sugar, Snacks & Biscuits, Home & Personal Care';

  const promptText = `You are an expert Indian Kirana & Wholesale Grocery Invoice OCR and Accounting Extractor.
Carefully read EVERY SINGLE visible line item row on this wholesale purchase bill / invoice (printed, thermal POS slip, GST invoice, multi-column table, or handwritten parchment) from the very first item row down to the very last item row.

Strict completeness & accuracy rules:
1. EXTRACT EVERY SINGLE ITEM ROW ON THE BILL — do NOT stop early, do NOT skip rows, and do NOT summarize even if there are 20, 40, or 60+ items on the page. Every purchased product row must appear in "items".
2. Read product names VERBATIM and clearly (for example: "Pintola Peanut Butter", "Sundrop Peanut Butter", "Fortune Mustard Oil", "Toor Dal", etc.). Never guess, hallucinate, or merge unrelated product words like turning "Peanut Butter" into "Dal". If an item name wraps onto two lines, combine it into one clean item.
3. Do NOT include invoice header labels, GSTIN, FSSAI, HSN/SAC columns, address lines, Subtotal, CGST/SGST/IGST tax summary rows, Round Off, or Grand Total as line items.
4. Keep pack size/weight separate in weightLabel (e.g., 250g, 340g, 500g, 1kg, 5kg, 10kg, 500ml, 1L, 1pc).
5. Ensure quantity * purchaseRate - discountAmount aligns cleanly with lineTotal. If only lineTotal and quantity are printed (or unit rate is faint), calculate purchaseRate = lineTotal / quantity. Never drop a row just because one column is faint.

Extract:
- supplierName (wholesaler/distributor shop name at top of bill)
- invoiceNumber
- invoiceDate (YYYY-MM-DD if visible, else today's date)
- subtotal, gstTotal, discountTotal, totalAmount (numeric INR values)
- items: array of ALL genuine purchased product rows from top to bottom:
  - extractedName (clean product name without HSN codes or prices)
  - brand (brand name if visible on the line, else empty string)
  - categorySuggestion (pick the closest matching category from: ${categoryListText})
  - weightLabel (e.g. 340g, 500g, 1kg, 1L, 1pc)
  - quantity (integer number of packs/units purchased, default 1 if unclear)
  - purchaseRate (per-pack purchase rate in INR)
  - gstPercent (0, 5, 12, 18, or 28)
  - discountAmount (line discount in INR, 0 if none)
  - lineTotal (final amount for this line in INR)

Return strictly accurate numbers and valid JSON matching the schema.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: allowedMime,
            data: cleanBase64,
          },
        },
        { text: promptText },
      ],
    },
    config: {
      temperature: 0.1,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          supplierName: { type: Type.STRING },
          invoiceNumber: { type: Type.STRING },
          invoiceDate: { type: Type.STRING },
          subtotal: { type: Type.NUMBER },
          gstTotal: { type: Type.NUMBER },
          discountTotal: { type: Type.NUMBER },
          totalAmount: { type: Type.NUMBER },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                extractedName: { type: Type.STRING },
                brand: { type: Type.STRING },
                categorySuggestion: { type: Type.STRING },
                weightLabel: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                purchaseRate: { type: Type.NUMBER },
                gstPercent: { type: Type.NUMBER },
                discountAmount: { type: Type.NUMBER },
                lineTotal: { type: Type.NUMBER },
              },
              required: ['extractedName', 'weightLabel', 'quantity', 'purchaseRate', 'lineTotal'],
            },
          },
        },
        required: ['supplierName', 'totalAmount', 'items'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    supplierName?: string;
    invoiceNumber?: string;
    invoiceDate?: string;
    subtotal?: number;
    gstTotal?: number;
    discountTotal?: number;
    totalAmount?: number;
    items?: Array<{
      extractedName?: string;
      brand?: string;
      categorySuggestion?: string;
      weightLabel?: string;
      quantity?: number;
      purchaseRate?: number;
      gstPercent?: number;
      discountAmount?: number;
      lineTotal?: number;
    }>;
  };

  const items: ScannedBillItem[] = (parsed.items || [])
    .filter((it) => String(it.extractedName || '').trim().length >= 2)
    .map((item) => {
      const extractedName = String(item.extractedName || 'Grocery Item').trim();
      const weightLabel = String(item.weightLabel || '1pc').trim();
      const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
      const rawRate = Number(item.purchaseRate) || 0;
      const discountAmount = Math.max(0, Number(item.discountAmount) || 0);
      const lineTotal =
        Number(item.lineTotal) > 0
          ? Number(item.lineTotal)
          : Number(Math.max(0, quantity * rawRate - discountAmount).toFixed(2));
      const purchaseRate =
        rawRate > 0 ? rawRate : quantity > 0 ? Number((lineTotal / quantity).toFixed(2)) : 0;
      const gstPercent = Number(item.gstPercent) || 0;

      const matched = findBestCatalogMatch(extractedName, weightLabel);

      return {
        extractedName,
        brand: String(item.brand || matched?.brand || '').trim(),
        categorySuggestion: String(
          matched?.category_name || item.categorySuggestion || activeCategories[0]?.name || 'Snacks & Biscuits'
        ).trim(),
        weightLabel,
        quantity,
        purchaseRate,
        gstPercent,
        discountAmount,
        lineTotal,
        matchedProductId: matched ? matched.product_id : null,
        matchedVariantId: matched ? matched.variant_id : null,
        matchedProductName: matched ? matched.product_name : null,
        matchedWeightLabel: matched ? matched.weight_label : null,
        currentStock: matched ? matched.stock_qty : null,
        actionType: matched ? 'update_existing' : 'create_new',
        suggestedSellingPrice: matched ? matched.selling_price : Math.ceil(purchaseRate * 1.18),
      };
    });

  const computedSubtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);

  return {
    supplierName: String(parsed.supplierName || 'Wholesaler Supplier').trim(),
    invoiceNumber: String(parsed.invoiceNumber || `PUR-${Date.now().toString().slice(-6)}`).trim(),
    invoiceDate: String(parsed.invoiceDate || new Date().toISOString().slice(0, 10)).trim(),
    subtotal: Number(parsed.subtotal) || Number(computedSubtotal.toFixed(2)),
    gstTotal: Number(parsed.gstTotal) || 0,
    discountTotal: Number(parsed.discountTotal) || 0,
    totalAmount: Number(parsed.totalAmount) || Number(computedSubtotal.toFixed(2)),
    items,
  };
}
