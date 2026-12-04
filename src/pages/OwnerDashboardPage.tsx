import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  Clock,
  CreditCard,
  FolderTree,
  IndianRupee,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Package,
  Power,
  ScanLine,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  Users,
  Volume2,
  VolumeX,
  Warehouse,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BillScannerPanel } from '../components/owner/BillScannerPanel.tsx';
import {
  OwnerCategoriesPanel,
  OwnerInventoryPanel,
  OwnerPricePanel,
  OwnerProductsPanel,
} from '../components/owner/OwnerCatalogAndOps.tsx';
import {
  OwnerDeliveryPanel,
  OwnerEngagementAndReportsPanel,
  OwnerOffersPanel,
  OwnerOrdersPanel,
  OwnerPaymentsPanel,
  OwnerScheduleAndSettingsPanel,
} from '../components/owner/OwnerSettingsAndOrders.tsx';
import { StoreLogoMark } from '../components/NavbarAndFooter.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  playJaiShreeRamTune,
  stopOrderAlertAudio,
  unlockOrderAlertAudio,
} from '../lib/orderAlertSound.ts';
import type { AppPage, AuthUser, Category, LiveStoreStatus, Order, Product } from '../types.ts';

type OwnerSection =
  | 'overview'
  | 'bill-scanner'
  | 'orders'
  | 'products'
  | 'categories'
  | 'stock'
  | 'prices'
  | 'delivery'
  | 'offers'
  | 'timings'
  | 'holidays'
  | 'payments'
  | 'customers'
  | 'reviews'
  | 'complaints'
  | 'reports'
  | 'website';

interface OverviewKpis {
  todaySales: number;
  todayOrders: number;
  monthlySales: number;
  totalOrders: number;
  pendingOrders: number;
  activeOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
  purchaseExpenses: number;
  estimatedProfit: number;
  unreadNotifications: number;
}

export function OwnerDashboardPage({
  user,
  token,
  onLogout,
  onNavigate,
  onRefreshPublicStore,
}: {
  user: AuthUser | null;
  token: string | null;
  onLogout: () => void;
  onNavigate: (page: AppPage) => void;
  onRefreshPublicStore: () => Promise<void>;
}) {
  const [section, setSection] = useState<OwnerSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [kpis, setKpis] = useState<OverviewKpis | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [liveStatus, setLiveStatus] = useState<LiveStoreStatus | null>(null);
  const [ownerProducts, setOwnerProducts] = useState<Product[]>([]);
  const [ownerCategories, setOwnerCategories] = useState<Category[]>([]);
  const [notifications, setNotifications] = useState<
    Array<{ id: number; title: string; message: string; is_read: number; created_at: string }>
  >([]);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [orderRefreshSignal, setOrderRefreshSignal] = useState(0);
  const [dashboardError, setDashboardError] = useState('');
  const [newOrderBanner, setNewOrderBanner] = useState<{
    orderNumber: string;
    customerName: string;
    totalAmount: number;
  } | null>(null);

  const lastKnownOrderIdRef = useRef<number | null>(null);
  const soundEnabledRef = useRef<boolean>(true);
  soundEnabledRef.current = soundEnabled;

  async function loadDashboardAll() {
    if (!token) return;
    const [ov, pr, ca, no] = await Promise.all([
      apiRequest<{ kpis: OverviewKpis; recentOrders: Order[]; liveStatus: LiveStoreStatus }>('/api/owner/overview', {
        token,
      }),
      apiRequest<{ products: Product[] }>('/api/owner/products', { token }),
      apiRequest<{ categories: Category[] }>('/api/owner/categories', { token }),
      apiRequest<{ notifications: typeof notifications }>('/api/owner/notifications', { token }),
    ]);
    setKpis(ov.kpis);
    setRecentOrders(ov.recentOrders || []);
    setLiveStatus(ov.liveStatus);
    setOwnerProducts(pr.products || []);
    setOwnerCategories(ca.categories || []);
    setNotifications(no.notifications || []);

    const maxOrderId = (ov.recentOrders || []).reduce((max, o) => Math.max(max, o.id), 0);
    if (lastKnownOrderIdRef.current === null) {
      lastKnownOrderIdRef.current = maxOrderId;
    } else if (maxOrderId > lastKnownOrderIdRef.current) {
      lastKnownOrderIdRef.current = maxOrderId;
    }
  }

  useEffect(() => {
    if (user?.role === 'owner' && token) {
      loadDashboardAll().catch((err) =>
        setDashboardError(err instanceof Error ? err.message : 'Unable to load owner dashboard data.')
      );
    }
  }, [user, token]);

  // Unlock browser AudioContext on first owner tap/click inside dashboard
  useEffect(() => {
    const unlock = () => unlockOrderAlertAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopOrderAlertAudio();
    };
  }, []);

  // Poll every 6 seconds for newly arrived customer orders and play "Jai Shree Ram" tune
  useEffect(() => {
    if (user?.role !== 'owner' || !token) return;
    const interval = setInterval(async () => {
      try {
        const ov = await apiRequest<{ kpis: OverviewKpis; recentOrders: Order[]; liveStatus: LiveStoreStatus }>(
          '/api/owner/overview',
          { token }
        );
        const orders = ov.recentOrders || [];
        const maxOrderId = orders.reduce((max, o) => Math.max(max, o.id), 0);

        if (lastKnownOrderIdRef.current !== null && maxOrderId > lastKnownOrderIdRef.current) {
          const newest = orders.find((o) => o.id === maxOrderId) || orders[0];
          lastKnownOrderIdRef.current = maxOrderId;
          setOrderRefreshSignal((s) => s + 1);
          if (newest) {
            setNewOrderBanner({
              orderNumber: newest.order_number,
              customerName: newest.customer_name,
              totalAmount: newest.total_amount,
            });
            if (soundEnabledRef.current) {
              playJaiShreeRamTune({
                orderNumber: newest.order_number,
                customerName: newest.customer_name,
              });
            }
          }
          const no = await apiRequest<{ notifications: typeof notifications }>('/api/owner/notifications', { token });
          setNotifications(no.notifications || []);
        } else if (lastKnownOrderIdRef.current === null) {
          lastKnownOrderIdRef.current = maxOrderId;
        }

        setKpis(ov.kpis);
        setRecentOrders(orders);
        setLiveStatus(ov.liveStatus);
      } catch {
        // Non-blocking background polling
      }
    }, 6000);

    return () => clearInterval(interval);
  }, [user?.role, token]);

  if (!user || user.role !== 'owner' || !token) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Owner Access Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Only authorized Pawan Karyana Store owners can open the management dashboard.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('owner-login')}
          className="mt-5 h-11 rounded-lg bg-blue-700 px-6 text-sm font-semibold text-white"
        >
          Go to Owner Login
        </button>
      </main>
    );
  }

  async function toggleStoreOpenClose() {
    if (!liveStatus || !token) return;
    setDashboardError('');
    try {
      const nextOpen = !liveStatus.ownerManualOpen;
      await apiRequest('/api/owner/store-status', {
        method: 'PUT',
        token,
        body: { isOpen: nextOpen },
      });
      await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Unable to update store status.');
    }
  }

  const navGroups: Array<{ id: OwnerSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Dashboard Overview', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'bill-scanner', label: 'AI Bill Scanner', icon: <ScanLine className="h-4 w-4" /> },
    { id: 'orders', label: 'Order Management', icon: <ShoppingCart className="h-4 w-4" /> },
    { id: 'products', label: 'Product Management', icon: <Package className="h-4 w-4" /> },
    { id: 'categories', label: 'Category Management', icon: <FolderTree className="h-4 w-4" /> },
    { id: 'stock', label: 'Stock & Inventory', icon: <Warehouse className="h-4 w-4" /> },
    { id: 'prices', label: 'Price Management', icon: <IndianRupee className="h-4 w-4" /> },
    { id: 'delivery', label: 'Delivery Settings', icon: <Truck className="h-4 w-4" /> },
    { id: 'offers', label: 'Offers & Coupons', icon: <Tag className="h-4 w-4" /> },
    { id: 'timings', label: 'Store Timings', icon: <Clock className="h-4 w-4" /> },
    { id: 'holidays', label: 'Holiday Management', icon: <Calendar className="h-4 w-4" /> },
    { id: 'payments', label: 'Payment Management', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'customers', label: 'Customer Management', icon: <Users className="h-4 w-4" /> },
    { id: 'reviews', label: 'Customer Reviews', icon: <Star className="h-4 w-4" /> },
    { id: 'complaints', label: 'Complaints', icon: <MessageSquareWarning className="h-4 w-4" /> },
    { id: 'reports', label: 'Sales Reports & Logs', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'website', label: 'Website Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile-Ready Owner Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open owner sections"
              onClick={() => setMobileNavOpen((o) => !o)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <StoreLogoMark sizeClass="h-10 w-10" />
            <div>
              <h1 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                Owner Dashboard · Pawan Karyana Store
              </h1>
              <p className="text-xs text-slate-500 truncate max-w-md">
                {liveStatus?.settings?.address ? liveStatus.settings.address.slice(0, 62) : 'Ashoka Garden Colony, Kaithal'} · Signed in as {user.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Jai Shree Ram New-Order Alert Sound Controls */}
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-amber-300 bg-amber-50">
              <button
                type="button"
                onClick={() => {
                  unlockOrderAlertAudio();
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (!next) {
                    stopOrderAlertAudio();
                  } else {
                    playJaiShreeRamTune({ speak: true });
                  }
                }}
                title="Toggle automatic Jai Shree Ram tune when new order arrives"
                className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                {soundEnabled ? <Volume2 className="h-4 w-4 text-amber-700" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
                <span className="hidden sm:inline">{soundEnabled ? 'Jai Shree Ram Tune: ON' : 'Tune Muted'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockOrderAlertAudio();
                  playJaiShreeRamTune({ speak: true });
                }}
                className="h-10 border-l border-amber-300 bg-amber-100/80 px-2.5 text-[11px] font-bold text-amber-950 hover:bg-amber-200"
              >
                Test Tune
              </button>
            </div>

            {/* Master Store Open/Close Button ONLY in Owner Hand */}
            {liveStatus && (
              <button
                type="button"
                onClick={toggleStoreOpenClose}
                className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold text-white transition-colors whitespace-nowrap ${
                  liveStatus.ownerManualOpen
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>{liveStatus.ownerManualOpen ? 'Shop Open' : 'Shop Closed'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const nextOpen = !showAlertsDrawer;
                setShowAlertsDrawer(nextOpen);
                if (nextOpen) {
                  try {
                    await apiRequest('/api/owner/notifications/read', { method: 'POST', token });
                    await loadDashboardAll();
                  } catch {
                    // Keep drawer open even if mark-read fails transiently
                  }
                }
              }}
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {kpis && kpis.unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-blue-700 px-1.5 text-[10px] font-bold text-white tabular-nums">
                  {kpis.unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hidden sm:inline-flex h-10 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              View Storefront
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="flex h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {dashboardError && (
        <div className="mx-auto max-w-7xl px-4 pt-3">
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
            <span>{dashboardError}</span>
            <button type="button" onClick={() => setDashboardError('')} className="underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Live New Order Banner when Jai Shree Ram Tune Plays */}
      {newOrderBanner && (
        <div className="mx-auto max-w-7xl px-4 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-5 w-5 text-amber-700 shrink-0" />
              <div>
                <p className="font-bold text-sm">
                  🙏 Jai Shree Ram! New Order {newOrderBanner.orderNumber} Received!
                </p>
                <p className="text-amber-900">
                  Customer: <strong>{newOrderBanner.customerName}</strong> · Bill Amount:{' '}
                  <strong className="font-mono">₹{newOrderBanner.totalAmount.toFixed(2)}</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSection('orders');
                  setNewOrderBanner(null);
                }}
                className="h-9 rounded-lg bg-blue-700 px-3.5 font-semibold text-white hover:bg-blue-800"
              >
                View Order Now
              </button>
              <button
                type="button"
                onClick={() => {
                  stopOrderAlertAudio();
                  setNewOrderBanner(null);
                }}
                className="h-9 rounded-lg border border-amber-300 bg-white px-3 font-semibold text-amber-900"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alerts Dropdown */}
      {showAlertsDrawer && (
        <div className="mx-auto max-w-7xl px-4 pt-3">
          <div className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <p className="text-sm font-bold text-slate-900">Owner Notifications</p>
              <button type="button" onClick={() => setShowAlertsDrawer(false)} className="text-xs text-slate-500">
                Close
              </button>
            </div>
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto text-xs">
              {notifications.length === 0 ? (
                <p className="text-slate-500">No alerts.</p>
              ) : (
                notifications.slice(0, 12).map((n) => (
                  <div key={n.id} className="border-b border-slate-100 pb-1.5">
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    <p className="text-slate-600">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:flex-row">
        {/* Sidebar Navigation (Mobile drawer + Desktop fixed rail) */}
        <aside className={`${mobileNavOpen ? 'block' : 'hidden'} w-full shrink-0 lg:block lg:w-64`}>
          <nav className="rounded-xl border border-slate-200 bg-white p-2 space-y-0.5">
            {navGroups.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-blue-700'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <section className="min-w-0 flex-1">
          {section === 'overview' && kpis && (
            <div className="space-y-6">
              {/* Quick Actions Bar for Mobile Owner */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSection('products')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Zap className="h-4 w-4" />
                  <span>Fast Add Products</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('bill-scanner')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <ScanLine className="h-4 w-4" />
                  <span>AI Bill Scanner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('website')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <MapPin className="h-4 w-4" />
                  <span>Set Exact Shop Location</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('orders')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Manage Orders ({kpis.pendingOrders} Pending)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('prices')}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800"
                >
                  <IndianRupee className="h-4 w-4" />
                  <span>Update Prices</span>
                </button>
              </div>

              {/* 11-Metric Business KPI Grid */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {[
                  { label: "Today's Total Sales", value: `₹${kpis.todaySales.toFixed(0)}` },
                  { label: 'Monthly Sales', value: `₹${kpis.monthlySales.toFixed(0)}` },
                  { label: 'Estimated Profit', value: `₹${kpis.estimatedProfit.toFixed(0)}` },
                  { label: 'Purchase Expenses', value: `₹${kpis.purchaseExpenses.toFixed(0)}` },
                  { label: 'Total Orders', value: kpis.totalOrders },
                  { label: 'Pending Orders', value: kpis.pendingOrders },
                  { label: 'Completed Orders', value: kpis.completedOrders },
                  { label: 'Cancelled Orders', value: kpis.cancelledOrders },
                  { label: 'Total Products', value: kpis.totalProducts },
                  { label: 'Low-Stock Alerts', value: kpis.lowStockCount },
                  { label: 'Out-of-Stock Alerts', value: kpis.outOfStockCount },
                  { label: 'Inventory Value', value: `₹${kpis.inventoryValue.toFixed(0)}` },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {(kpis.lowStockCount > 0 || kpis.outOfStockCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-700" />
                    <span>
                      Attention: {kpis.lowStockCount} low-stock and {kpis.outOfStockCount} out-of-stock SKU(s).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('stock')}
                    className="font-bold text-blue-700 underline"
                  >
                    Review Inventory →
                  </button>
                </div>
              )}

              {liveStatus?.settings?.upi_id?.toLowerCase().endsWith('@fam') &&
                !liveStatus?.settings?.backup_upi_id && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                    <div className="flex items-center gap-2 font-semibold">
                      <CreditCard className="h-4 w-4 text-red-700 shrink-0" />
                      <span>
                        UPI Alert: @fam wallet par customers ko &ldquo;Bank limit exceeded&rdquo; error aa sakta hai. Apna Bank UPI ID (@ybl / @oksbi / @paytm) add karein.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('payments')}
                      className="font-bold text-red-800 underline"
                    >
                      Set Bank UPI Now →
                    </button>
                  </div>
                )}

              {/* Recent Orders */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-bold text-slate-900">Recent Customer Orders</h2>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    View All
                  </button>
                </div>
                {recentOrders.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">No orders placed yet.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="text-slate-500 uppercase">
                        <tr>
                          <th className="py-2">Order</th>
                          <th className="py-2">Customer</th>
                          <th className="py-2">Payment</th>
                          <th className="py-2">Status</th>
                          <th className="py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentOrders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-2.5 font-mono font-bold text-slate-900">{o.order_number}</td>
                            <td className="py-2.5 text-slate-700">
                              {o.customer_name} ({o.customer_phone})
                            </td>
                            <td className="py-2.5 text-slate-600">
                              {o.payment_method} · {o.payment_status}
                            </td>
                            <td className="py-2.5 font-semibold text-blue-700">{o.order_status}</td>
                            <td className="py-2.5 text-right font-mono font-bold text-slate-900">
                              ₹{o.total_amount.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'bill-scanner' && (
            <BillScannerPanel
              token={token}
              products={ownerProducts}
              categories={ownerCategories}
              onOpenFastAdd={() => setSection('products')}
              onInventoryUpdated={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'orders' && (
            <OwnerOrdersPanel
              token={token}
              liveStatus={liveStatus}
              onReloadOverview={loadDashboardAll}
              refreshSignal={orderRefreshSignal}
            />
          )}

          {section === 'products' && (
            <OwnerProductsPanel
              token={token}
              products={ownerProducts}
              categories={ownerCategories}
              onReload={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'categories' && (
            <OwnerCategoriesPanel
              token={token}
              categories={ownerCategories}
              onReload={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'stock' && (
            <OwnerInventoryPanel
              token={token}
              onReload={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'prices' && (
            <OwnerPricePanel
              token={token}
              products={ownerProducts}
              onReload={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'delivery' && (
            <OwnerDeliveryPanel token={token} onReloadStoreInfo={onRefreshPublicStore} />
          )}

          {section === 'offers' && (
            <OwnerOffersPanel
              token={token}
              categories={ownerCategories}
              products={ownerProducts}
              onReloadStoreInfo={onRefreshPublicStore}
            />
          )}

          {(section === 'timings' || section === 'holidays') && liveStatus && (
            <OwnerScheduleAndSettingsPanel
              token={token}
              liveStatus={liveStatus}
              mode={section === 'holidays' ? 'holidays' : 'schedule'}
              onReloadStoreInfo={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'website' && liveStatus && (
            <OwnerScheduleAndSettingsPanel
              token={token}
              liveStatus={liveStatus}
              mode="website"
              onReloadStoreInfo={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {section === 'payments' && (
            <OwnerPaymentsPanel
              token={token}
              liveStatus={liveStatus}
              onReloadStoreInfo={async () => {
                await Promise.all([loadDashboardAll(), onRefreshPublicStore()]);
              }}
            />
          )}

          {(section === 'customers' ||
            section === 'reviews' ||
            section === 'complaints' ||
            section === 'reports') && (
            <OwnerEngagementAndReportsPanel token={token} section={section} />
          )}
        </section>
      </div>
    </div>
  );
}
