import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { CatalogService } from '@/lib/catalog';
import { PricingEngine } from '@/domain/commercial/PricingEngine';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import ProductDetailClient from './ProductDetailClient';
import ProductCard from '@/components/ProductCard';
import { LocaleCode } from '@/types';
import type { Metadata } from 'next';
import { INDEXABLE_LOCALE, SITE_ORIGIN, indexableUrl, indexingRobots, offerAvailability } from '@/lib/search-indexing';
import JsonLd from '@/components/seo/JsonLd';
import {
  absoluteAssetUrl,
  breadcrumbList,
  merchantReturnPolicyJsonLd,
  merchantShippingDetailsJsonLd,
} from '@/lib/structured-data';
import { journalLinksForCategory } from '@/lib/page-link-index';

export const revalidate = 3600;

interface ProductDetailPageProps {
  params: Promise<{ locale: string; slug: string }> | { locale: string; slug: string };
}

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const resolved = await params;
  const product = CatalogService.getPublicProductBySlug(resolved.slug);
  if (!product) return { title: 'Product Not Found | Fusion EU', robots: { index: false, follow: false } };

  const canonical = indexableUrl(`/${resolved.locale}/products/${product.slug}`);
  return {
    title: `${product.name} | Fusion Mushroom Bars EU`,
    description: product.shortDescription,
    robots: indexingRobots(resolved.locale, `/${resolved.locale}/products/${product.slug}`),
    alternates: { canonical },
    openGraph: {
      title: `${product.name} | Fusion Mushroom Bars EU`,
      description: product.shortDescription,
      url: canonical,
      images: [
        {
          url: absoluteAssetUrl(product.primaryImage),
          alt: product.name,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} | Fusion Mushroom Bars EU`,
      description: product.shortDescription,
      images: [absoluteAssetUrl(product.primaryImage)],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const resolvedParams = await params;
  const locale = resolvedParams.locale as LocaleCode;
  const slug = resolvedParams.slug;

  const product = CatalogService.getPublicProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const relatedProducts = CatalogService.getRelatedProducts(slug, 4);

  const wholesaleConfig = ensureWholesaleConfigLoaded();
  const offerVariant = product.variants[0];
  const approvedOffer = PricingEngine.structuredOffer(product.slug, offerVariant?.id || null);
  const canonical = indexableUrl(`/${INDEXABLE_LOCALE}/products/${product.slug}`);
  const sku = offerVariant?.sku?.trim();
  const baseEurMinor = approvedOffer
    ? Math.round(Number(approvedOffer.price) * 100)
    : offerVariant?.priceEUR || 0;
  const tierOffers = baseEurMinor > 0
    ? WholesalePricingService.getTiers(
        {
          id: product.id,
          slug: product.slug,
          categorySlug: product.categorySlug,
          unitPriceMinor: baseEurMinor,
        },
        'EUR',
        wholesaleConfig
      )
    : [];
  const lowPriceMinor = tierOffers.length > 0
    ? tierOffers.reduce((min, t) => Math.min(min, t.unitPriceMinor), baseEurMinor)
    : baseEurMinor;

  const shippingDetails = merchantShippingDetailsJsonLd(baseEurMinor);
  const returnPolicy = merchantReturnPolicyJsonLd();
  const seller = { '@id': `${SITE_ORIGIN}/#organization` };

  const offersJsonLd = baseEurMinor > 0
    ? tierOffers.length > 1
      ? {
          '@type': 'AggregateOffer',
          priceCurrency: 'EUR',
          lowPrice: (lowPriceMinor / 100).toFixed(2),
          highPrice: (baseEurMinor / 100).toFixed(2),
          offerCount: tierOffers.length,
          availability: offerAvailability('IN_STOCK'),
          url: canonical,
          seller,
          shippingDetails,
          hasMerchantReturnPolicy: returnPolicy,
          offers: tierOffers.map((tier) => ({
            '@type': 'Offer',
            name: `${tier.name} (${tier.maxQty ? `${tier.minQty}-${tier.maxQty}` : `${tier.minQty}+`} units)`,
            priceCurrency: 'EUR',
            price: (tier.unitPriceMinor / 100).toFixed(2),
            availability: offerAvailability('IN_STOCK'),
            url: canonical,
            seller,
            shippingDetails: merchantShippingDetailsJsonLd(tier.unitPriceMinor * tier.minQty),
            hasMerchantReturnPolicy: returnPolicy,
            eligibleQuantity: {
              '@type': 'QuantitativeValue',
              minValue: tier.minQty,
              ...(tier.maxQty != null ? { maxValue: tier.maxQty } : {}),
            },
          })),
        }
      : {
          '@type': 'Offer',
          priceCurrency: 'EUR',
          price: (baseEurMinor / 100).toFixed(2),
          availability: offerAvailability('IN_STOCK'),
          url: canonical,
          seller,
          shippingDetails,
          hasMerchantReturnPolicy: returnPolicy,
        }
    : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: product.name,
        image: absoluteAssetUrl(product.primaryImage),
        description: product.description,
        category: product.categoryName,
        ...(sku ? { sku } : {}),
        brand: {
          '@type': 'Brand',
          name: product.brand,
        },
        ...(offersJsonLd ? { offers: offersJsonLd } : {}),
      },
      breadcrumbList([
        { name: 'Home', path: '/en' },
        { name: 'Shop', path: '/en/shop' },
        { name: product.name, path: `/en/products/${product.slug}` },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-16">
        {/* Breadcrumb Bar */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
          <Link href={`/${locale}`} className="hover:text-[#121212] transition">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/shop`} className="hover:text-[#121212] transition">Shop</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/shop?category=${product.categorySlug}`} className="hover:text-[#121212] transition">
            {product.categoryName}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#121212] font-medium truncate max-w-xs">{product.name}</span>
        </nav>

        {/* Client Interactive Product Detail Engine */}
        <ProductDetailClient product={product} />

        <section className="pt-10 border-t border-[#E5E3DD] space-y-8" aria-labelledby="product-facts">
          <h2 id="product-facts" className="font-serif text-2xl font-bold text-[#121212]">Product facts</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm text-[#5C5852] leading-relaxed">
            {product.ingredients.length > 0 && (
              <div>
                <h3 className="font-semibold text-[#121212] mb-2">Ingredients</h3>
                <ul className="list-disc pl-5 space-y-1">
                  {product.ingredients.map((ingredient) => (
                    <li key={ingredient}>{ingredient}</li>
                  ))}
                </ul>
              </div>
            )}
            {product.allergens.length > 0 && (
              <div>
                <h3 className="font-semibold text-[#121212] mb-2">Allergens</h3>
                <p>{product.allergens.join(' · ')}</p>
              </div>
            )}
            {product.dietaryAttributes.length > 0 && (
              <div>
                <h3 className="font-semibold text-[#121212] mb-2">Dietary notes</h3>
                <ul className="list-disc pl-5 space-y-1">
                  {product.dietaryAttributes.map((attribute) => (
                    <li key={attribute}>{attribute}</li>
                  ))}
                </ul>
              </div>
            )}
            {(product.laboratoryTesting || product.complianceNotes) && (
              <div>
                <h3 className="font-semibold text-[#121212] mb-2">Lab verification</h3>
                {product.laboratoryTesting && <p>{product.laboratoryTesting}</p>}
                {product.complianceNotes && <p className="mt-2">{product.complianceNotes}</p>}
              </div>
            )}
          </div>
        </section>

        <section className="pt-10 border-t border-[#E5E3DD]" aria-labelledby="product-journal">
          <h2 id="product-journal" className="font-serif text-2xl font-bold text-[#121212]">In the journal &amp; wholesale</h2>
          <ul className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:flex-wrap sm:gap-x-8">
            {journalLinksForCategory(product.categorySlug).map((link) => (
              <li key={`${link.path}:${link.label}`}>
                <Link href={`/${locale}${link.path}`} className="font-semibold text-[#4A5D4E] hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href={`/${locale}/wholesale`} className="font-semibold text-[#4A5D4E] hover:underline">
                Wholesale &amp; Bulk Ordering Tiers
              </Link>
            </li>
          </ul>
        </section>

        {/* Related Products Carousel / Grid */}
        {relatedProducts.length > 0 && (
          <section className="pt-10 border-t border-[#E5E3DD] space-y-6">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Related Selections</span>
                <h3 className="font-serif text-2xl font-bold text-[#121212] mt-1">You May Also Appreciate</h3>
              </div>
              <Link href={`/${locale}/shop?category=${product.categorySlug}`} className="text-xs text-[#4A5D4E] font-semibold hover:underline">
                View All in {product.categoryName} &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((rel) => (
                <ProductCard key={rel.id} product={rel} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
