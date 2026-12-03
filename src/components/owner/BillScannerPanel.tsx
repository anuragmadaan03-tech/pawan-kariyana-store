import { Camera, CheckCircle2, FileText, Plus, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import { apiRequest } from '../../lib/api.ts';
import type { Product } from '../../types.ts';

interface ScannedItemDraft {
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
  included: boolean;
}

interface ScannedBillDraft {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  gstTotal: number;
  discountTotal: number;
  totalAmount: number;
  items: ScannedItemDraft[];
}

export function BillScannerPanel({
  token,
  products,
  onInventoryUpdated,
}: {
  token: string;
  products: Product[];
  onInventoryUpdated: () => Promise<void>;
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [filePreview, setFilePreview] = useState<string>('');
  const [fileMime, setFileMime] = useState<string>('image/jpeg');
  const [fileName, setFileName] = useState<string>('');
  const [analyzing, setAnalyzing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [draft, setDraft] = useState<ScannedBillDraft | null>(null);
  const [pastInvoices, setPastInvoices] = useState<
    Array<{
      id: number;
      supplier_name: string;
      invoice_number: string;
      invoice_date: string;
      total_amount: number;
      status: string;
      created_at: string;
      items: Array<{
        id: number;
        extracted_name: string;
        weight_label: string;
        quantity: number;
        purchase_rate: number;
        action_taken: string;
      }>;
    }>
  >([]);

  async function loadInvoices() {
    try {
      const data = await apiRequest<{ invoices: typeof pastInvoices }>('/api/owner/bill-scanner/invoices', { token });
      setPastInvoices(data.invoices || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadInvoices();
    return () => {
      stopCamera();
    };
  }, []);

  async function startCamera() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setError('Camera access denied or unavailable. Use "Upload / Phone Camera" button to pick or take a photo.');
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function capturePhoto() {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setFilePreview(dataUrl);
    setFileMime('image/jpeg');
    setFileName(`camera-bill-${Date.now()}.jpg`);
    stopCamera();
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccessMsg('');
    setFileName(file.name);
    setFileMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFilePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyzeBill() {
    if (!filePreview) {
      setError('Please capture or upload a purchase invoice first.');
      return;
    }
    setAnalyzing(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ scanResult: Omit<ScannedBillDraft, 'items'> & { items: Array<Omit<ScannedItemDraft, 'included'>> } }>(
        '/api/owner/bill-scanner/analyze',
        {
          method: 'POST',
          token,
          body: { fileBase64: filePreview, mimeType: fileMime },
        }
      );
      setDraft({
        ...res.scanResult,
        items: res.scanResult.items.map((it) => ({ ...it, included: true })),
      });
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : 'AI scan failed.') +
          ' You can use "Free Offline OCR (No Key)" or "Enter Bill Manually" below.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function matchLocalProduct(nameText: string) {
    const tokens = nameText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    for (const p of products) {
      const target = `${p.brand} ${p.name}`.toLowerCase();
      if (tokens.some((t) => target.includes(t)) && p.variants[0]) {
        return { product: p, variant: p.variants[0] };
      }
    }
    return null;
  }

  async function handleOfflineOcr() {
    if (!filePreview) {
      setError('Please capture or upload a bill photo first.');
      return;
    }
    if (fileMime === 'application/pdf') {
      setError('Offline OCR works on bill photos (JPG/PNG). For PDFs, use Gemini AI Scan or Enter Bill Manually.');
      return;
    }
    setAnalyzing(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await Tesseract.recognize(filePreview, 'eng');
      const lines = (res.data.text || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 3);

      const parsedItems: ScannedItemDraft[] = [];
      for (const line of lines) {
        const nums = line.match(/\d+(?:\.\d+)?/g);
        if (!nums || nums.length === 0) continue;
        if (/^(total|subtotal|gst|tax|date|invoice|bill|cash|upi|phone)/i.test(line)) continue;

        const namePart = line.replace(/\d+(?:\.\d+)?/g, '').replace(/[^\w\s]/g, ' ').trim();
        if (namePart.length < 3) continue;

        const weightMatch = line.match(/(\d+\s*(?:kg|g|gm|ml|l|ltr|pc|pcs))/i);
        const weightLabel = weightMatch ? weightMatch[1].replace(/\s+/g, '').toLowerCase() : '1kg';
        const qty = nums.length >= 2 ? Math.max(1, Math.round(Number(nums[0]))) : 1;
        const rate = nums.length >= 2 ? Number(nums[nums.length - 1]) : Number(nums[0]);
        const matched = matchLocalProduct(namePart);

        parsedItems.push({
          extractedName: namePart.slice(0, 60),
          brand: matched?.product.brand || '',
          categorySuggestion: matched?.product.category_name || 'Rice & Grains',
          weightLabel: matched?.variant.weight_label || weightLabel,
          quantity: qty,
          purchaseRate: rate,
          gstPercent: matched?.product.gst_percent || 0,
          discountAmount: 0,
          lineTotal: Number((qty * rate).toFixed(2)),
          matchedProductId: matched?.product.id || null,
          matchedVariantId: matched?.variant.id || null,
          matchedProductName: matched?.product.name || null,
          matchedWeightLabel: matched?.variant.weight_label || null,
          currentStock: matched?.variant.stock_qty ?? null,
          actionType: matched ? 'update_existing' : 'create_new',
          suggestedSellingPrice: matched ? matched.variant.selling_price : Math.ceil(rate * 1.18),
          included: true,
        });
      }

      if (parsedItems.length === 0) {
        parsedItems.push({
          extractedName: 'Scanned Item (Edit Name)',
          brand: '',
          categorySuggestion: 'Rice & Grains',
          weightLabel: '1kg',
          quantity: 1,
          purchaseRate: 100,
          gstPercent: 0,
          discountAmount: 0,
          lineTotal: 100,
          matchedProductId: null,
          matchedVariantId: null,
          matchedProductName: null,
          matchedWeightLabel: null,
          currentStock: null,
          actionType: 'create_new',
          suggestedSellingPrice: 118,
          included: true,
        });
      }

      const total = parsedItems.reduce((s, i) => s + i.lineTotal, 0);
      setDraft({
        supplierName: 'Wholesaler Supplier',
        invoiceNumber: `PUR-${Date.now().toString().slice(-6)}`,
        invoiceDate: new Date().toISOString().slice(0, 10),
        subtotal: total,
        gstTotal: 0,
        discountTotal: 0,
        totalAmount: total,
        items: parsedItems,
      });
    } catch {
      setError('Could not read text from image. Try clearer lighting or Enter Bill Manually.');
    } finally {
      setAnalyzing(false);
    }
  }

  function handleOpenManualBill() {
    setError('');
    setSuccessMsg('');
    const firstProd = products[0];
    const firstVar = firstProd?.variants[0];
    setDraft({
      supplierName: 'Wholesaler Supplier',
      invoiceNumber: `PUR-${Date.now().toString().slice(-6)}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      subtotal: 0,
      gstTotal: 0,
      discountTotal: 0,
      totalAmount: 0,
      items: [
        {
          extractedName: firstProd?.name || 'New Grocery Item',
          brand: firstProd?.brand || '',
          categorySuggestion: firstProd?.category_name || 'Rice & Grains',
          weightLabel: firstVar?.weight_label || '1kg',
          quantity: 10,
          purchaseRate: Number(firstVar?.purchase_price || 100),
          gstPercent: firstProd?.gst_percent || 0,
          discountAmount: 0,
          lineTotal: 10 * Number(firstVar?.purchase_price || 100),
          matchedProductId: firstProd?.id || null,
          matchedVariantId: firstVar?.id || null,
          matchedProductName: firstProd?.name || null,
          matchedWeightLabel: firstVar?.weight_label || null,
          currentStock: firstVar?.stock_qty ?? null,
          actionType: firstVar ? 'update_existing' : 'create_new',
          suggestedSellingPrice: firstVar?.selling_price || 120,
          included: true,
        },
      ],
    });
  }

  async function handleApproveBill() {
    if (!draft) return;
    setApproving(true);
    setError('');
    try {
      const res = await apiRequest<{ updatedCount: number; createdCount: number }>(
        '/api/owner/bill-scanner/approve',
        {
          method: 'POST',
          token,
          body: draft,
        }
      );
      setSuccessMsg(
        `Invoice saved! Updated stock for ${res.updatedCount} existing product(s) and added ${res.createdCount} new product(s).`
      );
      setDraft(null);
      setFilePreview('');
      setFileName('');
      await Promise.all([loadInvoices(), onInventoryUpdated()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save invoice.');
    } finally {
      setApproving(false);
    }
  }

  const allVariantOptions = products.flatMap((p) =>
    p.variants.map((v) => ({
      variantId: v.id,
      productId: p.id,
      label: `${p.name} (${v.weight_label}) — Stock: ${v.stock_qty}`,
      stock: v.stock_qty,
      sellingPrice: v.selling_price,
    }))
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Smart AI Purchase Bill Scanner
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Scan wholesaler invoices with your phone camera or upload a photo/PDF. Review every extracted item before approving stock updates.
            </p>
          </div>
        </div>

        {/* Capture / Upload Controls */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Camera className="h-4 w-4" />
            <span>{cameraActive ? 'Close Camera' : 'Open Phone Camera'}</span>
          </button>

          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            <span>Upload Bill Photo / PDF</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              onChange={handleFileSelected}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleOpenManualBill}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            <span>Enter Bill Manually</span>
          </button>

          {filePreview && (
            <>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleOfflineOcr}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
              >
                {analyzing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                <span>{analyzing ? 'Scanning...' : 'Free Offline OCR (No Key)'}</span>
              </button>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleAnalyzeBill}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {analyzing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{analyzing ? 'Reading Invoice with AI...' : 'Scan with Gemini AI'}</span>
              </button>
            </>
          )}
        </div>

        {/* Live Camera Viewfinder */}
        {cameraActive && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-300 bg-slate-900 p-3">
            <video ref={videoRef} autoPlay playsInline className="mx-auto max-h-80 w-full rounded-lg object-contain" />
            <div className="mt-3 flex justify-center gap-3">
              <button
                type="button"
                onClick={capturePhoto}
                className="h-11 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Capture Invoice Photo
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="h-11 rounded-lg bg-slate-700 px-4 text-sm font-semibold text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Uploaded File Preview */}
        {filePreview && !cameraActive && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-3">
              {fileMime === 'application/pdf' ? (
                <FileText className="h-10 w-10 text-blue-700" />
              ) : (
                <img src={filePreview} alt="Bill preview" className="h-16 w-16 rounded-lg object-cover border border-slate-200" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900">{fileName || 'Captured Bill'}</p>
                <p className="text-xs text-slate-500">Ready for Gemini OCR extraction</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFilePreview('');
                setDraft(null);
              }}
              className="text-slate-400 hover:text-red-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">{error}</p>}
        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Editable Extraction Confirmation Table */}
        {draft && (
          <div className="mt-6 border-t border-slate-200 pt-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Wholesaler / Supplier</label>
                <input
                  type="text"
                  value={draft.supplierName}
                  onChange={(e) => setDraft({ ...draft, supplierName: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Invoice Number</label>
                <input
                  type="text"
                  value={draft.invoiceNumber}
                  onChange={(e) => setDraft({ ...draft, invoiceNumber: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Invoice Date</label>
                <input
                  type="date"
                  value={draft.invoiceDate}
                  onChange={(e) => setDraft({ ...draft, invoiceDate: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Total Bill (₹)</label>
                <input
                  type="number"
                  value={draft.totalAmount}
                  onChange={(e) => setDraft({ ...draft, totalAmount: Number(e.target.value) })}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm font-bold"
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Use</th>
                    <th className="px-3 py-2.5">Product Name</th>
                    <th className="px-3 py-2.5">Weight</th>
                    <th className="px-3 py-2.5">Qty</th>
                    <th className="px-3 py-2.5">Rate (₹)</th>
                    <th className="px-3 py-2.5">GST%</th>
                    <th className="px-3 py-2.5">Action / Match</th>
                    <th className="px-3 py-2.5">Sell Price (New)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draft.items.map((item, idx) => (
                    <tr key={idx} className={!item.included ? 'opacity-45' : ''}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={(e) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, included: e.target.checked };
                            setDraft({ ...draft, items: next });
                          }}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={item.extractedName}
                          onChange={(e) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, extractedName: e.target.value };
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-44 rounded border border-slate-300 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={item.weightLabel}
                          onChange={(e) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, weightLabel: e.target.value };
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-16 rounded border border-slate-300 px-2 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Number(e.target.value));
                            const next = [...draft.items];
                            next[idx] = { ...item, quantity: qty, lineTotal: qty * item.purchaseRate };
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-16 rounded border border-slate-300 px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={item.purchaseRate}
                          onChange={(e) => {
                            const rate = Number(e.target.value);
                            const next = [...draft.items];
                            next[idx] = { ...item, purchaseRate: rate, lineTotal: item.quantity * rate };
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-20 rounded border border-slate-300 px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={item.gstPercent}
                          onChange={(e) => {
                            const next = [...draft.items];
                            next[idx] = { ...item, gstPercent: Number(e.target.value) };
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-14 rounded border border-slate-300 px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={item.actionType === 'create_new' ? 'NEW' : String(item.matchedVariantId || 'NEW')}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = [...draft.items];
                            if (val === 'NEW') {
                              next[idx] = { ...item, actionType: 'create_new', matchedVariantId: null };
                            } else {
                              const opt = allVariantOptions.find((o) => String(o.variantId) === val);
                              next[idx] = {
                                ...item,
                                actionType: 'update_existing',
                                matchedVariantId: opt?.variantId || null,
                                matchedProductId: opt?.productId || null,
                              };
                            }
                            setDraft({ ...draft, items: next });
                          }}
                          className="h-8 w-52 rounded border border-slate-300 bg-white px-2 text-xs"
                        >
                          <option value="NEW">+ Add as New Product</option>
                          {allVariantOptions.map((o) => (
                            <option key={o.variantId} value={o.variantId}>
                              Update: {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {item.actionType === 'create_new' ? (
                          <input
                            type="number"
                            value={item.suggestedSellingPrice}
                            onChange={(e) => {
                              const next = [...draft.items];
                              next[idx] = { ...item, suggestedSellingPrice: Number(e.target.value) };
                              setDraft({ ...draft, items: next });
                            }}
                            className="h-8 w-20 rounded border border-blue-300 px-2 font-mono text-xs"
                          />
                        ) : (
                          <span className="text-slate-500">Unchanged</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      items: [
                        ...draft.items,
                        {
                          extractedName: 'New Grocery Item',
                          brand: '',
                          categorySuggestion: 'Rice & Grains',
                          weightLabel: '1kg',
                          quantity: 1,
                          purchaseRate: 100,
                          gstPercent: 0,
                          discountAmount: 0,
                          lineTotal: 100,
                          matchedProductId: null,
                          matchedVariantId: null,
                          matchedProductName: null,
                          matchedWeightLabel: null,
                          currentStock: null,
                          actionType: 'create_new',
                          suggestedSellingPrice: 120,
                          included: true,
                        },
                      ],
                    })
                  }
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Item Row</span>
                </button>
                <p className="text-xs text-slate-600">
                  Inventory updates only after approval.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={approving}
                  onClick={handleApproveBill}
                  className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {approving ? 'Updating Inventory...' : 'Approve & Update Inventory'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Saved Purchase Invoices Archive */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-lg font-bold text-slate-900">
          Saved Purchase Invoices ({pastInvoices.length})
        </h3>
        {pastInvoices.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No scanned wholesaler invoices saved yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {pastInvoices.map((inv) => (
              <div key={inv.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      {inv.supplier_name} · <span className="font-mono text-xs">{inv.invoice_number}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Date: {inv.invoice_date} · {inv.status}
                    </p>
                  </div>
                  <span className="font-mono text-base font-extrabold text-blue-700 tabular-nums">
                    ₹{inv.total_amount.toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                  {inv.items.map((it) => (
                    <span key={it.id} className="rounded bg-white px-2 py-1 border border-slate-200">
                      {it.extracted_name} ({it.weight_label}) × {it.quantity} @ ₹{it.purchase_rate}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
