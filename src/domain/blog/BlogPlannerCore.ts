import type {
  BlogConfig,
  BlogContentType,
  CalendarEntry,
  KeywordEntry,
  KeywordRegistry,
  TopicIntent,
  TopicItem,
} from './types';

interface BlueprintDef {
  contentType: BlogContentType;
  intent: TopicIntent;
  titleTemplate: (kw: string, label: string) => string;
  angleTemplate: (kw: string, target: string) => string;
  questions: (kw: string) => string[];
}

const COMMERCIAL_BLUEPRINTS: BlueprintDef[] = [
  {
    contentType: 'buying-guide',
    intent: 'commercial',
    titleTemplate: (kw) => `${capitalize(kw)} Buying Guide: Pricing, Flavours & Hub Dispatch`,
    angleTemplate: (kw, target) => `Compare single-unit, 10-bar tasting box, and automatic wholesale tier pricing for ${kw} linking cleanly to ${target}.`,
    questions: (kw) => [
      `What does a ${kw} cost in euros and pounds?`,
      `Which bulk discounts apply to ${kw} from 10 units?`,
      `Which European hub dispatches ${kw} orders?`,
    ],
  },
  {
    contentType: 'where-to-buy',
    intent: 'transactional',
    titleTemplate: (kw) => `Where to Order Authentic ${capitalize(kw)} in Europe`,
    angleTemplate: (kw, target) => `Explain official verification on fusionbars.eu, European country eligibility, payment rails, and checkout path to ${target}.`,
    questions: (kw) => [
      `How can buyers confirm authentic ${kw} on fusionbars.eu?`,
      `What is the minimum spend for SEPA bank transfer when ordering ${kw}?`,
      `How much does European courier shipping cost for ${kw}?`,
    ],
  },
  {
    contentType: 'product-spotlight',
    intent: 'commercial',
    titleTemplate: (kw) => `Inside the ${capitalize(kw)} Range: Belgian Couverture & Tiers`,
    angleTemplate: (kw, target) => `Spotlight real catalog flavours, packaging standards, and direct-to-bag links on ${target} using verified catalog SKUs.`,
    questions: (kw) => [
      `Which ingredients are stated for ${kw} in the European shop?`,
      `Can mixed flavours combine toward wholesale tiers on ${kw}?`,
      `Are stock quantities capped on ${kw} bulk orders?`,
    ],
  },
];

const INFORMATIONAL_BLUEPRINTS: BlueprintDef[] = [
  {
    contentType: 'how-to',
    intent: 'informational',
    titleTemplate: (kw) => `How to Store, Order & Inspect ${capitalize(kw)} Parcels in Europe`,
    angleTemplate: (kw) => `Step-by-step confectionery storage, discreet carton inspection, and the 7-day return procedure for ${kw}.`,
    questions: (kw) => [
      `How should ${kw} be stored after European delivery?`,
      `What should buyers check on the outer parcel for ${kw}?`,
      `Within how many days must damaged ${kw} deliveries be reported?`,
    ],
  },
  {
    contentType: 'explainer',
    intent: 'informational',
    titleTemplate: (kw) => `${capitalize(kw)} Explained: Couverture Chocolate, Pectin & Standards`,
    angleTemplate: (kw) => `Factual breakdown of Belgian couverture, cocoa butter, vegan fruit pectin, GMP, and ISO 17025 standards around ${kw}.`,
    questions: (kw) => [
      `What separates Belgian couverture ${kw} from compound coatings?`,
      `Which quality and lab standards apply to ${kw} batches?`,
      `Why does fusionbars.eu exclude palm oil and medical claims from ${kw}?`,
    ],
  },
];

const GUIDE_BLUEPRINTS: BlueprintDef[] = [
  {
    contentType: 'comparison',
    intent: 'informational',
    titleTemplate: (kw) => `${capitalize(kw)} Formats Compared: Single Bars, Gummies & 10-Bar Boxes`,
    angleTemplate: (kw) => `Side-by-side price per unit, wholesale breakdown, and dietary format table comparing ${kw} across shop formats.`,
    questions: (kw) => [
      `When does a 10-bar tasting box beat single ${kw} pricing?`,
      `How do fruit pectin gummies compare with Belgian chocolate ${kw}?`,
      `How does the 10% cryptocurrency discount apply across formats?`,
    ],
  },
  {
    contentType: 'faq-guide',
    intent: 'informational',
    titleTemplate: (kw) => `${capitalize(kw)} European Buyer FAQ: Payments, Hubs & Returns`,
    angleTemplate: (kw) => `Answer real customer desk questions about SEPA bank transfer, crypto checkout, country support, and refunds for ${kw}.`,
    questions: (kw) => [
      `Does ${kw} ship to Germany, Italy, Spain, and the United Kingdom?`,
      `Does the 10% crypto discount apply to shipping on ${kw}?`,
      `What is open vs capped stock on ${kw} checkout?`,
    ],
  },
];

function capitalize(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function slugifyTopic(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
}

const DAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

export function computePublishDates(startDate: Date, publishDays: string[], totalSlots: number): string[] {
  const targetWeekdays = new Set(publishDays.map((d) => DAY_INDEX[d]).filter((n) => n !== undefined));
  if (targetWeekdays.size === 0) targetWeekdays.add(1).add(3).add(5);
  const dates: string[] = [];
  const cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  while (dates.length < totalSlots) {
    if (targetWeekdays.has(cursor.getUTCDay())) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export class BlogPlannerCore {
  /**
   * Generates a balanced 12-week (36-topic) initial topic queue strictly from
   * `seo/keywords.json` without duplicate keyword+intent cannibalization.
   */
  static buildInitialTopics(
    registry: KeywordRegistry,
    config: Pick<BlogConfig, 'postsPerWeek' | 'publishDays'>,
    startDate: Date = new Date('2026-12-14T00:00:00.000Z'),
    weeks = 12
  ): TopicItem[] {
    const totalSlots = Math.max(1, weeks * config.postsPerWeek);
    const publishDates = computePublishDates(startDate, config.publishDays, totalSlots);
    const sortedKeywords = [...registry.keywords].sort((a, b) => a.priority - b.priority);
    if (sortedKeywords.length === 0) return [];

    const topics: TopicItem[] = [];
    const usedIds = new Set<string>();
    const poolBySlot: Array<{ slotKind: 'commercial' | 'informational' | 'guide'; kw: KeywordEntry; blueprint: BlueprintDef }> = [];

    const maxCycles = Math.ceil(totalSlots / sortedKeywords.length) + 2;
    for (let cycle = 0; cycle < maxCycles; cycle += 1) {
      for (const kw of sortedKeywords) {
        poolBySlot.push({
          slotKind: 'commercial',
          kw,
          blueprint: COMMERCIAL_BLUEPRINTS[cycle % COMMERCIAL_BLUEPRINTS.length],
        });
        poolBySlot.push({
          slotKind: 'informational',
          kw,
          blueprint: INFORMATIONAL_BLUEPRINTS[cycle % INFORMATIONAL_BLUEPRINTS.length],
        });
        poolBySlot.push({
          slotKind: 'guide',
          kw,
          blueprint: GUIDE_BLUEPRINTS[cycle % GUIDE_BLUEPRINTS.length],
        });
      }
    }

    const commercialQueue = poolBySlot.filter((p) => p.slotKind === 'commercial');
    const infoQueue = poolBySlot.filter((p) => p.slotKind === 'informational');
    const guideQueue = poolBySlot.filter((p) => p.slotKind === 'guide');

    const seenTitles = new Set<string>();

    for (let slot = 0; slot < totalSlots; slot += 1) {
      const slotMod = slot % 3;
      const sourceQueue = slotMod === 0 ? commercialQueue : slotMod === 1 ? infoQueue : guideQueue;
      let picked = sourceQueue.shift() || poolBySlot.shift()!;

      // Guarantee unique working title/slug even as cycles repeat
      let candidateTitle = picked.blueprint.titleTemplate(picked.kw.keyword, picked.kw.target);
      let suffixIndex = 2;
      while (seenTitles.has(candidateTitle.toLowerCase())) {
        const suffixLabels = ['EU Edition', 'Direct Dispatch Guide', 'Wholesale & Single Packs', '2026 Store Reference'];
        const extra = suffixLabels[(suffixIndex - 2) % suffixLabels.length];
        candidateTitle = `${picked.blueprint.titleTemplate(picked.kw.keyword, picked.kw.target)} (${extra}${suffixIndex > 5 ? ` ${suffixIndex}` : ''})`;
        suffixIndex += 1;
      }
      seenTitles.add(candidateTitle.toLowerCase());

      let slug = slugifyTopic(candidateTitle);
      let n = 2;
      while (usedIds.has(slug)) {
        slug = `${slugifyTopic(candidateTitle)}-${n}`;
        n += 1;
      }
      usedIds.add(slug);

      topics.push({
        id: `topic-${slug}`,
        keyword: picked.kw.keyword,
        secondaryKeywords: picked.kw.variants.slice(0, 3),
        intent: picked.blueprint.intent,
        contentType: picked.blueprint.contentType,
        workingTitle: candidateTitle,
        angle: picked.blueprint.angleTemplate(picked.kw.keyword, picked.kw.target),
        questionsToAnswer: picked.blueprint.questions(picked.kw.keyword),
        targetPage: picked.kw.target,
        priority: picked.kw.priority,
        status: slot < config.postsPerWeek ? 'scheduled' : 'queued',
        publishAt: publishDates[slot],
        url: `/en/news/${slug}`,
      });
    }

    return topics;
  }

  /**
   * Reconciles an updated keyword registry into the existing topic queue:
   * - Adds new keywords (inserting high-priority items ahead of lower-priority queued items)
   * - Keeps all published / drafting topics untouched
   * - Archives removed keywords' unpublished topics (never deleting published posts)
   */
  static reconcileKeywordQueue(
    existingQueue: TopicItem[],
    registry: KeywordRegistry,
    config: Pick<BlogConfig, 'postsPerWeek' | 'publishDays'>,
    now: Date = new Date('2026-12-14T00:00:00.000Z')
  ): {
    queue: TopicItem[];
    addedKeywords: string[];
    archivedKeywords: string[];
  } {
    const activeKeywordMap = new Map(registry.keywords.map((k) => [k.keyword.toLowerCase(), k]));
    const existingKeywords = new Set(existingQueue.map((t) => t.keyword.toLowerCase()));

    const addedKeywords: string[] = [];
    const archivedKeywordsSet = new Set<string>();

    const nextQueue: TopicItem[] = existingQueue.map((topic) => {
      const kwLower = topic.keyword.toLowerCase();
      if (!activeKeywordMap.has(kwLower) && (topic.status === 'queued' || topic.status === 'scheduled')) {
        archivedKeywordsSet.add(topic.keyword);
        return { ...topic, status: 'archived' };
      }
      return { ...topic };
    });

    const newEntries = registry.keywords.filter((k) => !existingKeywords.has(k.keyword.toLowerCase()));
    if (newEntries.length > 0) {
      const newRegistry: KeywordRegistry = { ...registry, keywords: newEntries };
      const generated = this.buildInitialTopics(newRegistry, config, now, 1);
      for (const k of newEntries) addedKeywords.push(k.keyword);
      const existingIds = new Set(nextQueue.map((t) => t.id));
      for (const topic of generated) {
        if (!existingIds.has(topic.id)) {
          nextQueue.push({ ...topic, status: 'queued' });
          existingIds.add(topic.id);
        }
      }
    }

    // Re-sort active queued/scheduled items by priority while keeping published/quarantined/archived intact
    const active = nextQueue
      .filter((t) => t.status === 'queued' || t.status === 'scheduled')
      .sort((a, b) => a.priority - b.priority);
    const fixed = nextQueue.filter((t) => t.status !== 'queued' && t.status !== 'scheduled');

    const scheduleDates = computePublishDates(now, config.publishDays, active.length);
    const rescheduled = active.map((topic, idx) => ({
      ...topic,
      status: (idx < config.postsPerWeek ? 'scheduled' : 'queued') as TopicItem['status'],
      publishAt: scheduleDates[idx],
    }));

    return {
      queue: [...fixed, ...rescheduled],
      addedKeywords,
      archivedKeywords: [...archivedKeywordsSet],
    };
  }

  /**
   * Flags published posts older than `refreshAfterDays` as `needs-refresh`.
   */
  static flagStaleTopics(queue: TopicItem[], refreshAfterDays: number, asOf: Date = new Date()): TopicItem[] {
    const cutoffMs = refreshAfterDays * 86400 * 1000;
    return queue.map((topic) => {
      if (topic.status !== 'published') return topic;
      const publishedMs = new Date(`${topic.publishAt}T00:00:00.000Z`).getTime();
      if (!Number.isNaN(publishedMs) && asOf.getTime() - publishedMs > cutoffMs) {
        return { ...topic, status: 'needs-refresh' };
      }
      return topic;
    });
  }

  static buildCalendarEntries(queue: TopicItem[], config: Pick<BlogConfig, 'postsPerWeek'>): CalendarEntry[] {
    const active = queue
      .filter((t) => t.status !== 'archived')
      .sort((a, b) => a.publishAt.localeCompare(b.publishAt));

    return active.map((topic, idx) => ({
      week: Math.floor(idx / Math.max(1, config.postsPerWeek)) + 1,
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
  }
}
