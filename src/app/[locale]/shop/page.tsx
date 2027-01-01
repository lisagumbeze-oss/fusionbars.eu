import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { CatalogService } from '@/lib/catalog';
import ProductCard from '@/components/ProductCard';
import { LocaleCode } from '@/types';
import { getDictionary } from '@/i18n';
import { ArrowLeft, ArrowRight, Layers } from 'lucide-react';
import ShopFilters from '@/components/ShopFilters';
import CryptoDiscountNotice from '@/components/CryptoDiscountNotice';
import JsonLd from '@/components/seo/JsonLd';
import { publicPageMetadata } from '@/lib/page-metadata';
import { breadcrumbList, collectionPageJsonLd } from '@/lib/structured-data';
import { indexableUrl } from '@/lib/search-indexing';
import QuickAnswer from '@/components/seo/QuickAnswer';
import ContactChannelButtons from '@/components/contact/ContactChannelButtons';
import { getContactUiCopy } from '@/lib/contact-channels';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';

export const revalidate = 3600;

interface ShopPageProps {
  params: Promise<{ locale: string }> | { locale: string };
  searchParams: Promise<{ category?: string; sort?: string; search?: string; bulk?: string }> | { category?: string; sort?: string; search?: string; bulk?: string };
}

export async function generateMetadata({ params, searchParams }: ShopPageProps): Promise<Metadata> {
  const resolved = await params;
  const query = await searchParams;
  const searching = Boolean(query.search?.trim());
  return publicPageMetadata({
    locale: resolved.locale,
    path: `/${resolved.locale}/shop`,
    title: 'Shop Fusion Bars, Chocolate & Gummies | Fusion EU',
    description:
      'Shop Fusion Bars, Belgian chocolate bars, fruit pectin gummies, and curator boxes with discreet European dispatch from NL, ES, DE, and FR.',
    robots: searching ? { index: false, follow: true } : undefined,
  });
}

export default async function ShopPage({ params, searchParams }: ShopPageProps) {
  const resolvedParams = await params;
  const locale = resolvedParams.locale as LocaleCode;
  const resolvedQuery = await searchParams;

  const currentCategorySlug = resolvedQuery.category || 'all';
  const currentSort = (resolvedQuery.sort as any) || 'featured';
  const searchQuery = resolvedQuery.search || '';
  const bulkOnly = resolvedQuery.bulk === '1';

  const wholesaleConfig = ensureWholesaleConfigLoaded();
  const maxWholesaleDiscount = wholesaleConfig.tiers.reduce((max, tier) => Math.max(max, tier.discountPercent), 0);

  const categories = CatalogService.getCategories();
  let products = CatalogService.getPublicProducts({
    categorySlug: currentCategorySlug,
    sortBy: currentSort,
    search: searchQuery,
  });
  if (bulkOnly) {
    products = products.filter((product) =>
      WholesalePricingService.isWholesaleEligible(
        {
          id: product.id,
          slug: product.slug,
          categorySlug: product.categorySlug,
          unitPriceMinor: product.variants[0]?.priceEUR || 0,
        },
        wholesaleConfig
      )
    );
  }

  const activeCategory = currentCategorySlug !== 'all' ? CatalogService.getCategoryBySlug(currentCategorySlug) : null;
  const dict = getDictionary(locale);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      <JsonLd
        data={breadcrumbList([
          { name: 'Home', path: '/en' },
          { name: 'Shop', path: '/en/shop' },
        ])}
      />
      <JsonLd
        data={collectionPageJsonLd({
          name: activeCategory ? activeCategory.name : 'European Artisan Collection',
          description: activeCategory
            ? activeCategory.description
            : 'Single-origin Belgian chocolate bars, fruit pectin gummies, botanical vaporizers, and curated tasting boxes.',
          path: '/en/shop',
          items: products.map((product) => ({
            name: product.name,
            url: indexableUrl(`/en/products/${product.slug}`),
            image: product.primaryImage,
          })),
        })}
      />
      {/* Breadcrumb & Title */}
      <div className="motion-rise border-b border-[#E5E3DD] pb-6 space-y-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
          <Link href={`/${locale}`} className="hover:text-[#121212] transition">Home</Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#121212] font-medium">{dict.navigation.shop}</span>
          {activeCategory && (
            <>
              <span aria-hidden="true">/</span>
              <span className="text-[#4A5D4E] font-semibold">{activeCategory.name}</span>
            </>
          )}
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
          <div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#121212]">
              {activeCategory ? activeCategory.name : 'European Artisan Collection'}
            </h1>
            <p className="text-xs sm:text-sm text-[#5C5852] mt-1.5 max-w-2xl leading-relaxed">
              {activeCategory
                ? activeCategory.description
                : 'Single-origin Belgian chocolate bars, fruit pectin gummies, botanical vaporizers, and curated tasting boxes. How to buy Fusion Bars in Belgium is this catalogue: choose a bar, then check out with a Belgian address. Belgium is packed from the Netherlands hub.'}
            </p>
          </div>

          <span className="text-xs text-[#8E8B85] font-mono shrink-0">
            Showing {products.length} product{products.length === 1 ? '' : 's'}
          </span>
        </div>
        <QuickAnswer className="mt-6 max-w-3xl rounded-2xl border border-[#E5E3DD] bg-white px-5 py-4">
          The shop lists the public Fusion range: artisan chocolate bars, fruit pectin gummies, curator boxes, and the other published formats. The price on the card is the stored euro amount, with a pound amount when one is stored. A filter does not create a second catalogue. The product page is the description that passed review.
        </QuickAnswer>
      </div>

      <ShopFilters
        locale={locale}
        currentCategory={currentCategorySlug}
        currentSort={currentSort}
        bulkOnly={bulkOnly}
        searchQuery={searchQuery}
        totalCount={products.length}
        categories={categories.map((category) => ({
          name: category.name,
          slug: category.slug,
          productCount: category.productCount,
        }))}
      />

      {/* Wholesale Banner Strip */}
      {wholesaleConfig.enabled && (
        <div className="rounded-xl border border-[#4A5D4E]/30 bg-[#F0F4F1] px-4 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs sm:text-sm text-[#121212]">
            <div className="w-8 h-8 rounded-lg bg-[#4A5D4E] text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">
                {dict.wholesale.shopBannerTitle.replace('{percent}', String(maxWholesaleDiscount))}
              </p>
              <p className="text-xs text-[#5C5852]">
                Mix flavors within a product line to reach tiers starting at {wholesaleConfig.moq} units.
              </p>
            </div>
          </div>
          <Link
            href={`/${locale}/wholesale`}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold transition shrink-0"
          >
            {dict.wholesale.shopBannerCta} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      <CryptoDiscountNotice locale={locale} />

      {/* Product Grid */}
      {products.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-[#E5E3DD] space-y-4">
          <p className="text-sm font-semibold text-[#121212]">No products found in this collection.</p>
          <Link
            href={`/${locale}/shop`}
            className="inline-flex items-center gap-1.5 text-xs text-[#4A5D4E] hover:underline font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Return to all collections
          </Link>
          <div className="pt-2 flex justify-center">
            <ContactChannelButtons
              variant="product"
              location="not_found"
              context="general"
              locale={locale}
              path={`/${locale}/shop`}
              pageType="empty_search"
              caption={getContactUiCopy(locale).needHelpFinding}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} wholesaleFocus={bulkOnly} />
          ))}
        </div>
      )}

      {/* Bottom Educational Banner */}
      <div className="p-6 rounded-2xl bg-[#F0F4F1] border border-[#4A5D4E]/20 text-xs text-[#5C5852] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <strong className="block text-sm text-[#121212] font-serif mb-1">
            Need Wholesale or Collective Allocation?
          </strong>
          <p>
            Save up to {maxWholesaleDiscount}% automatically with quantity tiers, or request a custom 500+ unit quote via{' '}
            <a href="mailto:sales@fusionbars.eu" className="text-[#4A5D4E] font-medium hover:underline">
              sales@fusionbars.eu
            </a>.
          </p>
        </div>
        <Link
          href={`/${locale}/wholesale`}
          className="px-4 py-2.5 bg-[#4A5D4E] text-white rounded-lg text-xs font-semibold hover:bg-[#3B4A3E] transition shrink-0"
        >
          Open Wholesale Center &rarr;
        </Link>
      </div>
    </div>
  );
}
