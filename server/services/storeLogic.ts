import { db } from '../db.ts';

export interface StoreSettings {
  id: number;
  store_name: string;
  tagline: string;
  phone: string;
  whatsapp_number: string;
  upi_id: string;
  backup_upi_id?: string;
  primary_qr_image?: string;
  backup_qr_image?: string;
  address: string;
  store_lat?: number;
  store_lng?: number;
  gstin: string;
  is_open: number;
  online_orders_paused: number;
  opening_time: string;
  closing_time: string;
  weekly_holiday: string;
  sunday_status: string;
  special_notice: string;
  updated_at: string;
}

export interface DeliverySettings {
  id: number;
  delivery_charge: number;
  free_delivery_min_order: number;
  min_order_amount: number;
  same_day_delivery: number;
  delivery_available: number;
  estimated_delivery_text: string;
  delivery_timings: string;
}

function getISTNow(): { dateStr: string; dayName: string; hhmm: string } {
  const now = new Date();
  const istStr = now.toLocaleString('en-CA', { timeZone: 'Asia/Kolkata', hour12: false });
  // en-CA yields YYYY-MM-DD, HH:MM:SS
  const [datePart, timePart] = istStr.split(', ');
  const hhmm = (timePart || '12:00:00').slice(0, 5);
  const dayName = now.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' });
  return { dateStr: datePart, dayName, hhmm };
}

function format12Hour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function computeStoreLiveStatus() {
  const settings = db.prepare('SELECT * FROM store_settings WHERE id = 1').get() as StoreSettings;
  const { dateStr, dayName, hhmm } = getISTNow();

  const todayHoliday = db
    .prepare('SELECT * FROM holidays WHERE date = ? LIMIT 1')
    .get(dateStr) as
    | {
        title: string;
        is_closed: number;
        special_opening_time: string;
        special_closing_time: string;
      }
    | undefined;

  const ownerManualOpen = settings.is_open === 1;
  const ordersPaused = settings.online_orders_paused === 1;

  let openTime = settings.opening_time;
  let closeTime = settings.closing_time;

  if (todayHoliday && !todayHoliday.is_closed && todayHoliday.special_opening_time && todayHoliday.special_closing_time) {
    openTime = todayHoliday.special_opening_time;
    closeTime = todayHoliday.special_closing_time;
  }

  let isOpenForOrders = true;
  let reason = `Open today ${format12Hour(openTime)} – ${format12Hour(closeTime)}`;
  let nextOpeningText = `Next opening: Tomorrow at ${format12Hour(settings.opening_time)}`;

  if (!ownerManualOpen) {
    isOpenForOrders = false;
    reason = 'Store is currently closed by the owner.';
    nextOpeningText = `Opens at ${format12Hour(settings.opening_time)} when reopened by Pawan Karyana Store`;
  } else if (ordersPaused) {
    isOpenForOrders = false;
    reason = 'Online orders are temporarily paused.';
    nextOpeningText = `Call ${settings.phone} for urgent grocery inquiries`;
  } else if (todayHoliday && todayHoliday.is_closed === 1) {
    isOpenForOrders = false;
    reason = `Closed today for ${todayHoliday.title}.`;
    nextOpeningText = `Reopens tomorrow at ${format12Hour(settings.opening_time)}`;
  } else if (
    (dayName === 'Sunday' && settings.sunday_status === 'Holiday') ||
    (settings.weekly_holiday !== 'None' && settings.weekly_holiday === dayName)
  ) {
    isOpenForOrders = false;
    reason = `Closed today (${dayName} weekly holiday).`;
    nextOpeningText = `Reopens tomorrow at ${format12Hour(settings.opening_time)}`;
  } else if (hhmm < openTime || hhmm > closeTime) {
    isOpenForOrders = false;
    reason = `Store hours are ${format12Hour(openTime)} – ${format12Hour(closeTime)}.`;
    nextOpeningText = hhmm < openTime ? `Opens today at ${format12Hour(openTime)}` : `Opens tomorrow at ${format12Hour(settings.opening_time)}`;
  }

  return {
    isOpenForOrders,
    ownerManualOpen,
    ordersPaused,
    statusLabel: isOpenForOrders ? 'Open Now' : 'Closed',
    reason,
    nextOpeningText,
    effectiveOpeningTime: openTime,
    effectiveClosingTime: closeTime,
    todayHoliday: todayHoliday || null,
    settings,
  };
}

export interface CartItemInput {
  variantId: number;
  quantity: number;
}

export interface CalculatedLineItem {
  productId: number;
  variantId: number;
  categoryId: number;
  productName: string;
  brand: string;
  weightLabel: string;
  imageUrl: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  gstPercent: number;
  availableStock: number;
  autoOfferTitle: string | null;
  autoOfferDiscount: number;
  lineSubtotal: number;
  lineGst: number;
  lineTotal: number;
}

export function calculateCartQuote(
  items: CartItemInput[],
  couponCode?: string,
  pincode?: string,
  userId?: number
) {
  const deliverySettings = db.prepare('SELECT * FROM delivery_settings WHERE id = 1').get() as DeliverySettings;
  const activeOffers = db
    .prepare(
      `SELECT * FROM offers WHERE is_active = 1 AND date('now','localtime') BETWEEN start_date AND end_date`
    )
    .all() as Array<{
    id: number;
    title: string;
    code: string | null;
    offer_type: string;
    scope: string;
    target_id: number | null;
    discount_value: number;
    min_purchase_amount: number;
    max_discount: number;
    usage_limit: number;
    used_count: number;
  }>;

  const autoOffers = activeOffers.filter((o) => !o.code);
  const lineItems: CalculatedLineItem[] = [];
  const errors: string[] = [];

  let mrpTotal = 0;
  let subtotal = 0;
  let autoOfferDiscountTotal = 0;
  let gstAmount = 0;

  for (const input of items) {
    const qty = Math.max(0, Math.floor(Number(input.quantity) || 0));
    if (qty <= 0) continue;

    const row = db
      .prepare(
        `
      SELECT pv.*, p.name as product_name, p.brand, p.category_id, p.image_url, p.gst_percent, p.is_active
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      WHERE pv.id = ?
    `
      )
      .get(Number(input.variantId)) as
      | {
          id: number;
          product_id: number;
          weight_label: string;
          selling_price: number;
          discount_price: number | null;
          stock_qty: number;
          product_name: string;
          brand: string;
          category_id: number;
          image_url: string;
          gst_percent: number;
          is_active: number;
        }
      | undefined;

    if (!row || row.is_active !== 1) {
      errors.push(`One of the selected items is no longer available.`);
      continue;
    }

    if (row.stock_qty < qty) {
      errors.push(
        `${row.product_name} (${row.weight_label}) only has ${row.stock_qty} unit(s) in stock.`
      );
    }

    const effectiveUnit = row.discount_price && row.discount_price > 0 && row.discount_price < row.selling_price
      ? row.discount_price
      : row.selling_price;

    const lineMrp = row.selling_price * qty;
    const rawLineSubtotal = effectiveUnit * qty;

    // Check automatic BOGO or Buy 2 Get 1 offers matching product or category
    let lineAutoDiscount = 0;
    let appliedAutoTitle: string | null = null;
    for (const offer of autoOffers) {
      const matches =
        offer.scope === 'all' ||
        (offer.scope === 'category' && offer.target_id === row.category_id) ||
        (offer.scope === 'product' && offer.target_id === row.product_id);
      if (!matches) continue;

      if (offer.offer_type === 'bogo' && qty >= 2) {
        const freeQty = Math.floor(qty / 2);
        const disc = freeQty * effectiveUnit;
        if (disc > lineAutoDiscount) {
          lineAutoDiscount = disc;
          appliedAutoTitle = offer.title;
        }
      } else if (offer.offer_type === 'buy2get1' && qty >= 3) {
        const freeQty = Math.floor(qty / 3);
        const disc = freeQty * effectiveUnit;
        if (disc > lineAutoDiscount) {
          lineAutoDiscount = disc;
          appliedAutoTitle = offer.title;
        }
      } else if (offer.offer_type === 'percentage' && offer.discount_value > 0) {
        const disc = Math.round((rawLineSubtotal * offer.discount_value) / 100);
        if (disc > lineAutoDiscount) {
          lineAutoDiscount = disc;
          appliedAutoTitle = offer.title;
        }
      }
    }

    const finalLineTotal = Math.max(0, rawLineSubtotal - lineAutoDiscount);
    // GST portion included in MRP/selling price (standard Indian retail inclusive breakdown)
    const lineGst =
      row.gst_percent > 0
        ? Number(((finalLineTotal * row.gst_percent) / (100 + row.gst_percent)).toFixed(2))
        : 0;

    mrpTotal += lineMrp;
    subtotal += rawLineSubtotal;
    autoOfferDiscountTotal += lineAutoDiscount;
    gstAmount += lineGst;

    lineItems.push({
      productId: row.product_id,
      variantId: row.id,
      categoryId: row.category_id,
      productName: row.product_name,
      brand: row.brand,
      weightLabel: row.weight_label,
      imageUrl: row.image_url,
      quantity: qty,
      mrp: row.selling_price,
      unitPrice: effectiveUnit,
      gstPercent: row.gst_percent,
      availableStock: row.stock_qty,
      autoOfferTitle: appliedAutoTitle,
      autoOfferDiscount: lineAutoDiscount,
      lineSubtotal: rawLineSubtotal,
      lineGst,
      lineTotal: finalLineTotal,
    });
  }

  const afterAutoSubtotal = Math.max(0, subtotal - autoOfferDiscountTotal);

  let couponDiscount = 0;
  let couponMessage = '';
  let appliedCoupon: string | null = null;
  let couponGrantsFreeDelivery = false;

  if (couponCode && couponCode.trim()) {
    const cleanCode = couponCode.trim().toUpperCase();
    const coupon = db
      .prepare(
        `SELECT * FROM offers WHERE UPPER(code) = ? AND is_active = 1 AND date('now','localtime') BETWEEN start_date AND end_date`
      )
      .get(cleanCode) as (typeof activeOffers)[number] | undefined;

    if (!coupon) {
      couponMessage = `Coupon "${cleanCode}" is invalid or expired.`;
    } else if (coupon.usage_limit > 0 && coupon.used_count >= coupon.usage_limit) {
      couponMessage = `Coupon "${cleanCode}" has reached its usage limit.`;
    } else if (afterAutoSubtotal < coupon.min_purchase_amount) {
      couponMessage = `Add ₹${Math.ceil(coupon.min_purchase_amount - afterAutoSubtotal)} more to use ${cleanCode}.`;
    } else {
      let eligible = true;
      if (coupon.offer_type === 'first_order' && userId) {
        const prevOrders = (
          db.prepare("SELECT COUNT(*) as c FROM orders WHERE user_id = ? AND order_status != 'Cancelled'").get(userId) as {
            c: number;
          }
        ).c;
        if (prevOrders > 0) {
          eligible = false;
          couponMessage = `Coupon "${cleanCode}" is only valid on your first order.`;
        }
      }

      if (eligible) {
        appliedCoupon = cleanCode;
        if (coupon.offer_type === 'free_delivery') {
          couponGrantsFreeDelivery = true;
          couponMessage = `${cleanCode} applied — Free delivery unlocked!`;
        } else if (coupon.offer_type === 'percentage') {
          let disc = Math.round((afterAutoSubtotal * coupon.discount_value) / 100);
          if (coupon.max_discount > 0) disc = Math.min(disc, coupon.max_discount);
          couponDiscount = disc;
          couponMessage = `${cleanCode} applied — You saved ₹${disc}!`;
        } else {
          // fixed / festival / first_order
          couponDiscount = Math.min(afterAutoSubtotal, coupon.discount_value);
          couponMessage = `${cleanCode} applied — ₹${couponDiscount} off!`;
        }
      }
    }
  }

  const netMerchandise = Math.max(0, afterAutoSubtotal - couponDiscount);

  // Delivery charge & PIN check
  let deliveryCharge = 0;
  let deliveryEligible = true;
  let deliveryAreaMessage = '';

  if (pincode && pincode.trim()) {
    const cleanPin = pincode.trim();
    const matchedAreas = db
      .prepare('SELECT locality FROM delivery_areas WHERE pincode = ? AND is_active = 1')
      .all(cleanPin) as Array<{ locality: string }>;
    if (matchedAreas.length === 0) {
      deliveryEligible = false;
      deliveryAreaMessage = `Sorry, we currently deliver only in Kaithal & nearby serviceable PIN codes (e.g. 136027). Call 9817041116 for bulk delivery inquiries.`;
    } else {
      deliveryAreaMessage = `Delivering to ${cleanPin} (${matchedAreas.map((a) => a.locality.split(',')[0]).slice(0, 2).join(', ')})`;
    }
  }

  if (deliverySettings.delivery_available !== 1) {
    deliveryEligible = false;
    deliveryAreaMessage = 'Home delivery is temporarily unavailable. Store pickup or inquiry: 9817041116.';
  }

  if (lineItems.length > 0) {
    if (couponGrantsFreeDelivery || netMerchandise >= deliverySettings.free_delivery_min_order) {
      deliveryCharge = 0;
    } else {
      deliveryCharge = deliverySettings.delivery_charge;
    }
  }

  if (lineItems.length > 0 && netMerchandise < deliverySettings.min_order_amount) {
    errors.push(`Minimum order amount is ₹${deliverySettings.min_order_amount}.`);
  }

  const itemSavings = Math.max(0, mrpTotal - subtotal);
  const totalDiscount = itemSavings + autoOfferDiscountTotal + couponDiscount;
  const grandTotal = Math.max(0, netMerchandise + deliveryCharge);
  const freeDeliveryRemaining = Math.max(0, deliverySettings.free_delivery_min_order - netMerchandise);

  return {
    lineItems,
    mrpTotal: Number(mrpTotal.toFixed(2)),
    subtotal: Number(subtotal.toFixed(2)),
    itemSavings: Number(itemSavings.toFixed(2)),
    autoOfferDiscount: Number(autoOfferDiscountTotal.toFixed(2)),
    couponDiscount: Number(couponDiscount.toFixed(2)),
    totalDiscount: Number(totalDiscount.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    deliveryCharge: Number(deliveryCharge.toFixed(2)),
    freeDeliveryRemaining: Number(freeDeliveryRemaining.toFixed(2)),
    grandTotal: Number(grandTotal.toFixed(2)),
    appliedCoupon,
    couponMessage,
    deliverySettings,
    deliveryEligible,
    deliveryAreaMessage,
    errors,
  };
}

export async function dispatchNotification(params: {
  recipientRole: 'owner' | 'customer';
  userId?: number | null;
  type: string;
  title: string;
  message: string;
  phoneForWhatsApp?: string;
}): Promise<void> {
  const channel = process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_ID ? 'WhatsApp' : 'In-App';
  db.prepare(`
    INSERT INTO notifications (recipient_role, user_id, type, title, message, is_read, channel)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(params.recipientRole, params.userId ?? null, params.type, params.title, params.message, channel);

  // Optional live Meta WhatsApp Cloud API delivery when configured in Secrets
  if (process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_ID && params.phoneForWhatsApp) {
    const cleanPhone = params.phoneForWhatsApp.replace(/\D/g, '');
    const e164 = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    try {
      await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: e164,
          type: 'text',
          text: { body: `${params.title}\n${params.message}\n— Pawan Karyana Store, Kaithal (9817041116)` },
        }),
      });
    } catch {
      // Non-blocking: in-app notification is already stored in DB
    }
  }
}
