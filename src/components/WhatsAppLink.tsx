'use client';

import React from 'react';
import { buildContactHref, ContactContextType, ContactLocation } from '@/lib/contact-channels';
import { ContactChannelGlyph } from '@/components/contact/ContactChannelButtons';

/**
 * Legacy-compatible helper returning the server-side redirect path.
 * Never exposes any phone number or direct wa.me URL in client code.
 */
export function whatsAppHref(
  _message?: string,
  options: {
    context?: ContactContextType;
    productSlug?: string;
    variantId?: string;
    quantity?: number;
    locale?: string;
    location?: ContactLocation;
  } = {}
): string {
  return buildContactHref('whatsapp', options);
}

export function WhatsAppMark({ className = 'h-5 w-5' }: { className?: string }) {
  return <ContactChannelGlyph channel="whatsapp" className={className} />;
}

export default function WhatsAppLink({
  variant = 'icon',
  className = '',
  locale = 'en',
  location = 'footer',
  productSlug,
  variantId,
  quantity,
}: {
  variant?: 'icon' | 'button';
  message?: string;
  className?: string;
  locale?: string;
  location?: ContactLocation;
  productSlug?: string;
  variantId?: string;
  quantity?: number;
}) {
  const icon = variant === 'icon';
  const href = buildContactHref('whatsapp', {
    context: productSlug ? 'product' : 'general',
    productSlug,
    variantId,
    quantity,
    locale,
    location,
  });

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      aria-label="Chat on WhatsApp"
      className={
        icon
          ? `inline-flex items-center justify-center text-[#25D366] transition hover:text-[#128C7E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${className}`
          : `inline-flex items-center justify-center gap-2 rounded-lg border border-[#25D366] bg-white px-4 py-3.5 text-xs font-semibold text-[#128C7E] transition hover:bg-[#25D366]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${className}`
      }
    >
      <WhatsAppMark className={icon ? 'h-5 w-5' : 'h-4 w-4'} />
      {icon ? null : <span>Chat on WhatsApp</span>}
    </a>
  );
}
