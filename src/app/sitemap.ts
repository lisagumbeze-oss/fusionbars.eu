import { MetadataRoute } from 'next';
import { CatalogService } from '@/lib/catalog';
import { NEWS_POSTS } from '@/domain/content/news-posts';
import { BlogContentStore } from '@/domain/blog/BlogContentStore';
import { LegalGovernanceService } from '@/domain/legal/LegalGovernanceService';
import { INDEXABLE_LOCALE, SITE_ORIGIN, isPublishedLegalTranslation } from '@/lib/search-indexing';
import { isoDate } from '@/lib/structured-data';

const LEGAL_LOCALES = ['de', 'fr', 'es', 'it', 'nl'] as const;
const STORE_LEGAL_ROUTES = ['/privacy', '/terms', '/shipping', '/refunds'] as const;
const GOVERNANCE_LEGAL_TYPES = ['terms', 'privacy', 'cookies', 'refunds', 'shipping', 'payment', 'imprint'] as const;
const SITE_LASTMOD = new Date('2026-12-11T00:00:00.000Z');

function postLastMod(displayDate: string): Date {
  const iso = isoDate(displayDate);
  if (!iso) return SITE_LASTMOD;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? SITE_LASTMOD : parsed;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    '',
    '/shop',
    '/deals',
    '/wholesale',
    '/about',
    '/faq',
    '/how-to-pay-with-crypto',
    '/shipping',
    '/refunds',
    '/contact',
    '/news',
    '/glossary',
    '/compare',
    '/figures',
    '/reviews',
    '/privacy',
    '/terms',
    '/report-scam',
    ...LegalGovernanceService.publicLinks().map((link) => link.href),
  ];
  const products = CatalogService.getPublicProducts();
  const sitemapEntries: MetadataRoute.Sitemap = [];

  for (const route of staticRoutes) {
    sitemapEntries.push({
      url: `${SITE_ORIGIN}/${INDEXABLE_LOCALE}${route}`,
      lastModified: SITE_LASTMOD,
      changeFrequency: route === '' ? 'daily' : route.startsWith('/legal') ? 'monthly' : 'weekly',
      priority: route === '' ? 1.0 : route === '/shop' ? 0.9 : route === '/wholesale' ? 0.85 : 0.5,
    });
  }

  for (const post of NEWS_POSTS) {
    sitemapEntries.push({
      url: `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/news/${post.slug}`,
      lastModified: postLastMod(post.date),
      changeFrequency: 'monthly',
      priority: 0.4,
    });
  }

  for (const autoPost of BlogContentStore.getAutomatedPublishedPosts()) {
    const modDate = new Date(autoPost.dateModified || autoPost.isoPublishedAt);
    sitemapEntries.push({
      url: `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/news/${autoPost.slug}`,
      lastModified: Number.isNaN(modDate.getTime()) ? SITE_LASTMOD : modDate,
      changeFrequency: 'weekly',
      priority: 0.65,
    });
  }

  for (const prod of products) {
    sitemapEntries.push({
      url: `${SITE_ORIGIN}/${INDEXABLE_LOCALE}/products/${prod.slug}`,
      lastModified: SITE_LASTMOD,
      changeFrequency: 'weekly',
      priority: 0.85,
    });
  }

  for (const locale of LEGAL_LOCALES) {
    for (const route of STORE_LEGAL_ROUTES) {
      sitemapEntries.push({
        url: `${SITE_ORIGIN}/${locale}${route}`,
        lastModified: SITE_LASTMOD,
        changeFrequency: 'monthly',
        priority: 0.4,
      });
    }
    for (const type of GOVERNANCE_LEGAL_TYPES) {
      const path = `/${locale}/legal/${type}`;
      if (!isPublishedLegalTranslation(path)) continue;
      sitemapEntries.push({
        url: `${SITE_ORIGIN}${path}`,
        lastModified: SITE_LASTMOD,
        changeFrequency: 'monthly',
        priority: 0.4,
      });
    }
  }

  return sitemapEntries;
}
