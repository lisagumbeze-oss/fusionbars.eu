import crypto from 'crypto';
import { CurrencyCode, MinorUnits } from '@/types';
import { MoneyEngine } from '@/lib/money';
import { PricingEngine } from '@/domain/commercial/PricingEngine';
import { WholesaleConfig, WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { CartProductVariantRecord } from '@/domain/cart/CartPricingService';
import { ShippingService } from '@/domain/shipping/ShippingService';
import { CatalogService } from '@/lib/catalog';
import { SITE_ORIGIN } from '@/lib/search-indexing';
import { STORE_ADDRESS, UK_BRANCH_OFFICE } from '@/lib/store-address';

export interface ProformaBuyerDetails {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  poNumber?: string;
  notes?: string;
}

export interface ProformaInvoiceLine {
  lineNumber: number;
  productId: string;
  productSlug: string;
  variantId: string;
  sku: string;
  name: string;
  flavor: string;
  weightLabel: string;
  weightGrams?: number | null;
  availabilityLabel: string;
  imageUrl: string | null;
  quantity: number;
  retailUnitPrice: MinorUnits;
  unitPrice: MinorUnits;
  unitSavings: MinorUnits;
  discountPercent: number;
  tierLabel: string;
  lineTotal: MinorUnits;
}

export interface ProformaInvoiceSnapshot {
  invoiceNumber: string;
  issueDateIso: string;
  validUntilIso: string;
  validityDays: number;
  currency: CurrencyCode;
  seller: {
    legalName: string;
    email: string;
    website: string;
    storeAddress: string;
    ukBranchAddress: string;
    vatNumber?: string;
    bankInstructions?: string;
  };
  buyer: ProformaBuyerDetails;
  lines: ProformaInvoiceLine[];
  totalUnits: number;
  retailSubtotal: MinorUnits;
  wholesaleSavingsTotal: MinorUnits;
  subtotal: MinorUnits;
  shippingAmount: MinorUnits;
  shippingLabel: string;
  taxNote: string;
  grandTotal: MinorUnits;
  resumeToken: string;
  resumeUrl: string;
  terms: string[];
}

export interface ResumeTokenPayload {
  v: 1;
  invoiceNumber: string;
  currency: CurrencyCode;
  items: Array<{ variantId: string; quantity: number }>;
  quotedSubtotal: MinorUnits;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.ORDER_LOOKUP_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    'fusion-eu-wholesale-proforma-dev-secret-2026'
  );
}

function sanitizeText(val: unknown, maxLen = 200): string | undefined {
  if (typeof val !== 'string') return undefined;
  const clean = val.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, maxLen) : undefined;
}

export function sanitizeBuyerDetails(raw?: ProformaBuyerDetails | null): ProformaBuyerDetails {
  if (!raw) return {};
  return {
    name: sanitizeText(raw.name, 100),
    company: sanitizeText(raw.company, 120),
    email: sanitizeText(raw.email, 160),
    phone: sanitizeText(raw.phone, 40),
    address: sanitizeText(raw.address, 260),
    taxId: sanitizeText(raw.taxId, 60),
    poNumber: sanitizeText(raw.poNumber, 60),
    notes: sanitizeText(raw.notes, 300),
  };
}

export function signProformaResumeToken(payload: ResumeTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyProformaResumeToken(token: string): { valid: boolean; expired?: boolean; payload?: ResumeTokenPayload } {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false };
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return { valid: false };

  const expected = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ResumeTokenPayload;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.items) || typeof parsed.exp !== 'number') {
      return { valid: false };
    }
    if (Date.now() > parsed.exp) {
      return { valid: false, expired: true };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false };
  }
}

export function generateProformaInvoiceNumber(prefix = 'PI', sequence?: number): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix =
    typeof sequence === 'number' && Number.isInteger(sequence)
      ? String(sequence).padStart(4, '0')
      : crypto.randomBytes(2).toString('hex').toUpperCase();
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 8) || 'PI';
  return `${safePrefix}-${datePart}-${suffix}`;
}

export function formatMoneyPlain(minor: MinorUnits, currency: CurrencyCode): string {
  const symbol = currency === 'GBP' ? '£' : '€';
  return `${symbol}${(minor / 100).toFixed(2)}`;
}

export class WholesaleInvoiceService {
  static async buildProformaInvoice(params: {
    items: Array<{ variantId: string; quantity: number }>;
    currency: CurrencyCode;
    buyer?: ProformaBuyerDetails | null;
    destinationCountry?: string;
    locale?: string;
    config?: WholesaleConfig;
    invoiceNumber?: string;
    fetchVariantsByIds: (ids: string[]) => Promise<CartProductVariantRecord[]>;
  }): Promise<ProformaInvoiceSnapshot> {
    const config = params.config || WholesalePricingService.getConfig();
    if (!config.invoiceSettings.enabled) {
      throw new Error('Proforma invoice generation is currently disabled.');
    }

    const cleanItems = (params.items || [])
      .filter((i) => i && typeof i.variantId === 'string' && Number.isInteger(i.quantity) && i.quantity > 0)
      .map((i) => ({ variantId: i.variantId.trim(), quantity: Math.min(1_000_000, i.quantity) }));

    if (cleanItems.length === 0) {
      throw new Error('Select at least one product with quantity above zero to create your invoice.');
    }

    const variantIds = Array.from(new Set(cleanItems.map((i) => i.variantId)));
    const dbVariants = await params.fetchVariantsByIds(variantIds);
    const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

    // Lookup extra catalog attributes (flavor, weightLabel, image)
    const catalogAttrs = new Map<string, { flavor: string; weightLabel: string; image: string }>();
    for (const prod of CatalogService.getProducts()) {
      for (const v of prod.variants) {
        catalogAttrs.set(v.id, {
          flavor: v.flavor,
          weightLabel: v.weightLabel,
          image: v.image || prod.primaryImage,
        });
      }
    }

    const validatedInputs: Array<{ item: { variantId: string; quantity: number }; variant: CartProductVariantRecord }> = [];
    for (const item of cleanItems) {
      const variant = variantMap.get(item.variantId);
      if (!variant) {
        throw new Error(`Variant ${item.variantId} was not found in catalog.`);
      }
      validatedInputs.push({ item, variant });
    }

    const tierQtyResolver = WholesalePricingService.resolveTierQuantityMap(
      validatedInputs.map(({ item, variant }) => ({
        id: variant.id,
        productSlug: variant.product.slug,
        categorySlug: variant.product.categorySlug,
        wholesaleOptOut: variant.product.wholesaleOptOut,
        quantity: item.quantity,
      })),
      config
    );

    const totalUnits = validatedInputs.reduce((sum, entry) => sum + entry.item.quantity, 0);
    if (totalUnits < config.moq) {
      throw new Error(`Minimum order quantity for wholesale proforma invoice is ${config.moq} units.`);
    }

    let retailSubtotal: MinorUnits = 0;
    let subtotal: MinorUnits = 0;
    const lines: ProformaInvoiceLine[] = [];

    validatedInputs.forEach(({ item, variant }, idx) => {
      const baseRetail = PricingEngine.resolveUnitPrice({
        slug: variant.product.slug,
        variantId: variant.id,
        catalogue: variant,
        currency: params.currency,
      }).amountMinor;

      const tierQty = tierQtyResolver.getTierQty({
        id: variant.id,
        productSlug: variant.product.slug,
        categorySlug: variant.product.categorySlug,
        quantity: item.quantity,
      });

      const unitInfo = WholesalePricingService.getUnitPrice(
        {
          id: variant.product.id,
          slug: variant.product.slug,
          categorySlug: variant.product.categorySlug,
          wholesaleOptOut: variant.product.wholesaleOptOut,
          unitPriceMinor: baseRetail,
        },
        tierQty,
        params.currency,
        config
      );

      const lineTotal = MoneyEngine.multiply(unitInfo.unitPrice, item.quantity);
      const retailLine = MoneyEngine.multiply(unitInfo.retailUnitPrice, item.quantity);
      retailSubtotal = MoneyEngine.add(retailSubtotal, retailLine);
      subtotal = MoneyEngine.add(subtotal, lineTotal);

      const attrs = catalogAttrs.get(variant.id);
      lines.push({
        lineNumber: idx + 1,
        productId: variant.product.id,
        productSlug: variant.product.slug,
        variantId: variant.id,
        sku: variant.sku,
        name: variant.name,
        flavor: attrs?.flavor || 'Standard',
        weightLabel: attrs?.weightLabel || (variant.weightGrams ? `${variant.weightGrams}g` : 'Standard Pack'),
        weightGrams: variant.weightGrams ?? null,
        availabilityLabel: 'Unlimited · Dispatches 24h',
        imageUrl: attrs?.image || variant.product.images?.[0]?.url || null,
        quantity: item.quantity,
        retailUnitPrice: unitInfo.retailUnitPrice,
        unitPrice: unitInfo.unitPrice,
        unitSavings: unitInfo.savingsPerUnit,
        discountPercent: unitInfo.discountPercent,
        tierLabel: unitInfo.tierLabel,
        lineTotal,
      });
    });

    const wholesaleSavingsTotal = MoneyEngine.subtract(retailSubtotal, subtotal);
    const shippingInfo = ShippingService.calculateShipping({
      subtotal,
      currency: params.currency,
      destinationCountry: (params.destinationCountry || 'NL').toUpperCase(),
      selectedMethodCode: 'STANDARD',
    });
    const shippingAmount = shippingInfo.selectedMethod.cost;
    const grandTotal = MoneyEngine.add(subtotal, shippingAmount);

    const now = new Date();
    const validityDays = config.invoiceSettings.validityDays || 7;
    const validUntil = new Date(now.getTime() + validityDays * 86400 * 1000);
    const invoiceNumber = params.invoiceNumber || generateProformaInvoiceNumber(config.invoiceSettings.invoicePrefix);
    const resumeToken = signProformaResumeToken({
      v: 1,
      invoiceNumber,
      currency: params.currency,
      items: cleanItems,
      quotedSubtotal: subtotal,
      exp: validUntil.getTime(),
    });
    const locale = params.locale || 'en';
    const resumeUrl = `${SITE_ORIGIN}/${locale}/wholesale?invoice=${encodeURIComponent(resumeToken)}`;

    return {
      invoiceNumber,
      issueDateIso: now.toISOString(),
      validUntilIso: validUntil.toISOString(),
      validityDays,
      currency: params.currency,
      seller: {
        legalName: config.invoiceSettings.legalName || 'Fusion Mushroom Bars EU',
        email: config.notificationEmail || 'sales@fusionbars.eu',
        website: SITE_ORIGIN,
        storeAddress: STORE_ADDRESS.lines.join(', '),
        ukBranchAddress: UK_BRANCH_OFFICE.lines.join(', '),
        ...(config.invoiceSettings.vatNumber ? { vatNumber: config.invoiceSettings.vatNumber } : {}),
        ...(config.invoiceSettings.bankInstructions ? { bankInstructions: config.invoiceSettings.bankInstructions } : {}),
      },
      buyer: sanitizeBuyerDetails(params.buyer),
      lines,
      totalUnits,
      retailSubtotal,
      wholesaleSavingsTotal,
      subtotal,
      shippingAmount,
      shippingLabel:
        shippingAmount === 0
          ? 'FREE (Standard European Courier unlocked)'
          : `${formatMoneyPlain(shippingAmount, params.currency)} (Standard European Courier estimate)`,
      taxNote: 'Calculated at checkout',
      grandTotal,
      resumeToken,
      resumeUrl,
      terms: [
        `Proforma Invoice only — this price quote is not a receipt or confirmed tax invoice. Valid for ${validityDays} days.`,
        'Minimum order amount for checkout is €100.00 (or £100.00). Resuming recalculates at live store prices.',
        'Accepted payment methods: SEPA / IBAN bank transfer (from €100.00 / £100.00) or cryptocurrency (BTC, ETH, BCH for -10% merchandise discount).',
        'Discreet European hub dispatch (NL, ES, DE, FR). Report damaged or incorrect parcels within 7 days of delivery.',
      ],
    };
  }

  static buildCsvExport(invoice: ProformaInvoiceSnapshot): string {
    const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Line',
      'SKU',
      'Product',
      'Flavor',
      'Size / Weight',
      'Availability',
      'Quantity',
      `Retail Unit (${invoice.currency})`,
      `Applied Unit (${invoice.currency})`,
      'Tier',
      'Discount %',
      `Line Total (${invoice.currency})`,
    ];
    const rows = invoice.lines.map((line) => [
      line.lineNumber,
      line.sku,
      line.name,
      line.flavor,
      line.weightLabel,
      line.availabilityLabel,
      line.quantity,
      (line.retailUnitPrice / 100).toFixed(2),
      (line.unitPrice / 100).toFixed(2),
      line.tierLabel,
      `${line.discountPercent}%`,
      (line.lineTotal / 100).toFixed(2),
    ]);
    rows.push(['', '', '', '', '', 'Wholesale Savings', '', '', '', '', '', `-${(invoice.wholesaleSavingsTotal / 100).toFixed(2)}`]);
    rows.push(['', '', '', '', '', 'Merchandise Subtotal', '', '', '', '', '', (invoice.subtotal / 100).toFixed(2)]);
    rows.push(['', '', '', '', '', 'Estimated Standard Shipping', '', '', '', '', '', (invoice.shippingAmount / 100).toFixed(2)]);
    rows.push(['', '', '', '', '', 'Grand Total', '', '', '', '', '', (invoice.grandTotal / 100).toFixed(2)]);

    return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  }
}
