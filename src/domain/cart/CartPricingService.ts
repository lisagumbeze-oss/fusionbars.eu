// ===================================================
// FUSION MUSHROOM BARS EU - CART PRICING ENGINE
// Authoritative Server-Side Calculation
// Zero Trust of Client-Submitted Monetary Values
// ===================================================

import {
  CartCalculationResult,
  ClientCartItemInput,
  CurrencyCode,
  MinorUnits,
  ValidatedLineItem,
} from '@/types';
import { MoneyEngine } from '@/lib/money';
import { VariantPricingSource } from '@/domain/currency/CurrencyService';
import { PricingEngine } from '@/domain/commercial/PricingEngine';
import { SeasonalPromoService } from '@/domain/commercial/SeasonalPromoService';
import { WholesaleConfig, WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { ShippingService } from '@/domain/shipping/ShippingService';
import { ProductAvailabilityService } from '@/domain/catalog/ProductAvailabilityService';
import { ProductPurchaseEligibilityService } from '@/domain/catalog/ProductPurchaseEligibilityService';

export interface CartProductVariantRecord extends VariantPricingSource {
  id: string;
  sku: string;
  name: string;
  weightGrams?: number | null;
  stockLevel: number;
  product: {
    id: string;
    slug: string;
    categorySlug?: string;
    wholesaleOptOut?: boolean;
    status: any;
    complianceClassification?: any;
    availabilityType: any;
    allowedCountries?: string[];
    countryOverrides?: Record<string, { status: any; internalNote?: string | null }>;
    images?: Array<{ url: string; isPrimary: boolean }>;
  };
}

export interface CouponRule {
  code: string;
  discount: number; // e.g. 10 (10%) or fixed minor units
  isPercent: boolean;
  minSpendEUR: MinorUnits;
  isActive: boolean;
  expiresAt?: Date | null;
}

export interface CartCalculationParams {
  items: ClientCartItemInput[];
  currency: CurrencyCode;
  destinationCountry: string; // ISO 2-letter
  selectedShippingMethod?: 'STANDARD' | 'EXPRESS';
  coupon?: CouponRule | null;
  wholesaleConfig?: WholesaleConfig;
  enforceStockLimit?: boolean;
  
  // Database lookup function injected for dependency isolation and testability
  fetchVariantsByIds: (ids: string[]) => Promise<CartProductVariantRecord[]>;
}

export class CartPricingService {
  /**
   * Authoritatively evaluates a shopping cart:
   * 1. Fetches real DB records for each variant
   * 2. Verifies product publication & country availability
   * 3. Calculates line totals using integer arithmetic
   * 4. Evaluates coupon conditions
   * 5. Computes European shipping costs and free shipping thresholds
   * 6. Returns tamper-proof price breakdown
   */
  static async calculateCart(params: CartCalculationParams): Promise<CartCalculationResult> {
    const { items, currency, destinationCountry, selectedShippingMethod, coupon, wholesaleConfig, enforceStockLimit = false, fetchVariantsByIds } = params;
    const activeWholesaleConfig = wholesaleConfig || WholesalePricingService.getConfig();

    if (!items || items.length === 0) {
      const shipInfo = ShippingService.calculateShipping({
        subtotal: 0,
        currency,
        destinationCountry,
        selectedMethodCode: selectedShippingMethod,
      });

      return {
        items: [],
        currency,
        subtotal: 0,
        retailSubtotal: 0,
        wholesaleSavingsTotal: 0,
        discountAmount: 0,
        shippingAmount: 0,
        totalAmount: 0,
        qualifiesForFreeShipping: false,
        freeShippingThreshold: shipInfo.freeShippingThreshold,
        amountNeededForFreeShipping: shipInfo.freeShippingThreshold,
      };
    }

    // 1. Fetch fresh DB records
    const variantIds = items.map((i) => i.variantId);
    const dbVariants = await fetchVariantsByIds(variantIds);
    const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

    // Validate all items first and prepare product-level variant aggregation
    const validatedInputs: Array<{ item: ClientCartItemInput; variant: CartProductVariantRecord }> = [];
    for (const item of items) {
      if (
        typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 1000000 ||
        Number.isNaN(item.quantity)
      ) {
        throw new Error(`Invalid item quantity specified: ${item.quantity}. Quantity must be a positive integer between 1 and 1000000.`);
      }

      const variant = variantMap.get(item.variantId);
      if (!variant) {
        throw new Error(`Variant ${item.variantId} was not found in catalog.`);
      }

      if (enforceStockLimit && variant.stockLevel < item.quantity) {
        throw new Error(
          `Requested quantity (${item.quantity}) for "${variant.name}" exceeds available stock (${variant.stockLevel}).`
        );
      }

      // Verify product purchase eligibility for target country and compliance status
      const eligibility = ProductPurchaseEligibilityService.evaluatePurchaseEligibility(
        {
          status: variant.product.status,
          complianceClassification: variant.product.complianceClassification,
          availabilityType: variant.product.availabilityType,
          allowedCountries: variant.product.allowedCountries,
          countryOverrides: variant.product.countryOverrides,
          stockLevel: enforceStockLimit ? variant.stockLevel : undefined,
        },
        destinationCountry
      );

      if (!eligibility.eligible) {
        throw new Error(
          `Item "${variant.name}" cannot be purchased for delivery to ${destinationCountry}: ${eligibility.customerMessage}`
        );
      }

      validatedInputs.push({ item, variant });
    }

    // Aggregate quantities across cart / category / product variants according to tierCountingMode
    const tierQtyResolver = WholesalePricingService.resolveTierQuantityMap(
      validatedInputs.map(({ item, variant }) => ({
        id: variant.id,
        productSlug: variant.product.slug,
        categorySlug: variant.product.categorySlug,
        wholesaleOptOut: variant.product.wholesaleOptOut,
        quantity: item.quantity,
      })),
      activeWholesaleConfig
    );

    let subtotal: MinorUnits = 0;
    let retailSubtotal: MinorUnits = 0;
    let wholesaleSavingsTotal: MinorUnits = 0;
    let nonWholesaleSubtotal: MinorUnits = 0;
    const validatedItems: ValidatedLineItem[] = [];
    const slugs = new Set<string>();

    for (const { item, variant } of validatedInputs) {
      slugs.add(variant.product.slug);
      const baseRetailPrice = PricingEngine.resolveUnitPrice({
        slug: variant.product.slug,
        variantId: variant.id,
        catalogue: variant,
        currency,
      }).amountMinor;

      const tierLookupQty = tierQtyResolver.getTierQty({
        id: variant.id,
        productSlug: variant.product.slug,
        categorySlug: variant.product.categorySlug,
        quantity: item.quantity,
      });

      const tierPrice = WholesalePricingService.getUnitPrice(
        {
          id: variant.product.id,
          slug: variant.product.slug,
          categorySlug: variant.product.categorySlug,
          wholesaleOptOut: variant.product.wholesaleOptOut,
          unitPriceMinor: baseRetailPrice,
          stockLevel: variant.stockLevel,
        },
        tierLookupQty,
        currency,
        activeWholesaleConfig
      );

      const lineTotal = MoneyEngine.multiply(tierPrice.unitPrice, item.quantity);
      const retailLineTotal = MoneyEngine.multiply(tierPrice.retailUnitPrice, item.quantity);
      const lineWholesaleSavings = MoneyEngine.subtract(retailLineTotal, lineTotal);

      subtotal = MoneyEngine.add(subtotal, lineTotal);
      retailSubtotal = MoneyEngine.add(retailSubtotal, retailLineTotal);
      wholesaleSavingsTotal = MoneyEngine.add(wholesaleSavingsTotal, lineWholesaleSavings);
      if (!tierPrice.isWholesaleApplied) {
        nonWholesaleSubtotal = MoneyEngine.add(nonWholesaleSubtotal, lineTotal);
      }

      validatedItems.push({
        productId: variant.product.id,
        productSlug: variant.product.slug,
        variantId: variant.id,
        sku: variant.sku,
        name: variant.name,
        variantName: variant.name,
        unitPrice: tierPrice.unitPrice,
        retailUnitPrice: tierPrice.retailUnitPrice,
        wholesaleDiscountAmount: lineWholesaleSavings,
        wholesaleTierLabel: tierPrice.tierLabel,
        wholesaleDiscountPercent: tierPrice.discountPercent,
        wholesaleTierSnapshot: JSON.stringify({
          tierId: tierPrice.activeTier.id,
          tierName: tierPrice.activeTier.name,
          minQty: tierPrice.activeTier.minQty,
          maxQty: tierPrice.activeTier.maxQty,
          discountPercent: tierPrice.discountPercent,
          countedQty: tierLookupQty,
        }),
        quantity: item.quantity,
        lineTotal,
        weightGrams: variant.weightGrams,
        imageUrl: variant.product.images?.find((img) => img.isPrimary)?.url || variant.product.images?.[0]?.url || null,
      });
    }

    // 2. Coupon & automatic Seasonal Spend-and-Save evaluation (never stack with wholesale discounts)
    let discountAmount: MinorUnits = 0;
    let appliedCouponInfo: CartCalculationResult['appliedCoupon'] = undefined;
    let couponNotice: string | undefined = undefined;

    if (coupon) {
      if (wholesaleSavingsTotal > 0 && !activeWholesaleConfig.allowCouponStacking) {
        if (nonWholesaleSubtotal > 0) {
          const couponResult = PricingEngine.applySingleCoupon(nonWholesaleSubtotal, coupon);
          discountAmount = couponResult.discountAmount;
          appliedCouponInfo = couponResult.applied;
          if (appliedCouponInfo) {
            couponNotice = 'Coupon applied only to retail-priced items; wholesale tier items already carry bulk savings.';
          }
        } else {
          couponNotice = 'Coupon codes cannot be stacked with wholesale tier discounts.';
        }
      } else {
        const couponResult = PricingEngine.applySingleCoupon(subtotal, coupon);
        discountAmount = couponResult.discountAmount;
        appliedCouponInfo = couponResult.applied;
      }
    }

    // Automatic Seasonal Spend-and-Save on retail-priced items (non-stacking, best-of vs coupon)
    if (nonWholesaleSubtotal > 0) {
      const promoEval = SeasonalPromoService.evaluateSpendAndSave({
        eligibleSubtotal: nonWholesaleSubtotal,
        currency,
      });
      if (promoEval.active && promoEval.discountAmount > discountAmount && promoEval.promoCode) {
        discountAmount = promoEval.discountAmount;
        appliedCouponInfo = {
          code: promoEval.promoCode,
          discount: promoEval.discountPercent,
          isPercent: true,
        };
        if (wholesaleSavingsTotal > 0) {
          couponNotice = 'Seasonal Spend-and-Save applied to retail-priced items; wholesale tier items already carry bulk savings.';
        }
      }
    }

    const subtotalAfterDiscount = MoneyEngine.subtract(subtotal, discountAmount);

    // 3. Shipping evaluation
    const shippingResponse = ShippingService.calculateShipping({
      subtotal: subtotalAfterDiscount,
      currency,
      destinationCountry,
      selectedMethodCode: selectedShippingMethod,
    });

    const shippingAmount = shippingResponse.selectedMethod.cost;
    const commercial = PricingEngine.finalize({
      subtotal,
      discountAmount,
      shippingAmount,
      currency,
      destinationCountry,
      productSlug: slugs.size === 1 ? [...slugs][0] : undefined,
    });

    return {
      items: validatedItems,
      currency,
      subtotal,
      retailSubtotal,
      wholesaleSavingsTotal,
      discountAmount,
      shippingAmount,
      totalAmount: commercial.totalAmount,
      taxAmount: commercial.taxAmount,
      taxStatus: commercial.taxStatus,
      taxTreatment: commercial.taxTreatment,
      taxableAmount: commercial.taxableAmount,
      configurationVersion: commercial.configurationVersion,
      couponNotice,
      qualifiesForFreeShipping: shippingResponse.qualifiesForFreeShipping,
      freeShippingThreshold: shippingResponse.freeShippingThreshold,
      amountNeededForFreeShipping: shippingResponse.amountNeededForFreeShipping,
      appliedCoupon: appliedCouponInfo,
    };
  }
}
