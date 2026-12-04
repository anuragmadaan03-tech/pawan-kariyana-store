import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'pawan_karyana.db');
export const db = new Database(dbPath);

db.pragma('busy_timeout = 5000');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'owner')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT 'Home',
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      street TEXT NOT NULL,
      locality TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Kaithal',
      state TEXT NOT NULL DEFAULT 'Haryana',
      pincode TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      category_id INTEGER NOT NULL,
      description TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      gst_percent REAL NOT NULL DEFAULT 0,
      expiry_date TEXT DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      is_special_offer INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      weight_label TEXT NOT NULL,
      sku TEXT DEFAULT '',
      purchase_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL,
      discount_price REAL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 10,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wishlist (
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      code TEXT UNIQUE,
      offer_type TEXT NOT NULL CHECK(offer_type IN ('percentage', 'fixed', 'bogo', 'buy2get1', 'free_delivery', 'first_order', 'festival')),
      scope TEXT NOT NULL DEFAULT 'all' CHECK(scope IN ('all', 'category', 'product')),
      target_id INTEGER,
      discount_value REAL NOT NULL DEFAULT 0,
      min_purchase_amount REAL NOT NULL DEFAULT 0,
      max_discount REAL NOT NULL DEFAULT 0,
      usage_limit INTEGER NOT NULL DEFAULT 0,
      used_count INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      description TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS delivery_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      delivery_charge REAL NOT NULL DEFAULT 30,
      free_delivery_min_order REAL NOT NULL DEFAULT 499,
      min_order_amount REAL NOT NULL DEFAULT 99,
      same_day_delivery INTEGER NOT NULL DEFAULT 1,
      delivery_available INTEGER NOT NULL DEFAULT 1,
      estimated_delivery_text TEXT NOT NULL DEFAULT '45–60 mins in Kaithal',
      delivery_timings TEXT NOT NULL DEFAULT '8:00 AM – 9:30 PM',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS delivery_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pincode TEXT NOT NULL,
      locality TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL DEFAULT 'Pawan Karyana Store',
      tagline TEXT NOT NULL DEFAULT 'Kaithal''s Trusted Family Grocery & Kirana Mart',
      phone TEXT NOT NULL DEFAULT '9817041116',
      whatsapp_number TEXT NOT NULL DEFAULT '9817041116',
      upi_id TEXT NOT NULL DEFAULT '9817041116@fam',
      address TEXT NOT NULL DEFAULT 'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027',
      store_lat REAL NOT NULL DEFAULT 29.8012,
      store_lng REAL NOT NULL DEFAULT 76.4118,
      gstin TEXT NOT NULL DEFAULT '06AABCP1234K1Z5',
      is_open INTEGER NOT NULL DEFAULT 1,
      online_orders_paused INTEGER NOT NULL DEFAULT 0,
      opening_time TEXT NOT NULL DEFAULT '08:00',
      closing_time TEXT NOT NULL DEFAULT '21:30',
      weekly_holiday TEXT NOT NULL DEFAULT 'None',
      sunday_status TEXT NOT NULL DEFAULT 'Working',
      special_notice TEXT NOT NULL DEFAULT 'Orders above ₹499 get Free Same-Day Delivery across Kaithal.',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'special' CHECK(type IN ('special', 'festival')),
      special_opening_time TEXT DEFAULT '',
      special_closing_time TEXT DEFAULT '',
      is_closed INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      invoice_number TEXT UNIQUE NOT NULL,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      pincode TEXT NOT NULL,
      locality TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_amount REAL NOT NULL DEFAULT 0,
      delivery_charge REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      coupon_code TEXT DEFAULT '',
      payment_method TEXT NOT NULL CHECK(payment_method IN ('COD', 'RAZORPAY', 'UPI_DIRECT')),
      payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Paid', 'Failed', 'Refund Initiated', 'Refunded')),
      order_status TEXT NOT NULL DEFAULT 'Pending' CHECK(order_status IN ('Pending', 'Accepted', 'Processing', 'Out for Delivery', 'Delivered', 'Cancelled')),
      razorpay_order_id TEXT DEFAULT '',
      razorpay_payment_id TEXT DEFAULT '',
      upi_reference TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      delivery_instructions TEXT DEFAULT '',
      customer_lat REAL,
      customer_lng REAL,
      customer_location_note TEXT DEFAULT '',
      delivery_partner_name TEXT DEFAULT '',
      delivery_partner_phone TEXT DEFAULT '',
      delivery_partner_lat REAL,
      delivery_partner_lng REAL,
      delivery_partner_location_note TEXT DEFAULT '',
      delivery_partner_updated_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      variant_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      weight_label TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      discount_price REAL NOT NULL,
      gst_percent REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      user_id INTEGER,
      amount REAL NOT NULL,
      method TEXT NOT NULL,
      provider TEXT NOT NULL,
      gateway_order_id TEXT DEFAULT '',
      gateway_payment_id TEXT DEFAULT '',
      status TEXT NOT NULL,
      refund_status TEXT NOT NULL DEFAULT 'None' CHECK(refund_status IN ('None', 'Requested', 'Processing', 'Refunded')),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_name TEXT NOT NULL DEFAULT '',
      invoice_number TEXT NOT NULL DEFAULT '',
      invoice_date TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL DEFAULT 0,
      gst_total REAL NOT NULL DEFAULT 0,
      discount_total REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      raw_image_mime TEXT DEFAULT '',
      extracted_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Approved & Stock Updated',
      approved_by TEXT NOT NULL DEFAULT 'Owner',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      matched_product_id INTEGER,
      matched_variant_id INTEGER,
      extracted_name TEXT NOT NULL,
      weight_label TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      purchase_rate REAL NOT NULL,
      gst_percent REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL,
      action_taken TEXT NOT NULL,
      FOREIGN KEY (invoice_id) REFERENCES purchase_invoices(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      variant_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      weight_label TEXT NOT NULL,
      old_selling_price REAL NOT NULL,
      new_selling_price REAL NOT NULL,
      old_discount_price REAL,
      new_discount_price REAL,
      reason TEXT DEFAULT '',
      changed_by TEXT NOT NULL DEFAULT 'Owner',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      variant_id INTEGER NOT NULL,
      change_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      order_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'In Review', 'Resolved')),
      owner_response TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      overall_rating INTEGER NOT NULL CHECK(overall_rating >= 1 AND overall_rating <= 5),
      delivery_rating INTEGER NOT NULL DEFAULT 5 CHECK(delivery_rating >= 1 AND delivery_rating <= 5),
      review_comment TEXT NOT NULL,
      has_complaint INTEGER NOT NULL DEFAULT 0,
      complaint_type TEXT DEFAULT '',
      complaint_message TEXT DEFAULT '',
      complaint_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_role TEXT NOT NULL CHECK(recipient_role IN ('owner', 'customer')),
      user_id INTEGER,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      channel TEXT NOT NULL DEFAULT 'In-App',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_role TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureOrderColumns();
  seedInitialData();
}

function ensureOrderColumns(): void {
  const existingCols = new Set(
    (db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  const migrations: Array<[string, string]> = [
    ['delivery_instructions', "TEXT DEFAULT ''"],
    ['customer_lat', 'REAL'],
    ['customer_lng', 'REAL'],
    ['customer_location_note', "TEXT DEFAULT ''"],
    ['delivery_partner_name', "TEXT DEFAULT ''"],
    ['delivery_partner_phone', "TEXT DEFAULT ''"],
    ['delivery_partner_lat', 'REAL'],
    ['delivery_partner_lng', 'REAL'],
    ['delivery_partner_location_note', "TEXT DEFAULT ''"],
    ['delivery_partner_updated_at', "TEXT DEFAULT ''"],
  ];

  for (const [col, def] of migrations) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def}`);
    }
  }

  const existingStoreCols = new Set(
    (db.prepare('PRAGMA table_info(store_settings)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  const storeMigrations: Array<[string, string]> = [
    ['backup_upi_id', "TEXT DEFAULT ''"],
    ['primary_qr_image', "TEXT DEFAULT ''"],
    ['backup_qr_image', "TEXT DEFAULT ''"],
    ['store_lat', 'REAL DEFAULT 29.8012'],
    ['store_lng', 'REAL DEFAULT 76.4118'],
  ];
  for (const [col, def] of storeMigrations) {
    if (!existingStoreCols.has(col)) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN ${col} ${def}`);
    }
  }

  // Update legacy Sabzi Mandi default address to new Ashoka Garden Colony address
  const NEW_STORE_ADDRESS =
    'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027';
  db.prepare(
    `UPDATE store_settings
     SET address = ?, updated_at = datetime('now')
     WHERE id = 1 AND (address LIKE '%Main Bazaar%' OR address = '')`
  ).run(NEW_STORE_ADDRESS);

  const hasAshokaArea = db
    .prepare(`SELECT id FROM delivery_areas WHERE pincode = '136027' AND locality LIKE '%Ashoka Garden%' LIMIT 1`)
    .get();
  if (!hasAshokaArea) {
    db.prepare('INSERT INTO delivery_areas (pincode, locality, is_active) VALUES (?, ?, 1)').run(
      '136027',
      'Ashoka Garden Colony & Jat School Gate 4, Kaithal'
    );
  }
}

function seedInitialData(): void {
  const existingStore = db.prepare('SELECT id FROM store_settings WHERE id = 1').get();
  if (!existingStore) {
    db.prepare(`
      INSERT INTO store_settings (
        id, store_name, tagline, phone, whatsapp_number, upi_id, address, gstin,
        is_open, online_orders_paused, opening_time, closing_time, weekly_holiday, sunday_status, special_notice
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, 1, 0, '08:00', '21:30', 'None', 'Working', ?)
    `).run(
      'Pawan Karyana Store',
      "Kaithal's Trusted Family Grocery & Kirana Mart",
      '9817041116',
      '9817041116',
      '9817041116@fam',
      'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027',
      '06AABCP1234K1Z5',
      'Free Same-Day Delivery in Kaithal on orders above ₹499 · Direct UPI: 9817041116@fam'
    );
  }

  const existingDelivery = db.prepare('SELECT id FROM delivery_settings WHERE id = 1').get();
  if (!existingDelivery) {
    db.prepare(`
      INSERT INTO delivery_settings (
        id, delivery_charge, free_delivery_min_order, min_order_amount, same_day_delivery,
        delivery_available, estimated_delivery_text, delivery_timings
      ) VALUES (1, 30, 499, 99, 1, 1, '45–60 mins in Kaithal', '8:00 AM – 9:30 PM')
    `).run();
  }

  const areaCount = (db.prepare('SELECT COUNT(*) as c FROM delivery_areas').get() as { c: number }).c;
  if (areaCount === 0) {
    const insertArea = db.prepare('INSERT INTO delivery_areas (pincode, locality, is_active) VALUES (?, ?, 1)');
    const areas: [string, string][] = [
      ['136027', 'Ashoka Garden Colony & Jat School Gate 4, Kaithal'],
      ['136027', 'Model Town, Kaithal'],
      ['136027', 'Sector 19 & Sector 20 HUDA, Kaithal'],
      ['136027', 'Main Bazaar & Sabzi Mandi, Kaithal'],
      ['136027', 'Ambala Road & Pehowa Chowk, Kaithal'],
      ['136027', 'Karnal Road & Jind Road, Kaithal'],
      ['136027', 'Dhand Road & Cheeka Road, Kaithal'],
      ['136027', 'Chhatrawas Road & Railway Gate, Kaithal'],
      ['136042', 'Kalayat & Nearby Villages'],
      ['136021', 'Pundri & Fatehpur'],
      ['136026', 'Siwan & Guhla Road'],
    ];
    for (const [pin, loc] of areas) {
      insertArea.run(pin, loc);
    }
  }

  const catCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (catCount > 0) return;

  const insertCat = db.prepare('INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)');
  const categories = [
    ['Atta & Flours', 'atta-flours', 'Chakki fresh whole wheat atta, besan, maida, and sooji', 1],
    ['Rice & Grains', 'rice-grains', 'Aged Basmati rice, Parmal, poha, and daily grains', 2],
    ['Cooking Oils & Ghee', 'oils-ghee', 'Cold-pressed Kachi Ghani mustard oil, refined oils, and pure cow desi ghee', 3],
    ['Dals & Pulses', 'dals-pulses', 'Unpolished toor, moong, chana, masoor, and rajma', 4],
    ['Spices & Masala', 'spices-masala', 'Turmeric, Kashmiri chilli, coriander, cumin, and whole garam masala', 5],
    ['Dairy, Tea & Sugar', 'dairy-tea', 'CTC tea, desi khand, crystal sugar, and milk essentials', 6],
    ['Snacks & Biscuits', 'snacks-biscuits', 'Family biscuits, namkeen, roasted makhana, and dry fruits', 7],
    ['Home & Personal Care', 'home-care', 'Detergents, dishwash, bath soaps, and daily cleaners', 8],
  ] as const;

  const catIds: Record<string, number> = {};
  for (const [name, slug, desc, sort] of categories) {
    const res = insertCat.run(name, slug, desc, sort);
    catIds[slug] = Number(res.lastInsertRowid);
  }

  const insertProd = db.prepare(`
    INSERT INTO products (
      name, brand, category_id, description, image_url, gst_percent, expiry_date,
      is_featured, is_bestseller, is_special_offer, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertVariant = db.prepare(`
    INSERT INTO product_variants (
      product_id, weight_label, sku, purchase_price, selling_price, discount_price, stock_qty, low_stock_threshold
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertReview = db.prepare(`
    INSERT INTO reviews (product_id, customer_name, rating, comment) VALUES (?, ?, ?, ?)
  `);

  const productsData = [
    {
      name: 'Royal Aged Basmati Rice',
      brand: 'Pride of Indus',
      slug: 'rice-grains',
      description: 'Extra-long grain 2-year aged Haryana Basmati rice with rich natural aroma and fluffy non-sticky finish.',
      image_url: '/src/assets/images/product_basmati_rice_1796309449490.jpg',
      gst: 0,
      expiry: '2027-08-15',
      featured: 1,
      bestseller: 1,
      special: 1,
      variants: [
        { w: '500g', sku: 'BAS-500G', p: 62, s: 85, d: 74, qty: 42 },
        { w: '1kg', sku: 'BAS-1KG', p: 118, s: 160, d: 138, qty: 65 },
        { w: '5kg', sku: 'BAS-5KG', p: 560, s: 750, d: 645, qty: 24 },
        { w: '10kg', sku: 'BAS-10KG', p: 1090, s: 1450, d: 1249, qty: 14 },
      ],
      reviews: [
        ['Rajesh Sharma', 5, 'Very aromatic grains, cooks long and separate for family biryani.'],
        ['Sunita Devi', 5, 'Best quality rice in Kaithal at honest mandi rates.'],
      ],
    },
    {
      name: 'Pure Kachi Ghani Mustard Oil',
      brand: 'Pawan Gold',
      slug: 'oils-ghee',
      description: 'Traditional cold-pressed Sarson ka Tel rich in natural pungency and antioxidants for authentic North Indian cooking.',
      image_url: '/src/assets/images/product_mustard_oil_1796309450772.jpg',
      gst: 5,
      expiry: '2027-06-30',
      featured: 1,
      bestseller: 1,
      special: 0,
      variants: [
        { w: '500ml', sku: 'OIL-500ML', p: 82, s: 105, d: 94, qty: 38 },
        { w: '1L', sku: 'OIL-1L', p: 156, s: 195, d: 175, qty: 54 },
        { w: '5L', sku: 'OIL-5L', p: 760, s: 940, d: 849, qty: 16 },
      ],
      reviews: [
        ['Vikram Bansal', 5, 'Pure mustard aroma, zero adulteration. Been buying from Pawan ji for 12 years.'],
      ],
    },
    {
      name: 'Shudh A2 Cow Desi Ghee',
      brand: 'Ancient Gold',
      slug: 'oils-ghee',
      description: 'Slow-churned Bilona style golden cow ghee with rich granular danedar texture and pure aroma.',
      image_url: '/src/assets/images/product_desi_ghee_1796309450681.jpg',
      gst: 12,
      expiry: '2027-05-20',
      featured: 1,
      bestseller: 1,
      special: 1,
      variants: [
        { w: '250g', sku: 'GHEE-250G', p: 170, s: 225, d: 199, qty: 18 },
        { w: '500g', sku: 'GHEE-500G', p: 325, s: 430, d: 379, qty: 26 },
        { w: '1kg', sku: 'GHEE-1KG', p: 635, s: 820, d: 739, qty: 12 },
      ],
      reviews: [
        ['Meena Gupta', 5, 'Danedar texture and authentic aroma just like homemade ghee.'],
      ],
    },
    {
      name: 'Stone-Ground Chakki Fresh Atta',
      brand: 'Chakki Malh',
      slug: 'atta-flours',
      description: '100% Sharbati whole wheat flour milled fresh in small batches so rotis stay soft for hours.',
      image_url: '/src/assets/images/product_chakki_atta_1796309451328.jpg',
      gst: 0,
      expiry: '2027-03-10',
      featured: 1,
      bestseller: 1,
      special: 0,
      variants: [
        { w: '1kg', sku: 'ATTA-1KG', p: 36, s: 48, d: 44, qty: 40 },
        { w: '5kg', sku: 'ATTA-5KG', p: 172, s: 225, d: 199, qty: 32 },
        { w: '10kg', sku: 'ATTA-10KG', p: 335, s: 430, d: 385, qty: 28 },
      ],
      reviews: [
        ['Harish Singla', 5, 'Fresh milling makes super soft chapatis.'],
      ],
    },
    {
      name: 'Organic Haldi, Mirchi & Garam Masala Trio',
      brand: 'Karyana Heritage',
      slug: 'spices-masala',
      description: 'High-curcumin Salem turmeric, vibrant Kashmiri red chilli, and hand-sorted whole aromatic garam masala.',
      image_url: '/src/assets/images/product_spices_masala_1796309450613.jpg',
      gst: 5,
      expiry: '2027-09-01',
      featured: 1,
      bestseller: 0,
      special: 1,
      variants: [
        { w: '250g', sku: 'SPC-250G', p: 98, s: 140, d: 119, qty: 30 },
        { w: '500g', sku: 'SPC-500G', p: 185, s: 260, d: 225, qty: 19 },
        { w: '1kg', sku: 'SPC-1KG', p: 355, s: 490, d: 429, qty: 9 },
      ],
      reviews: [
        ['Pooja Verma', 4, 'Strong natural colour and fragrance without any artificial dye.'],
      ],
    },
    {
      name: 'Unpolished Arhar Toor Dal',
      brand: 'Haryana Harvest',
      slug: 'dals-pulses',
      description: 'Farm-sourced unpolished yellow pigeon peas with fast cooking time and natural protein richness.',
      image_url: '',
      gst: 0,
      expiry: '2027-07-15',
      featured: 0,
      bestseller: 1,
      special: 0,
      variants: [
        { w: '250g', sku: 'TOOR-250G', p: 38, s: 52, d: 46, qty: 45 },
        { w: '500g', sku: 'TOOR-500G', p: 72, s: 98, d: 88, qty: 50 },
        { w: '1kg', sku: 'TOOR-1KG', p: 140, s: 185, d: 168, qty: 34 },
        { w: '5kg', sku: 'TOOR-5KG', p: 685, s: 890, d: 815, qty: 8 },
      ],
      reviews: [
        ['Anil Mittal', 5, 'Clean, stone-free dal that cooks evenly in 2 whistles.'],
      ],
    },
    {
      name: 'Dhuli Moong Dal Yellow',
      brand: 'Haryana Harvest',
      slug: 'dals-pulses',
      description: 'Light, easy-to-digest split yellow moong dal ideal for daily khichdi and tadka dal.',
      image_url: '',
      gst: 0,
      expiry: '2027-07-22',
      featured: 0,
      bestseller: 0,
      special: 1,
      variants: [
        { w: '500g', sku: 'MOONG-500G', p: 58, s: 78, d: 69, qty: 27 },
        { w: '1kg', sku: 'MOONG-1KG', p: 112, s: 150, d: 132, qty: 22 },
      ],
      reviews: [],
    },
    {
      name: 'Assam Strong CTC Leaf Tea',
      brand: 'Pawan Special Chai',
      slug: 'dairy-tea',
      description: 'Rich malty Assam CTC granules blended for brisk aroma and thick golden-brown morning chai.',
      image_url: '',
      gst: 5,
      expiry: '2027-10-12',
      featured: 0,
      bestseller: 1,
      special: 1,
      variants: [
        { w: '250g', sku: 'TEA-250G', p: 84, s: 120, d: 105, qty: 35 },
        { w: '500g', sku: 'TEA-500G', p: 162, s: 230, d: 199, qty: 20 },
        { w: '1kg', sku: 'TEA-1KG', p: 315, s: 440, d: 385, qty: 6 },
      ],
      reviews: [
        ['Deepak Garg', 5, 'Strong kadak chai with very little quantity needed.'],
      ],
    },
    {
      name: 'Sulphur-Free Crystal Sugar (Cheeni)',
      brand: 'Saraswati Mill',
      slug: 'dairy-tea',
      description: 'Double-refined sparkling white crystal sugar free from harsh bleaching agents.',
      image_url: '',
      gst: 5,
      expiry: '2028-01-01',
      featured: 0,
      bestseller: 1,
      special: 0,
      variants: [
        { w: '1kg', sku: 'SUG-1KG', p: 42, s: 54, d: 49, qty: 80 },
        { w: '5kg', sku: 'SUG-5KG', p: 205, s: 260, d: 235, qty: 25 },
      ],
      reviews: [],
    },
    {
      name: 'California Roasted & Plain Almonds (Badam)',
      brand: 'Royal Dry Fruits',
      slug: 'snacks-biscuits',
      description: 'Crunchy whole Mamra-grade California almonds packed fresh for daily nutrition.',
      image_url: '',
      gst: 12,
      expiry: '2026-12-28',
      featured: 1,
      bestseller: 0,
      special: 1,
      variants: [
        { w: '250g', sku: 'BADAM-250G', p: 195, s: 265, d: 229, qty: 15 },
        { w: '500g', sku: 'BADAM-500G', p: 380, s: 510, d: 445, qty: 5 },
        { w: '1kg', sku: 'BADAM-1KG', p: 745, s: 980, d: 865, qty: 0 },
      ],
      reviews: [],
    },
    {
      name: 'Super Wash Fabric Detergent Powder',
      brand: 'BlueBright',
      slug: 'home-care',
      description: 'Active oxygen stain-removal laundry detergent gentle on colours with fresh lemon fragrance.',
      image_url: '',
      gst: 18,
      expiry: '2028-03-15',
      featured: 0,
      bestseller: 0,
      special: 0,
      variants: [
        { w: '1kg', sku: 'DET-1KG', p: 68, s: 95, d: 84, qty: 30 },
        { w: '5kg', sku: 'DET-5KG', p: 320, s: 440, d: 389, qty: 11 },
      ],
      reviews: [],
    },
    {
      name: 'Chana Besan (Fine Roasted)',
      brand: 'Chakki Malh',
      slug: 'atta-flours',
      description: '100% pure Bengal gram flour ground fine for crisp pakoras, kadhi, and laddoos.',
      image_url: '',
      gst: 0,
      expiry: '2027-04-20',
      featured: 0,
      bestseller: 0,
      special: 0,
      variants: [
        { w: '500g', sku: 'BES-500G', p: 48, s: 65, d: 58, qty: 33 },
        { w: '1kg', sku: 'BES-1KG', p: 92, s: 125, d: 112, qty: 18 },
      ],
      reviews: [],
    },
  ];

  for (const item of productsData) {
    const prodRes = insertProd.run(
      item.name,
      item.brand,
      catIds[item.slug],
      item.description,
      item.image_url,
      item.gst,
      item.expiry,
      item.featured,
      item.bestseller,
      item.special
    );
    const prodId = Number(prodRes.lastInsertRowid);
    for (const v of item.variants) {
      insertVariant.run(prodId, v.w, v.sku, v.p, v.s, v.d, v.qty, 10);
    }
    for (const [cust, rating, comment] of item.reviews) {
      insertReview.run(prodId, cust, rating, comment);
    }
  }

  // Seed offers & coupons
  const insertOffer = db.prepare(`
    INSERT INTO offers (
      title, code, offer_type, scope, target_id, discount_value, min_purchase_amount,
      max_discount, usage_limit, used_count, start_date, end_date, is_active, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?)
  `);
  insertOffer.run(
    'First Order Welcome ₹50 Off',
    'WELCOME50',
    'first_order',
    'all',
    null,
    50,
    399,
    50,
    500,
    '2026-01-01',
    '2027-12-31',
    'Flat ₹50 instant discount on your very first online order above ₹399.'
  );
  insertOffer.run(
    'Kaithal Family Mart 10% Savings',
    'KAITHAL10',
    'percentage',
    'all',
    null,
    10,
    699,
    150,
    1000,
    '2026-01-01',
    '2027-12-31',
    'Save 10% up to ₹150 on monthly grocery baskets above ₹699.'
  );
  insertOffer.run(
    'Zero Delivery Fee Express',
    'FREEDEL',
    'free_delivery',
    'all',
    null,
    0,
    199,
    30,
    500,
    '2026-01-01',
    '2027-12-31',
    'Waives standard delivery charges on orders above ₹199.'
  );
  insertOffer.run(
    'Festival Grand Ration Offer ₹100 Off',
    'FESTIVE100',
    'festival',
    'all',
    null,
    100,
    1299,
    100,
    300,
    '2026-01-01',
    '2027-12-31',
    'Flat ₹100 off on bulk festival & family ration orders above ₹1,299.'
  );
  insertOffer.run(
    'Buy 2 Get 1 Free on Masala & Tea',
    null,
    'buy2get1',
    'category',
    catIds['spices-masala'],
    0,
    0,
    0,
    0,
    '2026-01-01',
    '2027-12-31',
    'Automatic Buy 2 Get 1 Free offer applied in cart on Spices & Masala items.'
  );

  // Seed a sample holiday
  db.prepare(`
    INSERT INTO holidays (date, title, type, special_opening_time, special_closing_time, is_closed)
    VALUES ('2027-03-24', 'Holi Festival Half-Day', 'festival', '08:00', '13:00', 0)
  `).run();
}
