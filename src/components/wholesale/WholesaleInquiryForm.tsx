'use client';

import React, { useState } from 'react';
import { Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { submitWholesaleInquiryAction } from '@/actions/wholesale';
import { trackWholesaleEvent } from '@/lib/analytics';
import { WhatsAppMark } from '@/components/WhatsAppLink';

interface WholesaleInquiryFormProps {
  locale: string;
  whatsappNumber?: string;
  productNames: string[];
}

export default function WholesaleInquiryForm({
  locale,
  whatsappNumber,
  productNames,
}: WholesaleInquiryFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [productInterest, setProductInterest] = useState(productNames[0] || 'Artisan Chocolate Bars');
  const [estimatedQuantity, setEstimatedQuantity] = useState('500');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const qtyNum = parseInt(estimatedQuantity, 10);
      const res = await submitWholesaleInquiryAction({
        name,
        email,
        phone,
        company: company || undefined,
        productInterest,
        estimatedQuantity: Number.isInteger(qtyNum) && qtyNum > 0 ? qtyNum : 100,
        message,
        locale,
        website,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Could not submit inquiry.');
        return;
      }

      trackWholesaleEvent('wholesale_inquiry_submit', {
        productInterest,
        estimatedQuantity: Number.isInteger(qtyNum) ? qtyNum : 100,
        locale,
      });
      setSuccessMsg(res.message || 'Your wholesale inquiry has been received.');
      setMessage('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Submission failed. Please email sales@fusionbars.eu.');
    } finally {
      setSubmitting(false);
    }
  };

  const cleanWa = whatsappNumber?.replace(/[^\d]/g, '') || '';
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        'Hello Fusion Mushroom Bars EU Wholesale Desk, I would like to request a quote for a bulk order.'
      )}`
    : null;

  if (successMsg) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-xl font-bold text-[#121212]">Wholesale Inquiry Received</h3>
        <p className="text-sm text-[#121212] max-w-md mx-auto">{successMsg}</p>
        <button
          type="button"
          onClick={() => setSuccessMsg(null)}
          className="text-xs font-semibold text-[#4A5D4E] hover:underline cursor-pointer"
        >
          Send another inquiry &rarr;
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Honeypot anti-spam trap */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="wholesale-website">Website</label>
          <input
            id="wholesale-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label htmlFor="ws-name" className="block font-semibold text-[#121212] mb-1">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="ws-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            />
          </div>

          <div>
            <label htmlFor="ws-email" className="block font-semibold text-[#121212] mb-1">
              Business or Contact Email <span className="text-red-500">*</span>
            </label>
            <input
              id="ws-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@company.eu"
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            />
          </div>

          <div>
            <label htmlFor="ws-phone" className="block font-semibold text-[#121212] mb-1">
              Phone / WhatsApp Number <span className="text-red-500">*</span>
            </label>
            <input
              id="ws-phone"
              type="tel"
              required
              minLength={6}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+31 ..."
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            />
          </div>

          <div>
            <label htmlFor="ws-company" className="block font-semibold text-[#121212] mb-1">
              Company / Collective (Optional)
            </label>
            <input
              id="ws-company"
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Store or collective name"
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            />
          </div>

          <div>
            <label htmlFor="ws-interest" className="block font-semibold text-[#121212] mb-1">
              Product Interest <span className="text-red-500">*</span>
            </label>
            <select
              id="ws-interest"
              value={productInterest}
              onChange={(e) => setProductInterest(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            >
              <option value="Mixed Wholesale Allocation">Mixed Wholesale Allocation</option>
              {productNames.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ws-qty" className="block font-semibold text-[#121212] mb-1">
              Estimated Quantity (Units) <span className="text-red-500">*</span>
            </label>
            <input
              id="ws-qty"
              type="number"
              required
              min={1}
              max={1000000}
              value={estimatedQuantity}
              onChange={(e) => setEstimatedQuantity(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
            />
          </div>
        </div>

        <div className="text-xs">
          <label htmlFor="ws-message" className="block font-semibold text-[#121212] mb-1">
            Order Details &amp; Destination Country <span className="text-red-500">*</span>
          </label>
          <textarea
            id="ws-message"
            required
            minLength={10}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share your preferred flavors, destination country, target delivery timeline, or preferred payment method (SEPA / Cryptocurrency)..."
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] outline-none focus:border-[#4A5D4E]"
          />
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-6 py-3 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Sending Inquiry...' : 'Request Custom Wholesale Quote'}</span>
          </button>

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-3 rounded-lg border border-[#25D366] bg-white hover:bg-[#25D366]/10 text-[#128C7E] text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <WhatsAppMark className="w-4 h-4" />
              <span>Chat on WhatsApp</span>
            </a>
          )}
        </div>
      </form>
    </div>
  );
}
