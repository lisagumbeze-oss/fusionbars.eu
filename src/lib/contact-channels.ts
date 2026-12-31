import configJson from '../../contact-channels.config.json';
import { LocaleCode } from '@/types';

export type ContactChannel = 'whatsapp' | 'telegram';
export type ContactContextType = 'product' | 'cart' | 'wholesale' | 'order' | 'crypto' | 'general';
export type ContactLocation =
  | 'product_page'
  | 'shop_card'
  | 'dock'
  | 'cart'
  | 'contact_page'
  | 'wholesale'
  | 'order'
  | 'email'
  | 'footer'
  | 'not_found'
  | 'crypto_guide';

export type ContactIconStyle = 'brand' | 'mono' | 'themed';

export interface ContactChannelsConfig {
  enabled: boolean;
  brandName: string;
  linkMode: 'server' | 'direct';
  whatsapp: { enabled: boolean };
  telegram: { enabled: boolean };
  dock: {
    side: 'left' | 'right';
    backToTop: boolean;
    showAfterScrollPx: number;
  };
  iconStyle: ContactIconStyle;
  showPriceInMessage: boolean;
  messageTemplates: typeof configJson.messageTemplates;
  excludePages: string[];
  telegramClipboardFallback: boolean;
}

export const contactChannelsConfig: ContactChannelsConfig = configJson as ContactChannelsConfig;

export function isContactEnabled(): boolean {
  return Boolean(
    contactChannelsConfig.enabled &&
      (contactChannelsConfig.whatsapp.enabled || contactChannelsConfig.telegram.enabled)
  );
}

export function isChannelEnabled(channel: ContactChannel): boolean {
  if (!contactChannelsConfig.enabled) return false;
  return channel === 'whatsapp'
    ? Boolean(contactChannelsConfig.whatsapp.enabled)
    : Boolean(contactChannelsConfig.telegram.enabled);
}

export function isExcludedContactPath(pathname: string): boolean {
  if (!pathname) return false;
  return contactChannelsConfig.excludePages.some((prefix) => {
    const clean = prefix.startsWith('/') ? prefix : `/${prefix}`;
    return pathname === clean || pathname.startsWith(`${clean}/`) || pathname.includes(`/${clean.slice(1)}/`);
  });
}

export interface ContactHrefParams {
  context?: ContactContextType;
  productSlug?: string;
  variantId?: string;
  quantity?: number;
  currency?: 'EUR' | 'GBP';
  locale?: string;
  location?: ContactLocation;
  path?: string;
  /** Compact list of `variantId:qty` pairs (up to 10) for cart or wholesale selections */
  items?: Array<{ variantId: string; quantity: number }>;
  categorySlug?: string;
  invoiceRef?: string;
  /** Signed, expiring order token generated server-side */
  orderToken?: string;
}

/**
 * Builds a server-mode redirect URL (`/contact/whatsapp?...` or `/contact/telegram?...`).
 * Never contains any phone number, Telegram username, or user-supplied prices.
 */
export function buildContactHref(channel: ContactChannel, params: ContactHrefParams = {}): string {
  const qs = new URLSearchParams();
  if (params.context && params.context !== 'general') qs.set('ctx', params.context);
  if (params.productSlug) qs.set('p', params.productSlug);
  if (params.variantId) qs.set('v', params.variantId);
  if (params.quantity && params.quantity > 1) qs.set('q', String(Math.floor(params.quantity)));
  if (params.currency) qs.set('cur', params.currency);
  if (params.locale) qs.set('loc', params.locale);
  if (params.location) qs.set('src', params.location);
  if (params.path) qs.set('path', params.path);
  if (params.categorySlug) qs.set('cat', params.categorySlug);
  if (params.invoiceRef) qs.set('inv', params.invoiceRef);
  if (params.orderToken) qs.set('ot', params.orderToken);
  if (params.items && params.items.length > 0) {
    const encoded = params.items
      .filter((item) => item.variantId && item.quantity > 0)
      .slice(0, 10)
      .map((item) => `${item.variantId}:${Math.min(1000000, Math.floor(item.quantity))}`)
      .join(',');
    if (encoded) qs.set('items', encoded);
  }
  const query = qs.toString();
  return `/contact/${channel}${query ? `?${query}` : ''}`;
}

export interface ContactUiCopy {
  whatsappButton: string;
  telegramButton: string;
  whatsappAriaGeneric: string;
  telegramAriaGeneric: string;
  whatsappAriaProduct: (productName: string) => string;
  telegramAriaProduct: (productName: string) => string;
  askAboutProduct: string;
  needHelpWithOrder: string;
  needHelpFinding: string;
  chatWithUs: string;
  dockRegionLabel: string;
  backToTop: string;
}

const UI_COPY: Record<LocaleCode, ContactUiCopy> = {
  en: {
    whatsappButton: 'Chat on WhatsApp',
    telegramButton: 'Message on Telegram',
    whatsappAriaGeneric: 'Chat on WhatsApp',
    telegramAriaGeneric: 'Message us on Telegram',
    whatsappAriaProduct: (name) => `Chat on WhatsApp about ${name}`,
    telegramAriaProduct: (name) => `Message us on Telegram about ${name}`,
    askAboutProduct: 'Ask about this product',
    needHelpWithOrder: 'Need help with your order?',
    needHelpFinding: 'Need help finding a product?',
    chatWithUs: 'Direct chat',
    dockRegionLabel: 'Chat with us and back to top',
    backToTop: 'Back to top',
  },
  de: {
    whatsappButton: 'Auf WhatsApp chatten',
    telegramButton: 'Auf Telegram schreiben',
    whatsappAriaGeneric: 'Auf WhatsApp chatten',
    telegramAriaGeneric: 'Auf Telegram schreiben',
    whatsappAriaProduct: (name) => `Auf WhatsApp zu ${name} fragen`,
    telegramAriaProduct: (name) => `Auf Telegram zu ${name} fragen`,
    askAboutProduct: 'Frage zu diesem Produkt',
    needHelpWithOrder: 'Hilfe bei Ihrer Bestellung?',
    needHelpFinding: 'Hilfe bei der Produktsuche?',
    chatWithUs: 'Direkt-Chat',
    dockRegionLabel: 'Chat und nach oben',
    backToTop: 'Nach oben',
  },
  fr: {
    whatsappButton: 'Discuter sur WhatsApp',
    telegramButton: 'Écrire sur Telegram',
    whatsappAriaGeneric: 'Discuter sur WhatsApp',
    telegramAriaGeneric: 'Nous écrire sur Telegram',
    whatsappAriaProduct: (name) => `Discuter sur WhatsApp à propos de ${name}`,
    telegramAriaProduct: (name) => `Nous écrire sur Telegram à propos de ${name}`,
    askAboutProduct: 'Poser une question sur ce produit',
    needHelpWithOrder: 'Besoin d’aide pour votre commande ?',
    needHelpFinding: 'Besoin d’aide pour trouver un produit ?',
    chatWithUs: 'Chat direct',
    dockRegionLabel: 'Discuter avec nous et retour en haut',
    backToTop: 'Retour en haut',
  },
  es: {
    whatsappButton: 'Chatear en WhatsApp',
    telegramButton: 'Escribir por Telegram',
    whatsappAriaGeneric: 'Chatear en WhatsApp',
    telegramAriaGeneric: 'Escribirnos por Telegram',
    whatsappAriaProduct: (name) => `Chatear en WhatsApp sobre ${name}`,
    telegramAriaProduct: (name) => `Escribirnos por Telegram sobre ${name}`,
    askAboutProduct: 'Preguntar por este producto',
    needHelpWithOrder: '¿Necesitas ayuda con tu pedido?',
    needHelpFinding: '¿Necesitas ayuda para encontrar un producto?',
    chatWithUs: 'Chat directo',
    dockRegionLabel: 'Chatear con nosotros y volver arriba',
    backToTop: 'Volver arriba',
  },
  it: {
    whatsappButton: 'Chatta su WhatsApp',
    telegramButton: 'Scrivi su Telegram',
    whatsappAriaGeneric: 'Chatta su WhatsApp',
    telegramAriaGeneric: 'Scrivici su Telegram',
    whatsappAriaProduct: (name) => `Chatta su WhatsApp per ${name}`,
    telegramAriaProduct: (name) => `Scrivici su Telegram per ${name}`,
    askAboutProduct: 'Chiedi informazioni su questo prodotto',
    needHelpWithOrder: 'Hai bisogno di aiuto con il tuo ordine?',
    needHelpFinding: 'Hai bisogno di aiuto per trovare un prodotto?',
    chatWithUs: 'Chat diretta',
    dockRegionLabel: 'Chatta con noi e torna su',
    backToTop: 'Torna su',
  },
  nl: {
    whatsappButton: 'Chat op WhatsApp',
    telegramButton: 'Stuur bericht op Telegram',
    whatsappAriaGeneric: 'Chat op WhatsApp',
    telegramAriaGeneric: 'Stuur ons een bericht op Telegram',
    whatsappAriaProduct: (name) => `Chat op WhatsApp over ${name}`,
    telegramAriaProduct: (name) => `Stuur een Telegram-bericht over ${name}`,
    askAboutProduct: 'Vraag over dit product',
    needHelpWithOrder: 'Hulp nodig met uw bestelling?',
    needHelpFinding: 'Hulp nodig bij het vinden van een product?',
    chatWithUs: 'Direct chatten',
    dockRegionLabel: 'Chat met ons en terug naar boven',
    backToTop: 'Terug naar boven',
  },
};

export function getContactUiCopy(locale?: string): ContactUiCopy {
  const key = (locale && locale in UI_COPY ? locale : 'en') as LocaleCode;
  return UI_COPY[key];
}

/**
 * Dispatched by ProductDetailClient so the FloatingContactDock stays synced with
 * the live variant and quantity on product pages.
 */
export interface LiveProductContactEventDetail {
  productSlug: string;
  productName: string;
  variantId?: string;
  quantity: number;
}

export const PRODUCT_CONTACT_CONTEXT_EVENT = 'fusion:product-contact-context';
export const OVERLAY_STATE_EVENT = 'fusion:overlay-state';
