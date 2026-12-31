import type { Metadata } from 'next';
import { AdminOverrides } from '@/domain/admin/AdminOverrides';
import { cryptoDiscountPercent } from '@/domain/payments/CryptoPaymentDiscount';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@/i18n';
import { getCryptoGuideDictionary, interpolatePercent } from '@/i18n/crypto-guide';
import { publicPageMetadata } from '@/lib/page-metadata';
import { INDEXABLE_LOCALE, SITE_ORIGIN } from '@/lib/search-indexing';
import { breadcrumbList } from '@/lib/structured-data';
import JsonLd from '@/components/seo/JsonLd';
import HowToPayCryptoClient from '@/components/HowToPayCryptoClient';
import { LocaleCode } from '@/types';

interface HowToPayCryptoPageProps {
  params: Promise<{ locale: string }> | { locale: string };
}

function resolveLocale(raw: string): LocaleCode {
  return SUPPORTED_LOCALES.includes(raw as LocaleCode) ? (raw as LocaleCode) : DEFAULT_LOCALE;
}

export async function generateMetadata({ params }: HowToPayCryptoPageProps): Promise<Metadata> {
  const resolved = await params;
  const locale = resolveLocale(resolved.locale);
  const copy = getCryptoGuideDictionary(locale);
  const percent = cryptoDiscountPercent();
  const path = `/${locale}/how-to-pay-with-crypto`;

  const languages: Record<string, string> = {
    'x-default': `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/how-to-pay-with-crypto`,
  };
  for (const loc of SUPPORTED_LOCALES) {
    languages[loc] = `${SITE_ORIGIN}/${loc}/how-to-pay-with-crypto`;
  }

  const base = publicPageMetadata({
    locale,
    path,
    title: interpolatePercent(copy.metaTitle, percent),
    description: interpolatePercent(copy.metaDescription, percent),
  });

  return {
    ...base,
    alternates: {
      canonical: `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/how-to-pay-with-crypto`,
      languages,
    },
  };
}

export default async function HowToPayCryptoPage({ params }: HowToPayCryptoPageProps) {
  const resolved = await params;
  const locale = resolveLocale(resolved.locale);
  const copy = getCryptoGuideDictionary(locale);
  const supportEmail = AdminOverrides.settings().supportEmail;
  const discountPercent = cryptoDiscountPercent();

  return (
    <>
      <JsonLd
        data={breadcrumbList([
          { name: copy.breadcrumbHome, path: `/${locale}` },
          { name: copy.breadcrumbCurrent, path: `/${locale}/how-to-pay-with-crypto` },
        ])}
      />
      <HowToPayCryptoClient
        locale={locale}
        supportEmail={supportEmail}
        discountPercent={discountPercent}
      />
    </>
  );
}
