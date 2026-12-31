import crypto from 'crypto';
import { CatalogService } from '@/lib/catalog';
import { MoneyEngine } from '@/lib/money';
import { SITE_ORIGIN } from '@/lib/search-indexing';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { getCryptoGuideDictionary } from '@/i18n/crypto-guide';
import { LocaleCode } from '@/types';
import {
  ContactChannel,
  ContactContextType,
  contactChannelsConfig,
} from '@/lib/contact-channels';

const SUPPORTED_LOCALES = new Set<LocaleCode>(['en', 'de', 'fr', 'es', 'it', 'nl']);
const MAX_MESSAGE_CHARS = 750; // Keeps URL-encoded message safely under ~1,000 chars
const ORDER_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function normalizeLocale(raw?: string | null): LocaleCode {
  if (raw && SUPPORTED_LOCALES.has(raw as LocaleCode)) {
    return raw as LocaleCode;
  }
  return 'en';
}

function normalizeWhatsAppNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) {
    return null;
  }
  return digits;
}

function normalizeTelegramUsername(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?t\.me\//i, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function getServerChannelDestination(channel: ContactChannel): string | null {
  if (channel === 'whatsapp') {
    if (!contactChannelsConfig.whatsapp.enabled) return null;
    return normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER);
  }
  if (!contactChannelsConfig.telegram.enabled) return null;
  return normalizeTelegramUsername(process.env.TELEGRAM_USERNAME);
}

function orderTokenSecret(): string {
  return (
    process.env.ORDER_LOOKUP_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    'dev-order-contact-token-secret'
  );
}

/**
 * Generates a signed, expiring token carrying only the order number.
 * Prevents tampering or enumerating order numbers in contact redirect URLs.
 */
export function createOrderContactToken(orderNumber: string): string {
  const cleanOrder = orderNumber.trim().slice(0, 64);
  const exp = Date.now() + ORDER_TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ o: cleanOrder, e: exp }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', orderTokenSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOrderContactToken(token?: string | null): string | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', orderTokenSecret())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      o?: string;
      e?: number;
    };
    if (!parsed.o || typeof parsed.e !== 'number' || Date.now() > parsed.e) return null;
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(parsed.o)) return null;
    return parsed.o;
  } catch {
    return null;
  }
}

function findVariantById(variantId: string) {
  const products = CatalogService.getPublicProducts();
  for (const product of products) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) return { product, variant };
  }
  return null;
}

function parseItemPairs(raw?: string | null): Array<{ variantId: string; quantity: number }> {
  if (!raw) return [];
  return raw
    .split(',')
    .slice(0, 10)
    .map((entry) => {
      const [variantId, qtyRaw] = entry.split(':');
      const qty = parseInt(qtyRaw || '1', 10);
      if (!variantId || !Number.isFinite(qty) || qty <= 0) return null;
      return {
        variantId: variantId.trim().slice(0, 80),
        quantity: Math.min(1000000, Math.floor(qty)),
      };
    })
    .filter((item): item is { variantId: string; quantity: number } => Boolean(item));
}

function sanitizeSafeStorePath(rawPath?: string | null, locale: LocaleCode = 'en'): string {
  if (!rawPath) return `${SITE_ORIGIN}/${locale}`;
  const trimmed = rawPath.trim();
  // Only allow relative paths on our own site; reject protocol/host injection
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('://')) {
    return `${SITE_ORIGIN}/${locale}`;
  }
  const cleanPath = trimmed.split('#')[0].split('?')[0].slice(0, 180);
  return `${SITE_ORIGIN}${cleanPath}`;
}

function truncateMessage(text: string): string {
  if (text.length <= MAX_MESSAGE_CHARS) return text;
  return `${text.slice(0, MAX_MESSAGE_CHARS - 1).trimEnd()}…`;
}

export interface ServerMessageRequest {
  channel: ContactChannel;
  ctx?: string | null;
  productSlug?: string | null;
  variantId?: string | null;
  quantity?: string | null;
  currency?: string | null;
  locale?: string | null;
  source?: string | null;
  path?: string | null;
  items?: string | null;
  categorySlug?: string | null;
  invoiceRef?: string | null;
  orderToken?: string | null;
}

export function buildServerContactMessage(req: ServerMessageRequest): string {
  const locale = normalizeLocale(req.locale);
  const currency: 'EUR' | 'GBP' = req.currency === 'GBP' ? 'GBP' : 'EUR';
  const brand = contactChannelsConfig.brandName || 'Fusion Mushroom Bars EU';
  const ctx = (req.ctx || (req.productSlug ? 'product' : 'general')) as ContactContextType;

  // 1. Product enquiry (resolved strictly from CatalogService)
  if (ctx === 'product' && req.productSlug) {
    const product = CatalogService.getPublicProductBySlug(req.productSlug.trim());
    if (product) {
      const tpl =
        contactChannelsConfig.messageTemplates.product[locale] ||
        contactChannelsConfig.messageTemplates.product.en;
      const variant =
        (req.variantId ? product.variants.find((v) => v.id === req.variantId) : undefined) ||
        product.variants[0];
      const qtyNum = Math.max(1, Math.min(1000000, parseInt(req.quantity || '1', 10) || 1));
      const lines: string[] = [tpl.greeting.replace('{brand}', brand), product.name];

      if (variant && product.variants.length > 1 && variant.flavor) {
        lines.push(`${tpl.variantLabel}: ${variant.flavor}`);
      } else if (variant?.flavor && variant.flavor !== 'Standard') {
        lines.push(`${tpl.variantLabel}: ${variant.flavor}`);
      }

      if (qtyNum > 1) {
        lines.push(`${tpl.quantityLabel}: ${qtyNum}`);
      }

      if (contactChannelsConfig.showPriceInMessage && variant) {
        const baseUnitMinor = currency === 'GBP' ? variant.priceGBP : variant.priceEUR;
        const wholesaleConfig = ensureWholesaleConfigLoaded();
        const tier = WholesalePricingService.getUnitPrice(
          {
            id: product.id,
            slug: product.slug,
            categorySlug: product.categorySlug,
            unitPriceMinor: baseUnitMinor,
            stockLevel: variant.stockLevel,
          },
          qtyNum,
          currency,
          wholesaleConfig
        );
        lines.push(`${tpl.priceLabel}: ${MoneyEngine.format(tier.unitPrice, currency)}`);
      }

      if (variant?.sku) {
        lines.push(`${tpl.skuLabel}: ${variant.sku}`);
      }

      const canonicalUrl = `${SITE_ORIGIN}/${locale}/products/${product.slug}?utm_source=${req.channel}&utm_medium=chat&utm_campaign=product_enquiry`;
      lines.push(canonicalUrl);
      lines.push(tpl.closing);

      return truncateMessage(lines.join('\n'));
    }
  }

  // 2. Cart enquiry (resolved strictly from CatalogService)
  if (ctx === 'cart') {
    const tpl =
      contactChannelsConfig.messageTemplates.cart[locale] ||
      contactChannelsConfig.messageTemplates.cart.en;
    const pairs = parseItemPairs(req.items);
    const resolvedLines: string[] = [];
    let subtotalMinor = 0;

    for (const pair of pairs) {
      const found = findVariantById(pair.variantId);
      if (!found) continue;
      const unitMinor = currency === 'GBP' ? found.variant.priceGBP : found.variant.priceEUR;
      subtotalMinor += unitMinor * pair.quantity;
      const label = found.variant.flavor
        ? `${found.product.name} (${found.variant.flavor})`
        : found.product.name;
      resolvedLines.push(`- ${label} x ${pair.quantity}`);
    }

    if (resolvedLines.length > 0) {
      const lines = [
        tpl.greeting.replace('{brand}', brand),
        ...resolvedLines,
        `${tpl.totalLabel}: ${MoneyEngine.format(subtotalMinor, currency)}`,
      ];
      return truncateMessage(lines.join('\n'));
    }
    return truncateMessage(tpl.emptyFallback.replace('{brand}', brand));
  }

  // 3. Wholesale / Bulk enquiry
  if (ctx === 'wholesale') {
    const tpl =
      contactChannelsConfig.messageTemplates.wholesale[locale] ||
      contactChannelsConfig.messageTemplates.wholesale.en;
    const safeInvoice = req.invoiceRef?.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    if (safeInvoice) {
      return truncateMessage(
        tpl.invoiceGreeting.replace('{brand}', brand).replace('{invoice}', safeInvoice)
      );
    }

    const pairs = parseItemPairs(req.items);
    if (pairs.length > 0) {
      const wholesaleConfig = ensureWholesaleConfigLoaded();
      const resolvedEntries = pairs
        .map((pair) => {
          const found = findVariantById(pair.variantId);
          return found ? { ...found, quantity: pair.quantity } : null;
        })
        .filter((e): e is NonNullable<typeof e> => Boolean(e));

      if (resolvedEntries.length > 0) {
        const tierQtyMap = WholesalePricingService.resolveTierQuantityMap(
          resolvedEntries.map((entry) => ({
            id: entry.variant.id,
            productSlug: entry.product.slug,
            categorySlug: entry.product.categorySlug,
            quantity: entry.quantity,
          })),
          wholesaleConfig
        );
        let netTotal = 0;
        const itemLines: string[] = [];
        for (const entry of resolvedEntries) {
          const baseUnit = currency === 'GBP' ? entry.variant.priceGBP : entry.variant.priceEUR;
          const tierQty = tierQtyMap.getTierQty({
            id: entry.variant.id,
            productSlug: entry.product.slug,
            categorySlug: entry.product.categorySlug,
            quantity: entry.quantity,
          });
          const tier = WholesalePricingService.getUnitPrice(
            {
              id: entry.product.id,
              slug: entry.product.slug,
              categorySlug: entry.product.categorySlug,
              unitPriceMinor: baseUnit,
              stockLevel: entry.variant.stockLevel,
            },
            tierQty,
            currency,
            wholesaleConfig
          );
          netTotal += tier.unitPrice * entry.quantity;
          itemLines.push(`- ${entry.product.name} (${entry.variant.flavor}) x ${entry.quantity}`);
        }
        const lines = [
          tpl.selectionGreeting.replace('{brand}', brand),
          ...itemLines,
          `${tpl.totalLabel}: ${MoneyEngine.format(netTotal, currency)}`,
        ];
        return truncateMessage(lines.join('\n'));
      }
    }

    if (req.categorySlug && req.categorySlug !== 'all') {
      const category = CatalogService.getCategoryBySlug(req.categorySlug.trim());
      if (category) {
        return truncateMessage(
          tpl.categoryGreeting.replace('{brand}', brand).replace('{category}', category.name)
        );
      }
    }

    return truncateMessage(tpl.generalGreeting.replace('{brand}', brand));
  }

  // 4. Order enquiry (requires valid signed, expiring token)
  if (ctx === 'order') {
    const orderNumber = verifyOrderContactToken(req.orderToken);
    if (orderNumber) {
      const tpl =
        contactChannelsConfig.messageTemplates.order[locale] ||
        contactChannelsConfig.messageTemplates.order.en;
      return truncateMessage(
        tpl.replace('{brand}', brand).replace('{orderNumber}', orderNumber)
      );
    }
  }

  // 5. Crypto payment guide screenshot
  if (ctx === 'crypto') {
    const copy = getCryptoGuideDictionary(locale);
    return truncateMessage(copy.whatsappPrefill);
  }

  // 6. General fallback (contact, home, 404, unknown/tampered IDs)
  const generalTpl =
    contactChannelsConfig.messageTemplates.general[locale] ||
    contactChannelsConfig.messageTemplates.general.en;
  const pageUrl = sanitizeSafeStorePath(req.path, locale);
  const lines = [generalTpl.replace('{brand}', brand), pageUrl];
  return truncateMessage(lines.join('\n'));
}

export function buildRedirectDestinationUrl(
  channel: ContactChannel,
  destination: string,
  message: string
): string {
  const encoded = encodeURIComponent(message);
  if (channel === 'whatsapp') {
    return `https://wa.me/${destination}?text=${encoded}`;
  }
  return `https://t.me/${destination}?text=${encoded}`;
}

// Lightweight in-memory aggregate counter (never stores destination or PII)
const redirectCounts = new Map<string, number>();

export function recordRedirectMetric(channel: ContactChannel, source?: string | null): void {
  const safeSource = (source || 'unknown').replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'unknown';
  const key = `${channel}:${safeSource}`;
  redirectCounts.set(key, (redirectCounts.get(key) || 0) + 1);
}
