import type { Metadata } from 'next';
import { SUPPORTED_LOCALES } from '@/i18n';
import { publicPageMetadata } from '@/lib/page-metadata';
import { SITE_ORIGIN } from '@/lib/search-indexing';

export function buildWholesaleMetadata(locale: string): Metadata {
  const baseMeta = publicPageMetadata({
    locale,
    path: `/${locale}/wholesale`,
    title: 'Wholesale & Bulk Orders | Fusion Mushroom Bars EU',
    description:
      'Order Fusion Mushroom Bars in bulk across Europe. Automatic 5% to 15% tier discounts from 10+ units with discreet dispatch from NL, ES, DE, and FR hubs.',
  });

  const languages: Record<string, string> = {
    'x-default': `${SITE_ORIGIN}/en/wholesale`,
  };
  for (const loc of SUPPORTED_LOCALES) {
    languages[loc] = `${SITE_ORIGIN}/${loc}/wholesale`;
  }

  return {
    ...baseMeta,
    alternates: {
      ...baseMeta.alternates,
      languages,
    },
  };
}
