import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Rss } from 'lucide-react';
import { BlogContentStore } from '@/domain/blog/BlogContentStore';
import NewsShell from '@/components/news/NewsShell';
import { LocaleCode } from '@/types';
import JsonLd from '@/components/seo/JsonLd';
import { publicPageMetadata } from '@/lib/page-metadata';
import { breadcrumbList } from '@/lib/structured-data';

export const revalidate = 3600;

interface NewsPageProps {
  params: Promise<{ locale: string }> | { locale: string };
  searchParams: Promise<{ page?: string; category?: string }> | { page?: string; category?: string };
}

export async function generateMetadata({ params, searchParams }: NewsPageProps): Promise<Metadata> {
  const resolved = await params;
  const query = await searchParams;
  const pageNum = Math.max(1, parseInt(query?.page || '1', 10) || 1);
  const filtered = Boolean(query?.category);
  return publicPageMetadata({
    locale: resolved.locale,
    path: `/${resolved.locale}/news`,
    title: pageNum > 1 ? `News (Page ${pageNum}) | Fusion Mushroom Bars EU` : 'News | Fusion Mushroom Bars EU',
    description:
      'Store notes, buying guides, and European dispatch updates from Fusion Mushroom Bars EU across chocolate bars, gummies, and curator boxes.',
    robots: filtered ? { index: false, follow: true } : undefined,
  });
}

const PAGE_SIZE = 10;

export default async function NewsPage({ params, searchParams }: NewsPageProps) {
  const resolved = await params;
  const query = await searchParams;
  const locale = (resolved.locale as LocaleCode) || 'en';
  const allPosts = BlogContentStore.getAllPublishedPosts();
  const categories = Array.from(new Set(allPosts.map((p) => p.kicker))).filter(Boolean);
  const activeCategory = query?.category?.trim() || '';
  const filteredPosts = activeCategory
    ? allPosts.filter((p) => p.kicker.toLowerCase() === activeCategory.toLowerCase())
    : allPosts;

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const currentPage = Math.min(totalPages, Math.max(1, parseInt(query?.page || '1', 10) || 1));
  const pagePosts = filteredPosts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const [lead, ...rest] = currentPage === 1 && !activeCategory ? pagePosts : [null, ...pagePosts];

  return (
    <div className="pb-8">
      <JsonLd data={breadcrumbList([{ name: 'Home', path: '/en' }, { name: 'News', path: '/en/news' }])} />
      <header className="border-b border-[#E5E3DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
              <Link href={`/${locale}`} className="hover:text-[#121212] transition">Home</Link>
              <span aria-hidden="true">/</span>
              <span className="text-[#121212] font-medium">News</span>
            </nav>
            <Link
              href="/rss.xml"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5D4E] hover:underline"
            >
              <Rss className="w-3.5 h-3.5" aria-hidden="true" />
              <span>RSS Feed</span>
            </Link>
          </div>

          <h1 className="mt-8 font-serif text-4xl sm:text-5xl font-bold tracking-tight text-[#121212]">News</h1>
          <p className="mt-5 max-w-2xl text-sm sm:text-base text-[#5C5852] leading-relaxed">
            Notes for the European store: the bars, the gummies, how a parcel leaves, wholesale buying guides, and how to order across Europe.
          </p>

          {categories.length > 1 && (
            <div className="mt-6 flex flex-wrap gap-2 text-xs">
              <Link
                href={`/${locale}/news`}
                className={`px-3 py-1.5 rounded-full border transition ${
                  !activeCategory
                    ? 'bg-[#4A5D4E] border-[#4A5D4E] text-white font-semibold'
                    : 'bg-white border-[#E5E3DD] text-[#5C5852] hover:border-[#4A5D4E]'
                }`}
              >
                All ({allPosts.length})
              </Link>
              {categories.map((cat) => {
                const isSelected = activeCategory.toLowerCase() === cat.toLowerCase();
                return (
                  <Link
                    key={cat}
                    href={`/${locale}/news?category=${encodeURIComponent(cat)}`}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      isSelected
                        ? 'bg-[#4A5D4E] border-[#4A5D4E] text-white font-semibold'
                        : 'bg-white border-[#E5E3DD] text-[#5C5852] hover:border-[#4A5D4E]'
                    }`}
                  >
                    {cat}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </header>

      <NewsShell locale={locale}>
        <div className="space-y-8">
          {lead && (
            <article className="rounded-2xl border border-[#E5E3DD] bg-white p-6 sm:p-8">
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#4A5D4E]">
                {lead.kicker} · {lead.date}
                {lead.readingMinutes ? ` · ${lead.readingMinutes} min read` : ''}
              </p>
              <h2 className="mt-3 font-serif text-3xl font-bold text-[#121212]">
                <Link href={`/${locale}/news/${lead.slug}`} className="hover:text-[#4A5D4E]">{lead.title}</Link>
              </h2>
              <p className="mt-3 text-sm text-[#5C5852] leading-relaxed">{lead.summary}</p>
              <Link href={`/${locale}/news/${lead.slug}`} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#4A5D4E] hover:underline">
                Read the article <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </article>
          )}

          <div className="divide-y divide-[#E5E3DD] border-y border-[#E5E3DD]">
            {rest.map((post) => (
              <article key={post.slug} className="py-6">
                <p className="text-[11px] font-semibold tracking-wider uppercase text-[#4A5D4E]">
                  {post.kicker} · {post.date}
                  {post.readingMinutes ? ` · ${post.readingMinutes} min read` : ''}
                </p>
                <h2 className="mt-2 font-serif text-2xl font-bold text-[#121212]">
                  <Link href={`/${locale}/news/${post.slug}`} className="hover:text-[#4A5D4E]">{post.title}</Link>
                </h2>
                <p className="mt-2 text-sm text-[#5C5852] leading-relaxed">{post.summary}</p>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Blog pagination" className="flex items-center justify-between pt-4 text-xs">
              <div className="text-[#5C5852]">
                Page {currentPage} of {totalPages}
              </div>
              <div className="flex items-center gap-2">
                {currentPage > 1 && (
                  <Link
                    href={`/${locale}/news?page=${currentPage - 1}${activeCategory ? `&category=${encodeURIComponent(activeCategory)}` : ''}`}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F0F4F1] text-[#121212] font-semibold inline-flex items-center"
                  >
                    Previous
                  </Link>
                )}
                {currentPage < totalPages && (
                  <Link
                    href={`/${locale}/news?page=${currentPage + 1}${activeCategory ? `&category=${encodeURIComponent(activeCategory)}` : ''}`}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F0F4F1] text-[#121212] font-semibold inline-flex items-center"
                  >
                    Next
                  </Link>
                )}
              </div>
            </nav>
          )}
        </div>
      </NewsShell>
    </div>
  );
}
