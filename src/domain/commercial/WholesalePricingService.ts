// ===================================================
// FUSION MUSHROOM BARS EU - WHOLESALE & BULK PRICING ENGINE
// Single Source of Truth for Quantity-Tier Discounts & MOQ
// Guaranteed Integer Minor-Unit Arithmetic (No Float Drift)
// ===================================================

import { CurrencyCode, MinorUnits } from '@/types';
import { MoneyEngine } from '@/lib/money';

export interface WholesaleTierRule {
  id: string;
  name: string;
  minQty: number;
  maxQty: number | null;
  discountPercent: number;
  fixedUnitPriceEUR?: number | null;
  fixedUnitPriceGBP?: number | null;
}

export interface WholesaleOverrideRule {
  optedOut?: boolean;
  moq?: number;
  tiers?: WholesaleTierRule[];
}

export interface WholesaleConfig {
  enabled: boolean;
  moq: number;
  tiers: WholesaleTierRule[];
  stackWithSalePrice: boolean;
  allowCouponStacking: boolean;
  countAcrossVariants: boolean;
  notificationEmail: string;
  whatsappNumber: string;
  categoryRules: Record<string, WholesaleOverrideRule>;
  productOverrides: Record<string, WholesaleOverrideRule>;
}

export interface WholesaleProductInput {
  id?: string;
  slug: string;
  categorySlug?: string;
  unitPriceMinor: MinorUnits;
  /** Optional explicit promotional/sale price if product is currently on sale (distinct from MSRP compareAt). */
  salePriceMinor?: MinorUnits | null;
  /** Optional explicit regular price before an active sale. */
  regularPriceMinor?: MinorUnits | null;
  stockLevel?: number | null;
  wholesaleOptOut?: boolean;
}

export interface ResolvedWholesaleTier extends WholesaleTierRule {
  unitPriceMinor: MinorUnits;
  savingsPerUnitMinor: MinorUnits;
  effectiveDiscountPercent: number;
}

export interface WholesaleUnitPriceResult {
  unitPrice: MinorUnits;
  retailUnitPrice: MinorUnits;
  regularUnitPrice: MinorUnits;
  discountPercent: number;
  savingsPerUnit: MinorUnits;
  activeTier: ResolvedWholesaleTier;
  tierLabel: string;
  isWholesaleApplied: boolean;
  moq: number;
  stockExceeded: boolean;
  availableStock: number | null;
}

export interface WholesaleNextTierResult {
  nextTier: ResolvedWholesaleTier;
  unitsNeeded: number;
  potentialDiscountPercent: number;
  potentialUnitPrice: MinorUnits;
  savingsPerUnitAtNextTier: MinorUnits;
}

export interface WholesaleLineTotalResult extends WholesaleUnitPriceResult {
  quantity: number;
  lineTotal: MinorUnits;
  retailLineTotal: MinorUnits;
  savingsTotal: MinorUnits;
}

export const DEFAULT_WHOLESALE_TIERS: WholesaleTierRule[] = [
  { id: 'retail', name: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
  { id: 'bulk-1', name: 'Bulk 1', minQty: 10, maxQty: 49, discountPercent: 5 },
  { id: 'bulk-2', name: 'Bulk 2', minQty: 50, maxQty: 99, discountPercent: 10 },
  { id: 'bulk-3', name: 'Bulk 3', minQty: 100, maxQty: null, discountPercent: 15 },
];

export function defaultWholesaleConfig(): WholesaleConfig {
  return {
    enabled: true,
    moq: 10,
    tiers: DEFAULT_WHOLESALE_TIERS.map((tier) => ({ ...tier })),
    stackWithSalePrice: false,
    allowCouponStacking: false,
    countAcrossVariants: true,
    notificationEmail: 'sales@fusionbars.eu',
    whatsappNumber: '447447412559',
    categoryRules: {},
    productOverrides: {},
  };
}

function cloneConfig(config: WholesaleConfig): WholesaleConfig {
  return JSON.parse(JSON.stringify(config)) as WholesaleConfig;
}

let activeConfig: WholesaleConfig = defaultWholesaleConfig();

export class WholesalePricingService {
  static defaultConfig(): WholesaleConfig {
    return defaultWholesaleConfig();
  }

  static getConfig(): WholesaleConfig {
    return activeConfig;
  }

  static hydrate(config: WholesaleConfig): void {
    activeConfig = this.normalizeConfig(config);
  }

  static resetForTests(): WholesaleConfig {
    activeConfig = defaultWholesaleConfig();
    return activeConfig;
  }

  static normalizeConfig(partial: Partial<WholesaleConfig>): WholesaleConfig {
    const base = defaultWholesaleConfig();
    const moq = Number.isInteger(partial.moq) && (partial.moq as number) >= 1 ? (partial.moq as number) : base.moq;
    const rawTiers = Array.isArray(partial.tiers) && partial.tiers.length > 0 ? partial.tiers : base.tiers;
    const tiers = rawTiers
      .map((tier, index) => ({
        id: tier.id || `tier-${index + 1}`,
        name: (tier.name || `Tier ${index + 1}`).trim(),
        minQty: Math.max(1, Math.floor(Number(tier.minQty) || 1)),
        maxQty: tier.maxQty == null || !Number.isFinite(Number(tier.maxQty)) ? null : Math.max(1, Math.floor(Number(tier.maxQty))),
        discountPercent: Math.min(90, Math.max(0, Math.round(Number(tier.discountPercent) || 0))),
        fixedUnitPriceEUR: tier.fixedUnitPriceEUR ?? null,
        fixedUnitPriceGBP: tier.fixedUnitPriceGBP ?? null,
      }))
      .sort((a, b) => a.minQty - b.minQty);

    return {
      enabled: typeof partial.enabled === 'boolean' ? partial.enabled : base.enabled,
      moq,
      tiers,
      stackWithSalePrice: typeof partial.stackWithSalePrice === 'boolean' ? partial.stackWithSalePrice : base.stackWithSalePrice,
      allowCouponStacking: typeof partial.allowCouponStacking === 'boolean' ? partial.allowCouponStacking : base.allowCouponStacking,
      countAcrossVariants: typeof partial.countAcrossVariants === 'boolean' ? partial.countAcrossVariants : base.countAcrossVariants,
      notificationEmail: partial.notificationEmail?.trim() || base.notificationEmail,
      whatsappNumber: (partial.whatsappNumber ?? base.whatsappNumber).replace(/[^\d]/g, ''),
      categoryRules: partial.categoryRules ? cloneConfig({ ...base, categoryRules: partial.categoryRules }).categoryRules : {},
      productOverrides: partial.productOverrides ? cloneConfig({ ...base, productOverrides: partial.productOverrides }).productOverrides : {},
    };
  }

  /**
   * Resolves effective rule set in strict precedence:
   * 1. Product override -> 2. Category rule -> 3. Global default
   */
  private static resolveRuleSet(
    product: Pick<WholesaleProductInput, 'slug' | 'categorySlug' | 'wholesaleOptOut'>,
    config: WholesaleConfig = activeConfig
  ): { optedOut: boolean; moq: number; tiers: WholesaleTierRule[]; source: 'PRODUCT' | 'CATEGORY' | 'GLOBAL' } {
    if (!config.enabled || product.wholesaleOptOut) {
      return {
        optedOut: true,
        moq: config.moq,
        tiers: [{ id: 'retail', name: 'Retail', minQty: 1, maxQty: null, discountPercent: 0 }],
        source: 'PRODUCT',
      };
    }

    const productOverride = config.productOverrides[product.slug];
    if (productOverride) {
      if (productOverride.optedOut) {
        return {
          optedOut: true,
          moq: config.moq,
          tiers: [{ id: 'retail', name: 'Retail', minQty: 1, maxQty: null, discountPercent: 0 }],
          source: 'PRODUCT',
        };
      }
      if (Array.isArray(productOverride.tiers) && productOverride.tiers.length > 0) {
        return {
          optedOut: false,
          moq: productOverride.moq ?? config.moq,
          tiers: [...productOverride.tiers].sort((a, b) => a.minQty - b.minQty),
          source: 'PRODUCT',
        };
      }
    }

    const categoryRule = product.categorySlug ? config.categoryRules[product.categorySlug] : undefined;
    if (categoryRule) {
      if (categoryRule.optedOut) {
        return {
          optedOut: true,
          moq: config.moq,
          tiers: [{ id: 'retail', name: 'Retail', minQty: 1, maxQty: null, discountPercent: 0 }],
          source: 'CATEGORY',
        };
      }
      if (Array.isArray(categoryRule.tiers) && categoryRule.tiers.length > 0) {
        return {
          optedOut: false,
          moq: categoryRule.moq ?? config.moq,
          tiers: [...categoryRule.tiers].sort((a, b) => a.minQty - b.minQty),
          source: 'CATEGORY',
        };
      }
    }

    return {
      optedOut: false,
      moq: config.moq,
      tiers: [...config.tiers].sort((a, b) => a.minQty - b.minQty),
      source: 'GLOBAL',
    };
  }

  static isWholesaleEligible(
    product: Pick<WholesaleProductInput, 'slug' | 'categorySlug' | 'wholesaleOptOut'> & Partial<WholesaleProductInput>,
    config: WholesaleConfig = activeConfig
  ): boolean {
    if (!config.enabled) return false;
    const ruleSet = this.resolveRuleSet(product, config);
    if (ruleSet.optedOut) return false;
    return ruleSet.tiers.some(
      (tier) =>
        tier.discountPercent > 0 ||
        (tier.fixedUnitPriceEUR != null && tier.fixedUnitPriceEUR > 0) ||
        (tier.fixedUnitPriceGBP != null && tier.fixedUnitPriceGBP > 0)
    );
  }

  private static computeTierUnitPrice(
    product: WholesaleProductInput,
    tier: WholesaleTierRule,
    currency: CurrencyCode,
    config: WholesaleConfig
  ): { unitPriceMinor: MinorUnits; retailUnitPrice: MinorUnits; regularUnitPrice: MinorUnits } {
    const retailUnitPrice = product.salePriceMinor != null && product.salePriceMinor > 0
      ? product.salePriceMinor
      : product.unitPriceMinor;
    const regularUnitPrice = product.regularPriceMinor != null && product.regularPriceMinor > retailUnitPrice
      ? product.regularPriceMinor
      : product.unitPriceMinor;
    const isOnSale = product.salePriceMinor != null && product.salePriceMinor > 0 && product.salePriceMinor < regularUnitPrice;

    const fixedPrice = currency === 'GBP' ? tier.fixedUnitPriceGBP : tier.fixedUnitPriceEUR;
    if (fixedPrice != null && Number.isInteger(fixedPrice) && fixedPrice > 0) {
      const candidate = isOnSale && !config.stackWithSalePrice ? Math.min(retailUnitPrice, fixedPrice) : fixedPrice;
      return { unitPriceMinor: candidate, retailUnitPrice, regularUnitPrice };
    }

    if (tier.discountPercent <= 0) {
      return { unitPriceMinor: retailUnitPrice, retailUnitPrice, regularUnitPrice };
    }

    if (isOnSale) {
      if (config.stackWithSalePrice) {
        const discountOnSale = MoneyEngine.applyPercentageDiscount(retailUnitPrice, tier.discountPercent);
        return {
          unitPriceMinor: MoneyEngine.subtract(retailUnitPrice, discountOnSale),
          retailUnitPrice,
          regularUnitPrice,
        };
      }
      // When stackWithSalePrice is OFF, compute tier discount against regular price and take whichever is lower
      const discountOnRegular = MoneyEngine.applyPercentageDiscount(regularUnitPrice, tier.discountPercent);
      const tierPriceOnRegular = MoneyEngine.subtract(regularUnitPrice, discountOnRegular);
      return {
        unitPriceMinor: Math.min(retailUnitPrice, tierPriceOnRegular),
        retailUnitPrice,
        regularUnitPrice,
      };
    }

    const discount = MoneyEngine.applyPercentageDiscount(retailUnitPrice, tier.discountPercent);
    return {
      unitPriceMinor: MoneyEngine.subtract(retailUnitPrice, discount),
      retailUnitPrice,
      regularUnitPrice,
    };
  }

  /**
   * Returns all resolved pricing tiers for a product in the given currency.
   */
  static getTiers(
    product: WholesaleProductInput,
    currency: CurrencyCode = 'EUR',
    config: WholesaleConfig = activeConfig
  ): ResolvedWholesaleTier[] {
    const ruleSet = this.resolveRuleSet(product, config);
    const retailUnitPrice = product.salePriceMinor != null && product.salePriceMinor > 0
      ? product.salePriceMinor
      : product.unitPriceMinor;

    return ruleSet.tiers.map((tier) => {
      const { unitPriceMinor } = this.computeTierUnitPrice(product, tier, currency, config);
      const savingsPerUnitMinor = MoneyEngine.subtract(retailUnitPrice, unitPriceMinor);
      const effectiveDiscountPercent =
        retailUnitPrice > 0 ? Math.round((savingsPerUnitMinor / retailUnitPrice) * 100) : 0;

      return {
        ...tier,
        unitPriceMinor,
        savingsPerUnitMinor,
        effectiveDiscountPercent,
      };
    });
  }

  /**
   * Resolves the authoritative unit price for a given product and quantity.
   */
  static getUnitPrice(
    product: WholesaleProductInput,
    qty: number,
    currency: CurrencyCode = 'EUR',
    config: WholesaleConfig = activeConfig
  ): WholesaleUnitPriceResult {
    const safeQty = Number.isInteger(qty) && qty >= 1 ? qty : 1;
    const ruleSet = this.resolveRuleSet(product, config);
    const resolvedTiers = this.getTiers(product, currency, config);
    const retailUnitPrice = product.salePriceMinor != null && product.salePriceMinor > 0
      ? product.salePriceMinor
      : product.unitPriceMinor;
    const regularUnitPrice = product.regularPriceMinor != null && product.regularPriceMinor > retailUnitPrice
      ? product.regularPriceMinor
      : product.unitPriceMinor;

    // Find matching tier by quantity (Respecting MOQ for discounted tiers on global rules unless product override defines custom MOQ)
    let activeTier = resolvedTiers[0];
    for (const tier of resolvedTiers) {
      const meetsRange = safeQty >= tier.minQty && (tier.maxQty === null || safeQty <= tier.maxQty);
      const meetsMoq = tier.discountPercent === 0 && !tier.fixedUnitPriceEUR && !tier.fixedUnitPriceGBP
        ? true
        : safeQty >= Math.min(ruleSet.moq, tier.minQty === 1 ? 1 : Math.max(ruleSet.moq, tier.minQty));
      if (meetsRange && meetsMoq) {
        activeTier = tier;
      }
    }

    // Fallback if quantity exceeds max of all finite tiers and last tier has null maxQty
    const lastTier = resolvedTiers[resolvedTiers.length - 1];
    if (lastTier && safeQty >= lastTier.minQty && (lastTier.maxQty === null || safeQty <= lastTier.maxQty)) {
      if (lastTier.discountPercent === 0 || safeQty >= ruleSet.moq || ruleSet.source !== 'GLOBAL') {
        activeTier = lastTier;
      }
    }

    const savingsPerUnit = activeTier.savingsPerUnitMinor;
    const availableStock = product.stockLevel != null && Number.isFinite(product.stockLevel) ? product.stockLevel : null;
    const stockExceeded = availableStock !== null && safeQty > availableStock;

    return {
      unitPrice: activeTier.unitPriceMinor,
      retailUnitPrice,
      regularUnitPrice,
      discountPercent: activeTier.effectiveDiscountPercent,
      savingsPerUnit,
      activeTier,
      tierLabel: activeTier.name,
      isWholesaleApplied: savingsPerUnit > 0,
      moq: ruleSet.moq,
      stockExceeded,
      availableStock,
    };
  }

  /**
   * Returns the next higher savings tier and how many units are needed to unlock it.
   */
  static getNextTier(
    product: WholesaleProductInput,
    qty: number,
    currency: CurrencyCode = 'EUR',
    config: WholesaleConfig = activeConfig
  ): WholesaleNextTierResult | null {
    const safeQty = Number.isInteger(qty) && qty >= 0 ? qty : 0;
    if (!this.isWholesaleEligible(product, config)) return null;

    const ruleSet = this.resolveRuleSet(product, config);
    const resolvedTiers = this.getTiers(product, currency, config);
    const current = this.getUnitPrice(product, Math.max(1, safeQty), currency, config);

    const candidate = resolvedTiers.find((tier) => {
      const effectiveMin = tier.discountPercent > 0 && ruleSet.source === 'GLOBAL'
        ? Math.max(ruleSet.moq, tier.minQty)
        : tier.minQty;
      return effectiveMin > safeQty && tier.unitPriceMinor < current.unitPrice;
    });

    if (!candidate) return null;

    const effectiveMin = candidate.discountPercent > 0 && ruleSet.source === 'GLOBAL'
      ? Math.max(ruleSet.moq, candidate.minQty)
      : candidate.minQty;

    return {
      nextTier: candidate,
      unitsNeeded: Math.max(1, effectiveMin - safeQty),
      potentialDiscountPercent: candidate.effectiveDiscountPercent,
      potentialUnitPrice: candidate.unitPriceMinor,
      savingsPerUnitAtNextTier: candidate.savingsPerUnitMinor,
    };
  }

  /**
   * Computes authoritative line total and wholesale savings using integer minor-unit math.
   */
  static getLineTotal(
    product: WholesaleProductInput,
    qty: number,
    currency: CurrencyCode = 'EUR',
    config: WholesaleConfig = activeConfig
  ): WholesaleLineTotalResult {
    const safeQty = Number.isInteger(qty) && qty >= 1 ? qty : 1;
    const unitResult = this.getUnitPrice(product, safeQty, currency, config);
    const lineTotal = MoneyEngine.multiply(unitResult.unitPrice, safeQty);
    const retailLineTotal = MoneyEngine.multiply(unitResult.retailUnitPrice, safeQty);
    const savingsTotal = MoneyEngine.subtract(retailLineTotal, lineTotal);

    return {
      ...unitResult,
      quantity: safeQty,
      lineTotal,
      retailLineTotal,
      savingsTotal,
    };
  }

  /**
   * Returns the lowest wholesale unit price ("From €X.XX") for a product.
   */
  static getFromPrice(
    product: WholesaleProductInput,
    currency: CurrencyCode = 'EUR',
    config: WholesaleConfig = activeConfig
  ): MinorUnits {
    const tiers = this.getTiers(product, currency, config);
    return tiers.reduce((min, t) => Math.min(min, t.unitPriceMinor), product.unitPriceMinor);
  }

  static getMaxDiscountPercent(
    product: Pick<WholesaleProductInput, 'slug' | 'categorySlug' | 'wholesaleOptOut'> & Partial<WholesaleProductInput>,
    config: WholesaleConfig = activeConfig
  ): number {
    const ruleSet = this.resolveRuleSet(product, config);
    if (ruleSet.optedOut) return 0;
    return ruleSet.tiers.reduce((max, t) => Math.max(max, t.discountPercent), 0);
  }

  /**
   * Aggregates quantities per product when `countAcrossVariants` is ON so mixed flavors/variants
   * of the same product combine to unlock higher wholesale tiers.
   */
  static aggregateProductQuantities(
    items: Array<{ productSlug: string; quantity: number }>,
    config: WholesaleConfig = activeConfig
  ): Map<string, number> {
    const totals = new Map<string, number>();
    if (!config.countAcrossVariants) return totals;

    for (const item of items) {
      if (!item.productSlug || !Number.isInteger(item.quantity) || item.quantity <= 0) continue;
      totals.set(item.productSlug, (totals.get(item.productSlug) || 0) + item.quantity);
    }
    return totals;
  }
}
