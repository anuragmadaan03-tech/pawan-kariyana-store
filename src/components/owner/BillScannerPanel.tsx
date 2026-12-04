import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import {
  inferGroceryCategory,
  runOfflineBillScan,
  type ScannedBillDraft,
  type ScannedItemDraft,
} from '../../lib/offlineBillOcr.ts';
import type { Category, Product } from '../../types.ts';

export function BillScannerPanel({
  token,
  products,
  categories = [],
  onInventoryUpdated,
  onOpenFastAdd,
}: {
  token: string;
  products: Product[];
  categories?: Category[];
  onInventoryUpdated: () => Promise<void>;
  onOpenFastAdd?: () => void;
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [filePreview, setFilePreview] = useState<string>('');
  const [fileMime, setFileMime] = useState<string>('image/jpeg');
  const [fileName, setFileName] = useState<string>('');
  const [scanMode, setScanMode] = useState<'ai' | 'offline' | 'manual' | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [draft, setDraft] = useState<ScannedBillDraft | null>(null);
  const [rawOcrText, setRawOcrText] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [showRawText, setShowRawText] = useState(false);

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
      // ignore non-blocking history error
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
      setError('Camera access denied or unavailable. Use "Upload Bill Photo / PDF" button to pick or take a photo.');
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setFilePreview(dataUrl);
    setFileMime('image/jpeg');
    setFileName(`camera-bill-${Date.now()}.jpg`);
    setDraft(null);
    setRawOcrText('');
    setOcrConfidence(null);
    setWarningMsg('');
    stopCamera();
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setWarningMsg('');
    setSuccessMsg('');
    setRawOcrText('');
    setOcrConfidence(null);
    setDraft(null);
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

  function resolveCategoryForDraftItem(item: Omit<ScannedItemDraft, 'included'>): ScannedItemDraft {
    const catMatch =
      categories.find((c) => c.name.toLowerCase() === String(item.categorySuggestion || '').toLowerCase()) ||
      categories.find((c) => c.name.toLowerCase().includes(String(item.categorySuggestion || '').toLowerCase().split(' ')[0])) ||
      null;
    const inferred = inferGroceryCategory(item.extractedName, categories);
    return {
      ...item,
      categoryId: item.categoryId ?? catMatch?.id ?? inferred.categoryId,
      categorySuggestion: item.categorySuggestion || catMatch?.name || inferred.categoryName,
      included: true,
    };
  }

  async function optimizeImageForAi(dataUrl: string, mime: string): Promise<{ base64: string; mimeType: string }> {
    if (mime === 'application/pdf' || typeof document === 'undefined') {
      return { base64: dataUrl, mimeType: mime };
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 2200;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            resolve({ base64: dataUrl, mimeType: mime });
            return;
          }
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ base64: dataUrl, mimeType: mime });
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ base64: canvas.toDataURL('image/jpeg', 0.9), mimeType: 'image/jpeg' });
        } catch {
          resolve({ base64: dataUrl, mimeType: mime });
        }
      };
      img.onerror = () => resolve({ base64: dataUrl, mimeType: mime });
      img.src = dataUrl;
    });
  }

  async function handleAnalyzeBillWithGemini() {
    if (!filePreview) {
      setError('Please capture or upload a purchase invoice first.');
      return;
    }
    setAnalyzing(true);
    setScanMode('ai');
    setError('');
    setWarningMsg('');
    setSuccessMsg('');
    setRawOcrText('');
    setOcrConfidence(null);
    try {
      const prepared = await optimizeImageForAi(filePreview, fileMime);
      const res = await apiRequest<{
        scanResult: Omit<ScannedBillDraft, 'items'> & { items: Array<Omit<ScannedItemDraft, 'included'>> };
      }>('/api/owner/bill-scanner/analyze', {
        method: 'POST',
        token,
        body: { fileBase64: prepared.base64, mimeType: prepared.mimeType },
      });

      const items = (res.scanResult.items || []).map(resolveCategoryForDraftItem);
      if (items.length === 0) {
        setWarningMsg('Gemini read the bill header but found 0 line items. Add items below or retry with a clearer photo.');
      }

      setDraft({
        ...res.scanResult,
        items,
      });
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : 'Gemini AI scan failed.') +
          ' You can try "Offline Bill OCR (Free)" or "Enter Bill Manually".'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAppendBillPage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !draft) return;
    setAnalyzing(true);
    setError('');
    setWarningMsg('');
    const mime = file.type || 'image/jpeg';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    }).catch(() => '');

    if (!dataUrl) {
      setError('Could not read the extra bill photo.');
      setAnalyzing(false);
      return;
    }

    try {
      let extraItems: ScannedItemDraft[] = [];
      const prepared = mime === 'application/pdf' ? { base64: dataUrl, mimeType: mime } : await optimizeImageForAi(dataUrl, mime);
      try {
        const res = await apiRequest<{
          scanResult: Omit<ScannedBillDraft, 'items'> & { items: Array<Omit<ScannedItemDraft, 'included'>> };
        }>('/api/owner/bill-scanner/analyze', {
          method: 'POST',
          token,
          body: { fileBase64: prepared.base64, mimeType: prepared.mimeType },
        });
        extraItems = (res.scanResult.items || []).map(resolveCategoryForDraftItem);
      } catch {
        if (mime !== 'application/pdf') {
          const offlineRes = await runOfflineBillScan(prepared.base64, products, categories);
          extraItems = offlineRes.items;
        }
      }

      if (extraItems.length === 0) {
        setWarningMsg('No additional item lines found on that extra page. You can add rows manually below.');
      } else {
        const nextDraft = syncTotalsFromItems({
          ...draft,
          items: [...draft.items, ...extraItems],
        });
        setDraft(nextDraft);
        setSuccessMsg(`Added ${extraItems.length} more item(s) from page "${file.name}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan extra bill page.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleOfflineOcr() {
    if (!filePreview) {
      setError('Please capture or upload a bill photo first.');
      return;
    }
    if (fileMime === 'application/pdf') {
      setError('Offline OCR works on bill photos (JPG/PNG). For PDFs, use "Scan Bill with Gemini AI" above.');
      return;
    }
    setAnalyzing(true);
    setScanMode('offline');
    setError('');
    setWarningMsg('');
    setSuccessMsg('');
    try {
      const result = await runOfflineBillScan(filePreview, products, categories);
      setRawOcrText(result.rawText);
      setOcrConfidence(result.confidence);

      if (result.items.length === 0) {
        setWarningMsg(
          'Offline OCR could not detect clear tabular item lines from this photo. Use "Scan Bill with Gemini AI (Recommended)" for best accuracy, or add rows manually below.'
        );
        const fallbackCat = categories[0];
        setDraft({
          supplierName: result.supplierName,
          invoiceNumber: result.invoiceNumber,
          invoiceDate: result.invoiceDate,
          subtotal: 0,
          gstTotal: result.gstTotal,
          discountTotal: 0,
          totalAmount: result.totalAmount,
          items: [
            {
              extractedName: '',
              brand: '',
              categoryId: fallbackCat?.id ?? null,
              categorySuggestion: fallbackCat?.name || 'Grocery & Staples',
              weightLabel: '500g',
              quantity: 1,
              purchaseRate: 0,
              gstPercent: 0,
              discountAmount: 0,
              lineTotal: 0,
              matchedProductId: null,
              matchedVariantId: null,
              matchedProductName: null,
              matchedWeightLabel: null,
              currentStock: null,
              actionType: 'create_new',
              suggestedSellingPrice: 0,
              included: true,
            },
          ],
        });
        return;
      }

      if (result.confidence > 0 && result.confidence < 62) {
        setWarningMsg(
          `Photo clarity was ${result.confidence}% — please double-check item names and rates against the bill photo on the left, or click "Scan Bill with Gemini AI" for higher accuracy.`
        );
      }

      setDraft({
        supplierName: result.supplierName,
        invoiceNumber: result.invoiceNumber,
        invoiceDate: result.invoiceDate,
        subtotal: result.subtotal,
        gstTotal: result.gstTotal,
        discountTotal: result.discountTotal,
        totalAmount: result.totalAmount,
        items: result.items,
      });
    } catch {
      setError('Could not read text from image. Try "Scan Bill with Gemini AI" or "Enter Bill Manually".');
    } finally {
      setAnalyzing(false);
    }
  }

  function handleOpenManualBill() {
    setError('');
    setWarningMsg('');
    setSuccessMsg('');
    setScanMode('manual');
    setRawOcrText('');
    setOcrConfidence(null);
    const firstProd = products[0];
    const firstVar = firstProd?.variants[0];
    const defaultCat = categories[0];
    const rate = Number(firstVar?.purchase_price || 100);
    setDraft({
      supplierName: 'Wholesaler Supplier',
      invoiceNumber: `PUR-${Date.now().toString().slice(-6)}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      subtotal: rate,
      gstTotal: 0,
      discountTotal: 0,
      totalAmount: rate,
      items: [
        {
          extractedName: firstProd?.name || '',
          brand: firstProd?.brand || '',
          categoryId: firstProd?.category_id ?? defaultCat?.id ?? null,
          categorySuggestion: firstProd?.category_name || defaultCat?.name || 'Rice & Grains',
          weightLabel: firstVar?.weight_label || '1kg',
          quantity: 1,
          purchaseRate: rate,
          gstPercent: firstProd?.gst_percent || 0,
          discountAmount: 0,
          lineTotal: rate,
          matchedProductId: firstProd?.id || null,
          matchedVariantId: firstVar?.id || null,
          matchedProductName: firstProd?.name || null,
          matchedWeightLabel: firstVar?.weight_label || null,
          currentStock: firstVar?.stock_qty ?? null,
          actionType: firstVar ? 'update_existing' : 'create_new',
          suggestedSellingPrice: firstVar?.selling_price || Math.ceil(rate * 1.18),
          included: true,
        },
      ],
    });
  }

  function syncTotalsFromItems(currentDraft: ScannedBillDraft): ScannedBillDraft {
    const includedSum = Number(
      currentDraft.items
        .filter((it) => it.included)
        .reduce((s, it) => s + (Number(it.lineTotal) || Number(it.quantity) * Number(it.purchaseRate)), 0)
        .toFixed(2)
    );
    return {
      ...currentDraft,
      subtotal: includedSum,
      totalAmount: Number((includedSum + (Number(currentDraft.gstTotal) || 0) - (Number(currentDraft.discountTotal) || 0)).toFixed(2)),
    };
  }

  async function handleApproveBill() {
    if (!draft) return;
    const includedItems = draft.items.filter((it) => it.included);
    if (includedItems.length === 0) {
      setError('Select at least one valid item row before approving stock updates.');
      return;
    }
    const blankName = includedItems.find((it) => !it.extractedName.trim());
    if (blankName) {
      setError('Every checked item must have a product name.');
      return;
    }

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
      setRawOcrText('');
      setOcrConfidence(null);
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
      categoryId: p.category_id,
      categoryName: p.category_name,
      brand: p.brand,
      label: `${p.name} (${v.weight_label}) — Stock: ${v.stock_qty}`,
      stock: v.stock_qty,
      sellingPrice: v.selling_price,
    }))
  );

  const computedItemsSum = draft
    ? draft.items
        .filter((it) => it.included)
        .reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0)
    : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Smart AI Purchase Bill Scanner
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Upload or click a photo of your wholesaler invoice. Use <strong>Gemini AI Scan</strong> for accurate printed or handwritten Hindi/English bills, or <strong>Offline OCR</strong> without internet.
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

          {onOpenFastAdd && (
            <button
              type="button"
              onClick={onOpenFastAdd}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Sparkles className="h-4 w-4" />
              <span>Fast Bulk / List Product Add</span>
            </button>
          )}

          {filePreview && (
            <>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleAnalyzeBillWithGemini}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {analyzing && scanMode === 'ai' ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{analyzing && scanMode === 'ai' ? 'Reading All Bill Items...' : 'Scan Bill with AI (Accurate)'}</span>
              </button>

              <button
                type="button"
                disabled={analyzing}
                onClick={handleOfflineOcr}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                title="Use only when internet is off; AI Scan gives much better accuracy"
              >
                {analyzing && scanMode === 'offline' ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                <span>{analyzing && scanMode === 'offline' ? 'Scanning Offline...' : 'Offline Fallback'}</span>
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

        {/* Uploaded File Preview (when draft not open yet) */}
        {filePreview && !cameraActive && !draft && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-3">
              {fileMime === 'application/pdf' ? (
                <FileText className="h-10 w-10 text-blue-700" />
              ) : (
                <img
                  src={filePreview}
                  alt="Uploaded wholesaler purchase invoice preview"
                  referrerPolicy="no-referrer"
                  className="h-20 w-20 rounded-lg border border-slate-200 object-cover"
                />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900">{fileName || 'Captured Bill'}</p>
                <p className="text-xs text-slate-500">
                  Click &ldquo;Scan Bill with Gemini AI (Recommended)&rdquo; for highest accuracy, or use &ldquo;Offline Bill OCR (Free)&rdquo;.
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Remove uploaded bill"
              onClick={() => {
                setFilePreview('');
                setDraft(null);
                setRawOcrText('');
                setOcrConfidence(null);
              }}
              className="text-slate-400 hover:text-red-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            {error}
          </p>
        )}
        {warningMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{warningMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Editable Extraction Confirmation Workspace (Side-by-Side Image + Table) */}
        {draft && (
          <div className="mt-6 border-t border-slate-200 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                  {scanMode === 'ai'
                    ? 'Gemini AI Extraction'
                    : scanMode === 'offline'
                      ? 'Offline Tesseract OCR'
                      : 'Manual Entry'}
                </span>
                <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  Items Extracted: {draft.items.length}
                </span>
                {ocrConfidence !== null && (
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      ocrConfidence >= 70
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    OCR Confidence: {ocrConfidence}%
                  </span>
                )}
              </div>
              {rawOcrText && (
                <button
                  type="button"
                  onClick={() => setShowRawText((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{showRawText ? 'Hide Raw Scanned Text' : 'View Raw Scanned Text'}</span>
                </button>
              )}
            </div>

            {showRawText && rawOcrText && (
              <pre className="mb-4 max-h-44 overflow-auto rounded-xl border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100 whitespace-pre-wrap">
                {rawOcrText}
              </pre>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Side-by-side Bill Image Preview for visual double-checking */}
              {filePreview && (
                <div className="lg:col-span-4">
                  <div className="sticky top-20 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-700">Original Bill Reference</p>
                      <button
                        type="button"
                        onClick={() => setFilePreview('')}
                        className="text-[11px] text-slate-500 hover:text-red-600"
                      >
                        Clear Image
                      </button>
                    </div>
                    {fileMime === 'application/pdf' ? (
                      <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-600">
                        PDF Uploaded: {fileName}
                      </div>
                    ) : (
                      <img
                        src={filePreview}
                        alt="Original wholesaler bill image for cross-checking items"
                        referrerPolicy="no-referrer"
                        className="max-h-[420px] w-full rounded-lg border border-slate-200 bg-white object-contain"
                      />
                    )}
                  </div>
                </div>
              )}

              <div className={filePreview ? 'lg:col-span-8' : 'lg:col-span-12'}>
                {/* Invoice Header Metadata */}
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
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-600">Total Bill (₹)</label>
                      <button
                        type="button"
                        onClick={() => setDraft(syncTotalsFromItems(draft))}
                        className="text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        Sync (₹{computedItemsSum.toFixed(0)})
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={draft.totalAmount}
                      onChange={(e) => setDraft({ ...draft, totalAmount: Number(e.target.value) })}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm font-bold"
                    />
                  </div>
                </div>

                {/* Items Confirmation Table */}
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                      <tr>
                        <th className="px-2.5 py-2.5">Use</th>
                        <th className="px-2.5 py-2.5">Product Name &amp; Brand</th>
                        <th className="px-2.5 py-2.5">Category</th>
                        <th className="px-2.5 py-2.5">Pack</th>
                        <th className="px-2.5 py-2.5">Qty</th>
                        <th className="px-2.5 py-2.5">Rate (₹)</th>
                        <th className="px-2.5 py-2.5">Line Total</th>
                        <th className="px-2.5 py-2.5">Action / Catalog Match</th>
                        <th className="px-2.5 py-2.5">Sell ₹</th>
                        <th className="px-2 py-2.5">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {draft.items.map((item, idx) => (
                        <tr key={idx} className={!item.included ? 'bg-slate-50/70 opacity-50' : ''}>
                          <td className="px-2.5 py-2">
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
                          <td className="px-2.5 py-2 space-y-1">
                            <input
                              type="text"
                              value={item.extractedName}
                              placeholder="Enter product name"
                              onChange={(e) => {
                                const next = [...draft.items];
                                next[idx] = { ...item, extractedName: e.target.value };
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-8 w-44 rounded border border-slate-300 px-2 text-xs font-medium"
                            />
                            <input
                              type="text"
                              value={item.brand}
                              placeholder="Brand (optional)"
                              onChange={(e) => {
                                const next = [...draft.items];
                                next[idx] = { ...item, brand: e.target.value };
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-7 w-44 rounded border border-slate-200 px-2 text-[11px] text-slate-600"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            {categories.length > 0 ? (
                              <select
                                value={item.categoryId ? String(item.categoryId) : ''}
                                onChange={(e) => {
                                  const cid = e.target.value ? Number(e.target.value) : null;
                                  const cat = categories.find((c) => c.id === cid);
                                  const next = [...draft.items];
                                  next[idx] = {
                                    ...item,
                                    categoryId: cid,
                                    categorySuggestion: cat?.name || item.categorySuggestion,
                                  };
                                  setDraft({ ...draft, items: next });
                                }}
                                className="h-8 w-36 rounded border border-slate-300 bg-white px-2 text-xs"
                              >
                                <option value="">{item.categorySuggestion || 'Select Category'}</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={item.categorySuggestion}
                                onChange={(e) => {
                                  const next = [...draft.items];
                                  next[idx] = { ...item, categorySuggestion: e.target.value };
                                  setDraft({ ...draft, items: next });
                                }}
                                className="h-8 w-32 rounded border border-slate-300 px-2 text-xs"
                              />
                            )}
                          </td>
                          <td className="px-2.5 py-2">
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
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => {
                                const qty = Math.max(1, Number(e.target.value) || 1);
                                const next = [...draft.items];
                                next[idx] = {
                                  ...item,
                                  quantity: qty,
                                  lineTotal: Number((qty * item.purchaseRate).toFixed(2)),
                                };
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-8 w-14 rounded border border-slate-300 px-2 font-mono text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={item.purchaseRate}
                              onChange={(e) => {
                                const rate = Math.max(0, Number(e.target.value) || 0);
                                const next = [...draft.items];
                                next[idx] = {
                                  ...item,
                                  purchaseRate: rate,
                                  lineTotal: Number((item.quantity * rate).toFixed(2)),
                                  suggestedSellingPrice:
                                    item.actionType === 'create_new'
                                      ? Math.max(item.suggestedSellingPrice, Math.ceil(rate * 1.18))
                                      : item.suggestedSellingPrice,
                                };
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-8 w-20 rounded border border-slate-300 px-2 font-mono text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={item.lineTotal}
                              onChange={(e) => {
                                const total = Math.max(0, Number(e.target.value) || 0);
                                const rate = item.quantity > 0 ? Number((total / item.quantity).toFixed(2)) : total;
                                const next = [...draft.items];
                                next[idx] = { ...item, lineTotal: total, purchaseRate: rate };
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-8 w-20 rounded border border-slate-300 px-2 font-mono text-xs font-semibold"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <select
                              value={item.actionType === 'create_new' ? 'NEW' : String(item.matchedVariantId || 'NEW')}
                              onChange={(e) => {
                                const val = e.target.value;
                                const next = [...draft.items];
                                if (val === 'NEW') {
                                  next[idx] = {
                                    ...item,
                                    actionType: 'create_new',
                                    matchedVariantId: null,
                                    matchedProductId: null,
                                    matchedProductName: null,
                                  };
                                } else {
                                  const opt = allVariantOptions.find((o) => String(o.variantId) === val);
                                  next[idx] = {
                                    ...item,
                                    actionType: 'update_existing',
                                    matchedVariantId: opt?.variantId || null,
                                    matchedProductId: opt?.productId || null,
                                    categoryId: opt?.categoryId ?? item.categoryId,
                                    categorySuggestion: opt?.categoryName || item.categorySuggestion,
                                  };
                                }
                                setDraft({ ...draft, items: next });
                              }}
                              className="h-8 w-48 rounded border border-slate-300 bg-white px-2 text-xs"
                            >
                              <option value="NEW">+ Add as New Product</option>
                              {allVariantOptions.map((o) => (
                                <option key={o.variantId} value={o.variantId}>
                                  Update: {o.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2.5 py-2">
                            {item.actionType === 'create_new' ? (
                              <input
                                type="number"
                                min={0}
                                value={item.suggestedSellingPrice}
                                onChange={(e) => {
                                  const next = [...draft.items];
                                  next[idx] = { ...item, suggestedSellingPrice: Number(e.target.value) };
                                  setDraft({ ...draft, items: next });
                                }}
                                className="h-8 w-16 rounded border border-blue-300 px-2 font-mono text-xs"
                              />
                            ) : (
                              <span className="text-slate-500">Existing</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <button
                              type="button"
                              aria-label="Remove item row"
                              onClick={() => {
                                const next = draft.items.filter((_, i) => i !== idx);
                                setDraft({ ...draft, items: next });
                              }}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
                      onClick={() => {
                        const defaultCat = categories[0];
                        setDraft({
                          ...draft,
                          items: [
                            ...draft.items,
                            {
                              extractedName: '',
                              brand: '',
                              categoryId: defaultCat?.id ?? null,
                              categorySuggestion: defaultCat?.name || 'Rice & Grains',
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
                        });
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Item Row</span>
                    </button>
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{analyzing ? 'Scanning Page...' : 'Scan & Append Page 2'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        disabled={analyzing}
                        onChange={handleAppendBillPage}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-slate-600">
                      Inventory updates only after clicking Approve.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(null);
                        setRawOcrText('');
                        setOcrConfidence(null);
                      }}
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
                    <span key={it.id} className="rounded border border-slate-200 bg-white px-2 py-1">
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
