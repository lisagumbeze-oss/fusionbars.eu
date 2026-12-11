import { BlogContentStore } from '@/domain/blog/BlogContentStore';
import { buildRssFeedXml } from '@/domain/blog/rss';

export const dynamic = 'force-dynamic';

export async function GET() {
  const posts = BlogContentStore.getAllPublishedPosts();
  const xml = buildRssFeedXml(posts);
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
}
