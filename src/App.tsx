import { useEffect, useState } from 'react';
import { Footer, Navbar } from './components/NavbarAndFooter.tsx';
import { apiRequest } from './lib/api.ts';
import { MyAccountPage, MyOrdersPage, OrderTrackingPage } from './pages/AccountAndOrdersPages.tsx';
import { CustomerLoginPage, CustomerRegisterPage, OwnerLoginPage } from './pages/AuthPages.tsx';
import { CartPage, CheckoutPage } from './pages/CartAndCheckoutPages.tsx';
import { AllProductsPage, CategoriesPage, OffersPage, ProductDetailPage } from './pages/CatalogPages.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage.tsx';
import { AboutPage, ContactPage, PrivacyPolicyPage, TermsPage } from './pages/StaticPages.tsx';
import type {
  AppPage,
  AuthUser,
  CartItemLocal,
  CartQuote,
  Category,
  Product,
  StoreInfoBundle,
} from './types.ts';

function getInitialPage(): AppPage {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '') as AppPage;
  const validPages: AppPage[] = [
    'home',
    'products',
    'categories',
    'product-detail',
    'cart',
    'checkout',
    'login',
    'register',
    'account',
    'orders',
    'track-order',
    'offers',
    'contact',
    'about',
    'privacy',
    'terms',
    'owner-login',
    'owner-dashboard',
  ];
  return validPages.includes(path) ? path : 'home';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>(getInitialPage);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');
  const [selectedProductId, setSelectedProductId] = useState<number>(1);
  const [trackOrderNumber, setTrackOrderNumber] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Auth held strictly in React memory (never persisted in localStorage)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  // Storefront data from SQLite backend
  const [storeInfo, setStoreInfo] = useState<StoreInfoBundle | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Cart & wishlist state
  const [cartItems, setCartItems] = useState<CartItemLocal[]>([]);
  const [couponCode, setCouponCode] = useState<string>('');
  const [pincode, setPincode] = useState<string>('136027');
  const [cartQuote, setCartQuote] = useState<CartQuote | null>(null);
  const [wishlistedIds, setWishlistedIds] = useState<number[]>([]);
  const [toast, setToast] = useState<string>('');

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 2600);
  }

  async function refreshPublicStore() {
    const [infoRes, catRes, prodRes] = await Promise.all([
      apiRequest<StoreInfoBundle>('/api/store-info'),
      apiRequest<{ categories: Category[] }>('/api/categories'),
      apiRequest<{ products: Product[] }>('/api/products'),
    ]);
    setStoreInfo(infoRes);
    setCategories(catRes.categories || []);
    setProducts(prodRes.products || []);
  }

  useEffect(() => {
    refreshPublicStore().catch(() => {});
  }, []);

  // Recompute live cart bill via backend whenever cart, coupon, or PIN changes
  useEffect(() => {
    if (cartItems.length === 0) {
      setCartQuote(null);
      return;
    }
    apiRequest<{ quote: CartQuote }>('/api/cart/quote', {
      method: 'POST',
      token,
      body: {
        items: cartItems.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        couponCode,
        pincode,
      },
    })
      .then((res) => setCartQuote(res.quote))
      .catch(() => {});
  }, [cartItems, couponCode, pincode, token]);

  // Load customer wishlist when signed in
  useEffect(() => {
    if (token && user?.role === 'customer') {
      apiRequest<{ productIds: number[] }>('/api/customer/wishlist', { token })
        .then((res) => setWishlistedIds(res.productIds || []))
        .catch(() => {});
    } else {
      setWishlistedIds([]);
    }
  }, [token, user]);

  function navigate(
    page: AppPage,
    extra?: { categorySlug?: string; productId?: number; trackNumber?: string }
  ) {
    if (extra?.categorySlug !== undefined) setSelectedCategorySlug(extra.categorySlug);
    if (extra?.productId !== undefined) setSelectedProductId(extra.productId);
    if (extra?.trackNumber !== undefined) setTrackOrderNumber(extra.trackNumber);
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAddToCart(productId: number, variantId: number) {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.variantId === variantId);
      if (existing) {
        return prev.map((i) => (i.variantId === variantId ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { productId, variantId, quantity: 1 }];
    });
    showToast('Added item to cart');
  }

  function handleUpdateQty(variantId: number, qty: number) {
    setCartItems((prev) => {
      if (qty <= 0) return prev.filter((i) => i.variantId !== variantId);
      return prev.map((i) => (i.variantId === variantId ? { ...i, quantity: qty } : i));
    });
  }

  async function handleToggleWishlist(productId: number) {
    if (!token || user?.role !== 'customer') {
      showToast('Please sign in to save favourites');
      navigate('login');
      return;
    }
    try {
      const res = await apiRequest<{ wishlisted: boolean }>('/api/customer/wishlist/toggle', {
        method: 'POST',
        token,
        body: { productId },
      });
      setWishlistedIds((prev) =>
        res.wishlisted ? [...prev, productId] : prev.filter((id) => id !== productId)
      );
      showToast(res.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch {
      showToast('Unable to update wishlist');
    }
  }

  function handleAuthSuccess(authUser: AuthUser, authToken: string) {
    setUser(authUser);
    setToken(authToken);
    showToast(`Signed in as ${authUser.name}`);
  }

  function handleLogout() {
    setUser(null);
    setToken(null);
    setWishlistedIds([]);
    navigate('home');
    showToast('Signed out');
  }

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  // Owner dashboard has its own dedicated mobile-ready management layout
  if (currentPage === 'owner-dashboard') {
    return (
      <OwnerDashboardPage
        user={user}
        token={token}
        onLogout={handleLogout}
        onNavigate={navigate}
        onRefreshPublicStore={refreshPublicStore}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar
        currentPage={currentPage}
        onNavigate={navigate}
        cartCount={cartCount}
        user={user}
        storeInfo={storeInfo}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={() => navigate('products')}
      />

      <div className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            products={products}
            categories={categories}
            storeInfo={storeInfo}
            cartItems={cartItems}
            wishlistedIds={wishlistedIds}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onNavigate={navigate}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onToggleWishlist={handleToggleWishlist}
          />
        )}

        {currentPage === 'products' && (
          <AllProductsPage
            products={products}
            categories={categories}
            initialCategorySlug={selectedCategorySlug}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            cartItems={cartItems}
            wishlistedIds={wishlistedIds}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onToggleWishlist={handleToggleWishlist}
            onNavigate={navigate}
          />
        )}

        {currentPage === 'categories' && (
          <CategoriesPage
            categories={categories}
            onSelectCategory={(slug) => navigate('products', { categorySlug: slug })}
          />
        )}

        {currentPage === 'product-detail' && (
          <ProductDetailPage
            productId={selectedProductId}
            user={user}
            token={token}
            cartItems={cartItems}
            wishlistedIds={wishlistedIds}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onToggleWishlist={handleToggleWishlist}
            onBack={() => navigate('products')}
          />
        )}

        {currentPage === 'cart' && (
          <CartPage
            cartItems={cartItems}
            quote={cartQuote}
            couponCode={couponCode}
            onCouponChange={setCouponCode}
            pincode={pincode}
            onPincodeChange={setPincode}
            storeInfo={storeInfo}
            onUpdateQty={handleUpdateQty}
            onClearCart={() => setCartItems([])}
            onNavigate={navigate}
          />
        )}

        {currentPage === 'checkout' && (
          <CheckoutPage
            cartItems={cartItems}
            quote={cartQuote}
            couponCode={couponCode}
            pincode={pincode}
            onPincodeChange={setPincode}
            user={user}
            token={token}
            storeInfo={storeInfo}
            onClearCart={() => setCartItems([])}
            onNavigate={navigate}
          />
        )}

        {currentPage === 'login' && (
          <CustomerLoginPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />
        )}

        {currentPage === 'register' && (
          <CustomerRegisterPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />
        )}

        {currentPage === 'owner-login' && (
          <OwnerLoginPage onAuthSuccess={handleAuthSuccess} onNavigate={navigate} />
        )}

        {currentPage === 'account' && (
          <MyAccountPage
            user={user}
            token={token}
            storeInfo={storeInfo}
            cartItems={cartItems}
            wishlistedIds={wishlistedIds}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onToggleWishlist={handleToggleWishlist}
            onLogout={handleLogout}
            onNavigate={navigate}
          />
        )}

        {currentPage === 'orders' && (
          <MyOrdersPage user={user} token={token} storeInfo={storeInfo} onNavigate={navigate} />
        )}

        {currentPage === 'track-order' && (
          <OrderTrackingPage
            initialOrderNumber={trackOrderNumber}
            storeInfo={storeInfo}
            user={user}
            token={token}
          />
        )}

        {currentPage === 'offers' && (
          <OffersPage
            offers={storeInfo?.activeOffers || []}
            onApplyCoupon={(code) => {
              setCouponCode(code);
              showToast(`Coupon ${code} ready in Cart`);
              navigate('cart');
            }}
          />
        )}

        {currentPage === 'contact' && <ContactPage storeInfo={storeInfo} />}
        {currentPage === 'about' && <AboutPage storeInfo={storeInfo} />}
        {currentPage === 'privacy' && <PrivacyPolicyPage />}
        {currentPage === 'terms' && <TermsPage />}
      </div>

      <Footer onNavigate={navigate} storeInfo={storeInfo} />

      {toast && (
        <div className="fixed right-4 bottom-4 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
