'use client';

import React from 'react';
import {
  buildContactHref,
  ContactChannel,
  ContactContextType,
  ContactHrefParams,
  ContactLocation,
  contactChannelsConfig,
  getContactUiCopy,
  isChannelEnabled,
  isContactEnabled,
} from '@/lib/contact-channels';
import { trackContactClick } from '@/lib/analytics';

export function ContactChannelGlyph({
  channel,
  className = 'h-5 w-5',
}: {
  channel: ContactChannel;
  className?: string;
}) {
  return (
    <svg aria-hidden="true" focusable="false" className={className}>
      <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
    </svg>
  );
}

interface ContactChannelButtonsProps {
  locale?: string;
  currency?: 'EUR' | 'GBP';
  context?: ContactContextType;
  location: ContactLocation;
  productId?: string;
  productSlug?: string;
  productName?: string;
  variantId?: string;
  quantity?: number;
  categorySlug?: string;
  path?: string;
  items?: Array<{ variantId: string; quantity: number }>;
  invoiceRef?: string;
  orderToken?: string;
  pageType?: string;
  variant?: 'card' | 'product' | 'button' | 'footer';
  caption?: string;
  className?: string;
}

function getChannelSurfaceClasses(channel: ContactChannel, variant: 'card' | 'product' | 'button' | 'footer'): string {
  const style = contactChannelsConfig.iconStyle;

  if (style === 'mono') {
    if (variant === 'footer') {
      return 'bg-neutral-800 text-neutral-100 hover:bg-neutral-700 focus-visible:outline-white';
    }
    return 'bg-[#121212] text-[#FBFBF9] hover:bg-[#2A2A2A] focus-visible:outline-[#121212]';
  }

  if (style === 'themed') {
    return 'bg-[#4A5D4E] text-[#FBFBF9] hover:bg-[#3B4A3E] focus-visible:outline-[#4A5D4E]';
  }

  // Default: brand colors with high-contrast white glyph
  if (channel === 'whatsapp') {
    return 'bg-[#25D366] text-white hover:bg-[#1EBE5D] focus-visible:outline-[#128C7E]';
  }
  return 'bg-[#229ED9] text-white hover:bg-[#1B8BC2] focus-visible:outline-[#1B8BC2]';
}

export default function ContactChannelButtons({
  locale = 'en',
  currency = 'EUR',
  context = 'general',
  location,
  productId,
  productSlug,
  productName,
  variantId,
  quantity,
  categorySlug,
  path,
  items,
  invoiceRef,
  orderToken,
  pageType,
  variant = 'product',
  caption,
  className = '',
}: ContactChannelButtonsProps) {
  if (!isContactEnabled()) return null;

  const ui = getContactUiCopy(locale);
  const channels: ContactChannel[] = (['whatsapp', 'telegram'] as ContactChannel[]).filter(isChannelEnabled);
  if (channels.length === 0) return null;

  const sharedParams: ContactHrefParams = {
    context,
    productSlug,
    variantId,
    quantity,
    currency,
    locale,
    location,
    path,
    items,
    categorySlug,
    invoiceRef,
    orderToken,
  };

  const getAriaLabel = (channel: ContactChannel): string => {
    if (productName) {
      return channel === 'whatsapp'
        ? ui.whatsappAriaProduct(productName)
        : ui.telegramAriaProduct(productName);
    }
    return channel === 'whatsapp' ? ui.whatsappAriaGeneric : ui.telegramAriaGeneric;
  };

  const handleTrack = (channel: ContactChannel) => {
    trackContactClick({
      channel,
      location,
      product_id: productId || productSlug,
      category: categorySlug,
      page_type: pageType || context,
    });
  };

  if (variant === 'button') {
    return (
      <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
        {channels.map((channel) => {
          const href = buildContactHref(channel, sharedParams);
          const label = channel === 'whatsapp' ? ui.whatsappButton : ui.telegramButton;
          const ariaLabel = getAriaLabel(channel);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() => handleTrack(channel)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xs transition-transform duration-150 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none ${getChannelSurfaceClasses(channel, 'button')}`}
            >
              <ContactChannelGlyph channel={channel} className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </a>
          );
        })}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        className={`flex items-center gap-1.5 min-h-[44px] ${className}`}
        aria-label={ui.askAboutProduct}
      >
        {channels.map((channel) => {
          const href = buildContactHref(channel, sharedParams);
          const ariaLabel = getAriaLabel(channel);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={(e) => {
                e.stopPropagation();
                handleTrack(channel);
              }}
              className="group/ci inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E]"
            >
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full shadow-xs transition-transform duration-150 motion-safe:group-hover/ci:-translate-y-0.5 motion-reduce:transition-none ${getChannelSurfaceClasses(channel, 'card')}`}
              >
                <ContactChannelGlyph channel={channel} className="h-[18px] w-[18px]" />
              </span>
            </a>
          );
        })}
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        {channels.map((channel) => {
          const href = buildContactHref(channel, sharedParams);
          const ariaLabel = getAriaLabel(channel);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() => handleTrack(channel)}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full shadow-xs transition-transform duration-150 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none ${getChannelSurfaceClasses(channel, 'footer')}`}
            >
              <ContactChannelGlyph channel={channel} className="h-[18px] w-[18px]" />
            </a>
          );
        })}
      </div>
    );
  }

  // Default: 'product' icon row with optional caption
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {caption && (
        <span className="text-xs font-medium text-[#5C5852]">{caption}</span>
      )}
      <div className="inline-flex items-center gap-2">
        {channels.map((channel) => {
          const href = buildContactHref(channel, sharedParams);
          const ariaLabel = getAriaLabel(channel);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() => handleTrack(channel)}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full shadow-sm transition-transform duration-150 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none ${getChannelSurfaceClasses(channel, 'product')}`}
            >
              <ContactChannelGlyph channel={channel} className="h-5 w-5" />
            </a>
          );
        })}
      </div>
    </div>
  );
}
