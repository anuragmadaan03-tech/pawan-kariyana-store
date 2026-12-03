import { Menu, Phone, Search, ShoppingBag, User, X } from 'lucide-react';
import { useState } from 'react';
import type { AppPage, AuthUser, StoreInfoBundle } from '../types.ts';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage, extra?: { categorySlug?: string }) => void;
  cartCount: number;
  user: AuthUser | null;
  storeInfo: StoreInfoBundle | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
}

export function StoreLogoMark() {
  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#1D4ED8" />
      <path
        d="M11 14h14l-1.4 11.5a2 2 0 0 1-2 1.75h-7.2a2 2 0 0 1-2-1.75L11 14Z"
        fill="#FFFFFF"
      />
      <path
        d="M14.5 14v-1.8a3.5 3.5 0 0 1 7 0V14"
        fill="none"
        stroke="#BFDBFE"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="20.5" r="2.2" fill="#1D4ED8" />
    </svg>
  );
}

export function Navbar({
  currentPage,
  onNavigate,
  cartCount,
  user,
  storeInfo,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const live = storeInfo?.liveStatus;
  const delivery = storeInfo?.deliverySettings;
  const phone = live?.settings?.phone || '9817041116';

  const navItems: Array<{ label: string; page: AppPage }> = [
    { label: 'Home', page: 'home' },
    { label: 'All Products', page: 'products' },
    { label: 'Categories', page: 'categories' },
    { label: 'Offers', page: 'offers' },
    { label: 'Track Order', page: 'track-order' },
  ];

  return (
    <div className="sticky top-0 z-40 bg-white">
      {/* Slim operational notice bar (<= 36px) */}
      <div className="border-b border-blue-900/10 bg-blue-700 px-4 py-1.5 text-xs text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-2 truncate">
            <span className="font-semibold whitespace-nowrap">
              {live ? `${live.statusLabel}: ${live.reason}` : 'Kaithal Same-Day Grocery Delivery'}
            </span>
            {delivery && (
              <>
                <span aria-hidden="true" className="hidden text-blue-200 sm:inline">
                  ·
                </span>
                <span className="hidden truncate text-blue-100 sm:inline">
                  Free delivery above ₹{delivery.free_delivery_min_order}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <a
              href={`tel:+91${phone}`}
              className="flex items-center gap-1 font-medium text-white hover:text-blue-100 whitespace-nowrap"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{phone}</span>
            </a>
            <button
              type="button"
              onClick={() => onNavigate(user?.role === 'owner' ? 'owner-dashboard' : 'owner-login')}
              className="hidden text-blue-100 hover:text-white underline underline-offset-2 sm:inline whitespace-nowrap"
            >
              {user?.role === 'owner' ? 'Owner Dashboard' : 'Owner Portal'}
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-zone header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          >
            <StoreLogoMark />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Pawan Karyana Store
            </span>
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => {
              const active = currentPage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => onNavigate(item.page)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-blue-700 ${
                    active ? 'text-blue-700 underline underline-offset-8 decoration-2' : ''
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search + Account + Primary Cart CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label="Search products"
              onClick={() => setSearchOpen((s) => !s)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-blue-700 transition-colors"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                onNavigate(
                  user ? (user.role === 'owner' ? 'owner-dashboard' : 'account') : 'login'
                )
              }
              className="hidden sm:flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <User className="h-4 w-4" />
              <span>{user ? user.name.split(' ')[0] : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart</span>
              <span className="tabular-nums rounded bg-blue-800 px-1.5 py-0.5 text-xs">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit();
                setSearchOpen(false);
              }}
              className="mx-auto flex max-w-3xl items-center gap-2"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Basmati rice, chakki atta, mustard oil, ghee, spices..."
                autoFocus
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => {
                    onNavigate(item.page);
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    currentPage === item.page
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onNavigate(user ? (user.role === 'owner' ? 'owner-dashboard' : 'account') : 'login');
                  setMobileMenuOpen(false);
                }}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {user ? `My Account (${user.name})` : 'Customer Login / Register'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate(user?.role === 'owner' ? 'owner-dashboard' : 'owner-login');
                  setMobileMenuOpen(false);
                }}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-blue-700 hover:bg-blue-50"
              >
                {user?.role === 'owner' ? 'Owner Dashboard' : 'Owner Login'}
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}

export function Footer({
  onNavigate,
  storeInfo,
}: {
  onNavigate: (page: AppPage) => void;
  storeInfo: StoreInfoBundle | null;
}) {
  const settings = storeInfo?.liveStatus?.settings;
  const phone = settings?.phone || '9817041116';
  const wa = settings?.whatsapp_number || '9817041116';
  const address = settings?.address || 'Main Bazaar, Near Sabzi Mandi, Kaithal, Haryana 136027';

  return (
    <footer className="border-t border-slate-200 bg-slate-50 text-slate-600">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <StoreLogoMark />
              <span className="font-display text-lg font-bold text-slate-900">
                {settings?.store_name || 'Pawan Karyana Store'}
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
              {settings?.tagline || "Kaithal's Trusted Family Grocery & Kirana Mart"}. Serving fresh grains, pure oils,
              authentic spices, and daily household essentials across Kaithal, Haryana.
            </p>
            <div className="mt-4 space-y-1 text-sm text-slate-700">
              <p>{address}</p>
              <p>
                Call / Inquiry:{' '}
                <a href={`tel:+91${phone}`} className="font-semibold text-blue-700 hover:underline">
                  +91 {phone}
                </a>{' '}
                · UPI: <span className="font-mono text-xs font-semibold">{settings?.upi_id || '9817041116@fam'}</span>
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={`https://wa.me/91${wa}?text=${encodeURIComponent('Hello Pawan Karyana Store, I have a grocery inquiry.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                WhatsApp Order & Inquiry
              </a>
              <a
                href={`tel:+91${phone}`}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Call {phone}
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Shop & Account</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('products')} className="hover:text-blue-700">
                  All Products
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('categories')} className="hover:text-blue-700">
                  Grocery Categories
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('offers')} className="hover:text-blue-700">
                  Offers & Coupons
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('orders')} className="hover:text-blue-700">
                  My Orders
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('track-order')} className="hover:text-blue-700">
                  Track Order
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Store & Policies</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-blue-700">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('contact')} className="hover:text-blue-700">
                  Contact & Complaints
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-blue-700">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('terms')} className="hover:text-blue-700">
                  Terms & Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('owner-login')} className="font-medium text-blue-700 hover:underline">
                  Owner Dashboard
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Pawan Karyana Store, Kaithal, Haryana. All rights reserved.</p>
          <p>GSTIN: {settings?.gstin || '06AABCP1234K1Z5'}</p>
        </div>
      </div>
    </footer>
  );
}
