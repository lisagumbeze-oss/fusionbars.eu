import { GOOGLE_BUSINESS_PROFILE, mapsSearchUrl } from '@/domain/content/public-trust';
import { SITE_ORIGIN, indexableUrl } from '@/lib/search-indexing';
import { STORE_ADDRESS, UK_BRANCH_OFFICE } from '@/lib/store-address';

export const SITE_NAME = 'Fusion Mushroom Bars EU';

/** Public asset URL. Absolute URLs are left unchanged. */
export function absoluteAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export function isoDate(displayDate: string): string | undefined {
  const parsed = new Date(displayDate);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${parsed.getFullYear()}-${month}-${day}`;
}

export function breadcrumbList(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.path.startsWith('http') ? item.path : `${SITE_ORIGIN}${item.path.startsWith('/') ? item.path : `/${item.path}`}`,
    })),
  };
}

/** Organization and WebSite facts already published on the store. No search box: shop search is not an indexable document. */
export function siteGraphJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        url: SITE_ORIGIN,
        email: 'sales@fusionbars.eu',
        logo: absoluteAssetUrl('/images/brand/fusion-logo.jpg'),
        contactPoint: {
          '@type': 'ContactPoint',
          email: 'sales@fusionbars.eu',
          contactType: 'customer support',
          areaServed: 'Europe',
          availableLanguage: ['en', 'de', 'fr', 'es', 'it', 'nl'],
        },
        address: [
          {
            '@type': 'PostalAddress',
            streetAddress: STORE_ADDRESS.street,
            postalCode: STORE_ADDRESS.postalCode,
            addressLocality: STORE_ADDRESS.city,
            addressRegion: STORE_ADDRESS.region,
            addressCountry: STORE_ADDRESS.countryCode,
          },
          {
            '@type': 'PostalAddress',
            streetAddress: UK_BRANCH_OFFICE.street,
            postalCode: UK_BRANCH_OFFICE.postalCode,
            addressLocality: UK_BRANCH_OFFICE.city,
            addressCountry: UK_BRANCH_OFFICE.countryCode,
          },
        ],
        areaServed: 'Europe',
        hasMap: GOOGLE_BUSINESS_PROFILE.places.map((place) => mapsSearchUrl(place.query)),
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: SITE_ORIGIN,
        name: SITE_NAME,
        inLanguage: 'en',
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      },
    ],
  };
}

export function articleJsonLd(post: {
  title: string;
  summary: string;
  date: string;
  slug: string;
  image?: string;
  dateModified?: string;
}) {
  const published = isoDate(post.date);
  const modified = post.dateModified ? post.dateModified.slice(0, 10) : published;
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.summary,
    image: absoluteAssetUrl(post.image || '/opengraph-image'),
    ...(published ? { datePublished: published, dateModified: modified || published } : {}),
    inLanguage: 'en',
    author: {
      '@type': 'Organization',
      '@id': `${SITE_ORIGIN}/#organization`,
      name: SITE_NAME,
      url: `${indexableUrl('/en/about')}#shop-desk`,
    },
    publisher: { '@id': `${SITE_ORIGIN}/#organization` },
    mainEntityOfPage: indexableUrl(`/en/news/${post.slug}`),
  };
}

export function collectionPageJsonLd(input: {
  name: string;
  description: string;
  path: string;
  items: Array<{ name: string; url: string; image?: string }>;
}) {
  const pageUrl = indexableUrl(input.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${pageUrl}#collection`,
    url: pageUrl,
    name: input.name,
    description: input.description,
    inLanguage: 'en',
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: input.items.length,
      itemListElement: input.items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: item.url,
        name: item.name,
        ...(item.image ? { image: absoluteAssetUrl(item.image) } : {}),
      })),
    },
  };
}

export function aboutPageJsonLd() {
  const pageUrl = indexableUrl('/en/about');
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${pageUrl}#aboutpage`,
    url: pageUrl,
    name: `About ${SITE_NAME}`,
    inLanguage: 'en',
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    mainEntity: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}

export function contactPageJsonLd() {
  const pageUrl = indexableUrl('/en/contact');
  return {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    '@id': `${pageUrl}#contactpage`,
    url: pageUrl,
    name: `Customer Support | ${SITE_NAME}`,
    inLanguage: 'en',
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    mainEntity: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}

export function merchantShippingDetailsJsonLd(priceMinorEUR: number) {
  const isFreeStandard = priceMinorEUR >= 30000;
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: isFreeStandard ? '0.00' : '15.00',
      currency: 'EUR',
    },
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: ['NL', 'DE', 'ES', 'FR', 'BE', 'IT', 'PT', 'AT', 'IE', 'GB', 'SE', 'DK', 'PL'],
    },
  };
}

export function merchantReturnPolicyJsonLd() {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: ['NL', 'DE', 'ES', 'FR', 'BE', 'IT', 'PT', 'AT', 'IE', 'GB'],
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 7,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnShippingFees',
  };
}
