import { Router } from 'express';
import { type AuthedRequest, optionalAuth } from '../auth.ts';
import { db } from '../db.ts';
import {
  calculateCartQuote,
  computeStoreLiveStatus,
  dispatchNotification,
} from '../services/storeLogic.ts';

export const publicRouter = Router();

publicRouter.get('/store-info', (_req, res) => {
  const liveStatus = computeStoreLiveStatus();
  const deliverySettings = db.prepare('SELECT * FROM delivery_settings WHERE id = 1').get();
  const deliveryAreas = db.prepare('SELECT * FROM delivery_areas WHERE is_active = 1 ORDER BY pincode, locality').all();
  const activeOffers = db
    .prepare(
      `SELECT * FROM offers WHERE is_active = 1 AND date('now','localtime') BETWEEN start_date AND end_date ORDER BY id DESC`
    )
    .all();
  const upcomingHolidays = db
    .prepare(`SELECT * FROM holidays WHERE date >= date('now','localtime') ORDER BY date ASC LIMIT 10`)
    .all();

  res.json({
    liveStatus,
    deliverySettings,
    deliveryAreas,
    activeOffers,
    upcomingHolidays,
  });
});

publicRouter.get('/categories', (_req, res) => {
  const categories = db
    .prepare(
      `
      SELECT c.*, COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
      WHERE c.is_active = 1
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name ASC
    `
    )
    .all();
  res.json({ categories });
});

publicRouter.get('/products', (req, res) => {
  const search = String(req.query.search || '').trim();
  const categorySlug = String(req.query.category || '').trim();
  const filter = String(req.query.filter || '').trim(); // featured | bestseller | special

  let sql = `
    SELECT p.*, c.name as category_name, c.slug as category_slug,
           COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 0) as avg_rating,
           (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) as review_count
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
  `;
  const params: Array<string | number> = [];

  if (search) {
    sql += ` AND (p.name LIKE ? OR p.brand LIKE ? OR p.description LIKE ? OR c.name LIKE ?)`;
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }
  if (categorySlug && categorySlug !== 'all') {
    sql += ` AND c.slug = ?`;
    params.push(categorySlug);
  }
  if (filter === 'featured') {
    sql += ` AND p.is_featured = 1`;
  } else if (filter === 'bestseller') {
    sql += ` AND p.is_bestseller = 1`;
  } else if (filter === 'special') {
    sql += ` AND p.is_special_offer = 1`;
  }

  sql += ` ORDER BY p.is_featured DESC, p.id DESC`;

  const products = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const variantsStmt = db.prepare(
    `SELECT id, product_id, weight_label, sku, selling_price, discount_price, stock_qty, low_stock_threshold
     FROM product_variants WHERE product_id = ? ORDER BY selling_price ASC`
  );

  const enriched = products.map((p) => ({
    ...p,
    variants: variantsStmt.all(Number(p.id)),
  }));

  res.json({ products: enriched });
});

publicRouter.get('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const product = db
    .prepare(
      `
      SELECT p.*, c.name as category_name, c.slug as category_slug,
             COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 0) as avg_rating,
             (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) as review_count
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id = ? AND p.is_active = 1
    `
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const variants = db
    .prepare(
      `SELECT id, product_id, weight_label, sku, selling_price, discount_price, stock_qty, low_stock_threshold
       FROM product_variants WHERE product_id = ? ORDER BY selling_price ASC`
    )
    .all(id);

  const reviews = db
    .prepare(`SELECT id, customer_name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC`)
    .all(id);

  res.json({ product: { ...product, variants, reviews } });
});

publicRouter.get('/delivery/check', (req, res) => {
  const pincode = String(req.query.pincode || '').trim();
  const deliverySettings = db.prepare('SELECT * FROM delivery_settings WHERE id = 1').get() as Record<string, unknown>;
  if (!pincode) {
    res.status(400).json({ eligible: false, message: 'Please enter a 6-digit PIN code.' });
    return;
  }
  const areas = db
    .prepare('SELECT locality FROM delivery_areas WHERE pincode = ? AND is_active = 1')
    .all(pincode) as Array<{ locality: string }>;

  if (areas.length === 0) {
    res.json({
      eligible: false,
      pincode,
      message: `Delivery is not available for PIN ${pincode}. We serve Kaithal (136027) & nearby areas. Call 9817041116.`,
      deliverySettings,
    });
    return;
  }

  res.json({
    eligible: true,
    pincode,
    localities: areas.map((a) => a.locality),
    message: `Delivery available in ${pincode}: ${areas.map((a) => a.locality).slice(0, 3).join(' · ')}`,
    deliverySettings,
  });
});

publicRouter.post('/cart/quote', optionalAuth, (req: AuthedRequest, res) => {
  const { items, couponCode, pincode } = req.body || {};
  const quote = calculateCartQuote(Array.isArray(items) ? items : [], couponCode, pincode, req.user?.id);
  res.json({ quote });
});

publicRouter.post('/contact', async (req, res) => {
  const { name, phone, message } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanMsg = String(message || '').trim();

  if (!cleanName || !cleanPhone || !cleanMsg) {
    res.status(400).json({ error: 'Please fill in your name, phone number, and message.' });
    return;
  }

  await dispatchNotification({
    recipientRole: 'owner',
    type: 'contact',
    title: `Store Inquiry from ${cleanName}`,
    message: `Phone: ${cleanPhone} — ${cleanMsg}`,
  });

  res.status(201).json({ success: true, message: 'Your inquiry has been sent to Pawan Karyana Store.' });
});
