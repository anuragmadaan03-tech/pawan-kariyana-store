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

function normalizeToken(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBestCatalogMatch(extractedName: string, weightLabel: string) {
  const catalogRows = db
    .prepare(
      `
    SELECT pv.id as variant_id, pv.product_id, pv.weight_label, pv.selling_price, pv.purchase_price, pv.stock_qty,
           p.name as product_name, p.brand
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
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
  }>;

  const targetTokens = normalizeToken(extractedName).split(' ').filter((t) => t.length >= 2);
  const normWeight = normalizeToken(weightLabel).replace(/\s+/g, '');

  let bestScore = 0;
  let bestRow: (typeof catalogRows)[number] | null = null;

  for (const row of catalogRows) {
    const candidateName = normalizeToken(`${row.brand} ${row.product_name}`);
    let matches = 0;
    for (const token of targetTokens) {
      if (candidateName.includes(token)) matches++;
    }
    const nameScore = targetTokens.length > 0 ? matches / targetTokens.length : 0;
    const rowWeight = normalizeToken(row.weight_label).replace(/\s+/g, '');
    const weightBonus = normWeight && rowWeight === normWeight ? 0.35 : 0;
    const score = nameScore + weightBonus;

    if (score > bestScore && nameScore >= 0.4) {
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

  const promptText = `You are an expert Indian Kirana & Wholesale Grocery Invoice OCR and Accounting Extractor.
Analyze this wholesale purchase bill / invoice carefully (printed, thermal, or handwritten).
Extract:
- supplierName (wholesaler/distributor business name)
- invoiceNumber
- invoiceDate (YYYY-MM-DD if visible, else today's date)
- subtotal, gstTotal, discountTotal, totalAmount (in INR numbers)
- items: every grocery line item with:
  - extractedName (clear product name)
  - brand (brand if mentioned, else empty string)
  - categorySuggestion (one of: Atta & Flours, Rice & Grains, Cooking Oils & Ghee, Dals & Pulses, Spices & Masala, Dairy, Tea & Sugar, Snacks & Biscuits, Home & Personal Care)
  - weightLabel (pack size such as 250g, 500g, 1kg, 5kg, 10kg, 500ml, 1L, 1pc)
  - quantity (number of packs/units purchased)
  - purchaseRate (per-unit purchase rate in INR before or net of discount)
  - gstPercent (0, 5, 12, or 18)
  - discountAmount (line discount in INR, 0 if none)
  - lineTotal (total amount for this line in INR)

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

  const items: ScannedBillItem[] = (parsed.items || []).map((item) => {
    const extractedName = String(item.extractedName || 'Grocery Item').trim();
    const weightLabel = String(item.weightLabel || '1kg').trim();
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    const purchaseRate = Number(item.purchaseRate) || 0;
    const gstPercent = Number(item.gstPercent) || 0;
    const discountAmount = Number(item.discountAmount) || 0;
    const lineTotal = Number(item.lineTotal) || Number((quantity * purchaseRate - discountAmount).toFixed(2));

    const matched = findBestCatalogMatch(extractedName, weightLabel);

    return {
      extractedName,
      brand: String(item.brand || matched?.brand || '').trim(),
      categorySuggestion: String(item.categorySuggestion || 'Rice & Grains').trim(),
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
      suggestedSellingPrice: matched
        ? matched.selling_price
        : Math.ceil(purchaseRate * 1.18),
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
