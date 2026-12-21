'use client';

export type WholesaleAnalyticsEvent =
  | 'wholesale_page_view'
  | 'bulk_tier_reached'
  | 'bulk_add_to_cart'
  | 'wholesale_inquiry_submit'
  | 'wholesale_nav_click'
  | 'invoice_download_click'
  | 'invoice_generated'
  | 'invoice_email_submit'
  | 'invoice_email_sent'
  | 'invoice_resume'
  | 'invoice_to_checkout';

export type PromoAnalyticsEvent =
  | 'promo_view'
  | 'promo_click'
  | 'select_promotion'
  | 'offer_applied'
  | 'free_shipping_threshold_reached'
  | 'promo_add_to_cart'
  | 'promo_purchase'
  | 'promo_signup';

export function trackWholesaleEvent(
  eventName: WholesaleAnalyticsEvent,
  params: Record<string, string | number | boolean | undefined> = {}
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = { event: eventName, ...params, timestamp: Date.now() };
    const win = window as unknown as {
      dataLayer?: Array<Record<string, unknown>>;
      gtag?: (...args: unknown[]) => void;
    };
    if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push(payload);
    }
    if (typeof win.gtag === 'function') {
      win.gtag('event', eventName, params);
    }
    window.dispatchEvent(new CustomEvent('fusion:analytics', { detail: payload }));
  } catch {
    // Non-blocking telemetry
  }
}

export function trackPromoEvent(
  eventName: PromoAnalyticsEvent,
  params: Record<string, string | number | boolean | undefined> = {}
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = { event: eventName, ...params, timestamp: Date.now() };
    const win = window as unknown as {
      dataLayer?: Array<Record<string, unknown>>;
      gtag?: (...args: unknown[]) => void;
    };
    if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push(payload);
    }
    if (typeof win.gtag === 'function') {
      win.gtag('event', eventName, params);
    }
    window.dispatchEvent(new CustomEvent('fusion:analytics', { detail: payload }));
  } catch {
    // Non-blocking telemetry
  }
}
