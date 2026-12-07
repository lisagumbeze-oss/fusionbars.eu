'use server';

import { CurrencyCode } from '../types';
import { CartPricingService } from '../domain/cart/CartPricingService';
import { CatalogService } from '@/lib/catalog';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { PublicationReadinessService } from '@/domain/catalog/PublicationReadinessService';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';

export interface CartActionInput {
  items: Array<{ variantId: string; quantity: number }>;
  currency: CurrencyCode;
  destinationCountry: string;
  shippingMethod?: 'STANDARD' | 'EXPRESS';
}

/**
 * Server Action: Authoritatively calculates cart pricing.
 * Client prices are NEVER accepted or used.
 */
export async function calculateCartAction(input: CartActionInput) {
  try {
    ensureAdminOverridesLoaded();
    const wholesaleConfig = ensureWholesaleConfigLoaded();
    const { items, currency, destinationCountry, shippingMethod = 'STANDARD' } = input;
    for (const item of items) {
      const product = CatalogService.getProducts().find((candidate) => candidate.variants.some((variant) => variant.id === item.variantId));
      if (product && !PublicationReadinessService.isPubliclyVisible(product.slug)) {
        return { success: false, error: 'This item is currently not available for purchase.' };
      }
    }

    const result = await CartPricingService.calculateCart({
      items,
      currency,
      destinationCountry,
      selectedShippingMethod: shippingMethod,
      wholesaleConfig,
      fetchVariantsByIds: fetchAuthoritativeVariantsByIds,
    });

    return { success: true, data: result };
  } catch (error: any) {
    return { success: false, error: error.message || 'Cart calculation failed' };
  }
}
