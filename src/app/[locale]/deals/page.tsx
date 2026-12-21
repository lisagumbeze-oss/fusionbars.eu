import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Gift, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { CatalogService } from '@/lib/catalog';
import { SeasonalPromoService } from '@/domain/commercial/SeasonalPromoService';
import { MoneyEngine } from '@/lib/money';
import { LocaleCode } from '@/types';
import { publicPageMetadata } from '@/lib/page-metadata';
import { breadcrumbList } from '@/lib/structured-data';
import JsonLd from '@/components/seo/JsonLd';
import QuickAnswer from '@/components/seo/QuickAnswer';
import ProductCard from '@/components/ProductCard';
import PromoCountdown from '@/components/promo/PromoCountdown';

interface DealsPageProps {
  params: Promise<{ locale: string }> | { locale: string };
}

export async function generateMetadata({ params }: DealsPageProps): Promise<Metadata> {
  const resolved = await params;
  const active = SeasonalPromoService.getActivePromo();
  return publicPageMetadata({
    locale: resolved.locale,
    path: `/${resolved.locale}/deals`,
    title: active
      ? 'Winter Deals: Up to 15% Spend & Save + Free Courier from €240 | Fusion Bars EU'
      : 'Seasonal Offers & Releases | Fusion Mushroom Bars EU',
    description: active
      ? 'Winter Solstice & Holiday Spend-and-Save at Fusion Mushroom Bars EU: save 10% from €150 or 15% from €220 on retail items, plus free European courier from €240 through 3 Jan 2027.'
      : 'View upcoming seasonal European offers, tasting box releases, and automatic bulk pricing at Fusion Mushroom Bars EU.',
  });
}

export default async function DealsPage({ params }: DealsPageProps) {
  const resolved = await params;
  const locale = (resolved.locale as LocaleCode) || 'en';
  const promo = SeasonalPromoService.getActivePromo();
  const products = CatalogService.getPublicProducts();

  const giftBoxes = promo
    ? products.filter((p) => promo.featuredGiftSlugs.includes(p.slug))
    : [];
  const retailHighlights = products
    .filter((p) => p.categorySlug !== 'wholesale' && !promo?.featuredGiftSlugs.includes(p.slug))
    .slice(0, 6);

  const faqs = promo
    ? [
        {
          question: 'How does the Winter Holiday Spend-and-Save offer work?',
          answer:
            'Spend €150.00 or more (£130.00+) on retail-priced items to receive 10% off automatically, or €220.00+ (£190.00+) to receive 15% off automatically. No coupon code is required; checkout applies the saving server-side.',
        },
        {
          question: 'Does the winter offer stack with wholesale bulk tiers or coupon codes?',
          answer:
            'No. Wholesale bulk tiers (10%–30% off from 6+ units) and manual coupon codes do not stack with the Spend-and-Save discount. If your cart includes both wholesale-discounted lines and retail-priced lines, Spend-and-Save applies only to the retail-priced lines.',
        },
        {
          question: 'When does free European courier apply during the winter event?',
          answer:
            'Through 3 January 2027 (23:59 CET), standard discreet European courier is complimentary from €240.00 (£210.00) after discounts, lowered from the regular €300.00 (£260.00) threshold.',
        },
        {
          question: 'When does the winter promotion end?',
          answer:
            'The Winter Solstice & Holiday Event runs from 21 December 2026 through 3 January 2027 at 23:59 CET (Europe/Berlin).',
        },
      ]
    : [
        {
          question: 'Is there an active seasonal promotion right now?',
          answer:
            'The latest seasonal campaign has ended. Automatic 6-tier bulk discounts (10%–30% off from 6+ units) and the 10% cryptocurrency merchandise discount remain active year-round.',
        },
      ];

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <div className="space-y-14 sm:space-y-18 pb-16">
      <JsonLd data={faqSchema} />
      <JsonLd data={breadcrumbList([{ name: 'Home', path: '/en' }, { name: 'Deals', path: '/en/deals' }])} />

      {/* 1. HERO */}
      <section className="border-b border-[#E5E3DD] bg-[#FBFBF9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
            <Link href={`/${locale}`} className="hover:text-[#121212] transition">Home</Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#121212] font-medium">Seasonal Deals</span>
          </nav>

          {promo ? (
            <div className="grid gap-8 lg:grid-cols-12 items-center">
              <div className="lg:col-span-8 space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4A5D4E] text-white px-3 py-1 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> {promo.shortLabel}
                  </span>
                  <PromoCountdown endsAtIso={promo.endsAtIso} />
                </div>

                <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-[#121212] leading-[1.08]">
                  Winter Solstice &amp; Holiday Spend-and-Save
                </h1>

                <p className="text-sm sm:text-base text-[#5C5852] max-w-2xl leading-relaxed">
                  Automatically save <strong>10% from €150</strong> or <strong>15% from €220</strong> on retail-priced confectionery, plus enjoy <strong>free European courier from €240</strong> (£210) through 3 January 2027.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    href={`/${locale}/shop`}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white px-5 py-3 text-xs sm:text-sm font-semibold transition"
                  >
                    Shop Eligible Items <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={`/${locale}/wholesale`}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F3F1EC] text-[#121212] px-5 py-3 text-xs sm:text-sm font-semibold transition"
                  >
                    Need 6+ Units? View Bulk Tiers (10%–30%)
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-[#4A5D4E]/30 bg-white p-6 space-y-4 shadow-xs">
                <p className="text-xs uppercase font-bold tracking-wider text-[#4A5D4E]">Automatic Tiers</p>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between border-b border-[#E5E3DD] pb-2.5">
                    <span>Spend €150+ (£130+)</span>
                    <span className="font-mono font-bold text-[#4A5D4E]">10% OFF</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-[#E5E3DD] pb-2.5">
                    <span>Spend €220+ (£190+)</span>
                    <span className="font-mono font-bold text-[#4A5D4E]">15% OFF</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Free European Courier</span>
                    <span className="font-mono font-bold text-[#121212]">€240+ (£210+)</span>
                  </div>
                </div>
                <p className="text-[11px] text-[#5C5852]">
                  Applied server-side at checkout. Valid 21 Dec 2026 – 3 Jan 2027 (23:59 CET).
                </p>
              </div>
            </div>
          ) : (
            <div className="max-w-2xl space-y-4">
              <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-[#121212]">
                Seasonal Offers Have Ended
              </h1>
              <p className="text-sm sm:text-base text-[#5C5852] leading-relaxed">
                Our Winter Solstice event has concluded. You can still save 10%–30% automatically on 6+ units via the Wholesale Builder, or 10% on merchandise with cryptocurrency at checkout.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={`/${locale}/shop`}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#4A5D4E] text-white px-5 py-3 text-xs sm:text-sm font-semibold"
                >
                  Browse Full Catalogue <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={`/${locale}/wholesale`}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#E5E3DD] bg-white text-[#121212] px-5 py-3 text-xs sm:text-sm font-semibold"
                >
                  Bulk Order Builder
                </Link>
              </div>
            </div>
          )}

          <QuickAnswer className="rounded-2xl border border-[#E5E3DD] bg-white px-5 py-4 text-sm text-[#5C5852]">
            {promo
              ? 'During the Fusion Mushroom Bars EU Winter Event (21 Dec 2026 – 3 Jan 2027 CET), retail-priced orders of €150+ receive 10% off and €220+ receive 15% off automatically at checkout, with free standard European courier starting at €240 (€210 GBP equivalent £210).'
              : 'Seasonal campaigns run periodically on fusionbars.eu/en/deals. Year-round savings include automatic 10%–30% bulk tier pricing from 6+ units and 10% off merchandise for cryptocurrency payments.'}
          </QuickAnswer>
        </div>
      </section>

      {promo && (
        <>
          {/* 2. HOW IT WORKS */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              {
                icon: Gift,
                title: '1. Add Your Selection',
                desc: 'Choose single chocolate bars, gummies, vaporizers, capsules, or curator boxes in EUR or GBP.',
              },
              {
                icon: CheckCircle2,
                title: '2. Automatic Spend & Save',
                desc: 'At €150+ (10% off) or €220+ (15% off) on retail items, savings apply automatically in your bag.',
              },
              {
                icon: Truck,
                title: '3. Winter Courier from €240',
                desc: 'Reach €240 (£210) after discounts for complimentary discreet courier dispatch from NL, ES, DE, or FR.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-2">
                <item.icon className="w-5 h-5 text-[#4A5D4E]" aria-hidden="true" />
                <h2 className="font-serif text-base font-bold text-[#121212]">{item.title}</h2>
                <p className="text-[#5C5852] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </section>

          {/* 3. CURATOR GIFT BOXES */}
          {giftBoxes.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
              <div>
                <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Holiday Gifting</span>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#121212] mt-1">
                  Curator Tasting &amp; Collector Boxes
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {giftBoxes.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}

          {/* 4. ELIGIBLE RETAIL ITEMS */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <span className="text-xs uppercase font-bold text-[#4A5D4E] tracking-wider">Eligible Range</span>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#121212] mt-1">
                  Popular Winter Picks
                </h2>
              </div>
              <Link href={`/${locale}/shop`} className="text-xs font-semibold text-[#4A5D4E] hover:underline">
                View all products
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {retailHighlights.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        </>
      )}

      {/* 5. TERMS & FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="rounded-2xl border border-[#E5E3DD] bg-white p-6 space-y-3 text-xs text-[#5C5852]">
          <div className="flex items-center gap-2 font-semibold text-[#121212]">
            <ShieldCheck className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
            <span>Promoter &amp; Terms</span>
          </div>
          <p>
            Promoted by Fusion Mushroom Bars EU (`fusionbars.eu`). Winter Spend-and-Save (10% off €150+ / £130+, 15% off €220+ / £190+) and the lowered €240 / £210 free standard courier threshold apply 21 Dec 2026 – 3 Jan 2027 (23:59 CET). Minimum checkout order is €100 / £100. Does not stack with wholesale 6+ unit tier discounts or manual coupon codes.
          </p>
        </div>

        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[#121212]">Frequently Asked Questions</h2>
          <div className="divide-y divide-[#E5E3DD] border-y border-[#E5E3DD]">
            {faqs.map((faq) => (
              <details key={faq.question} className="group py-4">
                <summary className="flex cursor-pointer items-center justify-between gap-4 font-serif text-base font-semibold text-[#121212]">
                  <span>{faq.question}</span>
                  <span className="text-[#4A5D4E] group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-sm text-[#5C5852] leading-relaxed">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
