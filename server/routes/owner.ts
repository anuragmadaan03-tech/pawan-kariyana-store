import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import JSZip from 'jszip';
import { type AuthedRequest, logAudit, requireOwner } from '../auth.ts';
import { db } from '../db.ts';
import { analyzePurchaseInvoice } from '../services/billScanner.ts';
import { computeStoreLiveStatus, dispatchNotification } from '../services/storeLogic.ts';

export const ownerRouter = Router();

// Every route under /api/owner requires verified owner role
ownerRouter.use('/owner', requireOwner);

ownerRouter.get('/owner/overview', (_req, res) => {
  const todayStats = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN order_status != 'Cancelled' THEN total_amount ELSE 0 END), 0) as today_sales,
         COUNT(*) as today_orders
       FROM orders WHERE date(created_at, 'localtime') = date('now', 'localtime')`
    )
    .get() as { today_sales: number; today_orders: number };

  const monthlyStats = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN order_status != 'Cancelled' THEN total_amount ELSE 0 END), 0) as monthly_sales,
         COUNT(*) as total_orders,
         SUM(CASE WHEN order_status = 'Pending' THEN 1 ELSE 0 END) as pending_orders,
         SUM(CASE WHEN order_status IN ('Accepted', 'Processing', 'Out for Delivery') THEN 1 ELSE 0 END) as active_orders,
         SUM(CASE WHEN order_status = 'Delivered' THEN 1 ELSE 0 END) as completed_orders,
         SUM(CASE WHEN order_status = 'Cancelled' THEN 1 ELSE 0 END) as cancelled_orders
       FROM orders`
    )
    .get() as {
    monthly_sales: number;
    total_orders: number;
    pending_orders: number;
    active_orders: number;
    completed_orders: number;
    cancelled_orders: number;
  };

  const inventoryStats = db
    .prepare(
      `SELECT
         COUNT(DISTINCT p.id) as total_products,
         SUM(CASE WHEN pv.stock_qty > 0 AND pv.stock_qty <= pv.low_stock_threshold THEN 1 ELSE 0 END) as low_stock_count,
         SUM(CASE WHEN pv.stock_qty = 0 THEN 1 ELSE 0 END) as out_of_stock_count,
         COALESCE(SUM(pv.stock_qty * pv.purchase_price), 0) as inventory_value
       FROM products p
       JOIN product_variants pv ON pv.product_id = p.id
       WHERE p.is_active = 1`
    )
    .get() as {
    total_products: number;
    low_stock_count: number;
    out_of_stock_count: number;
    inventory_value: number;
  };

  const purchaseStats = db
    .prepare(`SELECT COALESCE(SUM(total_amount), 0) as purchase_expenses FROM purchase_invoices`)
    .get() as { purchase_expenses: number };

  // Estimated profit from non-cancelled order items using variant purchase prices
  const profitRow = db
    .prepare(
      `SELECT COALESCE(SUM(oi.line_total - (pv.purchase_price * oi.quantity)), 0) as estimated_profit
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN product_variants pv ON pv.id = oi.variant_id
       WHERE o.order_status != 'Cancelled'`
    )
    .get() as { estimated_profit: number };

  const recentOrders = db
    .prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 10')
    .all() as Array<Record<string, unknown>>;

  const unreadNotifications = (
    db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE recipient_role = 'owner' AND is_read = 0`).get() as {
      c: number;
    }
  ).c;

  const liveStatus = computeStoreLiveStatus();

  res.json({
    kpis: {
      todaySales: Number(todayStats.today_sales || 0),
      todayOrders: Number(todayStats.today_orders || 0),
      monthlySales: Number(monthlyStats.monthly_sales || 0),
      totalOrders: Number(monthlyStats.total_orders || 0),
      pendingOrders: Number(monthlyStats.pending_orders || 0),
      activeOrders: Number(monthlyStats.active_orders || 0),
      completedOrders: Number(monthlyStats.completed_orders || 0),
      cancelledOrders: Number(monthlyStats.cancelled_orders || 0),
      totalProducts: Number(inventoryStats.total_products || 0),
      lowStockCount: Number(inventoryStats.low_stock_count || 0),
      outOfStockCount: Number(inventoryStats.out_of_stock_count || 0),
      inventoryValue: Number(inventoryStats.inventory_value || 0),
      purchaseExpenses: Number(purchaseStats.purchase_expenses || 0),
      estimatedProfit: Number((profitRow.estimated_profit || 0).toFixed(2)),
      unreadNotifications,
    },
    recentOrders,
    liveStatus,
  });
});

// Store open/close switch ONLY in owner hand + timings & website settings
ownerRouter.put('/owner/store-status', (req: AuthedRequest, res) => {
  const {
    isOpen,
    onlineOrdersPaused,
    openingTime,
    closingTime,
    weeklyHoliday,
    sundayStatus,
    specialNotice,
    storeName,
    tagline,
    phone,
    whatsappNumber,
    upiId,
    backupUpiId,
    primaryQrImage,
    backupQrImage,
    address,
    storeLat,
    storeLng,
    gstin,
  } = req.body || {};

  const current = db.prepare('SELECT * FROM store_settings WHERE id = 1').get() as Record<string, unknown>;

  const nextOpen = typeof isOpen === 'boolean' ? (isOpen ? 1 : 0) : Number(current.is_open);
  const nextPaused =
    typeof onlineOrdersPaused === 'boolean' ? (onlineOrdersPaused ? 1 : 0) : Number(current.online_orders_paused);

  const nextStoreName = String(storeName ?? current.store_name).trim();
  const nextAddress = String(address ?? current.address).trim();
  const nextPhone = String(phone ?? current.phone).trim();
  if (!nextStoreName || !nextAddress || !nextPhone) {
    res.status(400).json({ error: 'Store name, phone number, and address cannot be empty.' });
    return;
  }

  const parsedStoreLat = storeLat !== undefined && storeLat !== null && storeLat !== '' ? Number(storeLat) : Number(current.store_lat ?? 29.8012);
  const parsedStoreLng = storeLng !== undefined && storeLng !== null && storeLng !== '' ? Number(storeLng) : Number(current.store_lng ?? 76.4118);
  const validStoreLat =
    Number.isFinite(parsedStoreLat) && parsedStoreLat >= -90 && parsedStoreLat <= 90
      ? Number(parsedStoreLat.toFixed(6))
      : Number(current.store_lat ?? 29.8012);
  const validStoreLng =
    Number.isFinite(parsedStoreLng) && parsedStoreLng >= -180 && parsedStoreLng <= 180
      ? Number(parsedStoreLng.toFixed(6))
      : Number(current.store_lng ?? 76.4118);

  db.prepare(
    `UPDATE store_settings SET
       store_name = ?, tagline = ?, phone = ?, whatsapp_number = ?, upi_id = ?,
       backup_upi_id = ?, primary_qr_image = ?, backup_qr_image = ?,
       address = ?, store_lat = ?, store_lng = ?, gstin = ?,
       is_open = ?, online_orders_paused = ?, opening_time = ?, closing_time = ?,
       weekly_holiday = ?, sunday_status = ?, special_notice = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    nextStoreName,
    String(tagline ?? current.tagline).trim(),
    nextPhone,
    String(whatsappNumber ?? current.whatsapp_number).trim(),
    String(upiId ?? current.upi_id).trim(),
    String(backupUpiId ?? current.backup_upi_id ?? '').trim(),
    String(primaryQrImage ?? current.primary_qr_image ?? '').trim(),
    String(backupQrImage ?? current.backup_qr_image ?? '').trim(),
    nextAddress,
    validStoreLat,
    validStoreLng,
    String(gstin ?? current.gstin).trim(),
    nextOpen,
    nextPaused,
    openingTime ?? current.opening_time,
    closingTime ?? current.closing_time,
    weeklyHoliday ?? current.weekly_holiday,
    sundayStatus ?? current.sunday_status,
    String(specialNotice ?? current.special_notice).trim()
  );

  logAudit(
    'owner',
    req.user!.name,
    'UPDATE_STORE_SETTINGS',
    'store_settings',
    1,
    `Store open=${nextOpen === 1}, paused=${nextPaused === 1}, hours=${openingTime ?? current.opening_time}-${closingTime ?? current.closing_time}`
  );

  res.json({ liveStatus: computeStoreLiveStatus() });
});

// Holidays management
ownerRouter.get('/owner/holidays', (_req, res) => {
  const holidays = db.prepare('SELECT * FROM holidays ORDER BY date ASC').all();
  res.json({ holidays });
});

ownerRouter.post('/owner/holidays', (req: AuthedRequest, res) => {
  const { date, title, type, specialOpeningTime, specialClosingTime, isClosed } = req.body || {};
  if (!date || !title) {
    res.status(400).json({ error: 'Holiday date and title are required.' });
    return;
  }
  const ins = db
    .prepare(
      `INSERT INTO holidays (date, title, type, special_opening_time, special_closing_time, is_closed)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(date),
      String(title).trim(),
      type === 'festival' ? 'festival' : 'special',
      String(specialOpeningTime || ''),
      String(specialClosingTime || ''),
      isClosed === false ? 0 : 1
    );

  logAudit('owner', req.user!.name, 'ADD_HOLIDAY', 'holiday', Number(ins.lastInsertRowid), `${date}: ${title}`);
  res.status(201).json({ holiday: db.prepare('SELECT * FROM holidays WHERE id = ?').get(Number(ins.lastInsertRowid)) });
});

ownerRouter.delete('/owner/holidays/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM holidays WHERE id = ?').run(Number(req.params.id));
  logAudit('owner', req.user!.name, 'DELETE_HOLIDAY', 'holiday', req.params.id, 'Removed holiday');
  res.json({ success: true });
});

// Categories management
ownerRouter.get('/owner/categories', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.*, COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       WHERE c.is_active = 1
       GROUP BY c.id ORDER BY c.sort_order ASC, c.id ASC`
    )
    .all();
  res.json({ categories });
});

ownerRouter.post('/owner/categories', (req: AuthedRequest, res) => {
  const { name, description, sortOrder } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const ins = db
    .prepare('INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)')
    .run(cleanName, `${slug}-${Date.now().toString().slice(-3)}`, String(description || ''), Number(sortOrder) || 10);

  logAudit('owner', req.user!.name, 'CREATE_CATEGORY', 'category', Number(ins.lastInsertRowid), cleanName);
  res.status(201).json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(ins.lastInsertRowid)) });
});

ownerRouter.put('/owner/categories/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { name, description, sortOrder, isActive } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    res.status(400).json({ error: 'Category name cannot be empty.' });
    return;
  }
  db.prepare('UPDATE categories SET name = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?').run(
    cleanName,
    String(description || '').trim(),
    Number(sortOrder) || 0,
    isActive === false ? 0 : 1,
    id
  );
  logAudit('owner', req.user!.name, 'UPDATE_CATEGORY', 'category', id, cleanName);
  res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
});

ownerRouter.delete('/owner/categories/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const used = (db.prepare('SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1').get(id) as { c: number }).c;
  if (used > 0) {
    res.status(400).json({ error: 'Cannot delete a category that still has active products.' });
    return;
  }
  db.prepare('UPDATE categories SET is_active = 0 WHERE id = ?').run(id);
  res.json({ success: true });
});

// Product & Variant Management (includes purchase prices for owner!)
ownerRouter.get('/owner/products', (_req, res) => {
  const products = db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1
       ORDER BY p.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const variantsStmt = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY selling_price ASC');
  res.json({
    products: products.map((p) => ({
      ...p,
      variants: variantsStmt.all(Number(p.id)),
    })),
  });
});

ownerRouter.post('/owner/products', (req: AuthedRequest, res) => {
  const {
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
    variants,
  } = req.body || {};

  const cleanName = String(name || '').trim();
  if (!cleanName || !categoryId || !Array.isArray(variants) || variants.length === 0) {
    res.status(400).json({ error: 'Product name, category, and at least one weight variant are required.' });
    return;
  }

  const productId = db.transaction(() => {
    const ins = db
      .prepare(
        `INSERT INTO products (
          name, brand, category_id, description, image_url, gst_percent, expiry_date,
          is_featured, is_bestseller, is_special_offer, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        cleanName,
        String(brand || '').trim(),
        Number(categoryId),
        String(description || '').trim(),
        String(imageUrl || '').trim(),
        Number(gstPercent) || 0,
        String(expiryDate || '').trim(),
        isFeatured ? 1 : 0,
        isBestseller ? 1 : 0,
        isSpecialOffer ? 1 : 0
      );

    const pid = Number(ins.lastInsertRowid);
    const insVar = db.prepare(
      `INSERT INTO product_variants (
        product_id, weight_label, sku, purchase_price, selling_price, discount_price, stock_qty, low_stock_threshold
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const v of variants) {
      const vRes = insVar.run(
        pid,
        String(v.weightLabel || '1kg').trim(),
        String(v.sku || '').trim(),
        Number(v.purchasePrice) || 0,
        Number(v.sellingPrice) || 0,
        v.discountPrice ? Number(v.discountPrice) : null,
        Math.max(0, Math.round(Number(v.stockQty) || 0)),
        Math.max(1, Math.round(Number(v.lowStockThreshold) || 10))
      );
      if (Number(v.stockQty) > 0) {
        db.prepare(
          `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
           VALUES (?, ?, ?, 'Initial Stock', 'Manual Add')`
        ).run(pid, Number(vRes.lastInsertRowid), Math.round(Number(v.stockQty)));
      }
    }

    return pid;
  })();

  logAudit('owner', req.user!.name, 'CREATE_PRODUCT', 'product', productId, cleanName);
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  const savedVariants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(productId);
  res.status(201).json({ product: { ...(product as object), variants: savedVariants } });
});

// Fast Bulk Product Add (Grid / Paste List / Starter Templates)
ownerRouter.post('/owner/products/bulk', (req: AuthedRequest, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Add at least one product row to save.' });
    return;
  }

  const validItems = items.filter(
    (it) => it && String(it.name || '').trim().length >= 2 && Number(it.sellingPrice) > 0
  );
  if (validItems.length === 0) {
    res.status(400).json({ error: 'Every product needs a valid Name and Selling Price (> ₹0).' });
    return;
  }

  const defaultCat = db
    .prepare('SELECT id FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC LIMIT 1')
    .get() as { id: number } | undefined;
  const fallbackCategoryId = defaultCat?.id || 1;

  const createdIds = db.transaction(() => {
    const insProd = db.prepare(
      `INSERT INTO products (
        name, brand, category_id, description, image_url, gst_percent, expiry_date,
        is_featured, is_bestseller, is_special_offer, is_active
      ) VALUES (?, ?, ?, ?, '', ?, '', 0, 0, 0, 1)`
    );
    const insVar = db.prepare(
      `INSERT INTO product_variants (
        product_id, weight_label, sku, purchase_price, selling_price, discount_price, stock_qty, low_stock_threshold
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 10)`
    );
    const insLedger = db.prepare(
      `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
       VALUES (?, ?, ?, 'Initial Stock', 'Quick Bulk Add')`
    );

    const ids: number[] = [];
    for (const item of validItems) {
      const cleanName = String(item.name).trim();
      const catId = Number(item.categoryId) || fallbackCategoryId;
      const sellingPrice = Math.max(1, Number(item.sellingPrice));
      const purchasePrice = Math.max(0, Number(item.purchasePrice) || Math.round(sellingPrice * 0.85));
      const discountPrice =
        item.discountPrice && Number(item.discountPrice) > 0 && Number(item.discountPrice) < sellingPrice
          ? Number(item.discountPrice)
          : null;
      const stockQty = Math.max(0, Math.round(Number(item.stockQty) || 0));
      const weightLabel = String(item.weightLabel || '1kg').trim() || '1kg';

      const pRes = insProd.run(
        cleanName,
        String(item.brand || '').trim(),
        catId,
        String(item.description || '').trim(),
        Math.max(0, Number(item.gstPercent) || 0)
      );
      const pid = Number(pRes.lastInsertRowid);
      const vRes = insVar.run(
        pid,
        weightLabel,
        `QK-${pid}`,
        purchasePrice,
        sellingPrice,
        discountPrice,
        stockQty
      );
      if (stockQty > 0) {
        insLedger.run(pid, Number(vRes.lastInsertRowid), stockQty);
      }
      ids.push(pid);
    }
    return ids;
  })();

  logAudit(
    'owner',
    req.user!.name,
    'BULK_CREATE_PRODUCTS',
    'product',
    createdIds.length,
    `Quick-added ${createdIds.length} products`
  );
  res.status(201).json({ success: true, createdCount: createdIds.length, createdIds });
});

ownerRouter.put('/owner/products/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const {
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
    variants,
  } = req.body || {};

  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE products SET
         name = ?, brand = ?, category_id = ?, description = ?, image_url = ?, gst_percent = ?,
         expiry_date = ?, is_featured = ?, is_bestseller = ?, is_special_offer = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(name || '').trim(),
      String(brand || '').trim(),
      Number(categoryId),
      String(description || '').trim(),
      String(imageUrl || '').trim(),
      Number(gstPercent) || 0,
      String(expiryDate || '').trim(),
      isFeatured ? 1 : 0,
      isBestseller ? 1 : 0,
      isSpecialOffer ? 1 : 0,
      id
    );

    if (Array.isArray(variants)) {
      const keepIds: number[] = [];
      for (const v of variants) {
        if (v.id) {
          keepIds.push(Number(v.id));
          db.prepare(
            `UPDATE product_variants SET
               weight_label = ?, sku = ?, purchase_price = ?, selling_price = ?, discount_price = ?,
               stock_qty = ?, low_stock_threshold = ?
             WHERE id = ? AND product_id = ?`
          ).run(
            String(v.weightLabel || '1kg').trim(),
            String(v.sku || '').trim(),
            Number(v.purchasePrice) || 0,
            Number(v.sellingPrice) || 0,
            v.discountPrice ? Number(v.discountPrice) : null,
            Math.max(0, Math.round(Number(v.stockQty) || 0)),
            Math.max(1, Math.round(Number(v.lowStockThreshold) || 10)),
            Number(v.id),
            id
          );
        } else {
          const ins = db
            .prepare(
              `INSERT INTO product_variants (
                product_id, weight_label, sku, purchase_price, selling_price, discount_price, stock_qty, low_stock_threshold
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              id,
              String(v.weightLabel || '1kg').trim(),
              String(v.sku || '').trim(),
              Number(v.purchasePrice) || 0,
              Number(v.sellingPrice) || 0,
              v.discountPrice ? Number(v.discountPrice) : null,
              Math.max(0, Math.round(Number(v.stockQty) || 0)),
              Math.max(1, Math.round(Number(v.lowStockThreshold) || 10))
            );
          keepIds.push(Number(ins.lastInsertRowid));
        }
      }
      if (keepIds.length > 0) {
        const placeholders = keepIds.map(() => '?').join(',');
        db.prepare(`DELETE FROM product_variants WHERE product_id = ? AND id NOT IN (${placeholders})`).run(
          id,
          ...keepIds
        );
      }
    }
  })();

  logAudit('owner', req.user!.name, 'UPDATE_PRODUCT', 'product', id, String(name || ''));
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  const savedVariants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(id);
  res.json({ product: { ...(product as object), variants: savedVariants } });
});

ownerRouter.delete('/owner/products/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare(`UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?`).run(id);
  logAudit('owner', req.user!.name, 'DELETE_PRODUCT', 'product', id, 'Soft-deleted product');
  res.json({ success: true });
});

// Price Management (individual, bulk percentage/fixed, + history)
ownerRouter.get('/owner/price-history', (_req, res) => {
  const history = db.prepare('SELECT * FROM price_history ORDER BY id DESC LIMIT 100').all();
  res.json({ history });
});

ownerRouter.post('/owner/prices/bulk-update', (req: AuthedRequest, res) => {
  const { updates, reason } = req.body || {};
  // updates: [{ variantId, newSellingPrice, newDiscountPrice }]
  if (!Array.isArray(updates) || updates.length === 0) {
    res.status(400).json({ error: 'No price updates provided.' });
    return;
  }

  db.transaction(() => {
    for (const u of updates) {
      const row = db
        .prepare(
          `SELECT pv.*, p.name as product_name FROM product_variants pv JOIN products p ON p.id = pv.product_id WHERE pv.id = ?`
        )
        .get(Number(u.variantId)) as
        | {
            id: number;
            product_id: number;
            product_name: string;
            weight_label: string;
            selling_price: number;
            discount_price: number | null;
          }
        | undefined;
      if (!row) continue;

      const newSell = Math.max(1, Number(u.newSellingPrice));
      const newDisc = u.newDiscountPrice && Number(u.newDiscountPrice) > 0 ? Number(u.newDiscountPrice) : null;

      db.prepare('UPDATE product_variants SET selling_price = ?, discount_price = ? WHERE id = ?').run(
        newSell,
        newDisc,
        row.id
      );

      db.prepare(
        `INSERT INTO price_history (
          product_id, variant_id, product_name, weight_label,
          old_selling_price, new_selling_price, old_discount_price, new_discount_price, reason, changed_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        row.product_id,
        row.id,
        row.product_name,
        row.weight_label,
        row.selling_price,
        newSell,
        row.discount_price,
        newDisc,
        String(reason || 'Owner price update'),
        req.user!.name
      );
    }
  })();

  logAudit('owner', req.user!.name, 'UPDATE_PRICES', 'product_variants', updates.length, String(reason || 'Bulk price update'));
  res.json({ success: true, updatedCount: updates.length });
});

// Stock & Inventory Management
ownerRouter.get('/owner/inventory', (_req, res) => {
  const items = db
    .prepare(
      `SELECT pv.*, p.name as product_name, p.brand, p.expiry_date, c.name as category_name
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1
       ORDER BY pv.stock_qty ASC, p.name ASC`
    )
    .all();
  const ledger = db
    .prepare(
      `SELECT sl.*, p.name as product_name, pv.weight_label
       FROM stock_ledger sl
       JOIN products p ON p.id = sl.product_id
       JOIN product_variants pv ON pv.id = sl.variant_id
       ORDER BY sl.id DESC LIMIT 60`
    )
    .all();

  res.json({ items, ledger });
});

ownerRouter.post('/owner/inventory/adjust', (req: AuthedRequest, res) => {
  const { variantId, newStockQty, reason } = req.body || {};
  const row = db
    .prepare('SELECT id, product_id, stock_qty FROM product_variants WHERE id = ?')
    .get(Number(variantId)) as { id: number; product_id: number; stock_qty: number } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Product variant not found.' });
    return;
  }

  const targetQty = Math.max(0, Math.round(Number(newStockQty)));
  const delta = targetQty - row.stock_qty;

  db.transaction(() => {
    db.prepare('UPDATE product_variants SET stock_qty = ? WHERE id = ?').run(targetQty, row.id);
    db.prepare(
      `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
       VALUES (?, ?, ?, 'Manual Adjustment', ?)`
    ).run(row.product_id, row.id, delta, String(reason || 'Owner stock count'));
  })();

  logAudit('owner', req.user!.name, 'ADJUST_STOCK', 'product_variant', row.id, `${row.stock_qty} -> ${targetQty}`);
  res.json({ success: true, stockQty: targetQty });
});

// Smart AI Purchase Bill Scanner
ownerRouter.post('/owner/bill-scanner/analyze', async (req, res) => {
  const { fileBase64, mimeType } = req.body || {};
  if (!fileBase64) {
    res.status(400).json({ error: 'Please capture or upload an invoice image or PDF.' });
    return;
  }

  try {
    const result = await analyzePurchaseInvoice(String(fileBase64), String(mimeType || 'image/jpeg'));
    res.json({ scanResult: result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to analyze purchase invoice.' });
  }
});

ownerRouter.post('/owner/bill-scanner/approve', (req: AuthedRequest, res) => {
  const { supplierName, invoiceNumber, invoiceDate, subtotal, gstTotal, discountTotal, totalAmount, items } =
    req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'No bill items provided for approval.' });
    return;
  }

  const includedItems = items.filter((item) => item && item.included !== false);
  if (includedItems.length === 0) {
    res.status(400).json({ error: 'Select at least one bill item to approve and update inventory.' });
    return;
  }

  const result = db.transaction(() => {
    const invIns = db
      .prepare(
        `INSERT INTO purchase_invoices (
          supplier_name, invoice_number, invoice_date, subtotal, gst_total, discount_total, total_amount,
          extracted_json, status, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Approved & Stock Updated', ?)`
      )
      .run(
        String(supplierName || 'Wholesaler').trim(),
        String(invoiceNumber || `PUR-${Date.now().toString().slice(-6)}`).trim(),
        String(invoiceDate || new Date().toISOString().slice(0, 10)).trim(),
        Number(subtotal) || 0,
        Number(gstTotal) || 0,
        Number(discountTotal) || 0,
        Number(totalAmount) || 0,
        JSON.stringify(includedItems),
        req.user!.name
      );

    const invoiceId = Number(invIns.lastInsertRowid);
    const defaultCategory = db.prepare('SELECT id FROM categories WHERE is_active = 1 ORDER BY id ASC LIMIT 1').get() as {
      id: number;
    };

    let updatedCount = 0;
    let createdCount = 0;

    for (const item of includedItems) {
      const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
      const purchaseRate = Math.max(0, Number(item.purchaseRate) || 0);
      const gstPercent = Number(item.gstPercent) || 0;
      const discountAmount = Number(item.discountAmount) || 0;
      const lineTotal = Number(item.lineTotal) || Number((qty * purchaseRate - discountAmount).toFixed(2));
      const weightLabel = String(item.weightLabel || '1kg').trim();
      const itemName = String(item.extractedName || 'New Grocery Item').trim();

      if (item.actionType === 'update_existing' && item.matchedVariantId) {
        const variant = db
          .prepare('SELECT id, product_id, stock_qty FROM product_variants WHERE id = ?')
          .get(Number(item.matchedVariantId)) as { id: number; product_id: number; stock_qty: number } | undefined;

        if (variant) {
          db.prepare('UPDATE product_variants SET stock_qty = stock_qty + ?, purchase_price = ? WHERE id = ?').run(
            qty,
            purchaseRate,
            variant.id
          );
          db.prepare(
            `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
             VALUES (?, ?, ?, 'Purchase Bill', ?)`
          ).run(variant.product_id, variant.id, qty, String(invoiceNumber || invoiceId));

          db.prepare(
            `INSERT INTO purchase_invoice_items (
              invoice_id, matched_product_id, matched_variant_id, extracted_name, weight_label,
              quantity, purchase_rate, gst_percent, discount_amount, line_total, action_taken
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'stock_updated')`
          ).run(
            invoiceId,
            variant.product_id,
            variant.id,
            itemName,
            weightLabel,
            qty,
            purchaseRate,
            gstPercent,
            discountAmount,
            lineTotal
          );
          updatedCount++;
          continue;
        }
      }

      // Resolve category: explicit categoryId -> exact category name -> keyword fallback
      let resolvedCatId: number | null = null;
      if (item.categoryId) {
        const byId = db
          .prepare('SELECT id FROM categories WHERE id = ? AND is_active = 1 LIMIT 1')
          .get(Number(item.categoryId)) as { id: number } | undefined;
        if (byId) resolvedCatId = byId.id;
      }
      if (!resolvedCatId && item.categorySuggestion) {
        const catSuggestion = String(item.categorySuggestion).trim().toLowerCase();
        const exactCat = db
          .prepare('SELECT id FROM categories WHERE LOWER(name) = ? AND is_active = 1 LIMIT 1')
          .get(catSuggestion) as { id: number } | undefined;
        if (exactCat) {
          resolvedCatId = exactCat.id;
        } else {
          const firstWord = catSuggestion.split(/\s+/)[0] || '';
          if (firstWord) {
            const likeCat = db
              .prepare('SELECT id FROM categories WHERE LOWER(name) LIKE ? AND is_active = 1 LIMIT 1')
              .get(`%${firstWord}%`) as { id: number } | undefined;
            if (likeCat) resolvedCatId = likeCat.id;
          }
        }
      }

      const prodRes = db
        .prepare(
          `INSERT INTO products (name, brand, category_id, description, image_url, gst_percent, is_active)
           VALUES (?, ?, ?, ?, '', ?, 1)`
        )
        .run(
          itemName,
          String(item.brand || '').trim(),
          resolvedCatId || defaultCategory.id,
          `Added from wholesaler invoice ${invoiceNumber || ''}`.trim(),
          gstPercent
        );
      const newProductId = Number(prodRes.lastInsertRowid);
      const sellingPrice = Math.max(purchaseRate, Number(item.suggestedSellingPrice) || Math.ceil(purchaseRate * 1.18));

      const varRes = db
        .prepare(
          `INSERT INTO product_variants (
            product_id, weight_label, sku, purchase_price, selling_price, discount_price, stock_qty, low_stock_threshold
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, 10)`
        )
        .run(newProductId, weightLabel, `NEW-${newProductId}`, purchaseRate, sellingPrice, qty);
      const newVariantId = Number(varRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
         VALUES (?, ?, ?, 'Purchase Bill', ?)`
      ).run(newProductId, newVariantId, qty, String(invoiceNumber || invoiceId));

      db.prepare(
        `INSERT INTO purchase_invoice_items (
          invoice_id, matched_product_id, matched_variant_id, extracted_name, weight_label,
          quantity, purchase_rate, gst_percent, discount_amount, line_total, action_taken
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new_product_created')`
      ).run(
        invoiceId,
        newProductId,
        newVariantId,
        itemName,
        weightLabel,
        qty,
        purchaseRate,
        gstPercent,
        discountAmount,
        lineTotal
      );
      createdCount++;
    }

    return { invoiceId, updatedCount, createdCount };
  })();

  logAudit(
    'owner',
    req.user!.name,
    'APPROVE_PURCHASE_BILL',
    'purchase_invoice',
    result.invoiceId,
    `Updated ${result.updatedCount} existing, created ${result.createdCount} new products`
  );

  res.status(201).json({ success: true, ...result });
});

ownerRouter.get('/owner/bill-scanner/invoices', (_req, res) => {
  const invoices = db.prepare('SELECT * FROM purchase_invoices ORDER BY id DESC LIMIT 50').all() as Array<
    Record<string, unknown>
  >;
  const itemsStmt = db.prepare('SELECT * FROM purchase_invoice_items WHERE invoice_id = ?');
  res.json({ invoices: invoices.map((inv) => ({ ...inv, items: itemsStmt.all(Number(inv.id)) })) });
});

// Order management
ownerRouter.get('/owner/orders', (_req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all() as Array<Record<string, unknown>>;
  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const feedbackStmt = db.prepare('SELECT * FROM order_feedback WHERE order_id = ? LIMIT 1');
  res.json({
    orders: orders.map((o) => ({
      ...o,
      items: itemsStmt.all(Number(o.id)),
      feedback: feedbackStmt.get(Number(o.id)) || null,
    })),
  });
});

ownerRouter.put('/owner/orders/:id/status', async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { orderStatus, paymentStatus, refundStatus } = req.body || {};

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_phone: string;
        order_status: string;
        payment_status: string;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  db.transaction(() => {
    const nextOrderStatus = orderStatus || order.order_status;
    const nextPaymentStatus = paymentStatus || order.payment_status;

    // If transitioning into Cancelled from a non-cancelled status where stock was deducted, restore stock
    if (nextOrderStatus === 'Cancelled' && order.order_status !== 'Cancelled' && order.order_status !== 'Pending') {
      const items = db.prepare('SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?').all(id) as Array<{
        product_id: number;
        variant_id: number;
        quantity: number;
      }>;
      for (const item of items) {
        db.prepare('UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?').run(item.quantity, item.variant_id);
        db.prepare(
          `INSERT INTO stock_ledger (product_id, variant_id, change_qty, reason, reference_id)
           VALUES (?, ?, ?, 'Order Cancelled', ?)`
        ).run(item.product_id, item.variant_id, item.quantity, order.order_number);
      }
    }

    db.prepare(`UPDATE orders SET order_status = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextOrderStatus,
      nextPaymentStatus,
      id
    );

    if (refundStatus) {
      db.prepare('UPDATE payments SET refund_status = ? WHERE order_id = ?').run(refundStatus, id);
    }
    if (paymentStatus) {
      db.prepare('UPDATE payments SET status = ? WHERE order_id = ?').run(paymentStatus, id);
    }
  })();

  if (orderStatus && orderStatus !== order.order_status) {
    await dispatchNotification({
      recipientRole: 'customer',
      userId: order.user_id,
      type: 'order_status',
      title: `Order ${order.order_number}: ${orderStatus}`,
      message: `Your order status is now "${orderStatus}". Call 9817041116 for any help.`,
      phoneForWhatsApp: order.customer_phone,
    });
  }

  logAudit(
    'owner',
    req.user!.name,
    'UPDATE_ORDER',
    'order',
    order.order_number,
    `status=${orderStatus || order.order_status}, payment=${paymentStatus || order.payment_status}`
  );

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
  res.json({ order: { ...(updated as object), items } });
});

ownerRouter.put('/owner/orders/:id/delivery-partner', async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const {
    deliveryPartnerName,
    deliveryPartnerPhone,
    deliveryPartnerLat,
    deliveryPartnerLng,
    deliveryPartnerLocationNote,
    markOutForDelivery,
    notifyCustomer,
  } = req.body || {};

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | {
        id: number;
        order_number: string;
        user_id: number | null;
        customer_phone: string;
        order_status: string;
        delivery_partner_name: string;
        delivery_partner_phone: string;
        delivery_partner_lat: number | null;
        delivery_partner_lng: number | null;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const cleanPartnerName = String(deliveryPartnerName ?? order.delivery_partner_name ?? '').trim().slice(0, 100);
  const cleanPartnerPhone = String(deliveryPartnerPhone ?? order.delivery_partner_phone ?? '')
    .replace(/\D/g, '')
    .slice(-10);
  const cleanPartnerNote = String(deliveryPartnerLocationNote ?? '').trim().slice(0, 300);

  const parsedLat = Number(deliveryPartnerLat);
  const parsedLng = Number(deliveryPartnerLng);
  const hasCoords =
    deliveryPartnerLat !== null &&
    deliveryPartnerLat !== undefined &&
    deliveryPartnerLat !== '' &&
    deliveryPartnerLng !== null &&
    deliveryPartnerLng !== undefined &&
    deliveryPartnerLng !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const nextLat = hasCoords ? Number(parsedLat.toFixed(6)) : order.delivery_partner_lat;
  const nextLng = hasCoords ? Number(parsedLng.toFixed(6)) : order.delivery_partner_lng;
  const shouldMarkOut =
    markOutForDelivery === true && order.order_status !== 'Delivered' && order.order_status !== 'Cancelled';
  const nextStatus = shouldMarkOut ? 'Out for Delivery' : order.order_status;

  db.prepare(
    `UPDATE orders
     SET delivery_partner_name = ?,
         delivery_partner_phone = ?,
         delivery_partner_lat = ?,
         delivery_partner_lng = ?,
         delivery_partner_location_note = ?,
         delivery_partner_updated_at = datetime('now'),
         order_status = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(cleanPartnerName, cleanPartnerPhone, nextLat, nextLng, cleanPartnerNote, nextStatus, id);

  if (notifyCustomer !== false && (shouldMarkOut || cleanPartnerName || hasCoords)) {
    await dispatchNotification({
      recipientRole: 'customer',
      userId: order.user_id,
      type: 'delivery_live_location',
      title: `Live Delivery Update · ${order.order_number}`,
      message: `${cleanPartnerName || 'Delivery Partner'}${cleanPartnerPhone ? ` (${cleanPartnerPhone})` : ''} ${shouldMarkOut ? 'is Out for Delivery' : 'updated live location'}${cleanPartnerNote ? ` — ${cleanPartnerNote}` : ''}. Track live on website.`,
      phoneForWhatsApp: order.customer_phone,
    });
  }

  logAudit(
    'owner',
    req.user!.name,
    'UPDATE_DELIVERY_LOCATION',
    'order',
    order.order_number,
    `partner=${cleanPartnerName || 'N/A'}, coords=${nextLat ?? ''},${nextLng ?? ''}`
  );

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
  res.json({ order: { ...(updated as object), items } });
});

// Delivery settings & areas
ownerRouter.get('/owner/delivery', (_req, res) => {
  const settings = db.prepare('SELECT * FROM delivery_settings WHERE id = 1').get();
  const areas = db.prepare('SELECT * FROM delivery_areas ORDER BY pincode, locality').all();
  res.json({ settings, areas });
});

ownerRouter.put('/owner/delivery/settings', (req: AuthedRequest, res) => {
  const {
    deliveryCharge,
    freeDeliveryMinOrder,
    minOrderAmount,
    sameDayDelivery,
    deliveryAvailable,
    estimatedDeliveryText,
    deliveryTimings,
  } = req.body || {};

  db.prepare(
    `UPDATE delivery_settings SET
       delivery_charge = ?, free_delivery_min_order = ?, min_order_amount = ?,
       same_day_delivery = ?, delivery_available = ?, estimated_delivery_text = ?,
       delivery_timings = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    Math.max(0, Number(deliveryCharge) || 0),
    Math.max(0, Number(freeDeliveryMinOrder) || 0),
    Math.max(0, Number(minOrderAmount) || 0),
    sameDayDelivery ? 1 : 0,
    deliveryAvailable === false ? 0 : 1,
    String(estimatedDeliveryText || '45–60 mins in Kaithal'),
    String(deliveryTimings || '8:00 AM – 9:30 PM')
  );

  logAudit(
    'owner',
    req.user!.name,
    'UPDATE_DELIVERY_SETTINGS',
    'delivery_settings',
    1,
    `charge=₹${deliveryCharge}, freeAbove=₹${freeDeliveryMinOrder}`
  );
  res.json({ settings: db.prepare('SELECT * FROM delivery_settings WHERE id = 1').get() });
});

ownerRouter.post('/owner/delivery/areas', (req: AuthedRequest, res) => {
  const { pincode, locality } = req.body || {};
  const cleanPin = String(pincode || '').trim();
  const cleanLoc = String(locality || '').trim();
  if (cleanPin.length !== 6 || !cleanLoc) {
    res.status(400).json({ error: 'Valid 6-digit PIN code and locality name are required.' });
    return;
  }
  const ins = db.prepare('INSERT INTO delivery_areas (pincode, locality, is_active) VALUES (?, ?, 1)').run(cleanPin, cleanLoc);
  logAudit('owner', req.user!.name, 'ADD_DELIVERY_AREA', 'delivery_area', Number(ins.lastInsertRowid), `${cleanPin} ${cleanLoc}`);
  res.status(201).json({ area: db.prepare('SELECT * FROM delivery_areas WHERE id = ?').get(Number(ins.lastInsertRowid)) });
});

ownerRouter.delete('/owner/delivery/areas/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM delivery_areas WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

// Offers & Coupons CRUD
ownerRouter.get('/owner/offers', (_req, res) => {
  const offers = db.prepare('SELECT * FROM offers ORDER BY id DESC').all();
  res.json({ offers });
});

ownerRouter.post('/owner/offers', (req: AuthedRequest, res) => {
  const {
    title,
    code,
    offerType,
    scope,
    targetId,
    discountValue,
    minPurchaseAmount,
    maxDiscount,
    usageLimit,
    startDate,
    endDate,
    isActive,
    description,
  } = req.body || {};

  if (!title || !offerType || !startDate || !endDate) {
    res.status(400).json({ error: 'Offer title, type, start date, and end date are required.' });
    return;
  }

  const cleanCode = code ? String(code).trim().toUpperCase() : null;
  if (cleanCode) {
    const dup = db.prepare('SELECT id FROM offers WHERE UPPER(code) = ?').get(cleanCode);
    if (dup) {
      res.status(400).json({ error: `Coupon code "${cleanCode}" already exists. Choose a different code.` });
      return;
    }
  }
  const ins = db
    .prepare(
      `INSERT INTO offers (
        title, code, offer_type, scope, target_id, discount_value, min_purchase_amount,
        max_discount, usage_limit, used_count, start_date, end_date, is_active, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
    )
    .run(
      String(title).trim(),
      cleanCode,
      String(offerType),
      String(scope || 'all'),
      targetId ? Number(targetId) : null,
      Number(discountValue) || 0,
      Number(minPurchaseAmount) || 0,
      Number(maxDiscount) || 0,
      Number(usageLimit) || 0,
      String(startDate),
      String(endDate),
      isActive === false ? 0 : 1,
      String(description || '').trim()
    );

  logAudit('owner', req.user!.name, 'CREATE_OFFER', 'offer', Number(ins.lastInsertRowid), String(title));
  res.status(201).json({ offer: db.prepare('SELECT * FROM offers WHERE id = ?').get(Number(ins.lastInsertRowid)) });
});

ownerRouter.put('/owner/offers/:id/toggle', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE offers SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(id);
  res.json({ offer });
});

ownerRouter.delete('/owner/offers/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM offers WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

// Customers, Payments, Reviews, Complaints, Reports, Audit, Notifications, Backup
ownerRouter.get('/owner/customers', (_req, res) => {
  const customers = db
    .prepare(
      `SELECT u.id, u.name, u.phone, u.email, u.created_at,
              COUNT(o.id) as order_count,
              COALESCE(SUM(CASE WHEN o.order_status != 'Cancelled' THEN o.total_amount ELSE 0 END), 0) as total_spent
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       WHERE u.role = 'customer'
       GROUP BY u.id
       ORDER BY total_spent DESC, u.id DESC`
    )
    .all();
  res.json({ customers });
});

ownerRouter.get('/owner/payments', (_req, res) => {
  const payments = db
    .prepare(
      `SELECT p.*, o.order_number, o.customer_name, o.customer_phone, o.payment_status as order_payment_status
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       ORDER BY p.id DESC LIMIT 200`
    )
    .all();
  res.json({ payments });
});

ownerRouter.put('/owner/payments/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status, refundStatus, notes } = req.body || {};
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as
    | { id: number; order_id: number; status: string; refund_status: string }
    | undefined;
  if (!payment) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE payments SET status = ?, refund_status = ?, notes = COALESCE(?, notes) WHERE id = ?').run(
      status || payment.status,
      refundStatus || payment.refund_status,
      notes ?? null,
      id
    );
    if (status === 'Paid') {
      db.prepare(`UPDATE orders SET payment_status = 'Paid', updated_at = datetime('now') WHERE id = ?`).run(
        payment.order_id
      );
    } else if (refundStatus === 'Refunded') {
      db.prepare(`UPDATE orders SET payment_status = 'Refunded', updated_at = datetime('now') WHERE id = ?`).run(
        payment.order_id
      );
    } else if (refundStatus === 'Processing' || refundStatus === 'Requested') {
      db.prepare(`UPDATE orders SET payment_status = 'Refund Initiated', updated_at = datetime('now') WHERE id = ?`).run(
        payment.order_id
      );
    }
  })();

  logAudit('owner', req.user!.name, 'UPDATE_PAYMENT', 'payment', id, `status=${status}, refund=${refundStatus}`);
  res.json({ payment: db.prepare('SELECT * FROM payments WHERE id = ?').get(id) });
});

ownerRouter.get('/owner/reviews', (_req, res) => {
  const reviews = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       ORDER BY r.id DESC LIMIT 100`
    )
    .all();
  const orderFeedbacks = db
    .prepare(
      `SELECT f.*, o.order_number, o.total_amount
       FROM order_feedback f
       JOIN orders o ON o.id = f.order_id
       ORDER BY f.id DESC LIMIT 100`
    )
    .all();
  res.json({ reviews, orderFeedbacks });
});

ownerRouter.delete('/owner/reviews/:id', (req, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(req.params.id));
  res.json({ success: true });
});

ownerRouter.get('/owner/complaints', (_req, res) => {
  const complaints = db
    .prepare(
      `SELECT c.*, o.order_number
       FROM complaints c
       LEFT JOIN orders o ON o.id = c.order_id
       ORDER BY c.id DESC LIMIT 100`
    )
    .all();
  res.json({ complaints });
});

ownerRouter.put('/owner/complaints/:id', async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status, ownerResponse } = req.body || {};
  const row = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as
    | { id: number; user_id: number | null; customer_phone: string; type: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  db.prepare(`UPDATE complaints SET status = ?, owner_response = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status || 'Resolved',
    String(ownerResponse || '').trim(),
    id
  );
  await dispatchNotification({
    recipientRole: 'customer',
    userId: row.user_id,
    type: 'complaint_update',
    title: `Update on your ${row.type} report`,
    message: `${status || 'Resolved'}: ${ownerResponse || 'Our store team has reviewed your request.'}`,
    phoneForWhatsApp: row.customer_phone,
  });
  logAudit('owner', req.user!.name, 'RESOLVE_COMPLAINT', 'complaint', id, String(status || 'Resolved'));
  res.json({ complaint: db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) });
});

ownerRouter.get('/owner/reports', (_req, res) => {
  const dailySales = db
    .prepare(
      `SELECT date(created_at, 'localtime') as day,
              COUNT(*) as orders,
              COALESCE(SUM(CASE WHEN order_status != 'Cancelled' THEN total_amount ELSE 0 END), 0) as revenue
       FROM orders
       GROUP BY date(created_at, 'localtime')
       ORDER BY day DESC LIMIT 14`
    )
    .all();

  const topProducts = db
    .prepare(
      `SELECT oi.product_name, oi.weight_label, SUM(oi.quantity) as units_sold, SUM(oi.line_total) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.order_status != 'Cancelled'
       GROUP BY oi.product_id, oi.variant_id
       ORDER BY revenue DESC LIMIT 10`
    )
    .all();

  const paymentBreakdown = db
    .prepare(
      `SELECT payment_method, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as amount
       FROM orders WHERE order_status != 'Cancelled' GROUP BY payment_method`
    )
    .all();

  const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50').all();

  res.json({ dailySales, topProducts, paymentBreakdown, auditLogs });
});

ownerRouter.get('/owner/notifications', (_req, res) => {
  const notifications = db
    .prepare(`SELECT * FROM notifications WHERE recipient_role = 'owner' ORDER BY id DESC LIMIT 50`)
    .all();
  res.json({ notifications });
});

ownerRouter.post('/owner/notifications/read', (_req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE recipient_role = 'owner'`).run();
  res.json({ success: true });
});

ownerRouter.get('/owner/backup', (req: AuthedRequest, res) => {
  const snapshot = {
    exportedAt: new Date().toISOString(),
    storeSettings: db.prepare('SELECT * FROM store_settings').all(),
    deliverySettings: db.prepare('SELECT * FROM delivery_settings').all(),
    deliveryAreas: db.prepare('SELECT * FROM delivery_areas').all(),
    categories: db.prepare('SELECT * FROM categories').all(),
    products: db.prepare('SELECT * FROM products').all(),
    productVariants: db.prepare('SELECT * FROM product_variants').all(),
    offers: db.prepare('SELECT * FROM offers').all(),
    orders: db.prepare('SELECT * FROM orders').all(),
    orderItems: db.prepare('SELECT * FROM order_items').all(),
    payments: db.prepare('SELECT * FROM payments').all(),
    purchaseInvoices: db.prepare('SELECT * FROM purchase_invoices').all(),
  };
  logAudit('owner', req.user!.name, 'EXPORT_BACKUP', 'database', 'snapshot', 'Downloaded full store JSON backup');
  res.setHeader('Content-Disposition', 'attachment; filename="pawan-karyana-backup.json"');
  res.json(snapshot);
});

ownerRouter.get('/owner/export-project-zip', async (req: AuthedRequest, res) => {
  try {
    const rootDir = process.cwd();
    const zip = new JSZip();

    const rootFiles = [
      'package.json',
      'package-lock.json',
      'render.yaml',
      '.env.example',
      '.gitignore',
      'index.html',
      'metadata.json',
      'tsconfig.json',
      'vite.config.ts',
      'server.ts',
    ];

    for (const file of rootFiles) {
      const fullPath = path.join(rootDir, file);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        zip.file(file, fs.readFileSync(fullPath));
      }
    }

    const addDirToZip = (dirRelative: string) => {
      const absDir = path.join(rootDir, dirRelative);
      if (!fs.existsSync(absDir)) return;
      const entries = fs.readdirSync(absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.env') || entry.name === 'node_modules' || entry.name === 'dist') {
          continue;
        }
        const relPath = path.posix.join(dirRelative.replace(/\\/g, '/'), entry.name);
        const fullPath = path.join(absDir, entry.name);
        if (entry.isDirectory()) {
          addDirToZip(relPath);
        } else if (entry.isFile() && !entry.name.endsWith('.db') && !entry.name.endsWith('.log')) {
          zip.file(relPath, fs.readFileSync(fullPath));
        }
      }
    };

    addDirToZip('src');
    addDirToZip('server');
    addDirToZip('public');

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    logAudit('owner', req.user!.name, 'EXPORT_PROJECT_ZIP', 'project', 'zip', 'Downloaded Render-ready project ZIP');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="pawan-karyana-store-render.zip"');
    res.send(zipBuffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate project ZIP.' });
  }
});
