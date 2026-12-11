'use server';

import { AdminAccess } from '@/domain/admin/AdminAccess';
import { RoleName } from '@/types';
import { BlogContentStore } from '@/domain/blog/BlogContentStore';

export async function getBlogDashboardDataAction(role: RoleName) {
  if (!AdminAccess.can(role, 'blog-automation')) {
    return { success: false, error: 'Unauthorized to access Auto Blog Engine dashboard.' };
  }

  const config = BlogContentStore.loadConfig();
  const registry = BlogContentStore.loadKeywordRegistry();
  const queueData = BlogContentStore.loadTopicQueue();
  const calendar = BlogContentStore.loadCalendar();
  const published = BlogContentStore.getAutomatedPublishedPosts();
  const quarantined = BlogContentStore.getQuarantinedPosts();
  const runs = BlogContentStore.loadRunHistory();

  const thirtyDaysAgo = Date.now() - 30 * 86400 * 1000;
  const monthStats = runs
    .filter((r) => new Date(r.timestamp).getTime() >= thirtyDaysAgo)
    .reduce(
      (acc, r) => ({
        tokens: acc.tokens + (r.tokensUsed || 0),
        images: acc.images + (r.imagesGenerated || 0),
        costUsd: Number((acc.costUsd + (r.estimatedCostUsd || 0)).toFixed(4)),
      }),
      { tokens: 0, images: 0, costUsd: 0 }
    );

  const keywordCoverage = registry.keywords.map((k) => {
    const publishedCount = published.filter((p) => p.primaryKeyword.toLowerCase() === k.keyword.toLowerCase()).length;
    const queuedCount = queueData.topics.filter(
      (t) => t.keyword.toLowerCase() === k.keyword.toLowerCase() && (t.status === 'queued' || t.status === 'scheduled')
    ).length;
    return {
      keyword: k.keyword,
      priority: k.priority,
      intent: k.intent,
      target: k.target,
      publishedCount,
      queuedCount,
    };
  });

  return {
    success: true,
    data: {
      config,
      envKillSwitch: process.env.BLOG_AUTOMATION_ENABLED === 'false',
      killSwitchActive: BlogContentStore.isKillSwitchTriggered(),
      keywordMode: registry.mode,
      totalKeywords: registry.keywords.length,
      queueSize: queueData.topics.filter((t) => t.status === 'queued' || t.status === 'scheduled').length,
      calendar,
      published: published.map((p) => ({
        slug: p.slug,
        title: p.title,
        date: p.date,
        primaryKeyword: p.primaryKeyword,
        wordCount: p.wordCount,
        targetPage: p.targetPage,
      })),
      quarantined,
      keywordCoverage,
      monthStats,
      lastRun: runs[0] || null,
    },
  };
}

export async function updateBlogControlFlagsAction(
  role: RoleName,
  patch: { enabled?: boolean; requireApproval?: boolean }
) {
  if (!AdminAccess.can(role, 'blog-automation')) {
    return { success: false, error: 'Unauthorized to modify Auto Blog Engine settings.' };
  }

  try {
    const current = BlogContentStore.loadConfig();
    const updated = {
      ...current,
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(typeof patch.requireApproval === 'boolean' ? { requireApproval: patch.requireApproval } : {}),
    };
    BlogContentStore.saveConfig(updated);
    return { success: true, config: updated };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save blog.config.json (read-only filesystem on serverless deploy).' };
  }
}
