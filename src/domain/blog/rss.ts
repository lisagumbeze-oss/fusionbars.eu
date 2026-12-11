import { SITE_ORIGIN } from '@/lib/search-indexing';
import { isoDate } from '@/lib/structured-data';
import type { UnifiedNewsPost } from './types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRssFeedXml(posts: UnifiedNewsPost[]): string {
  const itemsXml = posts
    .slice(0, 50)
    .map((post) => {
      const link = `${SITE_ORIGIN}/en/news/${post.slug}`;
      const rawDate = post.isoPublishedAt || isoDate(post.date) || '2026-10-03';
      const pubDate = new Date(rawDate.includes('T') ? rawDate : `${rawDate}T09:00:00.000Z`).toUTCString();
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(post.kicker)}</category>
      <description>${escapeXml(post.summary)}</description>
    </item>`;
    })
    .join('\n');

  const latestBuildDate = posts[0]?.isoPublishedAt
    ? new Date(posts[0].isoPublishedAt).toUTCString()
    : new Date('2026-12-11T09:00:00.000Z').toUTCString();

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Fusion Mushroom Bars EU — Shop Journal</title>
    <link>${SITE_ORIGIN}/en/news</link>
    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Guides, format comparisons, European dispatch notes, and confectionery updates from Fusion Mushroom Bars EU.</description>
    <language>en</language>
    <lastBuildDate>${escapeXml(latestBuildDate)}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;
}
