import type { Metadata } from 'next';
import { publicPageMetadata } from '@/lib/page-metadata';
import { INDEXABLE_LOCALE, SITE_ORIGIN } from '@/lib/search-indexing';

export function buildWholesaleMetadata(locale: string): Metadata {
  const baseMeta = publicPageMetadata({
    locale,
    path: `/${locale}/wholesale`,
    title: 'Wholesale & Bulk Orders | Fusion Mushroom Bars EU',
    description:
      'Order Fusion Mushroom Bars in bulk across Europe. Automatic 5% to 15% tier discounts from 10+ units with discreet dispatch from NL, ES, DE, and FR hubs.',
  });

  const canonicalWholesale = `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/wholesale`;
  return {
    ...baseMeta,
    alternates: {
      ...baseMeta.alternates,
      languages: {
        en: canonicalWholesale,
        'x-default': canonicalWholesale,
      },
    },
  };
}
