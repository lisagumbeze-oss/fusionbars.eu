import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import { BlogContentStore } from '../src/domain/blog/BlogContentStore';
import { BlogPlannerCore } from '../src/domain/blog/BlogPlannerCore';
import { BlogGenerator } from '../src/domain/blog/BlogGenerator';
import { BlogQualityGates } from '../src/domain/blog/BlogQualityGates';
import type { AutomatedBlogPost, TopicItem } from '../src/domain/blog/types';

function hashFile(filePath: string): string {
  const raw = fs.readFileSync(filePath, 'utf8');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function argValue(args: string[], prefix: string): string | undefined {
  const found = args.find((a) => a.startsWith(`${prefix}=`));
  return found ? found.slice(prefix.length + 1) : undefined;
}

function estimateCostUsd(tokens: number, images: number): number {
  const tokenCost = (tokens / 1000000) * 0.35;
  const imageCost = images * 0.04;
  return Number((tokenCost + imageCost).toFixed(4));
}

async function cmdPlan() {
  const config = BlogContentStore.loadConfig();
  const registry = BlogContentStore.loadKeywordRegistry();
  const kwHash = hashFile(BlogContentStore.keywordsPath());
  const existing = BlogContentStore.loadTopicQueue();

  let topics: TopicItem[] = existing.topics || [];
  const logLines: string[] = [];

  if (topics.length === 0) {
    topics = BlogPlannerCore.buildInitialTopics(registry, config, new Date('2026-12-14T00:00:00.000Z'), 12);
    logLines.push(`Initialized 12-week plan (${topics.length} topics) from ${registry.keywords.length} keywords (hash ${kwHash}).`);
  } else if (existing.keywordHash !== kwHash) {
    const reconciled = BlogPlannerCore.reconcileKeywordQueue(topics, registry, config);
    topics = reconciled.queue;
    logLines.push(
      `Keyword registry changed (old=${existing.keywordHash || 'none'}, new=${kwHash}); added=[${reconciled.addedKeywords.join(', ')}], archived=[${reconciled.archivedKeywords.join(', ')}].`
    );
  } else {
    logLines.push(`Keyword registry unchanged (hash ${kwHash}); refreshed schedule & staleness audit.`);
  }

  topics = BlogPlannerCore.flagStaleTopics(topics, config.refreshAfterDays);
  BlogContentStore.saveTopicQueue({ keywordHash: kwHash, updatedAt: new Date().toISOString(), topics });
  BlogContentStore.appendKeywordChangeLog(logLines);

  const calendar = BlogContentStore.buildAndSaveCalendar(
    topics,
    `Keywords: ${registry.keywords.length} active (${registry.mode}) | Total active slots: ${topics.filter((t) => t.status !== 'archived').length}`
  );

  BlogContentStore.appendRunHistory({
    runId: `plan_${Date.now()}`,
    action: 'plan',
    timestamp: new Date().toISOString(),
    dryRun: false,
    postsPublished: [],
    postsQuarantined: [],
    tokensUsed: 0,
    imagesGenerated: 0,
    estimatedCostUsd: 0,
    errors: [],
  });

  console.log(`[blog:plan] Mode=${registry.mode} Keywords=${registry.keywords.length} CalendarEntries=${calendar.length}`);
  console.log(`[blog:plan] Next scheduled:`, calendar.slice(0, 3).map((c) => `${c.date} ${c.topic}`).join(' | '));
}

async function cmdGenerate(args: string[]) {
  const dryRun = args.includes('--dry-run');
  const count = Math.max(1, Math.min(10, Number(argValue(args, '--count') || (dryRun ? '3' : '1'))));
  const topicFilter = argValue(args, '--topic');

  let queueData = BlogContentStore.loadTopicQueue();
  if (!queueData.topics || queueData.topics.length === 0) {
    await cmdPlan();
    queueData = BlogContentStore.loadTopicQueue();
  }

  const candidates = topicFilter
    ? queueData.topics.filter((t) => t.id === topicFilter)
    : queueData.topics.filter((t) => t.status === 'scheduled' || t.status === 'queued').slice(0, count);

  if (candidates.length === 0) {
    console.log('[blog:generate] No matching queued or scheduled topics found.');
    return;
  }

  let tokensUsed = 0;
  let imagesGenerated = 0;
  const quarantined: Array<{ slug: string; reasons: string[] }> = [];

  for (const topic of candidates) {
    const res = await BlogGenerator.generateForTopic(topic, { dryRun });
    tokensUsed += res.tokensUsed;
    imagesGenerated += res.imagesGenerated;
    if (dryRun) {
      BlogContentStore.saveDryRunArtifact(res.post, res.report);
    }
    if (!res.accepted) {
      quarantined.push({ slug: res.post.slug, reasons: res.report.failures });
    }
    console.log(
      `[blog:generate] ${res.accepted ? 'PASS' : 'QUARANTINE'} slug=${res.post.slug} words=${res.report.wordCount} density=${res.report.keywordDensityPercent}% sim=${res.report.maxSimilarity} (${dryRun ? 'dry-run' : 'draft'})`
    );
    if (!res.accepted) {
      console.log(`  Failures: ${res.report.failures.join(' | ')}`);
    }
  }

  BlogContentStore.appendRunHistory({
    runId: `gen_${Date.now()}`,
    action: 'generate',
    timestamp: new Date().toISOString(),
    dryRun,
    postsPublished: [],
    postsQuarantined: quarantined,
    tokensUsed,
    imagesGenerated,
    estimatedCostUsd: estimateCostUsd(tokensUsed, imagesGenerated),
    errors: [],
  });
}

async function cmdPublish(args: string[]) {
  const dryRun = args.includes('--dry-run');
  const config = BlogContentStore.loadConfig();

  if (BlogContentStore.isKillSwitchTriggered()) {
    console.log('[blog:publish] SKIPPED: Kill switch is active (BLOG_AUTOMATION_ENABLED=false or blog.config.json enabled=false).');
    return;
  }
  if (config.requireApproval && !args.includes('--approved')) {
    console.log('[blog:publish] SKIPPED: requireApproval=true; re-run with --approved to publish.');
    return;
  }
  if (!BlogGenerator.acquireLock()) {
    console.log('[blog:publish] SKIPPED: Another blog run hold lockfile.');
    return;
  }

  try {
    const history = BlogContentStore.loadRunHistory();
    const sevenDaysAgo = Date.now() - 7 * 86400 * 1000;
    const weekStats = history
      .filter((r) => new Date(r.timestamp).getTime() >= sevenDaysAgo)
      .reduce(
        (acc, r) => ({
          tokens: acc.tokens + (r.tokensUsed || 0),
          images: acc.images + (r.imagesGenerated || 0),
          cost: acc.cost + (r.estimatedCostUsd || 0),
        }),
        { tokens: 0, images: 0, cost: 0 }
      );
    if (
      weekStats.tokens >= config.weeklyTokenCap ||
      weekStats.images >= config.weeklyImageCap ||
      weekStats.cost >= config.weeklyCostCapUsd
    ) {
      console.log(`[blog:publish] HALTED: Weekly cap reached (${JSON.stringify(weekStats)}).`);
      return;
    }

    let queueData = BlogContentStore.loadTopicQueue();
    if (!queueData.topics || queueData.topics.length === 0) {
      await cmdPlan();
      queueData = BlogContentStore.loadTopicQueue();
    }

    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: config.timezone || 'Europe/Amsterdam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const activePool = queueData.topics
      .filter(
        (t) =>
          (t.status === 'scheduled' || t.status === 'queued' || t.status === 'needs-refresh') &&
          (!t.publishAt || t.publishAt <= todayIso)
      )
      .sort((a, b) => (a.publishAt || '').localeCompare(b.publishAt || ''));

    if (activePool.length === 0) {
      console.log(`[blog:publish] No posts due on or before ${todayIso}. Next scheduled post will publish on its exact date.`);
      return;
    }

    let publishedThisRun = 0;
    let tokensUsed = 0;
    let imagesGenerated = 0;
    const postsPublished: string[] = [];
    const postsQuarantined: Array<{ slug: string; reasons: string[] }> = [];

    for (const candidate of activePool) {
      const targetPublishDate = candidate.publishAt || todayIso;
      const res = await BlogGenerator.generateForTopic(candidate, {
        dryRun,
        publishDateIso: targetPublishDate,
      });
      tokensUsed += res.tokensUsed;
      imagesGenerated += res.imagesGenerated;

      const idx = queueData.topics.findIndex((t) => t.id === candidate.id);
      if (res.accepted) {
        if (!dryRun) {
          BlogContentStore.savePublishedPost(res.post);
          BlogGenerator.addReciprocalLinks(res.post);
          await BlogGenerator.pingIndexNow(`https://fusionbars.eu/en/news/${res.post.slug}`);
          if (idx >= 0) {
            queueData.topics[idx] = { ...queueData.topics[idx], status: 'published', publishAt: targetPublishDate };
          }
        }
        publishedThisRun += 1;
        postsPublished.push(res.post.slug);
        console.log(`[blog:publish] PUBLISHED (${targetPublishDate}) /en/news/${res.post.slug} (${res.report.wordCount} words)`);
      } else {
        if (!dryRun) {
          BlogContentStore.quarantinePost(res.post.slug, res.post, res.report);
          if (idx >= 0) {
            queueData.topics[idx] = { ...queueData.topics[idx], status: 'quarantined' };
          }
        }
        postsQuarantined.push({ slug: res.post.slug, reasons: res.report.failures });
        console.log(`[blog:publish] QUARANTINED ${res.post.slug}: ${res.report.failures.join('; ')}`);
      }
    }

    if (!dryRun) {
      BlogContentStore.saveTopicQueue({
        keywordHash: queueData.keywordHash || '',
        updatedAt: new Date().toISOString(),
        topics: queueData.topics,
      });
      BlogContentStore.buildAndSaveCalendar(queueData.topics);
    }

    BlogContentStore.appendRunHistory({
      runId: `pub_${Date.now()}`,
      action: 'publish',
      timestamp: new Date().toISOString(),
      dryRun,
      postsPublished,
      postsQuarantined,
      tokensUsed,
      imagesGenerated,
      estimatedCostUsd: estimateCostUsd(tokensUsed, imagesGenerated),
      errors: [],
    });
  } finally {
    BlogGenerator.releaseLock();
  }
}

async function cmdCheck() {
  const config = BlogContentStore.loadConfig();
  const registry = BlogContentStore.loadKeywordRegistry();
  const seedTopic: TopicItem = {
    ...BlogPlannerCore.buildInitialTopics(registry, config, new Date('2026-12-14T00:00:00.000Z'), 1)[0],
    id: 'topic-check-clean-synthetic',
    workingTitle: 'European Confectionery Quality, Hub Routing & Packaging Standards',
    url: '/en/news/check-clean-synthetic-guide',
    contentType: 'faq-guide',
  };

  // 1. Clean post must pass all 10 gates
  const cleanRes = await BlogGenerator.generateForTopic(seedTopic, { dryRun: true });
  if (!cleanRes.accepted) {
    throw new Error(`[blog:check] Expected clean dry-run post to pass all gates, got failures: ${cleanRes.report.failures.join('; ')}`);
  }

  // 2. Deliberately flawed posts MUST be quarantined
  const makeBad = (mutator: (p: AutomatedBlogPost) => void): AutomatedBlogPost => {
    const clone = JSON.parse(JSON.stringify(cleanRes.post)) as AutomatedBlogPost;
    mutator(clone);
    return clone;
  };

  const flawedCases: Array<{ name: string; post: AutomatedBlogPost; corpus?: any[] }> = [
    {
      name: 'Medical treatment claim',
      post: makeBad((p) => {
        p.sections[0].paragraphs.push('These botanical compounds cure insomnia and treat chronic anxiety quickly.');
      }),
    },
    {
      name: 'Dosing protocol instruction',
      post: makeBad((p) => {
        p.sections[0].paragraphs.push('For beginners, take 500 mg twice daily on a microdosing schedule.');
      }),
    },
    {
      name: 'Unverified claims / fake buyer rating',
      post: makeBad((p) => {
        p.claimsToVerify = ['Verify 98% customer approval stat'];
      }),
    },
    {
      name: 'Private /checkout link leak',
      post: makeBad((p) => {
        p.internalLinks.push({ label: 'Checkout direct', href: '/en/checkout' });
      }),
    },
    {
      name: 'Duplicate slug cannibalization',
      post: cleanRes.post,
      corpus: [{ slug: cleanRes.post.slug, primaryKeyword: cleanRes.post.primaryKeyword, intent: cleanRes.post.intent, title: cleanRes.post.title, text: 'other' }],
    },
  ];

  for (const tc of flawedCases) {
    const report = BlogQualityGates.evaluate(tc.post, config, tc.corpus || []);
    if (report.passed) {
      throw new Error(`[blog:check] Expected flawed post "${tc.name}" to fail gates and quarantine!`);
    }
  }

  // 3. Keyword sync preserves published posts and inserts new keywords cleanly
  const initial = BlogPlannerCore.buildInitialTopics(registry, config, new Date('2026-12-14T00:00:00.000Z'), 2);
  initial[0].status = 'published';
  const modifiedRegistry = {
    ...registry,
    keywords: [
      ...registry.keywords.filter((k) => k.keyword !== initial[1].keyword),
      { keyword: 'belgian mushroom couverture', variants: ['couverture bar'], priority: 1, intent: 'commercial' as const, target: '/en/shop', source: 'test' },
    ],
  };
  const synced = BlogPlannerCore.reconcileKeywordQueue(initial, modifiedRegistry, config);
  if (synced.queue.find((t) => t.id === initial[0].id)?.status !== 'published') {
    throw new Error('[blog:check] Keyword reconciliation modified a published post!');
  }
  if (!synced.addedKeywords.includes('belgian mushroom couverture')) {
    throw new Error('[blog:check] Keyword reconciliation failed to add new keyword!');
  }

  // 4. Kill switch env guard verification
  const prevEnv = process.env.BLOG_AUTOMATION_ENABLED;
  process.env.BLOG_AUTOMATION_ENABLED = 'false';
  const killActive = BlogContentStore.isKillSwitchTriggered();
  if (prevEnv === undefined) delete process.env.BLOG_AUTOMATION_ENABLED;
  else process.env.BLOG_AUTOMATION_ENABLED = prevEnv;
  if (!killActive) throw new Error('[blog:check] Kill switch did not activate when BLOG_AUTOMATION_ENABLED=false');

  console.log('[blog:check] ALL PASS: clean post passed 10/10 gates, 5/5 flawed posts quarantined, keyword update safe, kill switch verified.');
}

async function cmdUnpublish(args: string[]) {
  const slug = args.find((a) => !a.startsWith('--'));
  if (!slug) throw new Error('Usage: tsx scripts/blog.ts unpublish <slug> [--mode=301|410]');
  const modeArg = argValue(args, '--mode');
  const mode = modeArg === '301' ? '301' : '410';
  const res = BlogContentStore.unpublishPost(slug, mode);
  console.log(`[blog:unpublish] ${res.detail}`);
}

async function main() {
  const [, , command = 'plan', ...rest] = process.argv;
  if (command === 'plan') await cmdPlan();
  else if (command === 'generate') await cmdGenerate(rest);
  else if (command === 'publish') await cmdPublish(rest);
  else if (command === 'check') await cmdCheck();
  else if (command === 'unpublish') await cmdUnpublish(rest);
  else {
    throw new Error(`Unknown blog command "${command}". Expected plan | generate | publish | check | unpublish.`);
  }
}

main().catch((err) => {
  console.error('[blog] ERROR:', err);
  process.exit(1);
});
