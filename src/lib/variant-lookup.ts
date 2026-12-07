import { prisma } from '@/lib/prisma';
import { CatalogService } from '@/lib/catalog';
import { AdminOverrides } from '@/domain/admin/AdminOverrides';
import { CartProductVariantRecord } from '@/domain/cart/CartPricingService';

/**
 * Shared server-side variant lookup for cart and checkout pricing.
 * Uses PostgreSQL via Prisma when available and falls back to the authoritative
 * CatalogService records when running without a seeded DB.
 */
export async function fetchAuthoritativeVariantsByIds(ids: string[]): Promise<CartProductVariantRecord[]> {
  if (!ids.length) return [];

  const catalogueMap = new Map(
    CatalogService.getProducts().flatMap((product) =>
      product.variants.map((variant) => [variant.id, { product, variant }] as const)
    )
  );

  let dbVariants: any[] = [];
  if (!process.env.DATABASE_URL?.includes('localhost:5432')) {
    try {
      dbVariants = await prisma.productVariant.findMany({
        where: { id: { in: ids } },
        include: {
          product: {
            select: {
              id: true,
              slug: true,
              status: true,
              availabilityType: true,
              countryAvailability: true,
              wholesaleOptOut: true,
              category: { select: { slug: true } },
            },
          },
        },
      });
    } catch {
      dbVariants = [];
    }
  }

  const byId = new Map<string, CartProductVariantRecord>();
  for (const variant of dbVariants) {
    const cat = catalogueMap.get(variant.id);
    const overridePrice = cat ? AdminOverrides.product(cat.product.slug)?.priceEUR : undefined;
    byId.set(variant.id, {
      ...variant,
      priceEUR: overridePrice != null && cat ? cat.variant.priceEUR : variant.priceEUR,
      priceGBP: overridePrice != null && cat ? cat.variant.priceGBP : variant.priceGBP,
      product: {
        ...variant.product,
        categorySlug: variant.product?.category?.slug || cat?.product.categorySlug,
      },
    });
  }

  for (const id of ids) {
    if (byId.has(id)) continue;
    const cat = catalogueMap.get(id);
    if (!cat) continue;
    const { product, variant } = cat;
    byId.set(id, {
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      weightGrams: variant.weightGrams,
      stockLevel: variant.stockLevel,
      priceEUR: variant.priceEUR,
      priceGBP: variant.priceGBP,
      product: {
        id: product.id,
        slug: product.slug,
        categorySlug: product.categorySlug,
        status: product.status,
        complianceClassification: product.complianceClassification,
        availabilityType: product.availabilityType,
        allowedCountries: product.allowedCountries,
        images: product.primaryImage ? [{ url: product.primaryImage, isPrimary: true }] : [],
      },
    });
  }

  return ids.map((id) => byId.get(id)).filter((v): v is CartProductVariantRecord => Boolean(v));
}
