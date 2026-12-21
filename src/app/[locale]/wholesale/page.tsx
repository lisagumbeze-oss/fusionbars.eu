import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { CatalogService } from '@/lib/catalog';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { MoneyEngine } from '@/lib/money';
import { LocaleCode } from '@/types';
import { breadcrumbList, siteGraphJsonLd } from '@/lib/structured-data';
import { buildWholesaleMetadata } from '@/lib/wholesale-metadata';
import JsonLd from '@/components/seo/JsonLd';
import BulkOrderBuilderLazy from '@/components/wholesale/BulkOrderBuilderLazy';
import WholesaleInquiryForm from '@/components/wholesale/WholesaleInquiryForm';
import WholesaleAnalyticsTracker from '@/components/wholesale/WholesaleAnalyticsTracker';

interface WholesalePageProps {
  params: Promise<{ locale: string }> | { locale: string };
  searchParams?: Promise<{ invoice?: string }> | { invoice?: string };
}

export async function generateMetadata({ params, searchParams }: WholesalePageProps): Promise<Metadata> {
  const resolved = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  const base = buildWholesaleMetadata(resolved.locale);
  if (resolvedSearch?.invoice) {
    return {
      ...base,
      robots: { index: false, follow: true },
    };
  }
  return base;
}

export default async function WholesalePage({ params }: WholesalePageProps) {
  const resolved = await params;
  const locale = (resolved.locale as LocaleCode) || 'en';
  const config = ensureWholesaleConfigLoaded();
  const products = CatalogService.getPublicProducts();
  const categories = CatalogService.getCategories();

  const referenceBar =
    products.find((p) => p.slug === 'fusion-artisan-mushroom-chocolate-bar') || products[0];
  const referenceRetailMinor = referenceBar?.variants[0]?.priceEUR || 2000;
  const referenceTiers = referenceBar
    ? WholesalePricingService.getTiers(
        {
          id: referenceBar.id,
          slug: referenceBar.slug,
          categorySlug: referenceBar.categorySlug,
          unitPriceMinor: referenceRetailMinor,
        },
        'EUR',
        config
      )
    : [];
  const maxDiscount = config.tiers.reduce((max, t) => Math.max(max, t.discountPercent), 0);

  const faqs = [
    {
      question: 'What is the minimum order quantity (MOQ) for wholesale pricing?',
      answer: `Public bulk tier pricing begins at ${config.moq} units per product line. You do not need a separate wholesale account or manual approval to unlock tier discounts.`,
    },
    {
      question: 'Can I mix flavors or variants to reach a bulk discount tier?',
      answer:
        config.tierCountingMode === 'wholeCart'
          ? 'Yes. Quantities across your entire bulk order combine automatically in your shopping bag and in the Bulk Order Builder to unlock higher discount tiers.'
          : config.countAcrossVariants
            ? 'Yes. Quantities across variants of the same product combine automatically in your shopping bag and in the Bulk Order Builder to unlock higher tiers.'
            : 'Tier quantities apply per individual variant SKU in your bag.',
    },
    {
      question: 'Can I get an invoice before I pay?',
      answer:
        'Yes. Once your selection reaches the minimum wholesale quantity, use Download your invoice (PDF) or Send invoice by email directly inside the Bulk Order Builder summary before checkout. Each Proforma Invoice includes itemized line pricing, our SEPA / crypto payment options, and a QR code & resume link to return to checkout anytime.',
    },
    {
      question: 'How do quantity tiers work with sale prices and coupons?',
      answer: config.stackWithSalePrice
        ? 'Wholesale tier discounts apply on top of active promotional pricing.'
        : 'If an item already carries a temporary promotional sale price, checkout automatically applies whichever unit price is lower. Promotional coupon codes do not stack with wholesale-discounted lines unless explicitly enabled.',
    },
    {
      question: 'How are large wholesale orders shipped and packed?',
      answer:
        'All bulk cartons leave our NL, ES, DE, and FR fulfilment hubs in plain, unmarked, temperature-guarded packaging with generic commercial return labels. Standard European courier is complimentary from €300 (or £260).',
    },
    {
      question: 'What are typical dispatch and transit lead times?',
      answer:
        'All wholesale SKUs are open for unlimited quantity ordering. Orders typically dispatch within 24 business hours, with 2–4 business day standard transit or 1–2 business day express courier across Europe. For 500+ unit allocations, you may also use the custom quote form below for dedicated pallet scheduling.',
    },
    {
      question: 'Which payment methods are accepted for bulk orders?',
      answer:
        'Bulk orders use the standard Fusion Mushroom Bars EU checkout: SEPA / IBAN bank transfer (available from €100) and cryptocurrency (Bitcoin, Ethereum, Bitcoin Cash, which automatically saves an additional 10% on merchandise).',
    },
    {
      question: 'What is the return policy on wholesale orders?',
      answer:
        'Eligible unopened items are governed by our European Refund & Returns policy. Please inspect cartons upon arrival and contact sales@fusionbars.eu with your order number if any transit issue occurs.',
    },
  ];

  const topProducts = products.slice(0, 4);

  return (
    <div className="space-y-16 sm:space-y-20 pb-16">
      <WholesaleAnalyticsTracker locale={locale} />
      <JsonLd data={siteGraphJsonLd()} />
      <JsonLd
        data={breadcrumbList([
          { name: 'Home', path: `/${locale}` },
          { name: 'Wholesale', path: `/${locale}/wholesale` },
        ])}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        }}
      />

      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#E5E3DD] bg-white">
        <div aria-hidden="true" className="hero-mesh pointer-events-none absolute inset-0" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
            <Link href={`/${locale}`} className="hover:text-[#121212] transition">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#121212] font-medium">Wholesale</span>
          </nav>

          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4A5D4E] bg-[#F0F4F1] px-3 py-1 rounded-full border border-[#4A5D4E]/20">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Public Tier Pricing &middot; Save up to {maxDiscount}% from {config.moq}+ units</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-[#121212] leading-[1.12]">
              Wholesale &amp; Bulk Orders
            </h1>

            <p className="text-sm sm:text-base text-[#5C5852] leading-relaxed max-w-2xl">
              Direct-from-hub European bulk pricing on Belgian couverture mushroom chocolate bars, vegan fruit pectin gummies, and curated collector boxes—no account approval required.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#bulk-builder"
                className="min-h-[44px] px-6 py-3 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold inline-flex items-center gap-2 transition shadow-xs"
              >
                <span>Shop wholesale products</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href="#wholesale-inquiry"
                className="min-h-[44px] px-6 py-3 rounded-lg bg-white hover:bg-[#FBFBF9] text-[#121212] border border-[#E5E3DD] text-xs font-semibold inline-flex items-center gap-2 transition"
              >
                <span>Ask about large orders</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TIER PRICING TABLE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6" aria-labelledby="wholesale-tiers-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Transparent Volume Matrix</span>
            <h2 id="wholesale-tiers-heading" className="font-serif text-2xl sm:text-3xl font-bold text-[#121212] mt-1">
              Automatic Quantity-Tier Discounts
            </h2>
          </div>
          <p className="text-xs text-[#5C5852]">
            Example unit rates shown for {referenceBar?.name.split('—')[0].trim() || '6g Chocolate Bar'} ({MoneyEngine.format(referenceRetailMinor, 'EUR', locale)} retail)
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {referenceTiers.map((tier, idx) => {
            const rangeLabel = tier.maxQty ? `${tier.minQty}–${tier.maxQty} units` : `${tier.minQty}+ units`;
            const isMostPopular = tier.id === 'bulk-2';
            const isBestValue = idx === referenceTiers.length - 1;
            const exampleUnits = tier.minQty >= 100 ? 100 : tier.minQty;
            const exampleSavings = Math.max(0, (referenceRetailMinor - tier.unitPriceMinor) * exampleUnits);
            return (
              <div
                key={tier.id}
                className={`rounded-2xl border p-5 space-y-3 transition ${
                  isBestValue
                    ? 'border-[#4A5D4E] bg-[#F0F4F1] shadow-sm'
                    : isMostPopular
                      ? 'border-[#4A5D4E]/60 bg-white shadow-sm'
                      : 'border-[#E5E3DD] bg-white shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#121212]">{tier.name}</span>
                    {isMostPopular && (
                      <span className="rounded-full bg-[#F0F4F1] text-[#4A5D4E] border border-[#4A5D4E]/30 px-2 py-0.5 text-[10px] font-bold">
                        Most popular
                      </span>
                    )}
                    {isBestValue && (
                      <span className="rounded-full bg-[#121212] text-white px-2 py-0.5 text-[10px] font-bold">
                        Best value
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      tier.effectiveDiscountPercent > 0
                        ? 'bg-[#4A5D4E] text-white'
                        : 'bg-neutral-100 text-[#5C5852]'
                    }`}
                  >
                    {tier.effectiveDiscountPercent > 0 ? `Save ${tier.effectiveDiscountPercent}%` : 'Base Price'}
                  </span>
                </div>
                <p className="font-mono text-2xl font-bold text-[#121212]">
                  {MoneyEngine.format(tier.unitPriceMinor, 'EUR', locale)}
                  <span className="text-xs font-sans font-normal text-[#5C5852]"> / bar</span>
                </p>
                <div className="flex items-center justify-between text-xs text-[#5C5852]">
                  <span className="font-medium">{rangeLabel}</span>
                  {exampleSavings > 0 && (
                    <span className="font-semibold text-[#4A5D4E]">
                      Save {MoneyEngine.format(exampleSavings, 'EUR', locale)} on {exampleUnits}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6" aria-labelledby="how-wholesale-works">
        <div>
          <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Streamlined Procurement</span>
          <h2 id="how-wholesale-works" className="font-serif text-2xl sm:text-3xl font-bold text-[#121212] mt-1">
            How Bulk Ordering Works
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {[
            {
              step: '01',
              title: 'Choose products',
              desc: 'Select Belgian chocolate bars, gummies, vaporizers, or curator boxes across our European catalog.',
            },
            {
              step: '02',
              title: 'Set quantities',
              desc: `Hit ${config.moq}+ units (even across mixed flavors of a product) to unlock tier pricing automatically.`,
            },
            {
              step: '03',
              title: 'Checkout as usual',
              desc: 'Pay directly with SEPA / IBAN bank transfer or cryptocurrency (for an extra 10% off merchandise).',
            },
            {
              step: '04',
              title: 'Fast European delivery',
              desc: 'Dispatched discreetly from our nearest NL, ES, DE, or FR hub with free standard courier from €300.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-2 shadow-xs">
              <span className="font-mono text-xs font-bold text-[#4A5D4E]">{item.step}</span>
              <h3 className="font-serif text-base font-bold text-[#121212]">{item.title}</h3>
              <p className="text-[#5C5852] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. INTERACTIVE BULK ORDER BUILDER */}
      <section id="bulk-builder" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 scroll-mt-28">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Quick Order Sheet</span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#121212] mt-1">
              Bulk Order Builder
            </h2>
          </div>
          <p className="text-xs text-[#5C5852]">
            Filter by collection, enter quantities or paste SKUs, and add every line to your bag in one click.
          </p>
        </div>

        <BulkOrderBuilderLazy
          products={products}
          categories={categories.map((c) => ({ name: c.name, slug: c.slug }))}
        />
      </section>

      {/* 5. BENEFITS & TRUST */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" aria-labelledby="wholesale-trust">
        <div className="rounded-2xl border border-[#E5E3DD] bg-white p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Operational Guarantees</span>
            <h2 id="wholesale-trust" className="font-serif text-2xl font-bold text-[#121212] mt-1">
              Built for European Buyers &amp; Collectives
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[#5C5852]">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F0F4F1] text-[#4A5D4E] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-bold text-[#121212]">ISO 17025 Audited Lots</h3>
              <p className="leading-relaxed">
                Every bar and gummy batch is crafted in registered European facilities with batch-level analytical documentation.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F0F4F1] text-[#4A5D4E] flex items-center justify-center">
                <Truck className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-bold text-[#121212]">4 Regional Fulfilment Hubs</h3>
              <p className="leading-relaxed">
                Shipments route from NL, ES, DE, and FR in plain, temperature-guarded outer cartons. See{' '}
                <Link href={`/${locale}/shipping`} className="text-[#4A5D4E] font-semibold hover:underline">
                  shipping details
                </Link>{' '}
                and our{' '}
                <Link href={`/${locale}/refunds`} className="text-[#4A5D4E] font-semibold hover:underline">
                  refund policy
                </Link>.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#F0F4F1] text-[#4A5D4E] flex items-center justify-center">
                <Package className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-bold text-[#121212]">Verified Settlement Rails</h3>
              <p className="leading-relaxed">
                Complete orders via SEPA / IBAN bank transfer or cryptocurrency (BTC, ETH, BCH) with zero third-party card processor holdbacks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. SEO EDITORIAL GUIDE (300-600 words SSR) */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5" aria-labelledby="wholesale-guide">
        <h2 id="wholesale-guide" className="font-serif text-2xl sm:text-3xl font-bold text-[#121212]">
          European Wholesale Guide: Who It Serves &amp; How Pricing Works
        </h2>
        <div className="space-y-4 text-sm text-[#5C5852] leading-relaxed">
          <p>
            Fusion Mushroom Bars EU operates an open, self-serve wholesale program designed for specialty confectionery stockists, European tasting collectives, hospitality lounges, and group buyers across the EU, UK, and EEA. Instead of gating pricing behind lengthy B2B onboarding forms or private logins, every tier discount is published openly on our storefront and calculated automatically in real time as you adjust quantities.
          </p>
          <p>
            Our volume structure scales across three bulk tiers above standard single-unit pricing. Orders of 10 to 49 units qualify for Bulk Tier 1 (5% off), 50 to 99 units unlock Bulk Tier 2 (10% off), and 100 or more units receive Bulk Tier 3 (15% off). When you browse our Artisan Chocolate Bars (6g), Fruit Pectin Gummies (4g), or Botanical Vaporizers, you do not have to commit all units to a single flavor—quantities combine automatically across variants of the same product line in your bag and in the Bulk Order Builder above.
          </p>
          <p>
            All pricing is computed in integer cents or pence on our server at checkout so your quote, order record, and confirmation email always match what you see on screen. Orders of €300 (or £260) and above automatically qualify for complimentary Standard European Courier dispatch from our Netherlands, Spain, Germany, or France logistics centers, packed in plain, unmarked, temperature-regulated outer cartons.
          </p>
          <p>
            For buyers settling large allocations of 500+ units or coordinating recurring monthly deliveries, our European wholesale desk can confirm multi-hub inventory reserves and prepare tailored dispatch schedules. Use the quote form below to share your target SKUs, quantities, and destination country, and our team will follow up within one business day.
          </p>
        </div>
      </section>

      {/* 7. LARGE-ORDER INQUIRY FORM */}
      <section id="wholesale-inquiry" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-28">
        <div className="rounded-2xl border border-[#E5E3DD] bg-white p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="space-y-2 border-b border-[#E5E3DD] pb-4">
            <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">500+ Units &amp; Custom Quotes</span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#121212]">
              Ask About Large Orders
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5852]">
              Planning an allocation above 500 units or need multi-hub pallet coordination? Send your requirements directly to{' '}
              <a href={`mailto:${config.notificationEmail}`} className="text-[#4A5D4E] font-semibold hover:underline">
                {config.notificationEmail}
              </a>.
            </p>
          </div>

          <WholesaleInquiryForm
            locale={locale}
            whatsappNumber={config.whatsappNumber}
            productNames={products.map((p) => p.name.split('—')[0].trim())}
          />
        </div>
      </section>

      {/* 8. WHOLESALE FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6" aria-labelledby="wholesale-faq">
        <div className="text-center space-y-1">
          <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Wholesale Answers</span>
          <h2 id="wholesale-faq" className="font-serif text-2xl sm:text-3xl font-bold text-[#121212]">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="divide-y divide-[#E5E3DD] rounded-2xl border border-[#E5E3DD] bg-white p-6 sm:p-8 space-y-4 text-xs shadow-xs">
          {faqs.map((faq, idx) => (
            <div key={faq.question} className={idx === 0 ? '' : 'pt-4'}>
              <h3 className="font-bold text-sm text-[#121212] mb-1.5">{faq.question}</h3>
              <p className="text-[#5C5852] leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 9. FINAL CTA BAND & INTERNAL CATEGORY LINKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="rounded-2xl bg-[#121212] text-[#FBFBF9] p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#88A48D]">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Ready to order today</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold">
              Build your bulk carton or browse the full European catalog
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400">
              Tier pricing activates automatically in your bag from {config.moq} units—with free European shipping over €300.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href="#bulk-builder"
              className="min-h-[44px] px-5 py-3 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold inline-flex items-center gap-2 transition"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>Open Bulk Builder</span>
            </a>
            <Link
              href={`/${locale}/shop?bulk=1`}
              className="min-h-[44px] px-5 py-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-100 text-xs font-semibold inline-flex items-center gap-2 transition"
            >
              <span>Filter Bulk Shop</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Internal Links Back to Categories & Top Products */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 rounded-2xl border border-[#E5E3DD] bg-white p-6 text-xs">
          <div className="space-y-3">
            <h3 className="font-serif text-base font-bold text-[#121212]">Wholesale-Eligible Collections</h3>
            <ul className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/${locale}/shop?category=${cat.slug}`}
                    className="inline-block rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] px-3 py-1.5 font-medium text-[#121212] hover:border-[#4A5D4E] hover:text-[#4A5D4E] transition"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h3 className="font-serif text-base font-bold text-[#121212]">Popular Bulk Products</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {topProducts.map((prod) => (
                <li key={prod.id}>
                  <Link
                    href={`/${locale}/products/${prod.slug}`}
                    className="block font-semibold text-[#4A5D4E] hover:underline truncate"
                  >
                    {prod.name.split('—')[0].trim()}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
