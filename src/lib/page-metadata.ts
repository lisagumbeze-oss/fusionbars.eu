import type { Metadata } from 'next';
import { SUPPORTED_LOCALES } from '@/i18n';
import {
  INDEXABLE_LOCALE,
  SITE_ORIGIN,
  indexableUrl,
  indexingRobots,
  isPublishedLegalTranslation,
  isStorefrontLegalPath,
  localeFromPath,
} from '@/lib/search-indexing';

const SITE_NAME = 'Fusion Mushroom Bars EU';

export const OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: 'Fusion Mushroom Bars EU — European Artisan Botanical Confections',
} as const;

function stripLocaleSegment(pathname: string): string {
  const loc = localeFromPath(pathname);
  const withoutLocale = pathname.replace(new RegExp(`^/${loc}(?=/|$)`), '') || '';
  const clean = withoutLocale.split('?')[0];
  return clean === '/' ? '' : clean;
}

function legalHreflangLanguages(pathname: string): Record<string, string> | undefined {
  const suffix = stripLocaleSegment(pathname);
  if (isStorefrontLegalPath(pathname)) {
    const languages: Record<string, string> = {
      'x-default': `${SITE_ORIGIN}/${INDEXABLE_LOCALE}${suffix}`,
    };
    for (const loc of SUPPORTED_LOCALES) {
      languages[loc] = `${SITE_ORIGIN}/${loc}${suffix}`;
    }
    return languages;
  }

  if (isPublishedLegalTranslation(pathname)) {
    const languages: Record<string, string> = {};
    for (const loc of SUPPORTED_LOCALES) {
      const candidatePath = `/${loc}${suffix}`;
      if (isPublishedLegalTranslation(candidatePath)) {
        languages[loc] = `${SITE_ORIGIN}${candidatePath}`;
      }
    }
    if (languages[INDEXABLE_LOCALE]) {
      languages['x-default'] = languages[INDEXABLE_LOCALE];
    }
    return Object.keys(languages).length > 0 ? languages : undefined;
  }

  return undefined;
}

export function publicPageMetadata(input: {
  locale: string;
  path: string;
  title: string;
  description: string;
  robots?: { index: boolean; follow: boolean };
  image?: { url: string; alt: string; width?: number; height?: number };
  openGraphType?: 'website' | 'article';
}): Metadata {
  const canonical = indexableUrl(input.path);
  const robots = input.robots ?? indexingRobots(input.locale, input.path);
  const languages = legalHreflangLanguages(input.path);
  return {
    title: input.title,
    description: input.description,
    robots,
    alternates: languages ? { canonical, languages } : { canonical },
    openGraph: {
      title: input.title,
      description: input.description,
      url: canonical,
      siteName: SITE_NAME,
      locale: 'en_EU',
      type: input.openGraphType ?? 'website',
      images: [
        input.image
          ? {
              url: input.image.url,
              alt: input.image.alt,
              width: input.image.width,
              height: input.image.height,
            }
          : OG_IMAGE,
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: input.title,
      description: input.description,
      images: [input.image?.url ?? OG_IMAGE.url],
    },
  };
}
