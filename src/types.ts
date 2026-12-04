export type AppPage =
  | 'home'
  | 'products'
  | 'categories'
  | 'product-detail'
  | 'cart'
  | 'checkout'
  | 'login'
  | 'register'
  | 'account'
  | 'orders'
  | 'track-order'
  | 'offers'
  | 'contact'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'owner-login'
  | 'owner-dashboard';

export interface AuthUser {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  role: 'customer' | 'owner';
}

export interface ProductVariant {
  id: number;
  product_id: number;
  weight_label: string;
  sku: string;
  purchase_price?: number;
  selling_price: number;
  discount_price: number | null;
  stock_qty: number;
  low_stock_threshold: number;
}

export interface Product {
  id: number;
  name: string;
  brand: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  description: string;
  image_url: string;
  gst_percent: number;
  expiry_date: string;
  is_featured: number;
  is_bestseller: number;
  is_special_offer: number;
  avg_rating?: number;
  review_count?: number;
  variants: ProductVariant[];
  reviews?: ProductReview[];
}

export interface ProductReview {
  id: number;
  product_id?: number;
  customer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  product_count: number;
}

export interface Offer {
  id: number;
  title: string;
  code: string | null;
  offer_type: 'percentage' | 'fixed' | 'bogo' | 'buy2get1' | 'free_delivery' | 'first_order' | 'festival';
  scope: 'all' | 'category' | 'product';
  target_id: number | null;
  discount_value: number;
  min_purchase_amount: number;
  max_discount: number;
  usage_limit: number;
  used_count: number;
  start_date: string;
  end_date: string;
  is_active: number;
  description: string;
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

export interface DeliveryArea {
  id: number;
  pincode: string;
  locality: string;
  is_active: number;
}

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
}

export interface LiveStoreStatus {
  isOpenForOrders: boolean;
  ownerManualOpen: boolean;
  ordersPaused: boolean;
  statusLabel: string;
  reason: string;
  nextOpeningText: string;
  effectiveOpeningTime: string;
  effectiveClosingTime: string;
  todayHoliday: { title: string; is_closed: number } | null;
  settings: StoreSettings;
}

export interface StoreInfoBundle {
  liveStatus: LiveStoreStatus;
  deliverySettings: DeliverySettings;
  deliveryAreas: DeliveryArea[];
  activeOffers: Offer[];
  upcomingHolidays: Array<{
    id: number;
    date: string;
    title: string;
    type: string;
    special_opening_time: string;
    special_closing_time: string;
    is_closed: number;
  }>;
}

export interface CartItemLocal {
  productId: number;
  variantId: number;
  quantity: number;
}

export interface CartQuoteLineItem {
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

export interface CartQuote {
  lineItems: CartQuoteLineItem[];
  mrpTotal: number;
  subtotal: number;
  itemSavings: number;
  autoOfferDiscount: number;
  couponDiscount: number;
  totalDiscount: number;
  gstAmount: number;
  deliveryCharge: number;
  freeDeliveryRemaining: number;
  grandTotal: number;
  appliedCoupon: string | null;
  couponMessage: string;
  deliverySettings: DeliverySettings;
  deliveryEligible: boolean;
  deliveryAreaMessage: string;
  errors: string[];
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  variant_id: number;
  product_name: string;
  weight_label: string;
  quantity: number;
  unit_price: number;
  discount_price: number;
  gst_percent: number;
  line_total: number;
}

export interface OrderFeedback {
  id: number;
  order_id: number;
  customer_name: string;
  customer_phone: string;
  overall_rating: number;
  delivery_rating: number;
  review_comment: string;
  has_complaint: number;
  complaint_type: string;
  complaint_message: string;
  complaint_id: number | null;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  invoice_number: string;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  pincode: string;
  locality: string;
  subtotal: number;
  discount_amount: number;
  gst_amount: number;
  delivery_charge: number;
  total_amount: number;
  coupon_code: string;
  payment_method: 'COD' | 'RAZORPAY' | 'UPI_DIRECT';
  payment_status: string;
  order_status: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  upi_reference: string;
  notes: string;
  delivery_instructions?: string;
  customer_lat?: number | null;
  customer_lng?: number | null;
  customer_location_note?: string;
  delivery_partner_name?: string;
  delivery_partner_phone?: string;
  delivery_partner_lat?: number | null;
  delivery_partner_lng?: number | null;
  delivery_partner_location_note?: string;
  delivery_partner_updated_at?: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  feedback?: OrderFeedback | null;
}
