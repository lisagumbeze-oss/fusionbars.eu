'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useCommerce } from '../context/CommerceContext';
import { getDictionary, SUPPORTED_LOCALES } from '../i18n';
import { applyCryptoDiscountCopy } from '@/domain/payments/CryptoPaymentDiscount';
import { SeasonalPromoService } from '@/domain/commercial/SeasonalPromoService';
import { GBP_LAUNCH_MODE } from '@/domain/launch/launch-policy';
import { LocaleCode } from '../types';
import { Globe, Truck, X } from 'lucide-react';
import { useRouter, usePathname } from 'next/navigation';
import { trackWholesaleEvent } from '@/lib/analytics';

const ANNOUNCEMENTS: Record<LocaleCode, string[]> = {
  en: [
    'Winter Event: 10% off €150+ · 15% off €220+ · Free EU Courier from €240',
    'Pay with cryptocurrency and save 10%',
    '100% Plain Discreet Packaging',
    'Dispatched from NL, ES, DE, FR',
  ],
  de: [
    'Kostenloser Europa-Versand ab 300 €',
    'Mit Kryptowährung zahlen und 10% sparen',
    'Diskrete neutrale Verpackung',
    'Versand aus NL, ES, DE, FR',
  ],
  fr: [
    'Livraison européenne offerte dès 300 €',
    'Payez en cryptomonnaie et économisez 10 %',
    'Expédition 100% discrète',
    'Expédié depuis NL, ES, DE, FR',
  ],
  es: [
    'Envío europeo gratuito a partir de 300 €',
    'Paga con criptomoneda y ahorra un 10%',
    'Empaque 100% discreto',
    'Enviado desde NL, ES, DE, FR',
  ],
  it: [
    'Spedizione europea gratuita oltre 300 €',
    'Paga in criptovaluta e risparmia il 10%',
    'Imballaggio 100% discreto',
    'Spedito da NL, ES, DE, FR',
  ],
  nl: [
    'Gratis Europese verzending vanaf €300',
    'Betaal met cryptocurrency en bespaar 10%',
    '100% discrete verpakking',
    'Verzonden vanuit NL, ES, DE, FR',
  ],
};

function TickerCopy({ messages }: { messages: string[] }) {
  return (
    <span className="flex items-center shrink-0">
      {messages.map((message) => (
        <span key={message} className="flex items-center shrink-0">
          <Truck className="w-3.5 h-3.5 text-[#88A48D] mx-3 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </span>
      ))}
    </span>
  );
}

const DISMISS_KEY = 'fusion_eu_wholesale_bar_dismissed';

export default function AnnouncementBar() {
  const { currency, setCurrency, locale, wholesaleConfig } = useCommerce();
  const router = useRouter();
  const pathname = usePathname();
  const dict = getDictionary(locale);
  const [dismissedWholesale, setDismissedWholesale] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') {
        setDismissedWholesale(true);
      }
    } catch {}
  }, []);

  const dismissWholesale = () => {
    setDismissedWholesale(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {}
  };

  const maxDiscount = wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0);
  const messages = (ANNOUNCEMENTS[locale] || ANNOUNCEMENTS.en).map((message) => applyCryptoDiscountCopy(message));

  const handleLocaleChange = (newLocale: LocaleCode) => {
    const segments = pathname.split('/');
    if (segments.length > 1 && SUPPORTED_LOCALES.includes(segments[1] as any)) {
      segments[1] = newLocale;
      router.push(segments.join('/') || `/${newLocale}`);
    } else {
      router.push(`/${newLocale}`);
    }
  };

  return (
    <aside
      aria-label="Store announcement and preferences"
      className="group/announce bg-[#121212] text-[#FBFBF9] text-[11px] border-b border-neutral-800"
    >
      <p className="sr-only">{messages.join('. ')}</p>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="w-full sm:flex-1 min-w-0 overflow-hidden">
          <div className="announce-marquee-track flex w-max items-center tracking-wide text-neutral-300 whitespace-nowrap">
            <TickerCopy messages={messages} />
            <span className="announce-marquee-duplicate flex" aria-hidden="true">
              <TickerCopy messages={messages} />
            </span>
          </div>
        </div>

        {/* Currency & Language Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {wholesaleConfig.enabled && !dismissedWholesale && maxDiscount > 0 && (
            <div className="inline-flex items-center gap-1 rounded-full bg-[#4A5D4E]/30 border border-[#88A48D]/40 pl-2.5 pr-1 py-0.5 text-[10px] font-semibold text-[#FBFBF9]">
              <Link
                href={`/${locale}/wholesale`}
                onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'announcement_bar', locale })}
                className="hover:underline"
              >
                {dict.wholesale.announcement.replace('{percent}', String(maxDiscount))}
              </Link>
              <button
                type="button"
                onClick={dismissWholesale}
                aria-label="Dismiss wholesale announcement"
                className="p-0.5 rounded-full hover:bg-white/10 text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="flex items-center border border-neutral-800 rounded bg-neutral-900 overflow-hidden text-[10px] font-medium">
            <button
              onClick={() => setCurrency('EUR')}
              className={`px-2 py-0.5 transition ${currency === 'EUR' ? 'bg-[#4A5D4E] text-white font-semibold' : 'text-neutral-400 hover:text-white'}`}
              aria-label="Set currency to Euro"
            >
              € EUR
            </button>
            {GBP_LAUNCH_MODE !== 'DISABLED_FOR_LAUNCH' && (
              <button
                onClick={() => setCurrency('GBP')}
                className={`px-2 py-0.5 transition ${currency === 'GBP' ? 'bg-[#4A5D4E] text-white font-semibold' : 'text-neutral-400 hover:text-white'}`}
                aria-label="Set currency to British Pound"
              >
                £ GBP
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 text-[10px] text-neutral-300">
            <Globe className="w-3 h-3 text-neutral-400" />
            <select
              value={locale}
              onChange={(e) => handleLocaleChange(e.target.value as LocaleCode)}
              aria-label="Select store language"
              className="bg-transparent text-neutral-300 font-medium outline-none cursor-pointer hover:text-white"
            >
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l} value={l} className="bg-neutral-900 text-neutral-100">
                  {l === 'en' ? 'English (EN)' : l === 'de' ? 'Deutsch (DE)' : l === 'fr' ? 'Français (FR)' : l === 'es' ? 'Español (ES)' : l === 'it' ? 'Italiano (IT)' : 'Nederlands (NL)'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </aside>
  );
}
