import { NEWS_POSTS } from '@/domain/content/news-posts';
import { isoDate } from '@/lib/structured-data';
import type {
  AutomatedBlogPost,
  BlogConfig,
  BlogRunSummary,
  CalendarEntry,
  KeywordRegistry,
  QualityGateReport,
  TopicItem,
  UnifiedNewsPost,
} from './types';

function getBuiltin(name: 'fs' | 'path'): any {
  try {
    if (typeof window !== 'undefined') return null;
    const proc = process as unknown as { getBuiltinModule?: (id: string) => any };
    if (typeof proc?.getBuiltinModule === 'function') {
      return proc.getBuiltinModule(name);
    }
    const req = eval('require');
    return req(name);
  } catch {
    return null;
  }
}

function getFs(): any {
  return getBuiltin('fs');
}

function getPath(): any {
  return getBuiltin('path');
}

function resolveDir(...parts: string[]): string {
  const pathMod = getPath();
  if (!pathMod) return parts.join('/');
  return pathMod.join(process.cwd(), ...parts);
}

function ensureDir(dirPath: string) {
  const fs = getFs();
  if (fs && !fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  const fs = getFs();
  if (!fs) return fallback;
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  const fs = getFs();
  const pathMod = getPath();
  if (!fs || !pathMod) return;
  ensureDir(pathMod.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, filePath);
}

function estimateWords(sections: Array<{ heading: string; paragraphs: string[]; bullets?: string[] }>): number {
  const text = sections
    .flatMap((s) => [s.heading, ...s.paragraphs, ...(s.bullets || [])])
    .join(' ');
  return (text.match(/[a-zA-Z0-9€£]+/g) || []).length;
}

export class BlogContentStore {
  static configPath() {
    return resolveDir('seo', 'blog.config.json');
  }

  static keywordsPath() {
    return resolveDir('seo', 'keywords.json');
  }

  static queuePath() {
    return resolveDir('seo', 'topic-queue.json');
  }

  static calendarJsonPath() {
    return resolveDir('seo', 'content-calendar.json');
  }

  static calendarMdPath() {
    return resolveDir('CONTENT_CALENDAR.md');
  }

  static runHistoryPath() {
    return resolveDir('seo', 'run-history.json');
  }

  static loadConfig(): BlogConfig {
    const fallback: BlogConfig = {
      enabled: true,
      postsPerWeek: 3,
      publishDays: ['Monday', 'Wednesday', 'Friday'],
      publishTime: '09:00',
      timezone: 'Europe/Amsterdam',
      generateLeadDays: 2,
      requireApproval: false,
      minWords: 900,
      maxWords: 2000,
      languages: ['en'],
      author: { name: 'Fusion Mushroom Bars EU', role: 'Shop desk', url: '/en/about#shop-desk' },
      llmProvider: 'gemini',
      llmModel: 'gemini-2.5-flash',
      imageProvider: 'gemini',
      imageModel: 'imagen-3.0-generate-002',
      searchProvider: 'none',
      maxPostsPerRun: 1,
      weeklyTokenCap: 150000,
      weeklyImageCap: 9,
      weeklyCostCapUsd: 15,
      refreshAfterDays: 270,
      aiDisclosure: false,
      weeklyMix: ['commercial', 'informational', 'guide'],
      editorialStandardsUrl: '/en/about',
    };
    return { ...fallback, ...readJsonSafe<Partial<BlogConfig>>(this.configPath(), {}) };
  }

  static isKillSwitchTriggered(): boolean {
    if (process.env.BLOG_AUTOMATION_ENABLED === 'false') return true;
    const cfg = this.loadConfig();
    return !cfg.enabled;
  }

  static saveConfig(config: BlogConfig) {
    writeJsonAtomic(this.configPath(), config);
  }

  static loadKeywordRegistry(): KeywordRegistry {
    return readJsonSafe<KeywordRegistry>(this.keywordsPath(), {
      mode: 'provided',
      sourceFile: 'seo/keywords.json',
      updatedAt: new Date().toISOString(),
      keywords: [],
    });
  }

  static loadFacts(): Record<string, unknown> {
    return readJsonSafe<Record<string, unknown>>(resolveDir('seo', 'facts.json'), {});
  }

  static loadQuestions(): { questions: Array<{ topic: string; question: string; answer: string }> } {
    return readJsonSafe(resolveDir('seo', 'questions.json'), { questions: [] });
  }

  static loadOutboundSources(): { sources: Array<{ label: string; url: string; topic: string }> } {
    return readJsonSafe(resolveDir('seo', 'outbound-sources.json'), { sources: [] });
  }

  static loadTopicQueue(): { keywordHash?: string; updatedAt?: string; topics: TopicItem[] } {
    return readJsonSafe(this.queuePath(), { topics: [] });
  }

  static saveTopicQueue(payload: { keywordHash: string; updatedAt: string; topics: TopicItem[] }) {
    writeJsonAtomic(this.queuePath(), payload);
  }

  static appendKeywordChangeLog(lines: string[]) {
    if (lines.length === 0) return;
    const fs = getFs();
    if (!fs) return;
    ensureDir(resolveDir('seo'));
    const logPath = resolveDir('seo', 'keyword-changes.log');
    const stamp = new Date().toISOString();
    const formatted = lines.map((line) => `[${stamp}] ${line}`).join('\n') + '\n';
    fs.appendFileSync(logPath, formatted, 'utf8');
  }

  static loadCalendar(): CalendarEntry[] {
    return readJsonSafe<CalendarEntry[]>(this.calendarJsonPath(), []);
  }

  static saveCalendar(entries: CalendarEntry[], statsNote?: string) {
    writeJsonAtomic(this.calendarJsonPath(), entries);
    const fs = getFs();
    if (!fs) return;
    const mdLines: string[] = [
      '# Content Calendar — Fusion Mushroom Bars EU (`auto-blog-engine`)',
      '',
      `> **Updated:** ${new Date().toISOString()} | **Schedule:** Mon / Wed / Fri (09:00 Europe/Amsterdam) | **Automation:** ${this.isKillSwitchTriggered() ? 'PAUSED (Kill Switch Active)' : 'ACTIVE'}`,
      ...(statsNote ? [`> ${statsNote}`] : []),
      '',
      '| Week | Date | Keyword | Intent | Type | Topic | Target | Status | URL |',
      '|---:|---|---|---|---|---|---|---|---|',
      ...entries.map(
        (e) =>
          `| W${String(e.week).padStart(2, '0')} | ${e.date} | ${e.primaryKeyword} | ${e.intent} | ${e.contentType} | ${e.topic.replace(/\|/g, '/')} | ${e.targetPage} | ${e.status} | https://fusionbars.eu${e.url} |`
      ),
      '',
      '## Weekly Promotion Checklist (This Week)',
      '',
      ...entries.slice(0, 3).map(
        (e) =>
          `- **${e.date} — ${e.topic}** (\`${e.status}\`)\n${e.promotionChecklist.map((c) => `  - [ ] ${c}`).join('\n')}`
      ),
      '',
    ];
    fs.writeFileSync(this.calendarMdPath(), mdLines.join('\n'), 'utf8');
  }

  static getAutomatedPublishedPosts(): AutomatedBlogPost[] {
    const fs = getFs();
    const postsDir = resolveDir('content', 'blog', 'posts');
    if (!fs || !fs.existsSync(postsDir)) return [];
    const files = fs.readdirSync(postsDir).filter((f: string) => f.endsWith('.json'));
    const posts: AutomatedBlogPost[] = [];
    for (const file of files) {
      const parsed = readJsonSafe<AutomatedBlogPost | null>(resolveDir('content', 'blog', 'posts', file), null);
      if (parsed && parsed.slug) posts.push(parsed);
    }
    return posts.sort((a, b) => (b.isoPublishedAt || '').localeCompare(a.isoPublishedAt || ''));
  }

  static getAllPublishedPosts(): UnifiedNewsPost[] {
    const automated: UnifiedNewsPost[] = this.getAutomatedPublishedPosts().map((post) => ({
      slug: post.slug,
      kicker: post.kicker,
      title: post.title,
      summary: post.summary,
      answer: post.answer,
      date: post.date,
      isoPublishedAt: post.isoPublishedAt,
      dateModified: post.dateModified,
      metaDescription: post.metaDescription,
      primaryKeyword: post.primaryKeyword,
      targetPage: post.targetPage,
      readingMinutes: post.readingMinutes,
      sections: post.sections,
      faq: post.faq,
      internalLinks: post.internalLinks,
      relatedPostLinks: post.relatedPostLinks,
      sources: post.sources,
      featuredImage: post.featuredImage,
      inPostImages: post.inPostImages,
      isAutomated: true,
    }));

    const automatedSlugs = new Set(automated.map((p) => p.slug));
    const staticMapped: UnifiedNewsPost[] = NEWS_POSTS.filter((p) => !automatedSlugs.has(p.slug)).map((p) => {
      const iso = isoDate(p.date) || '2026-10-03';
      const words = estimateWords(p.sections);
      return {
        ...p,
        isoPublishedAt: `${iso}T09:00:00.000Z`,
        dateModified: `${iso}T09:00:00.000Z`,
        readingMinutes: Math.max(2, Math.ceil(words / 200)),
        isAutomated: false,
      };
    });

    return [...automated, ...staticMapped].sort((a, b) =>
      (b.isoPublishedAt || '').localeCompare(a.isoPublishedAt || '')
    );
  }

  static getPublishedPostBySlug(slug: string): UnifiedNewsPost | undefined {
    return this.getAllPublishedPosts().find((p) => p.slug === slug);
  }

  static getRelatedPosts(currentSlug: string, limit = 3): UnifiedNewsPost[] {
    const all = this.getAllPublishedPosts();
    const idx = all.findIndex((p) => p.slug === currentSlug);
    if (idx < 0 || all.length <= 1) return all.filter((p) => p.slug !== currentSlug).slice(0, limit);
    const out: UnifiedNewsPost[] = [];
    for (let step = 1; step < all.length && out.length < limit; step += 1) {
      out.push(all[(idx + step) % all.length]);
    }
    return out;
  }

  static savePublishedPost(post: AutomatedBlogPost) {
    ensureDir(resolveDir('content', 'blog', 'posts'));
    writeJsonAtomic(resolveDir('content', 'blog', 'posts', `${post.slug}.json`), post);
  }

  static saveDryRunArtifact(post: AutomatedBlogPost, report: QualityGateReport) {
    ensureDir(resolveDir('seo', 'dry-run'));
    writeJsonAtomic(resolveDir('seo', 'dry-run', `${post.slug}.json`), { post, report });
  }

  static quarantinePost(slug: string, post: AutomatedBlogPost, report: QualityGateReport) {
    ensureDir(resolveDir('seo', 'quarantine'));
    writeJsonAtomic(resolveDir('seo', 'quarantine', `${slug}.json`), {
      quarantinedAt: new Date().toISOString(),
      slug,
      failures: report.failures,
      report,
      post,
    });
  }

  static getQuarantinedPosts(): Array<{ slug: string; quarantinedAt: string; failures: string[]; title?: string }> {
    const fs = getFs();
    const qDir = resolveDir('seo', 'quarantine');
    if (!fs || !fs.existsSync(qDir)) return [];
    return fs
      .readdirSync(qDir)
      .filter((f: string) => f.endsWith('.json'))
      .map((file: string) => {
        const raw = readJsonSafe<any>(resolveDir('seo', 'quarantine', file), {});
        return {
          slug: raw.slug || file.replace(/\.json$/, ''),
          quarantinedAt: raw.quarantinedAt || '',
          failures: Array.isArray(raw.failures) ? raw.failures : [],
          title: raw.post?.title,
        };
      });
  }

  static unpublishPost(slug: string, redirectMode: '301' | '410' = '410'): { removed: boolean; detail: string } {
    const fs = getFs();
    const filePath = resolveDir('content', 'blog', 'posts', `${slug}.json`);
    if (!fs || !fs.existsSync(filePath)) {
      return { removed: false, detail: `No automated post found for slug "${slug}".` };
    }
    ensureDir(resolveDir('seo', 'unpublished'));
    const targetPath = resolveDir('seo', 'unpublished', `${slug}.${Date.now()}.json`);
    fs.renameSync(filePath, targetPath);

    const logPath = resolveDir('seo', 'unpublished-log.json');
    const existingLog = readJsonSafe<any[]>(logPath, []);
    existingLog.unshift({
      slug,
      redirectMode,
      unpublishedAt: new Date().toISOString(),
      archivedFile: `seo/unpublished/${slug}`,
    });
    writeJsonAtomic(logPath, existingLog);

    const queueData = this.loadTopicQueue();
    queueData.topics = queueData.topics.map((t) =>
      t.url === `/en/news/${slug}` ? { ...t, status: 'archived' } : t
    );
    this.saveTopicQueue({
      keywordHash: queueData.keywordHash || '',
      updatedAt: new Date().toISOString(),
      topics: queueData.topics,
    });
    const calendar = this.buildAndSaveCalendar(queueData.topics);
    return { removed: true, detail: `Unpublished "${slug}" (${redirectMode} logged) across ${calendar.length} calendar entries.` };
  }

  static buildAndSaveCalendar(topics: TopicItem[], statsNote?: string): CalendarEntry[] {
    const cfg = this.loadConfig();
    const active = topics
      .filter((t) => t.status !== 'archived')
      .sort((a, b) => a.publishAt.localeCompare(b.publishAt));
    const entries: CalendarEntry[] = active.map((topic, idx) => ({
      week: Math.floor(idx / Math.max(1, cfg.postsPerWeek)) + 1,
      date: topic.publishAt,
      topicId: topic.id,
      topic: topic.workingTitle,
      primaryKeyword: topic.keyword,
      contentType: topic.contentType,
      intent: topic.intent,
      targetPage: topic.targetPage,
      status: topic.status,
      url: topic.url,
      promotionChecklist: [
        `Verify live URL https://fusionbars.eu${topic.url}`,
        `Share 2-sentence takeaway with link in customer email digest / WhatsApp channel`,
        `Cross-check link to ${topic.targetPage} renders and tracks properly`,
      ],
    }));
    this.saveCalendar(entries, statsNote);
    return entries;
  }

  static loadRunHistory(): BlogRunSummary[] {
    return readJsonSafe<BlogRunSummary[]>(this.runHistoryPath(), []);
  }

  static appendRunHistory(run: BlogRunSummary) {
    const list = this.loadRunHistory();
    list.unshift(run);
    writeJsonAtomic(this.runHistoryPath(), list.slice(0, 100));
  }
}
