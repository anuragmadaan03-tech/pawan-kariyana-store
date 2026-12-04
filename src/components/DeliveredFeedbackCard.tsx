import { AlertTriangle, CheckCircle2, MessageSquareWarning, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AuthUser, Order } from '../types.ts';

export function DeliveredFeedbackCard({
  order,
  token,
  user,
  compact = false,
  onSubmitted,
}: {
  order: Order;
  token?: string | null;
  user?: AuthUser | null;
  compact?: boolean;
  onSubmitted?: (updatedOrder: Order) => void;
}) {
  const existing = order.feedback || null;
  const [overallRating, setOverallRating] = useState<number>(existing?.overall_rating || 0);
  const [deliveryRating, setDeliveryRating] = useState<number>(existing?.delivery_rating || 0);
  const [reviewComment, setReviewComment] = useState<string>(existing?.review_comment || '');
  const [complaintChoice, setComplaintChoice] = useState<'none' | 'yes' | ''>(
    existing ? (existing.has_complaint === 1 ? 'yes' : 'none') : ''
  );
  const [complaintType, setComplaintType] = useState<string>(existing?.complaint_type || 'Missing Item');
  const [complaintMessage, setComplaintMessage] = useState<string>(existing?.complaint_message || '');
  const [verifyPhone, setVerifyPhone] = useState<string>(user?.phone || '');
  const [editing, setEditing] = useState<boolean>(!existing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (order.feedback) {
      setOverallRating(order.feedback.overall_rating);
      setDeliveryRating(order.feedback.delivery_rating);
      setReviewComment(order.feedback.review_comment);
      setComplaintChoice(order.feedback.has_complaint === 1 ? 'yes' : 'none');
      setComplaintType(order.feedback.complaint_type || 'Missing Item');
      setComplaintMessage(order.feedback.complaint_message || '');
      setEditing(false);
    } else {
      setEditing(true);
    }
  }, [order.id, order.feedback]);

  if (order.order_status !== 'Delivered') {
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (overallRating < 1 || overallRating > 5) {
      setError('Please tap 1 to 5 stars to rate your delivered order.');
      return;
    }
    if (deliveryRating < 1 || deliveryRating > 5) {
      setError('Please tap 1 to 5 stars to rate the delivery service.');
      return;
    }
    if (reviewComment.trim().length < 3) {
      setError('Please write a short feedback comment (at least 3 characters).');
      return;
    }
    if (complaintChoice === '') {
      setError('Please select whether you have any complaint or everything was good.');
      return;
    }
    if (complaintChoice === 'yes' && complaintMessage.trim().length < 5) {
      setError('Please describe your complaint or missing/damaged item details.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await apiRequest<{ order: Order }>(
        `/api/orders/${encodeURIComponent(order.order_number)}/delivered-feedback`,
        {
          method: 'POST',
          token: token || null,
          body: {
            customerPhone: verifyPhone || user?.phone || '',
            overallRating,
            deliveryRating,
            reviewComment: reviewComment.trim(),
            hasComplaint: complaintChoice === 'yes',
            complaintType: complaintChoice === 'yes' ? complaintType : '',
            complaintMessage: complaintChoice === 'yes' ? complaintMessage.trim() : '',
          },
        }
      );
      setSuccessMsg(
        complaintChoice === 'yes'
          ? 'Rating & complaint submitted to Pawan Karyana Store. Owner will review promptly!'
          : 'Thank you! Your order rating & feedback has been recorded.'
      );
      setEditing(false);
      if (onSubmitted && resp.order) {
        onSubmitted(resp.order);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit rating and complaint.');
    } finally {
      setSubmitting(false);
    }
  }

  if (existing && !editing) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              Delivered Order Feedback Submitted · Overall {existing.overall_rating}/5 ★ · Delivery{' '}
              {existing.delivery_rating}/5 ★
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setComplaintChoice('yes');
              setEditing(true);
            }}
            className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            Update Rating / Raise Complaint
          </button>
        </div>
        <p className="text-slate-700">&ldquo;{existing.review_comment}&rdquo;</p>
        {existing.has_complaint === 1 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
            <strong className="uppercase">{existing.complaint_type || 'Complaint'}:</strong>{' '}
            {existing.complaint_message}
          </div>
        )}
        {successMsg && <p className="font-semibold text-emerald-800">{successMsg}</p>}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border-2 border-amber-300 bg-amber-50/70 ${compact ? 'p-4' : 'p-5'} space-y-3`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Compulsory Rating &amp; Complaint Check ({order.order_number})
            </p>
            <p className="text-xs text-slate-700">
              Your order is Delivered. Please rate your groceries &amp; delivery and confirm whether you have any complaint.
            </p>
          </div>
        </div>
        {existing && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-xs font-semibold text-slate-600 hover:underline"
          >
            Cancel
          </button>
        )}
      </div>

      {/* Overall & Delivery Star Pickers */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-amber-200 bg-white p-3">
          <p className="text-xs font-semibold text-slate-800">1. Product &amp; Store Rating *</p>
          <div className="mt-1.5 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`Rate order ${star} star`}
                onClick={() => setOverallRating(star)}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-6 w-6 ${
                    star <= overallRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
            <span className="ml-2 font-mono text-xs font-bold text-slate-700">
              {overallRating > 0 ? `${overallRating}/5` : 'Select'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-white p-3">
          <p className="text-xs font-semibold text-slate-800">2. Delivery Partner Rating *</p>
          <div className="mt-1.5 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`Rate delivery ${star} star`}
                onClick={() => setDeliveryRating(star)}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-6 w-6 ${
                    star <= deliveryRating ? 'fill-blue-500 text-blue-600' : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
            <span className="ml-2 font-mono text-xs font-bold text-slate-700">
              {deliveryRating > 0 ? `${deliveryRating}/5` : 'Select'}
            </span>
          </div>
        </div>
      </div>

      {/* Review Comment */}
      <div>
        <label className="block text-xs font-semibold text-slate-800">3. Delivery &amp; Quality Review *</label>
        <input
          type="text"
          required
          value={reviewComment}
          onChange={(e) => setReviewComment(e.target.value)}
          placeholder="e.g. Fresh atta & fast delivery at Ashoka Garden Colony"
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      {/* Compulsory Complaint Decision */}
      <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-2.5">
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <MessageSquareWarning className="h-4 w-4 text-amber-700" />
          <span>4. Do you have any Complaint for this Delivered Order? *</span>
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
              complaintChoice === 'none'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <input
              type="radio"
              name={`comp_choice_${order.id}`}
              checked={complaintChoice === 'none'}
              onChange={() => setComplaintChoice('none')}
            />
            <span>All Good — No Complaint</span>
          </label>
          <label
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
              complaintChoice === 'yes'
                ? 'border-red-600 bg-red-50 text-red-900'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <input
              type="radio"
              name={`comp_choice_${order.id}`}
              checked={complaintChoice === 'yes'}
              onChange={() => setComplaintChoice('yes')}
            />
            <span>Yes, Report a Complaint</span>
          </label>
        </div>

        {complaintChoice === 'yes' && (
          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
            <select
              value={complaintType}
              onChange={(e) => setComplaintType(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="Missing Item">Missing Item</option>
              <option value="Damaged Product">Damaged / Torn Pack</option>
              <option value="Delivery Issue">Delivery Issue / Late</option>
              <option value="Quality / Weight Issue">Quality / Weight Issue</option>
              <option value="Incorrect Price">Incorrect Price / Billing</option>
            </select>
            <input
              type="text"
              required
              value={complaintMessage}
              onChange={(e) => setComplaintMessage(e.target.value)}
              placeholder="Write item name & complaint details..."
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs sm:col-span-2"
            />
          </div>
        )}
      </div>

      {!user && (
        <div>
          <label className="block text-xs font-semibold text-slate-800">
            Verify 10-Digit Mobile Number on Order *
          </label>
          <input
            type="tel"
            required
            maxLength={10}
            value={verifyPhone}
            onChange={(e) => setVerifyPhone(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 10-digit phone used on this order"
            className="mt-1 h-9 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs"
          />
        </div>
      )}

      {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
      {successMsg && <p className="text-xs font-semibold text-emerald-700">{successMsg}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="h-10 rounded-lg bg-blue-700 px-5 text-xs font-bold text-white hover:bg-blue-800 disabled:bg-blue-400"
      >
        {submitting ? 'Submitting...' : 'Submit Compulsory Rating & Complaint Feedback'}
      </button>
    </form>
  );
}
