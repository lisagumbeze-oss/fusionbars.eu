import { MetadataRoute } from 'next';

const PRIVATE_DISALLOW = [
  '/admin/',
  '/account/',
  '/cart/',
  '/checkout/',
  '/orders/',
  '/track/',
  '/api/',
  '/contact/whatsapp',
  '/contact/telegram',
  '/*/admin/',
  '/*/account/',
  '/*/cart/',
  '/*/checkout/',
  '/*/orders/',
  '/*/track/',
];

const SEARCH_AND_AI_RETRIEVAL_BOTS = [
  'Googlebot',
  'Bingbot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...SEARCH_AND_AI_RETRIEVAL_BOTS.map((userAgent) => ({
        userAgent,
        allow: '/',
        disallow: PRIVATE_DISALLOW,
      })),
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: 'https://fusionbars.eu/sitemap.xml',
  };
}
