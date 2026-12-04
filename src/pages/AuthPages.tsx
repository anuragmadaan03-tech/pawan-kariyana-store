import { Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StoreLogoMark } from '../components/NavbarAndFooter.tsx';
import { apiRequest } from '../lib/api.ts';
import type { AppPage, AuthUser } from '../types.ts';

export function CustomerLoginPage({
  onAuthSuccess,
  onNavigate,
}: {
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: { phone, password },
      });
      onAuthSuccess(res.user, res.token);
      onNavigate('account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="mb-3 flex items-center gap-2.5">
          <StoreLogoMark sizeClass="h-10 w-10" />
          <span className="font-display text-base font-bold text-slate-900">Pawan Karyana Store</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Customer Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your saved Kaithal addresses, wishlist, order tracking, and PDF invoices.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">10-Digit Mobile Number</label>
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="98XXXXXXXX"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
          New to Pawan Karyana Store?{' '}
          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="font-semibold text-blue-700 hover:underline"
          >
            Create Customer Account
          </button>
        </div>
      </div>
    </main>
  );
}

export function CustomerRegisterPage({
  onAuthSuccess,
  onNavigate,
}: {
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/register', {
        method: 'POST',
        body: { name, phone, email: email || undefined, password },
      });
      onAuthSuccess(res.user, res.token);
      onNavigate('account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="mb-3 flex items-center gap-2.5">
          <StoreLogoMark sizeClass="h-10 w-10" />
          <span className="font-display text-base font-bold text-slate-900">Pawan Karyana Store</span>
        </div>
        <div className="flex items-center gap-2 text-blue-700">
          <UserPlus className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wide">Customer Registration</span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">Create Your Account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enjoy faster Kaithal checkout, saved delivery addresses, and order history.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rajesh Sharma"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">10-Digit Mobile Number *</label>
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="98XXXXXXXX"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Email (Optional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Create Password (min 6 chars) *</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="font-semibold text-blue-700 hover:underline"
          >
            Sign In
          </button>
        </div>
      </div>
    </main>
  );
}

export function OwnerLoginPage({
  onAuthSuccess,
  onNavigate,
}: {
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const [ownerName, setOwnerName] = useState('Pawan Kumar');
  const [ownerPhone, setOwnerPhone] = useState('9817041116');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<{ setupRequired: boolean }>('/api/auth/owner/status')
      .then((s) => setSetupRequired(s.setupRequired))
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  async function handleFirstRunSetup(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/owner/setup', {
        method: 'POST',
        body: { name: ownerName, phone: ownerPhone, password },
      });
      onAuthSuccess(res.user, res.token);
      onNavigate('owner-dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/owner/login', {
        method: 'POST',
        body: { password },
      });
      onAuthSuccess(res.user, res.token);
      onNavigate('owner-dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid owner credentials.';
      if (msg.toLowerCase().includes('not set up yet')) {
        setSetupRequired(true);
        setError('No owner password is set yet — create your owner password below.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="mb-3 flex items-center gap-2.5">
          <StoreLogoMark sizeClass="h-10 w-10" />
          <span className="font-display text-base font-bold text-slate-900">Pawan Karyana Store</span>
        </div>
        <div className="flex items-center gap-2 text-blue-700">
          <Lock className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Authorized Store Management
          </span>
        </div>

        {statusLoading ? (
          <div className="mt-6 h-40 animate-pulse rounded-xl bg-slate-100" />
        ) : setupRequired ? (
          <>
            <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
              First-Run Owner Setup
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Claim and lock your Pawan Karyana Store owner password. Only you will control store open/close status, prices, stock, and bill scanning.
            </p>
            <form onSubmit={handleFirstRunSetup} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Owner Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Store Contact Number</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Set Owner Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {error && <p className="text-xs font-medium text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{loading ? 'Securing Owner Portal...' : 'Claim Owner Account & Open Dashboard'}</span>
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">Owner Sign In</h1>
            <p className="mt-1 text-sm text-slate-600">
              Enter your store owner passcode to manage inventory, orders, AI bill scanning, and store open/close controls.
            </p>
            <form onSubmit={handleOwnerLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Owner Password / Passcode</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter owner password"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              {error && <p className="text-xs font-medium text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
              >
                {loading ? 'Verifying...' : 'Sign In to Owner Dashboard'}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
