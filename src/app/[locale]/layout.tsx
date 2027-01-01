import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SUPPORTED_LOCALES } from '@/i18n';
import { LocaleCode } from '@/types';
import { CommerceProvider } from '@/context/CommerceContext';
import { AdminOverrides } from '@/domain/admin/AdminOverrides';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import SiteChrome from '@/components/site/SiteChrome';
import PageLinkIndex from '@/components/site/PageLinkIndex';
import LocaleHtmlLang from '@/components/LocaleHtmlLang';
import { indexingRobots } from '@/lib/search-indexing';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }> | { locale: string };
}): Promise<Metadata> {
  const resolved = await params;
  const locale = resolved.locale;
  return {
    robots: indexingRobots(locale, `/${locale}`),
  };
}

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

interface LocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }> | { locale: string };
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const resolvedParams = await params;
  const locale = resolvedParams.locale as LocaleCode;

  if (!SUPPORTED_LOCALES.includes(locale)) {
    notFound();
  }

  ensureAdminOverridesLoaded();
  const operations = AdminOverrides.settingsSaved() ? AdminOverrides.settings() : null;
  const wholesaleSettings = ensureWholesaleConfigLoaded();

  return (
    <CommerceProvider initialLocale={locale} operations={operations} wholesaleSettings={wholesaleSettings}>
      <LocaleHtmlLang locale={locale} />
      <SiteChrome pageLinkIndex={<PageLinkIndex locale={locale} />}>
        {children}
      </SiteChrome>
    </CommerceProvider>
  );
}
