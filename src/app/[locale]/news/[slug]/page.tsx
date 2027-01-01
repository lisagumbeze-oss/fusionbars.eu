import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SUPPORTED_LOCALES } from '@/i18n';
import { BlogContentStore } from '@/domain/blog/BlogContentStore';
import { NEWS_POSTS } from '@/domain/content/news-posts';
import NewsShell, { relatedPosts } from '@/components/news/NewsShell';
import { LocaleCode } from '@/types';
import JsonLd from '@/components/seo/JsonLd';
import { publicPageMetadata } from '@/lib/page-metadata';
import { KEYWORD_LINKS } from '@/lib/page-link-index';
import { absoluteAssetUrl, articleJsonLd, breadcrumbList } from '@/lib/structured-data';
import AuthorBio from '@/components/seo/AuthorBio';
import QuickAnswer from '@/components/seo/QuickAnswer';

export const revalidate = 3600;

interface NewsArticleProps {
  params: Promise<{ locale: string; slug: string }> | { locale: string; slug: string };
}

export function generateStaticParams() {
  return SUPPORTED_LOCALES.flatMap((locale) => NEWS_POSTS.map((post) => ({ locale, slug: post.slug })));
}

export async function generateMetadata({ params }: NewsArticleProps): Promise<Metadata> {
  const resolved = await params;
  const post = BlogContentStore.getPublishedPostBySlug(resolved.slug);
  if (!post) return { title: 'News | Fusion Mushroom Bars EU', robots: { index: false, follow: false } };
  const imageObj = post.featuredImage
    ? {
        url: absoluteAssetUrl(post.featuredImage.src),
        alt: post.featuredImage.alt,
        width: post.featuredImage.width,
        height: post.featuredImage.height,
      }
    : undefined;
  return publicPageMetadata({
    locale: resolved.locale,
    path: `/${resolved.locale}/news/${post.slug}`,
    title: `${post.title} | Fusion Mushroom Bars EU`,
    description: post.metaDescription || post.summary,
    openGraphType: 'article',
    image: imageObj,
  });
}

function headingId(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default async function NewsArticlePage({ params }: NewsArticleProps) {
  const resolved = await params;
  const locale = (resolved.locale as LocaleCode) || 'en';
  const post = BlogContentStore.getPublishedPostBySlug(resolved.slug);
  if (!post) notFound();
  const more = relatedPosts(post.slug);

  const faqSchema =
    post.faq && post.faq.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: post.faq.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        }
      : null;

  return (
    <article className="pb-8">
      <JsonLd
        data={articleJsonLd({
          title: post.title,
          summary: post.metaDescription || post.summary,
          date: post.date,
          slug: post.slug,
          image: post.featuredImage?.src,
          dateModified: post.dateModified,
        })}
      />
      <JsonLd
        data={breadcrumbList([
          { name: 'Home', path: '/en' },
          { name: 'News', path: '/en/news' },
          { name: post.title, path: `/en/news/${post.slug}` },
        ])}
      />
      {faqSchema && <JsonLd data={faqSchema} />}

      <header className="border-b border-[#E5E3DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5C5852]">
            <Link href={`/${locale}`} className="hover:text-[#121212] transition">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/${locale}/news`} className="hover:text-[#121212] transition">News</Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#121212] font-medium truncate">{post.title}</span>
          </nav>

          <p className="mt-8 text-[11px] font-semibold tracking-wider uppercase text-[#4A5D4E]">
            {post.kicker} · {post.date}
            {post.readingMinutes ? ` · ${post.readingMinutes} min read` : ''}
            {post.dateModified && post.dateModified.slice(0, 10) !== (post.isoPublishedAt || '').slice(0, 10)
              ? ` · Updated ${post.dateModified.slice(0, 10)}`
              : ''}
          </p>
          <h1 className="mt-3 max-w-3xl font-serif text-4xl sm:text-5xl font-bold tracking-tight text-[#121212] leading-[1.1]">
            {post.title}
          </h1>
          <p className="mt-5 max-w-2xl text-sm sm:text-base text-[#5C5852] leading-relaxed">{post.summary}</p>
          <QuickAnswer className="mt-6 max-w-2xl rounded-2xl border border-[#E5E3DD] bg-white px-5 py-4">
            {post.answer}
          </QuickAnswer>

          {post.featuredImage && (
            <div className="mt-8 max-w-3xl overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white">
              <img
                src={post.featuredImage.src}
                alt={post.featuredImage.alt}
                width={post.featuredImage.width}
                height={post.featuredImage.height}
                fetchPriority="high"
                className="w-full h-auto object-cover"
              />
            </div>
          )}
        </div>
      </header>

      <NewsShell locale={locale} currentSlug={post.slug}>
        <div className="space-y-10 text-sm sm:text-[15px] text-[#5C5852] leading-relaxed">
          {post.sections.length >= 4 && (
            <nav aria-label="Table of contents" className="rounded-2xl border border-[#E5E3DD] bg-[#FBFBF9] p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A5D4E]">In this guide</p>
              <ol className="mt-3 space-y-1.5 text-xs list-decimal list-inside">
                {post.sections.map((section) => (
                  <li key={section.heading}>
                    <a href={`#${headingId(section.heading)}`} className="text-[#121212] hover:text-[#4A5D4E] hover:underline">
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {post.sections.map((section, idx) => (
            <section key={section.heading} id={headingId(section.heading)} className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-[#121212]">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-1.5">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
              {idx === 1 && post.inPostImages && post.inPostImages[0] && (
                <figure className="my-6 overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white p-3">
                  <img
                    src={post.inPostImages[0].src}
                    alt={post.inPostImages[0].alt}
                    width={post.inPostImages[0].width}
                    height={post.inPostImages[0].height}
                    loading="lazy"
                    className="w-full h-auto rounded-xl object-contain"
                  />
                  {post.inPostImages[0].caption && (
                    <figcaption className="mt-2 text-xs text-[#8E8B85]">{post.inPostImages[0].caption}</figcaption>
                  )}
                </figure>
              )}
            </section>
          ))}

          {post.faq && post.faq.length > 0 && (
            <section id="faq" className="border-t border-[#E5E3DD] pt-8 space-y-4">
              <h2 className="font-serif text-2xl font-bold text-[#121212]">Frequently asked questions</h2>
              <dl className="space-y-4">
                {post.faq.map((item) => (
                  <div key={item.question} className="rounded-xl border border-[#E5E3DD] bg-white p-4">
                    <dt className="font-semibold text-[#121212]">{item.question}</dt>
                    <dd className="mt-2 text-sm text-[#5C5852]">{item.answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <div className="rounded-2xl border border-[#4A5D4E]/25 bg-[#F0F4F1] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-serif text-lg font-bold text-[#121212]">Explore the European Shop &amp; Bulk Tiers</p>
              <p className="text-xs text-[#5C5852] mt-1">
                Order single bars from €18.00 or unlock 10%–30% wholesale discounts automatically from 6+ units.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href={post.targetPage || `/${locale}/shop`}
                className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold inline-flex items-center"
              >
                Open Shop Page
              </Link>
              <Link
                href={`/${locale}/wholesale`}
                className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white border border-[#E5E3DD] hover:border-[#4A5D4E] text-[#121212] text-xs font-semibold inline-flex items-center"
              >
                Wholesale Matrix
              </Link>
            </div>
          </div>

          <AuthorBio locale={locale} />

          {post.sources && post.sources.length > 0 && (
            <section className="border-t border-[#E5E3DD] pt-8">
              <h2 className="font-serif text-xl font-bold text-[#121212]">Sources &amp; references</h2>
              <ul className="mt-3 space-y-2 text-xs">
                {post.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#4A5D4E] hover:underline font-medium"
                    >
                      {src.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="border-t border-[#E5E3DD] pt-8">
            <h2 className="font-serif text-2xl font-bold text-[#121212]">Where do I read this in the shop?</h2>
            <ul className="mt-4 space-y-3">
              {(post.internalLinks || []).map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="font-semibold text-[#4A5D4E] hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
              {KEYWORD_LINKS.filter((link) => link.path !== `/news/${post.slug}`).map((link) => (
                <li key={`${link.path}:${link.label}`}>
                  <Link href={`/${locale}${link.path}`} className="font-semibold text-[#4A5D4E] hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="border-t border-[#E5E3DD] pt-8">
            <h2 className="font-serif text-2xl font-bold text-[#121212]">What should I read next?</h2>
            <ul className="mt-4 space-y-3">
              {[...(post.relatedPostLinks || []), ...more.map((m) => ({ label: m.title, href: `/${locale}/news/${m.slug}` }))]
                .filter((item, idx, arr) => arr.findIndex((x) => x.href === item.href) === idx)
                .slice(0, 4)
                .map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="font-semibold text-[#4A5D4E] hover:underline">
                      {item.label}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        </div>
      </NewsShell>
    </article>
  );
}
