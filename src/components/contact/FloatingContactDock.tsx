'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import { useCommerce } from '@/context/CommerceContext';
import {
  buildContactHref,
  ContactChannel,
  ContactHrefParams,
  contactChannelsConfig,
  getContactUiCopy,
  isChannelEnabled,
  isContactEnabled,
  isExcludedContactPath,
  LiveProductContactEventDetail,
  OVERLAY_STATE_EVENT,
  PRODUCT_CONTACT_CONTEXT_EVENT,
} from '@/lib/contact-channels';
import { trackContactClick } from '@/lib/analytics';
import { ContactChannelGlyph } from './ContactChannelButtons';

export default function FloatingContactDock() {
  const pathname = usePathname() || '/';
  const { locale, currency, cart, isCartOpen } = useCommerce();
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [overlayHidden, setOverlayHidden] = useState(false);
  const [liveProduct, setLiveProduct] = useState<LiveProductContactEventDetail | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const showAfterPx = contactChannelsConfig.dock.showAfterScrollPx || 300;
  const dockEnabled = isContactEnabled() && !isExcludedContactPath(pathname);

  // IntersectionObserver on a top sentinel (no scroll listener)
  useEffect(() => {
    if (!dockEnabled || !contactChannelsConfig.dock.backToTop) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setShowBackToTop(!entry.isIntersecting);
      },
      { threshold: 0 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [dockEnabled]);

  // Listen for live product variant/quantity updates on product pages
  useEffect(() => {
    setLiveProduct(null);
    const onProductContext = (event: Event) => {
      const detail = (event as CustomEvent<LiveProductContactEventDetail | null>).detail;
      setLiveProduct(detail || null);
    };
    window.addEventListener(PRODUCT_CONTACT_CONTEXT_EVENT, onProductContext);
    return () => window.removeEventListener(PRODUCT_CONTACT_CONTEXT_EVENT, onProductContext);
  }, [pathname]);

  // Hide dock when any modal, drawer, or mobile navigation menu is open
  useEffect(() => {
    const checkDialogs = () => {
      const hasModal = Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      setOverlayHidden(hasModal);
    };
    const onOverlayState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      if (typeof detail?.open === 'boolean') {
        setOverlayHidden(detail.open || Boolean(document.querySelector('[role="dialog"][aria-modal="true"]')));
      } else {
        checkDialogs();
      }
    };

    const observer = new MutationObserver(checkDialogs);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'role'] });
    window.addEventListener(OVERLAY_STATE_EVENT, onOverlayState);
    checkDialogs();
    return () => {
      observer.disconnect();
      window.removeEventListener(OVERLAY_STATE_EVENT, onOverlayState);
    };
  }, []);

  if (!dockEnabled) return null;

  const ui = getContactUiCopy(locale);
  const channels: ContactChannel[] = (['whatsapp', 'telegram'] as ContactChannel[]).filter(isChannelEnabled);
  const hiddenByOverlay = isCartOpen || overlayHidden;

  // Determine page-aware context
  const isProductPage = pathname.includes('/products/');
  const isCartPage = pathname.endsWith('/cart') || pathname.includes('/cart/');
  const isWholesalePage = pathname.includes('/wholesale');
  const isCheckoutPage = pathname.includes('/checkout');
  const productSlugFromPath = isProductPage ? pathname.split('/products/')[1]?.split('/')[0] : undefined;

  const hrefParams: ContactHrefParams = (() => {
    if (isProductPage && (liveProduct?.productSlug || productSlugFromPath)) {
      return {
        context: 'product',
        productSlug: liveProduct?.productSlug || productSlugFromPath,
        variantId: liveProduct?.variantId,
        quantity: liveProduct?.quantity,
        currency,
        locale,
        location: 'dock',
        path: pathname,
      };
    }
    if (isCartPage && cart.length > 0) {
      return {
        context: 'cart',
        items: cart.slice(0, 10).map((item) => ({ variantId: item.id, quantity: item.quantity })),
        currency,
        locale,
        location: 'dock',
        path: pathname,
      };
    }
    if (isWholesalePage) {
      return {
        context: 'wholesale',
        currency,
        locale,
        location: 'dock',
        path: pathname,
      };
    }
    return {
      context: 'general',
      currency,
      locale,
      location: 'dock',
      path: pathname,
    };
  })();

  const handleBackToTop = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    const main = document.querySelector('main') || document.body;
    if (main instanceof HTMLElement) {
      if (!main.hasAttribute('tabindex')) {
        main.setAttribute('tabindex', '-1');
      }
      main.focus({ preventScroll: true });
    }
  };

  // Bottom offset: respect MobileBottomNav, sticky product ATC bar on mobile, safe-area-inset-bottom, and --floating-bottom-offset
  const bottomPositionClass = isCheckoutPage
    ? 'bottom-[calc(1rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))] lg:bottom-[calc(1.5rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))]'
    : isProductPage
    ? 'bottom-[calc(var(--mobile-bottom-nav-height,4rem)+4.75rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))] lg:bottom-[calc(1.5rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))]'
    : 'bottom-[calc(var(--mobile-bottom-nav-height,4rem)+0.85rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))] lg:bottom-[calc(1.5rem+var(--floating-bottom-offset,0px)+env(safe-area-inset-bottom,0px))]';

  const dockSideClass = contactChannelsConfig.dock.side === 'right' ? 'right-3 sm:right-4' : 'left-3 sm:left-4';

  const getChannelButtonClass = (channel: ContactChannel) => {
    const style = contactChannelsConfig.iconStyle;
    if (style === 'mono') {
      return 'bg-[#121212] text-[#FBFBF9] hover:bg-[#2A2A2A] focus-visible:outline-[#121212]';
    }
    if (style === 'themed') {
      return 'bg-[#4A5D4E] text-[#FBFBF9] hover:bg-[#3B4A3E] focus-visible:outline-[#4A5D4E]';
    }
    return channel === 'whatsapp'
      ? 'bg-[#25D366] text-white hover:bg-[#1EBE5D] focus-visible:outline-[#128C7E]'
      : 'bg-[#229ED9] text-white hover:bg-[#1B8BC2] focus-visible:outline-[#1B8BC2]';
  };

  return (
    <>
      {/* Top sentinel for IntersectionObserver (zero scroll listeners) */}
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-px"
        style={{ height: `${showAfterPx}px` }}
      />

      <aside
        aria-label={ui.dockRegionLabel}
        aria-hidden={hiddenByOverlay || undefined}
        className={`fixed ${dockSideClass} ${bottomPositionClass} z-30 flex flex-col items-center gap-2.5 transition-opacity duration-200 motion-reduce:transition-none ${
          hiddenByOverlay ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >

        {channels.map((channel) => {
          const href = buildContactHref(channel, hrefParams);
          const ariaLabel = liveProduct?.productName
            ? channel === 'whatsapp'
              ? ui.whatsappAriaProduct(liveProduct.productName)
              : ui.telegramAriaProduct(liveProduct.productName)
            : channel === 'whatsapp'
            ? ui.whatsappAriaGeneric
            : ui.telegramAriaGeneric;

          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              tabIndex={hiddenByOverlay ? -1 : 0}
              onClick={() =>
                trackContactClick({
                  channel,
                  location: 'dock',
                  product_id: liveProduct?.productSlug || productSlugFromPath,
                  page_type: hrefParams.context || 'general',
                })
              }
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full shadow-lg ring-1 ring-black/10 transition-transform duration-150 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${getChannelButtonClass(channel)}`}
            >
              <ContactChannelGlyph channel={channel} className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />
            </a>
          );
        })}

        {/* Reserved slot for Back to top so dock never jumps */}
        {contactChannelsConfig.dock.backToTop && (
          <div className="h-11 w-11 sm:h-12 sm:w-12">
            <button
              type="button"
              onClick={handleBackToTop}
              aria-label={ui.backToTop}
              title={ui.backToTop}
              tabIndex={showBackToTop && !hiddenByOverlay ? 0 : -1}
              aria-hidden={!showBackToTop || hiddenByOverlay || undefined}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#E5E3DD] bg-[#4A5D4E] text-[#FBFBF9] shadow-lg transition-all duration-200 motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none hover:bg-[#3B4A3E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E] cursor-pointer ${
                showBackToTop
                  ? 'opacity-100 scale-100'
                  : 'pointer-events-none opacity-0 scale-95'
              }`}
            >
              <ArrowUp className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
