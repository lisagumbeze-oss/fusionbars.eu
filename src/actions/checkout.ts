'use server';

import { CurrencyCode } from '../types';
import { OrderPricingService } from '../domain/orders/OrderPricingService';
import { ShippingService } from '../domain/shipping/ShippingService';
import { prisma } from '../lib/prisma';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';

export interface CheckoutQuoteInput {
  items: Array<{ variantId: string; quantity: number }>;
  currency: CurrencyCode;
  destinationCountry: string;
  shippingMethod: 'STANDARD' | 'EXPRESS';
  couponCode?: string;
}

/**
 * Server Action: Generates an authoritative checkout quote.
 * Validates shipping availability, free shipping threshold, and hub routing.
 */
export async function generateCheckoutQuoteAction(input: CheckoutQuoteInput) {
  try {
    ensureAdminOverridesLoaded();
    const wholesaleConfig = ensureWholesaleConfigLoaded();
    const { items, currency, destinationCountry, shippingMethod, couponCode } = input;

    const quote = await OrderPricingService.resolveOrderPricing(
      items,
      currency,
      destinationCountry,
      shippingMethod,
      fetchAuthoritativeVariantsByIds,
      couponCode,
      async (code: string) => {
        try {
          return await prisma.coupon.findUnique({
            where: { code: code.toUpperCase() },
          });
        } catch {
          return null;
        }
      },
      wholesaleConfig
    );

    const shippingInfo = ShippingService.calculateShipping({
      subtotal: quote.subtotal,
      currency,
      destinationCountry,
      selectedMethodCode: shippingMethod,
    });

    return {
      success: true,
      data: {
        ...quote,
        shippingInfo,
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'Checkout quote generation failed' };
  }
}
