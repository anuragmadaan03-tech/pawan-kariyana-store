import { Router } from 'express';
import { type AuthedRequest, optionalAuth, requireAuth } from '../auth.ts';
import { db } from '../db.ts';
import {
  calculateCartQuote,
  computeStoreLiveStatus,
  dispatchNotification,
} from '../services/storeLogic.ts';

export const customerRouter = Router();

function deductStockAndNotify(orderId: number, orderNumber: string, couponCode: string) {
  const items = db
    .prepare('SELECT product_id, variant_id, product_name, weight_label, quantity FROM order_items WHERE order_id = ?')
    .all(orderId) as Array<{
    product_id: number;
    variant_id: number;
    product_name: string;
    weight_label: string;
    quantity: number;
  }>;

  for (const item of items) {
    const variant = db
      .prepare('SELECT stock_qty, low_stock_threshold FROM product_variants WHERE id = ?')
      .get(item.variant_id) as { stock_qty: number; low_stock_threshold: number } | undefined;

    if (!variant || variant.stock_qty < item.quantity) {
      throw new Error(`Insufficient stock for ${item.product_name} (${item.weight_label}).`);
    }

    const newStock = variant.stock_qty - item.quantity;
    db.prepare('UPDATE product_variants SET stock_qty = ? WHERE id = ?').run(newStock, item.variant_id);
    db.prepare(
      `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id) VALUES (?, ?, ?, 'Order Confirmed', ?)`
    ).run(item.product_id, item.variant_id, -item.quantity, orderNumber);

    if (newStock <= variant.low_stock_threshold) {
      db.prepare(
        `INSERT INTO notifications (recipient_role, type, title, message, is_read, channel) VALUES ('owner', 'low_stock', ?, ?, 0, 'In-App')`
      ).run(
        newStock === 0 ? `Out of Stock: ${item.product_name}` : `Low Stock Alert: ${item.product_name}`,
        `${item.product_name} (${item.weight_label}) has ${newStock} unit(s) remaining.`
      );
    }
  }

  if (couponCode) {
    db.prepare('UPDATE offers SET used_count = used_count + 1 WHERE UPPER(code) = ?').run(couponCode.toUpperCase());
  }
}

customerRouter.get('/customer/addresses', requireAuth, (req: AuthedRequest, res) => {
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
    .all(req.user!.id);
  res.json({ addresses });
});

customerRouter.post('/customer/addresses', requireAuth, (req: AuthedRequest, res) => {
  const { label, recipientName, phone, street, locality, pincode, isDefault } = req.body || {};
  const cleanRecipient = String(recipientName || req.user!.name).trim();
  const cleanPhone = String(phone || req.user!.phone).replace(/\D/g, '').slice(-10);
  const cleanStreet = String(street || '').trim();
  const cleanLocality = String(locality || '').trim();
  const cleanPin = String(pincode || '').trim();

  if (!cleanStreet || !cleanLocality || cleanPin.length !== 6) {
    res.status(400).json({ error: 'Please provide complete street address, locality, and 6-digit PIN code.' });
    return;
  }

  if (isDefault) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  }

  const ins = db
    .prepare(
      `INSERT INTO addresses (user_id, label, recipient_name, phone, street, locality, city, state, pincode, is_default)
       VALUES (?, ?, ?, ?, ?, ?, 'Kaithal', 'Haryana', ?, ?)`
    )
    .run(
      req.user!.id,
      String(label || 'Home').trim(),
      cleanRecipient,
      cleanPhone,
      cleanStreet,
      cleanLocality,
      cleanPin,
      isDefault ? 1 : 0
    );

  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ address });
});

customerRouter.delete('/customer/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
  res.json({ success: true });
});

customerRouter.get('/customer/wishlist', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM wishlist w
       JOIN products p ON p.id = w.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE w.user_id = ? AND p.is_active = 1
       ORDER BY w.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const variantsStmt = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY selling_price ASC');
  const products = rows.map((p) => ({ ...p, variants: variantsStmt.all(Number(p.id)) }));
  res.json({ products, productIds: rows.map((r) => Number(r.id)) });
});

customerRouter.post('/customer/wishlist/toggle', requireAuth, (req: AuthedRequest, res) => {
  const productId = Number(req.body?.productId);
  if (!productId) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const exists = db
    .prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND product_id = ?')
    .get(req.user!.id, productId);

  if (exists) {
    db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(req.user!.id, productId);
    res.json({ wishlisted: false });
  } else {
    db.prepare('INSERT INTO wishlist (user_id, product_id) VALUES (?, ?)').run(req.user!.id, productId);
    res.json({ wishlisted: true });
  }
});

customerRouter.post('/orders/place', optionalAuth, async (req: AuthedRequest, res) => {
  const liveStatus = computeStoreLiveStatus();
  if (!liveStatus.isOpenForOrders && !liveStatus.reason.startsWith('Store hours are')) {
    res.status(400).json({
      error: `Store is currently closed. ${liveStatus.reason} ${liveStatus.nextOpeningText}`,
    });
    return;
  }

  const {
    items,
    couponCode,
    customerName,
    customerPhone,
    deliveryAddress,
    pincode,
    locality,
    paymentMethod,
    notes,
    deliveryInstructions,
    customerLat,
    customerLng,
    customerLocationNote,
  } = req.body || {};

  const cleanName = String(customerName || req.user?.name || '').trim();
  const cleanPhone = String(customerPhone || req.user?.phone || '').replace(/\D/g, '').slice(-10);
  const cleanAddr = String(deliveryAddress || '').trim();
  const cleanPin = String(pincode || '').trim();
  const cleanLocality = String(locality || '').trim();
  const cleanMethod = paymentMethod === 'COD' ? 'COD' : 'UPI_DIRECT';
  const cleanNotes = String(notes || '').trim().slice(0, 400);
  const cleanInstructions = String(deliveryInstructions || cleanNotes || '').trim().slice(0, 500);
  const cleanLocationNote = String(customerLocationNote || '').trim().slice(0, 300);

  const parsedLat = Number(customerLat);
  const parsedLng = Number(customerLng);
  const hasCoords =
    customerLat !== null &&
    customerLat !== undefined &&
    customerLat !== '' &&
    customerLng !== null &&
    customerLng !== undefined &&
    customerLng !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;
  const cleanCustLat = hasCoords ? Number(parsedLat.toFixed(6)) : null;
  const cleanCustLng = hasCoords ? Number(parsedLng.toFixed(6)) : null;

  if (cleanName.length < 2 || cleanPhone.length !== 10 || cleanAddr.length < 6 || cleanPin.length !== 6) {
    res.status(400).json({ error: 'Please complete your name, 10-digit mobile number, full address, and 6-digit PIN code.' });
    return;
  }

  const quote = calculateCartQuote(Array.isArray(items) ? items : [], couponCode, cleanPin, req.user?.id);
  if (quote.lineItems.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }
  if (!quote.deliveryEligible) {
    res.status(400).json({ error: quote.deliveryAreaMessage || 'Delivery is unavailable in this PIN code.' });
    return;
  }
  if (quote.errors.length > 0) {
    res.status(400).json({ error: quote.errors[0] });
    return;
  }

  const randPart = Math.floor(1000 + Math.random() * 9000);
  const tsPart = Date.now().toString().slice(-4);
  const orderNumber = `PKS-${tsPart}${randPart}`;
  const invoiceNumber = `INV-${new Date().getFullYear()}-${tsPart}${randPart}`;

  try {
    const orderId = db.transaction(() => {
      const initialOrderStatus = cleanMethod === 'COD' ? 'Accepted' : 'Pending';
      const ins = db
        .prepare(
          `INSERT INTO orders (
            order_number, invoice_number, user_id, customer_name, customer_phone,
            delivery_address, pincode, locality, subtotal, discount_amount, gst_amount,
            delivery_charge, total_amount, coupon_code, payment_method, payment_status, order_status,
            notes, delivery_instructions, customer_lat, customer_lng, customer_location_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          invoiceNumber,
          req.user?.id ?? null,
          cleanName,
          cleanPhone,
          cleanAddr,
          cleanPin,
          cleanLocality,
          quote.subtotal,
          Number((quote.autoOfferDiscount + quote.couponDiscount).toFixed(2)),
          quote.gstAmount,
          quote.deliveryCharge,
          quote.grandTotal,
          quote.appliedCoupon || '',
          cleanMethod,
          initialOrderStatus,
          cleanNotes || cleanInstructions,
          cleanInstructions,
          cleanCustLat,
          cleanCustLng,
          cleanLocationNote
        );

      const createdOrderId = Number(ins.lastInsertRowid);

      const insItem = db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, variant_id, product_name, weight_label,
          quantity, unit_price, discount_price, gst_percent, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const li of quote.lineItems) {
        insItem.run(
          createdOrderId,
          li.productId,
          li.variantId,
          li.productName,
          li.weightLabel,
          li.quantity,
          li.mrp,
          li.unitPrice,
          li.gstPercent,
          li.lineTotal
        );
      }

      if (cleanMethod === 'COD') {
        deductStockAndNotify(createdOrderId, orderNumber, quote.appliedCoupon || '');
        db.prepare(
          `INSERT INTO payments (order_id, user_id, amount, method, provider, status, notes)
           VALUES (?, ?, ?, 'COD', 'Cash on Delivery', 'Pending', 'Pay cash or UPI on delivery')`
        ).run(createdOrderId, req.user?.id ?? null, quote.grandTotal);
      }

      return createdOrderId;
    })();

    if (cleanMethod === 'COD') {
      const extraBits = [
        cleanInstructions ? `Note: ${cleanInstructions}` : '',
        cleanCustLat !== null && cleanCustLng !== null ? 'Live GPS attached' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      await dispatchNotification({
        recipientRole: 'owner',
        type: 'new_order',
        title: `New COD Order ${orderNumber}`,
        message: `${cleanName} (${cleanPhone}) ordered ₹${quote.grandTotal} · PIN ${cleanPin}${extraBits ? ` · ${extraBits}` : ''}`,
      });
      await dispatchNotification({
        recipientRole: 'customer',
        userId: req.user?.id ?? null,
        type: 'order_confirmed',
        title: `Order ${orderNumber} Confirmed`,
        message: `Your Cash on Delivery order of ₹${quote.grandTotal} is accepted and being packed.`,
        phoneForWhatsApp: cleanPhone,
      });
    }

    const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const createdItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

    res.status(201).json({ order: createdOrder, items: createdItems });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
  }
});

customerRouter.post('/payments/upi-direct/submit', optionalAuth, async (req: AuthedRequest, res) => {
  const { orderId, upiReference, upiReference2, paidToUpi, paymentSplitMode, partialUpiAmount } = req.body || {};
  const cleanRef = String(upiReference || '').trim();
  const cleanRef2 = String(upiReference2 || '').trim();
  const splitMode =
    paymentSplitMode === 'split2' || paymentSplitMode === 'partial_cod' ? paymentSplitMode : 'full';

  if (cleanRef.length < 8) {
    res.status(400).json({ error: 'Please enter a valid UPI UTR Reference ID (at least 8 characters).' });
    return;
  }
  if (splitMode === 'split2' && cleanRef2.length < 8) {
    res.status(400).json({ error: 'Please enter both UTR Reference IDs (at least 8 characters each) for split payment.' });
    return;
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(orderId)) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_name: string;
        customer_phone: string;
        total_amount: number;
        coupon_code: string;
        order_status: string;
        notes: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  let paidNow = order.total_amount;
  let codBalance = 0;
  if (splitMode === 'partial_cod') {
    paidNow = Number(Number(partialUpiAmount).toFixed(2));
    if (!Number.isFinite(paidNow) || paidNow <= 0 || paidNow >= order.total_amount) {
      res.status(400).json({
        error: `Partial UPI amount must be greater than ₹0 and less than total bill ₹${order.total_amount.toFixed(2)}.`,
      });
      return;
    }
    codBalance = Number((order.total_amount - paidNow).toFixed(2));
  }

  const settings = db.prepare('SELECT upi_id, backup_upi_id FROM store_settings WHERE id = 1').get() as
    | { upi_id: string; backup_upi_id?: string }
    | undefined;
  const requestedUpi = String(paidToUpi || '').trim();
  const storeUpiId =
    requestedUpi &&
    (requestedUpi === settings?.upi_id || (settings?.backup_upi_id && requestedUpi === settings.backup_upi_id))
      ? requestedUpi
      : settings?.upi_id || '9817041116@fam';

  const savedRefText =
    splitMode === 'split2'
      ? `${cleanRef} + ${cleanRef2} (2-Part Split)`
      : splitMode === 'partial_cod'
        ? `${cleanRef} (UPI ₹${paidNow.toFixed(2)} + COD ₹${codBalance.toFixed(2)})`
        : cleanRef;

  const extraOrderNote =
    splitMode === 'partial_cod'
      ? `Partial UPI ₹${paidNow.toFixed(2)} (UTR ${cleanRef}) + Balance ₹${codBalance.toFixed(2)} Cash on Delivery`
      : splitMode === 'split2'
        ? `Split UPI Payment in 2 parts: UTR1 ${cleanRef} & UTR2 ${cleanRef2}`
        : '';

  try {
    db.transaction(() => {
      if (order.order_status === 'Pending') {
        deductStockAndNotify(order.id, order.order_number, order.coupon_code || '');
      }
      const nextNotes = extraOrderNote
        ? order.notes
          ? `${order.notes} · ${extraOrderNote}`
          : extraOrderNote
        : order.notes;

      db.prepare(
        `UPDATE orders SET upi_reference = ?, order_status = 'Accepted', payment_status = 'Pending', notes = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(savedRefText, nextNotes, order.id);

      if (splitMode === 'partial_cod') {
        db.prepare(
          `INSERT INTO payments (order_id, user_id, amount, method, provider, gateway_payment_id, status, notes)
           VALUES (?, ?, ?, 'UPI_DIRECT', ?, ?, 'Pending Verification', ?)`
        ).run(
          order.id,
          order.user_id,
          paidNow,
          `Partial UPI (${storeUpiId})`,
          cleanRef,
          `Smaller UPI part paid now; collect ₹${codBalance.toFixed(2)} COD on delivery`
        );
        db.prepare(
          `INSERT INTO payments (order_id, user_id, amount, method, provider, status, notes)
           VALUES (?, ?, ?, 'COD', 'Balance on Delivery (COD)', 'Pending', ?)`
        ).run(order.id, order.user_id, codBalance, `Remaining cash/UPI on delivery after ₹${paidNow.toFixed(2)} advance`);
      } else {
        db.prepare(
          `INSERT INTO payments (order_id, user_id, amount, method, provider, gateway_payment_id, status, notes)
           VALUES (?, ?, ?, 'UPI_DIRECT', ?, ?, 'Pending Verification', ?)`
        ).run(
          order.id,
          order.user_id,
          order.total_amount,
          `UPI (${storeUpiId})`,
          savedRefText,
          splitMode === 'split2'
            ? `Customer split total across 2 smaller UPI payments to ${storeUpiId}`
            : `Customer submitted UPI UTR for ${storeUpiId}`
        );
      }
    })();

    await dispatchNotification({
      recipientRole: 'owner',
      type: 'upi_submitted',
      title: `UPI UTR Submitted · ${order.order_number}`,
      message:
        splitMode === 'partial_cod'
          ? `Verify ₹${paidNow.toFixed(2)} in ${storeUpiId} (UTR ${cleanRef}) + Collect ₹${codBalance.toFixed(2)} COD`
          : `Verify ₹${order.total_amount} in ${storeUpiId} · Ref: ${savedRefText}`,
    });
    await dispatchNotification({
      recipientRole: 'customer',
      userId: order.user_id,
      type: 'order_confirmed',
      title: `Order ${order.order_number} Received`,
      message:
        splitMode === 'partial_cod'
          ? `Received UPI UTR ${cleanRef} (₹${paidNow.toFixed(2)}). Remaining ₹${codBalance.toFixed(2)} payable on delivery.`
          : `UPI UTR ${savedRefText} submitted for ₹${order.total_amount}. Owner is verifying & packing your order.`,
      phoneForWhatsApp: order.customer_phone,
    });

    const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
    res.json({ submitted: true, order: updatedOrder, items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to process UPI submission.' });
  }
});

customerRouter.post('/payments/switch-to-cod', optionalAuth, async (req: AuthedRequest, res) => {
  const { orderId, customerPhone } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(orderId)) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_name: string;
        customer_phone: string;
        pincode: string;
        total_amount: number;
        coupon_code: string;
        payment_method: string;
        payment_status: string;
        order_status: string;
        notes: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const cleanPhone = String(customerPhone || req.user?.phone || '').replace(/\D/g, '').slice(-10);
  const ownsOrder =
    (req.user && (req.user.id === order.user_id || req.user.phone === order.customer_phone)) ||
    (cleanPhone.length === 10 && cleanPhone === order.customer_phone);

  if (!ownsOrder) {
    res.status(403).json({ error: 'Order mobile verification failed.' });
    return;
  }

  if (order.order_status !== 'Pending' || order.payment_status !== 'Pending') {
    res.status(400).json({ error: 'Only pending unpaid orders can be switched to Cash on Delivery.' });
    return;
  }

  try {
    db.transaction(() => {
      deductStockAndNotify(order.id, order.order_number, order.coupon_code || '');
      const nextNotes = order.notes ? `${order.notes} · Switched from UPI to COD` : 'Switched from UPI to COD';
      db.prepare(
        `UPDATE orders
         SET payment_method = 'COD', order_status = 'Accepted', payment_status = 'Pending',
             notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextNotes, order.id);

      db.prepare(
        `INSERT INTO payments (order_id, user_id, amount, method, provider, status, notes)
         VALUES (?, ?, ?, 'COD', 'Cash on Delivery', 'Pending', 'Switched from UPI because online payment could not complete')`
      ).run(order.id, order.user_id, order.total_amount);
    })();

    await dispatchNotification({
      recipientRole: 'owner',
      type: 'new_order',
      title: `New COD Order ${order.order_number} (Switched from UPI)`,
      message: `${order.customer_name} (${order.customer_phone}) ordered ₹${order.total_amount} · PIN ${order.pincode}`,
    });
    await dispatchNotification({
      recipientRole: 'customer',
      userId: order.user_id,
      type: 'order_confirmed',
      title: `Order ${order.order_number} Confirmed (COD)`,
      message: `Switched to Cash on Delivery (₹${order.total_amount}). Store is packing your groceries.`,
      phoneForWhatsApp: order.customer_phone,
    });

    const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
    res.json({ switched: true, order: updatedOrder, items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to switch order to COD.' });
  }
});

customerRouter.get('/customer/orders', requireAuth, (req: AuthedRequest, res) => {
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? OR customer_phone = ? ORDER BY id DESC')
    .all(req.user!.id, req.user!.phone) as Array<Record<string, unknown>>;

  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const feedbackStmt = db.prepare('SELECT * FROM order_feedback WHERE order_id = ? LIMIT 1');
  const enriched = orders.map((o) => ({
    ...o,
    items: itemsStmt.all(Number(o.id)),
    feedback: feedbackStmt.get(Number(o.id)) || null,
  }));
  res.json({ orders: enriched });
});

customerRouter.get('/orders/track/:orderNumber', (req, res) => {
  const orderNum = String(req.params.orderNumber || '').trim().toUpperCase();
  const order = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(orderNum) as
    | Record<string, unknown>
    | undefined;
  if (!order) {
    res.status(404).json({ error: `No order found with number ${orderNum}.` });
    return;
  }
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(Number(order.id));
  const feedback = db.prepare('SELECT * FROM order_feedback WHERE order_id = ? LIMIT 1').get(Number(order.id)) || null;
  const storeSettings = db.prepare('SELECT store_name, address, phone, gstin, upi_id FROM store_settings WHERE id = 1').get();
  res.json({ order: { ...order, items, feedback }, storeSettings });
});

customerRouter.put('/orders/track/:orderNumber/customer-location', optionalAuth, async (req: AuthedRequest, res) => {
  const orderNum = String(req.params.orderNumber || '').trim().toUpperCase();
  const { customerPhone, customerLat, customerLng, customerLocationNote, deliveryInstructions } = req.body || {};

  const order = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(orderNum) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_name: string;
        customer_phone: string;
        order_status: string;
        customer_location_note: string;
        delivery_instructions: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: `No order found with number ${orderNum}.` });
    return;
  }

  const cleanPhone = String(customerPhone || '').replace(/\D/g, '').slice(-10);
  const ownsOrder =
    (req.user && (req.user.id === order.user_id || req.user.phone === order.customer_phone)) ||
    (cleanPhone.length === 10 && cleanPhone === order.customer_phone);

  if (!ownsOrder) {
    res.status(403).json({ error: 'Please enter the 10-digit customer mobile number on this order to update live location.' });
    return;
  }

  if (order.order_status === 'Cancelled' || order.order_status === 'Delivered') {
    res.status(400).json({ error: `Cannot update live location for a ${order.order_status.toLowerCase()} order.` });
    return;
  }

  const parsedLat = Number(customerLat);
  const parsedLng = Number(customerLng);
  const hasCoords =
    customerLat !== null &&
    customerLat !== undefined &&
    customerLat !== '' &&
    customerLng !== null &&
    customerLng !== undefined &&
    customerLng !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const nextNote =
    customerLocationNote !== undefined ? String(customerLocationNote).trim().slice(0, 300) : order.customer_location_note;
  const nextInstructions =
    deliveryInstructions !== undefined ? String(deliveryInstructions).trim().slice(0, 500) : order.delivery_instructions;

  db.prepare(
    `UPDATE orders
     SET customer_lat = COALESCE(?, customer_lat),
         customer_lng = COALESCE(?, customer_lng),
         customer_location_note = ?,
         delivery_instructions = ?,
         notes = CASE WHEN ? != '' THEN ? ELSE notes END,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    hasCoords ? Number(parsedLat.toFixed(6)) : null,
    hasCoords ? Number(parsedLng.toFixed(6)) : null,
    nextNote,
    nextInstructions,
    nextInstructions,
    nextInstructions,
    order.id
  );

  if (hasCoords) {
    await dispatchNotification({
      recipientRole: 'owner',
      type: 'customer_location',
      title: `Customer Live GPS Updated · ${order.order_number}`,
      message: `${order.customer_name} (${order.customer_phone}) shared live location${nextNote ? `: ${nextNote}` : ''}.`,
    });
  }

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  res.json({ order: { ...(updated as object), items } });
});

customerRouter.get('/customer/payments', requireAuth, (req: AuthedRequest, res) => {
  const payments = db
    .prepare(
      `SELECT p.*, o.order_number, o.invoice_number
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.user_id = ? OR o.customer_phone = ?
       ORDER BY p.id DESC`
    )
    .all(req.user!.id, req.user!.phone);
  res.json({ payments });
});

customerRouter.post('/customer/reviews', optionalAuth, (req: AuthedRequest, res) => {
  const { productId, customerName, rating, comment } = req.body || {};
  const cleanName = String(customerName || req.user?.name || '').trim();
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const cleanComment = String(comment || '').trim();

  if (!productId || !cleanName || !cleanComment) {
    res.status(400).json({ error: 'Please provide your name, rating, and review comment.' });
    return;
  }

  const ins = db
    .prepare('INSERT INTO reviews (product_id, user_id, customer_name, rating, comment) VALUES (?, ?, ?, ?, ?)')
    .run(Number(productId), req.user?.id ?? null, cleanName, cleanRating, cleanComment);

  const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ review });
});

customerRouter.post('/orders/:orderNumber/delivered-feedback', optionalAuth, async (req: AuthedRequest, res) => {
  const orderNum = String(req.params.orderNumber || '').trim().toUpperCase();
  const {
    customerPhone,
    overallRating,
    deliveryRating,
    reviewComment,
    hasComplaint,
    complaintType,
    complaintMessage,
  } = req.body || {};

  const order = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(orderNum) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_name: string;
        customer_phone: string;
        order_status: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: `Order ${orderNum} not found.` });
    return;
  }
  if (order.order_status !== 'Delivered') {
    res.status(400).json({ error: 'Rating & complaint feedback is unlocked once the order status is Delivered.' });
    return;
  }

  const cleanPhone = String(customerPhone || req.user?.phone || '').replace(/\D/g, '').slice(-10);
  const ownsOrder =
    (req.user && (req.user.id === order.user_id || req.user.phone === order.customer_phone)) ||
    (cleanPhone.length === 10 && cleanPhone === order.customer_phone);

  if (!ownsOrder) {
    res.status(403).json({
      error: 'Please enter the 10-digit mobile number used on this order to submit your rating and complaint.',
    });
    return;
  }

  const cleanOverall = Math.min(5, Math.max(1, Math.round(Number(overallRating) || 0)));
  const cleanDelivery = Math.min(5, Math.max(1, Math.round(Number(deliveryRating || overallRating) || 0)));
  const cleanComment = String(reviewComment || '').trim();
  const reportComplaint = Boolean(hasComplaint);
  const cleanCompType = String(complaintType || 'Delivery Issue').trim();
  const cleanCompMsg = String(complaintMessage || '').trim();

  if (!overallRating || cleanOverall < 1 || cleanOverall > 5) {
    res.status(400).json({ error: 'Please select a star rating (1 to 5) for your delivered order.' });
    return;
  }
  if (cleanComment.length < 3) {
    res.status(400).json({ error: 'Please write a short review/comment about your order.' });
    return;
  }
  if (reportComplaint && cleanCompMsg.length < 5) {
    res.status(400).json({ error: 'Please describe your complaint or missing/damaged item details.' });
    return;
  }

  const result = db.transaction(() => {
    const existingFeedback = db.prepare('SELECT * FROM order_feedback WHERE order_id = ?').get(order.id) as
      | { id: number; complaint_id: number | null }
      | undefined;

    let complaintId: number | null = existingFeedback?.complaint_id ?? null;

    if (reportComplaint) {
      if (complaintId) {
        db.prepare(
          `UPDATE complaints SET type = ?, message = ?, status = 'Open', updated_at = datetime('now') WHERE id = ?`
        ).run(cleanCompType, `[Order ${order.order_number}] ${cleanCompMsg}`, complaintId);
      } else {
        const compIns = db
          .prepare(
            `INSERT INTO complaints (user_id, order_id, customer_name, customer_phone, type, message, status)
             VALUES (?, ?, ?, ?, ?, ?, 'Open')`
          )
          .run(
            order.user_id ?? req.user?.id ?? null,
            order.id,
            order.customer_name,
            order.customer_phone,
            cleanCompType,
            `[Order ${order.order_number}] ${cleanCompMsg}`
          );
        complaintId = Number(compIns.lastInsertRowid);
      }
    }

    if (existingFeedback) {
      db.prepare(
        `UPDATE order_feedback
         SET overall_rating = ?, delivery_rating = ?, review_comment = ?,
             has_complaint = ?, complaint_type = ?, complaint_message = ?, complaint_id = ?
         WHERE id = ?`
      ).run(
        cleanOverall,
        cleanDelivery,
        cleanComment,
        reportComplaint ? 1 : 0,
        reportComplaint ? cleanCompType : '',
        reportComplaint ? cleanCompMsg : '',
        complaintId,
        existingFeedback.id
      );
    } else {
      db.prepare(
        `INSERT INTO order_feedback (
          order_id, user_id, customer_name, customer_phone, overall_rating, delivery_rating,
          review_comment, has_complaint, complaint_type, complaint_message, complaint_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        order.id,
        order.user_id ?? req.user?.id ?? null,
        order.customer_name,
        order.customer_phone,
        cleanOverall,
        cleanDelivery,
        cleanComment,
        reportComplaint ? 1 : 0,
        reportComplaint ? cleanCompType : '',
        reportComplaint ? cleanCompMsg : '',
        complaintId
      );

      // Publish product review for ordered items on first feedback submission
      const orderProducts = db
        .prepare('SELECT DISTINCT product_id FROM order_items WHERE order_id = ?')
        .all(order.id) as Array<{ product_id: number }>;
      const insRev = db.prepare(
        'INSERT INTO reviews (product_id, user_id, customer_name, rating, comment) VALUES (?, ?, ?, ?, ?)'
      );
      for (const p of orderProducts) {
        insRev.run(p.product_id, order.user_id ?? req.user?.id ?? null, order.customer_name, cleanOverall, cleanComment);
      }
    }

    return {
      feedback: db.prepare('SELECT * FROM order_feedback WHERE order_id = ?').get(order.id),
      complaintId,
    };
  })();

  await dispatchNotification({
    recipientRole: 'owner',
    type: reportComplaint ? 'complaint' : 'order_rating',
    title: reportComplaint
      ? `Delivered Order Complaint · ${order.order_number}`
      : `Delivered Order Rated ${cleanOverall}/5 ★ · ${order.order_number}`,
    message: reportComplaint
      ? `${order.customer_name} (${order.customer_phone}) rated ${cleanOverall}/5 & reported ${cleanCompType}: ${cleanCompMsg}`
      : `${order.customer_name} rated Order ${cleanOverall}/5 ★ (Delivery ${cleanDelivery}/5 ★): "${cleanComment}"`,
  });

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  res.status(201).json({
    feedback: result.feedback,
    order: { ...(updatedOrder as object), items, feedback: result.feedback },
  });
});

customerRouter.get('/customer/complaints', requireAuth, (req: AuthedRequest, res) => {
  const complaints = db
    .prepare(
      `SELECT c.*, o.order_number
       FROM complaints c
       LEFT JOIN orders o ON o.id = c.order_id
       WHERE c.user_id = ? OR c.customer_phone = ?
       ORDER BY c.id DESC`
    )
    .all(req.user!.id, req.user!.phone);
  res.json({ complaints });
});

customerRouter.post('/customer/complaints', optionalAuth, async (req: AuthedRequest, res) => {
  const { orderId, orderNumber, customerName, customerPhone, type, message } = req.body || {};
  const cleanName = String(customerName || req.user?.name || '').trim();
  const cleanPhone = String(customerPhone || req.user?.phone || '').replace(/\D/g, '').slice(-10);
  const cleanType = String(type || 'Delivery Issue').trim();
  const cleanMsg = String(message || '').trim();

  if (!cleanName || cleanPhone.length !== 10 || !cleanMsg) {
    res.status(400).json({ error: 'Please enter your name, 10-digit phone number, and issue description.' });
    return;
  }

  let resolvedOrderId = orderId ? Number(orderId) : null;
  if (!resolvedOrderId && orderNumber) {
    const foundOrder = db
      .prepare('SELECT id FROM orders WHERE UPPER(order_number) = ?')
      .get(String(orderNumber).trim().toUpperCase()) as { id: number } | undefined;
    if (foundOrder) resolvedOrderId = foundOrder.id;
  }

  const ins = db
    .prepare(
      `INSERT INTO complaints (user_id, order_id, customer_name, customer_phone, type, message, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Open')`
    )
    .run(req.user?.id ?? null, resolvedOrderId, cleanName, cleanPhone, cleanType, cleanMsg);

  await dispatchNotification({
    recipientRole: 'owner',
    type: 'complaint',
    title: `New Complaint: ${cleanType}`,
    message: `${cleanName} (${cleanPhone}): ${cleanMsg}`,
  });

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ complaint });
});

customerRouter.get('/customer/notifications', requireAuth, (req: AuthedRequest, res) => {
  const notifications = db
    .prepare(
      `SELECT * FROM notifications WHERE recipient_role = 'customer' AND user_id = ? ORDER BY id DESC LIMIT 30`
    )
    .all(req.user!.id);
  res.json({ notifications });
});

customerRouter.post('/customer/notifications/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE recipient_role = 'customer' AND user_id = ?`).run(req.user!.id);
  res.json({ success: true });
});
