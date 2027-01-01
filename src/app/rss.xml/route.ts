import { BlogContentStore } from '@/domain/blog/BlogContentStore';
import { buildRssFeedXml } from '@/domain/blog/rss';

export const revalidate = 300;

export async function GET() {
  const posts = BlogContentStore.getAllPublishedPosts();
  const xml = buildRssFeedXml(posts);
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
