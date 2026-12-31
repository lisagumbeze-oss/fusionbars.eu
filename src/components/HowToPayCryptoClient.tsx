'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { LocaleCode } from '@/types';
import { buildContactHref } from '@/lib/contact-channels';
import { ContactChannelGlyph } from '@/components/contact/ContactChannelButtons';
import {
  CryptoProviderKey,
  getCryptoGuideDictionary,
  interpolatePercent,
} from '@/i18n/crypto-guide';

interface HowToPayCryptoClientProps {
  locale: LocaleCode;
  supportEmail: string;
  discountPercent: number;
}

export default function HowToPayCryptoClient({
  locale,
  supportEmail,
  discountPercent,
}: HowToPayCryptoClientProps) {
  const copy = getCryptoGuideDictionary(locale);
  const [activeProvider, setActiveProvider] = useState<CryptoProviderKey>('moonpay');
  const currentGuide = copy.providers.find((p) => p.id === activeProvider) ?? copy.providers[0];

  const t = (text: string) => interpolatePercent(text, discountPercent);
  const whatsappScreenshotLink = buildContactHref('whatsapp', {
    context: 'crypto',
    locale,
    location: 'crypto_guide',
    path: `/${locale}/how-to-pay-with-crypto`,
  });
  const telegramScreenshotLink = buildContactHref('telegram', {
    context: 'crypto',
    locale,
    location: 'crypto_guide',
    path: `/${locale}/how-to-pay-with-crypto`,
  });

  return (
    <div className="bg-[#FBFBF9] pb-16">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#5C5852]">
          <Link href={`/${locale}`} className="transition hover:text-[#121212]">
            {copy.breadcrumbHome}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-[#121212]">{copy.breadcrumbCurrent}</span>
        </nav>

        {/* Hero Banner */}
        <section className="hero-mesh rounded-3xl border border-[#E5E3DD] bg-white p-6 shadow-xs sm:p-10">
          {discountPercent > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[#4A5D4E]/30 bg-[#F0F4F1] px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#4A5D4E] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(copy.heroBadge)}</span>
            </div>
          )}

          <h1 className="mt-4 font-serif text-3xl leading-tight font-bold tracking-tight text-[#121212] sm:text-5xl">
            {t(copy.heroTitle)}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C5852] sm:text-base">
            {copy.heroIntroBeforeBrand}{' '}
            <strong className="font-semibold text-[#121212]">Fusion Mushroom Bars EU</strong>{' '}
            {copy.heroIntroAfterBrandBeforeDiscount}{' '}
            <strong className="font-semibold text-[#4A5D4E]">
              {t(copy.heroIntroDiscountHighlight)}
            </strong>{' '}
            {copy.heroIntroAfterDiscount}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href={`/${locale}/shop`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#4A5D4E] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#3B4A3E]"
            >
              <span>{t(copy.heroShopCta)}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href={whatsappScreenshotLink}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1ebe5d]"
            >
              <ContactChannelGlyph channel="whatsapp" className="h-4 w-4 text-white" />
              <span>{copy.heroSupportCta}</span>
            </a>
            <a
              href={telegramScreenshotLink}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label="Message us on Telegram"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#229ED9] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1b8bc2]"
            >
              <ContactChannelGlyph channel="telegram" className="h-4 w-4 text-white" />
              <span>Telegram</span>
            </a>
          </div>
        </section>

        {/* 3 Payment Option Selector Cards */}
        <section className="mt-8">
          <p className="text-xs font-bold tracking-wider text-[#4A5D4E] uppercase">
            {copy.providersEyebrow}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {copy.providers.map((provider) => {
              const selected = provider.id === activeProvider;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => setActiveProvider(provider.id)}
                  aria-pressed={selected}
                  className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                    selected
                      ? 'border-[#4A5D4E] bg-[#F0F4F1]/80 shadow-xs ring-1 ring-[#4A5D4E]/25'
                      : 'border-[#E5E3DD] bg-white hover:border-[#4A5D4E]/40 hover:bg-[#FAF9F5]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#4A5D4E]">
                        {provider.optionLabel}
                      </span>
                      <span className="rounded-full bg-[#FBFBF9] px-2.5 py-0.5 text-[10px] font-semibold text-[#5C5852] ring-1 ring-[#E5E3DD]">
                        {provider.bestFor}
                      </span>
                    </div>
                    <h2 className="mt-2 font-serif text-xl font-bold text-[#121212]">
                      {provider.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5C5852]">
                      {provider.tagline}
                    </p>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#4A5D4E]">
                    {selected ? copy.providerViewingLabel : copy.providerViewGuideLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Step-by-Step Guide Card */}
        <section className="mt-6 rounded-3xl border border-[#E5E3DD] bg-white p-6 shadow-xs sm:p-9">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E5E3DD] pb-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0F4F1] text-[#4A5D4E]">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-mono text-xs font-bold text-[#4A5D4E] uppercase">
                  {currentGuide.optionLabel} · {copy.stepByStepSuffix}
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#121212]">
                  {copy.howToPayWithPrefix} {currentGuide.name}
                </h2>
              </div>
            </div>

            <a
              href={currentGuide.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#4A5D4E]/30 bg-[#F0F4F1] px-4 text-xs font-semibold text-[#4A5D4E] transition hover:bg-[#4A5D4E] hover:text-white"
            >
              <span>{currentGuide.urlLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <ol className="mt-6 space-y-4">
            {currentGuide.steps.map((stepText, idx) => (
              <li
                key={stepText}
                className="flex items-start gap-3.5 rounded-2xl border border-[#E5E3DD] bg-[#FBFBF9] p-4"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4A5D4E] font-mono text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <p className="pt-0.5 text-sm leading-relaxed text-[#121212]">{t(stepText)}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Important Screenshot Notice */}
        <section className="mt-8 rounded-3xl border border-[#4A5D4E]/30 bg-[#F0F4F1]/75 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#4A5D4E] shadow-2xs ring-1 ring-[#4A5D4E]/20">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold tracking-wider text-[#4A5D4E] uppercase">
                  {copy.importantEyebrow}
                </p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#121212]">
                  {copy.importantTitle}
                </h2>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#5C5852]">
                  {copy.importantBodyBeforeStatus}{' '}
                  <strong className="font-semibold text-[#121212]">
                    {copy.importantStatusWord}
                  </strong>{' '}
                  {copy.importantBodyAfterStatusBeforeRef}
                  <code className="font-mono text-xs text-[#121212]">FB-EU-...</code>
                  {copy.importantBodyAfterRef}{' '}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-medium text-[#121212] underline underline-offset-2"
                  >
                    {supportEmail}
                  </a>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5">
              <a
                href={whatsappScreenshotLink}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#25D366] px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1ebe5d]"
              >
                <ContactChannelGlyph channel="whatsapp" className="h-4 w-4 text-white" />
                <span>{copy.whatsappCta}</span>
              </a>
              <a
                href={telegramScreenshotLink}
                target="_blank"
                rel="noopener noreferrer nofollow"
                aria-label="Message us on Telegram"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#229ED9] px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1b8bc2]"
              >
                <ContactChannelGlyph channel="telegram" className="h-4 w-4 text-white" />
                <span>Telegram</span>
              </a>
              <a
                href={`mailto:${supportEmail}?subject=${encodeURIComponent(copy.emailSubject)}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#4A5D4E]/30 bg-white px-5 text-xs font-semibold text-[#121212] transition hover:bg-[#FBFBF9]"
              >
                <CheckCircle2 className="h-4 w-4 text-[#4A5D4E]" aria-hidden="true" />
                <span>{copy.emailCta}</span>
              </a>
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-[#5C5852]">
          {copy.trustItems.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#4A5D4E]" aria-hidden="true" />
              {t(item)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
