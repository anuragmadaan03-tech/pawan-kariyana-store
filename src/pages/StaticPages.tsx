import { Clock, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useState } from 'react';
import { LiveLocationPreview, getStoreGpsPoint } from '../components/LiveLocationMap.tsx';
import { StoreLogoMark } from '../components/NavbarAndFooter.tsx';
import { apiRequest } from '../lib/api.ts';
import type { StoreInfoBundle } from '../types.ts';

export function ContactPage({ storeInfo }: { storeInfo: StoreInfoBundle | null }) {
  const settings = storeInfo?.liveStatus?.settings;
  const phone = settings?.phone || '9817041116';
  const wa = settings?.whatsapp_number || '9817041116';

  const [name, setName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [issueType, setIssueType] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    try {
      if (issueType === 'General Inquiry') {
        await apiRequest('/api/contact', {
          method: 'POST',
          body: { name, phone: custPhone, message },
        });
      } else {
        await apiRequest('/api/customer/complaints', {
          method: 'POST',
          body: { customerName: name, customerPhone: custPhone, type: issueType, message },
        });
      }
      setMessage('');
      setStatusMsg('Thank you! Your message has been received by Pawan Karyana Store.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to send message.');
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3.5 border-b border-slate-200 pb-6">
        <StoreLogoMark sizeClass="h-12 w-12" />
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Contact Pawan Karyana Store
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Direct inquiry phone, WhatsApp grocery ordering, and customer complaint / price feedback desk.
          </p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Store Address</h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {settings?.address ||
                    'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Calling Inquiry & Support</h2>
                <a href={`tel:+91${phone}`} className="mt-0.5 block font-mono text-base font-bold text-blue-700 hover:underline">
                  +91 {phone}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Store Timings & Status</h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {storeInfo?.liveStatus.statusLabel} — {storeInfo?.liveStatus.reason}
                </p>
              </div>
            </div>
            <a
              href={`https://wa.me/91${wa}?text=${encodeURIComponent('Hello Pawan Karyana Store, I have a question.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Chat on WhatsApp ({wa})</span>
            </a>
          </div>
          {(() => {
            const shopPin = getStoreGpsPoint(settings);
            return (
              <LiveLocationPreview
                title={settings?.store_name || 'Pawan Karyana Store'}
                lat={shopPin.lat}
                lng={shopPin.lng}
                subtitle={shopPin.address}
                heightClass="h-48"
              />
            );
          })()}
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-7 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Send Inquiry, Price Report or Delivery Complaint
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name *"
              className="h-11 rounded-lg border border-slate-300 bg-white px-3.5 text-sm"
            />
            <input
              type="tel"
              required
              maxLength={10}
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="10-Digit Mobile *"
              className="h-11 rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm"
            />
          </div>
          <select
            value={issueType}
            onChange={(e) => setIssueType(e.target.value)}
            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm"
          >
            <option value="General Inquiry">General Store Inquiry / Bulk Order</option>
            <option value="Incorrect Price">Report Incorrect Price</option>
            <option value="Damaged Product">Report Damaged Product</option>
            <option value="Missing Item">Report Missing Item</option>
            <option value="Delivery Issue">Delivery Complaint</option>
          </select>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your inquiry or complaint details..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm"
          />
          <button type="submit" className="h-11 rounded-lg bg-blue-700 px-6 text-sm font-semibold text-white hover:bg-blue-800">
            Submit Message
          </button>
          {statusMsg && <p className="text-xs font-semibold text-emerald-700">{statusMsg}</p>}
        </form>
      </div>
    </main>
  );
}

export function AboutPage({ storeInfo }: { storeInfo: StoreInfoBundle | null }) {
  const settings = storeInfo?.liveStatus?.settings;
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex items-center gap-3.5">
        <StoreLogoMark sizeClass="h-12 w-12" />
        <h1 className="font-display text-3xl font-bold text-slate-900">About Pawan Karyana Store</h1>
      </div>
      <p className="text-base leading-relaxed text-slate-700">
        Located in Kaithal, Haryana (
        {settings?.address ||
          'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027'}
        ), Pawan Karyana Store is a trusted family-run grocery and kirana store committed to delivering fresh grains,
        pure cold-pressed oils, authentic spices, dairy, and daily household essentials at transparent wholesale-friendly prices.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="font-display text-base font-bold text-slate-900">Fresh Mandi Sourcing</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Directly procured from verified regional mills and distributors so every pack of atta, basmati rice, and dal is fresh.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="font-display text-base font-bold text-slate-900">Transparent GST Billing</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Every online and doorstep order includes a downloadable GST tax invoice with clear unit weights and discounts.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="font-display text-base font-bold text-slate-900">Same-Day Kaithal Delivery</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Serving Ashoka Garden Colony, Jat School Gate 4, Model Town, HUDA Sectors 19 &amp; 20, Ambala Road, Karnal Road, and nearby PIN codes. Call {settings?.phone || '9817041116'}.
          </p>
        </div>
      </div>
    </main>
  );
}

export function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
      <h1 className="font-display text-3xl font-bold text-slate-900">Privacy Policy</h1>
      <p className="text-sm leading-relaxed text-slate-700">
        Pawan Karyana Store (Kaithal, Haryana) respects your privacy. Customer names, mobile numbers, and delivery
        addresses are used strictly to process grocery orders, generate GST invoices, and coordinate doorstep deliveries.
      </p>
      <p className="text-sm leading-relaxed text-slate-700">
        We never store UPI PINs, debit/credit card CVVs, or net-banking passwords on our servers. All online transactions
        are processed directly via FamPay UPI to our official store handle (9817041116@fam) or Cash on Delivery.
      </p>
      <p className="text-sm leading-relaxed text-slate-700">
        For data deletion or privacy questions, contact us at +91 9817041116.
      </p>
    </main>
  );
}

export function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
      <h1 className="font-display text-3xl font-bold text-slate-900">Terms & Conditions</h1>
      <p className="text-sm leading-relaxed text-slate-700">
        1. Delivery Coverage: Same-day delivery applies to serviceable Kaithal PIN codes configured by the store owner.
      </p>
      <p className="text-sm leading-relaxed text-slate-700">
        2. Store Hours & Holidays: Orders are accepted only when the store is marked Open by the owner and within active store hours.
      </p>
      <p className="text-sm leading-relaxed text-slate-700">
        3. Returns & Refunds: Damaged, expired, or missing items reported within 24 hours via My Account or +91 9817041116 qualify for replacement or verified refund.
      </p>
    </main>
  );
}
