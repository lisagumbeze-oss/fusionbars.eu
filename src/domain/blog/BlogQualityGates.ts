import type { AutomatedBlogPost, BlogConfig, QualityGateReport, QualityGateResult } from './types';

export interface ExistingPostCorpusItem {
  slug: string;
  primaryKeyword?: string;
  intent?: string;
  title: string;
  text: string;
}

const SENSITIVE_CLAIM_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(cure[sd]?|curing|treat[s]?|treating|prevent[s]?|prevention|heal[s]?|diagnos\w+)\b/i, reason: 'Medical or disease treatment/prevention claim' },
  { pattern: /\b(dosage|dose schedule|take \d+\s*(mg|g|grams|pieces|squares)|per day|twice daily|morning protocol|microdos(?:e|ing) schedule)\b/i, reason: 'Dosing or administration instruction' },
  { pattern: /\b(boosts?\s+immunity|improves?\s+memory|relieves?\s+(anxiety|depression|stress|pain)|clinical trial proof|fda approved)\b/i, reason: 'Unsubstantiated health or regulatory claim' },
  { pattern: /\b(legal advice|tax advice|financial advice|guaranteed return)\b/i, reason: 'Legal or financial advice assertion' },
];

const AI_CLICHE_PATTERNS: RegExp[] = [
  /in today['’]s fast-paced world/i,
  /\bdelve into\b/i,
  /\bunlock the secrets\b/i,
  /\bgame-changer\b/i,
  /\bin conclusion, it is clear that\b/i,
  /\bwhether you['’]re a seasoned pro or a beginner\b/i,
];

const BLOCKED_PRIVATE_LINK_RE = /\/(admin|cart|checkout|account|orders\/lookup|api)(\/|$)/i;

function extractWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9€£]+/g) || []).filter(Boolean);
}

export function postPlainText(post: Pick<AutomatedBlogPost, 'title' | 'summary' | 'answer' | 'sections' | 'faq'>): string {
  const parts: string[] = [post.title, post.summary, post.answer];
  for (const section of post.sections) {
    parts.push(section.heading, ...section.paragraphs, ...(section.bullets || []));
  }
  for (const item of post.faq || []) {
    parts.push(item.question, item.answer);
  }
  return parts.join(' ').trim();
}

function wordShingles(text: string, size = 4): Set<string> {
  const words = extractWords(text);
  const set = new Set<string>();
  if (words.length < size) return set;
  for (let i = 0; i <= words.length - size; i += 1) {
    set.add(words.slice(i, i + size).join(' '));
  }
  return set;
}

export function jaccardSimilarity(aText: string, bText: string): number {
  const a = wordShingles(aText);
  const b = wordShingles(bText);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const gram of a) {
    if (b.has(gram)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export class BlogQualityGates {
  static evaluate(
    post: AutomatedBlogPost,
    config: Pick<BlogConfig, 'minWords' | 'maxWords'>,
    existingCorpus: ExistingPostCorpusItem[],
    options: { approvedDomains?: string[]; excludedCompetitors?: string[]; isUrlReachable?: (url: string) => boolean } = {}
  ): QualityGateReport {
    const plainText = postPlainText(post);
    const words = extractWords(plainText);
    const wordCount = words.length;

    const kwLower = post.primaryKeyword.toLowerCase().trim();
    const kwWordCount = Math.max(1, extractWords(kwLower).length);
    const escapedKw = kwLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const kwMatches = kwLower ? (plainText.toLowerCase().match(new RegExp(`\\b${escapedKw}\\b`, 'g')) || []).length : 0;
    const keywordDensityPercent = wordCount > 0 ? Number((((kwMatches * kwWordCount) / wordCount) * 100).toFixed(2)) : 0;

    let maxSimilarity = 0;
    for (const existing of existingCorpus) {
      if (existing.slug === post.slug) continue;
      const sim = jaccardSimilarity(plainText, existing.text);
      if (sim > maxSimilarity) maxSimilarity = sim;
    }

    const gates: QualityGateResult[] = [];

    // 1. Relevance & intent
    const titleOrAnswerMentionsKw =
      post.title.toLowerCase().includes(kwLower) ||
      post.answer.toLowerCase().includes(kwLower) ||
      plainText.toLowerCase().includes(kwLower);
    gates.push({
      gate: 'Relevance & Intent',
      passed: Boolean(post.primaryKeyword && post.targetPage && titleOrAnswerMentionsKw),
      detail: titleOrAnswerMentionsKw
        ? `Primary keyword "${post.primaryKeyword}" addressed for intent "${post.intent}".`
        : `Post does not meaningfully address primary keyword "${post.primaryKeyword}".`,
    });

    // 2. Accuracy & grounding
    const hasUnverifiedClaims = Array.isArray(post.claimsToVerify) && post.claimsToVerify.length > 0;
    const inventsRatings = /\b\d(\.\d)?\s*\/\s*5\s*stars?\b|\bbased on \d+ customer reviews\b/i.test(plainText);
    gates.push({
      gate: 'Accuracy & Grounding',
      passed: !hasUnverifiedClaims && !inventsRatings,
      detail: hasUnverifiedClaims
        ? `Unverified claims remain: ${post.claimsToVerify.join('; ')}`
        : inventsRatings
        ? 'Detected unverified customer star rating claim.'
        : 'All claims grounded; claimsToVerify empty.',
    });

    // 3. Sensitive-claims detector
    const sensitiveHit = SENSITIVE_CLAIM_PATTERNS.find(({ pattern }) => pattern.test(plainText));
    gates.push({
      gate: 'Sensitive Claims Detector',
      passed: !sensitiveHit,
      detail: sensitiveHit ? sensitiveHit.reason : 'Zero prohibited medical, dosing, legal, or financial assertions.',
    });

    // 4. Originality
    gates.push({
      gate: 'Originality',
      passed: maxSimilarity < 0.45,
      detail: `Max 4-gram Jaccard similarity against existing posts: ${(maxSimilarity * 100).toFixed(1)}% (limit < 45%).`,
    });

    // 5. SEO checks
    const titleLen = post.title.trim().length;
    const metaLen = post.metaDescription.trim().length;
    const slugValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) && !/\b20\d{2}\b/.test(post.slug);
    const faqCount = post.faq?.length || 0;
    const uniqueFaqQuestions = new Set((post.faq || []).map((f) => f.question.trim().toLowerCase())).size;
    const seoReasons: string[] = [];
    if (titleLen < 25 || titleLen > 72) seoReasons.push(`title length ${titleLen} out of 25-72 range`);
    if (metaLen < 110 || metaLen > 165) seoReasons.push(`meta description length ${metaLen} out of 110-165 range`);
    if (!slugValid) seoReasons.push(`invalid or dated slug "${post.slug}"`);
    if (wordCount < config.minWords || wordCount > config.maxWords) {
      seoReasons.push(`word count ${wordCount} outside ${config.minWords}-${config.maxWords}`);
    }
    if (keywordDensityPercent > 3.5) seoReasons.push(`keyword density ${keywordDensityPercent}% > 3.5%`);
    if (post.sections.length < 4) seoReasons.push(`only ${post.sections.length} sections (need >= 4 H2 sections)`);
    if (faqCount < 3 || faqCount > 6 || uniqueFaqQuestions !== faqCount) {
      seoReasons.push(`FAQ must have 3-6 unique Q&As (got ${faqCount})`);
    }
    gates.push({
      gate: 'SEO Structure & Metadata',
      passed: seoReasons.length === 0,
      detail: seoReasons.length === 0 ? `Title ${titleLen}c, Meta ${metaLen}c, Words ${wordCount}, Density ${keywordDensityPercent}%.` : seoReasons.join('; '),
    });

    // 6. Links
    const internalLinks = post.internalLinks || [];
    const outbound = post.sources || [];
    const badInternal = internalLinks.find((l) => BLOCKED_PRIVATE_LINK_RE.test(l.href));
    const hasTargetPage = internalLinks.some((l) => l.href === post.targetPage || l.href.endsWith(post.targetPage));
    const badOutbound = outbound.find(
      (s) =>
        !s.url.startsWith('https://') ||
        (options.excludedCompetitors || []).some((comp) => s.url.includes(comp)) ||
        (options.isUrlReachable && !options.isUrlReachable(s.url))
    );
    const linkReasons: string[] = [];
    if (!hasTargetPage) linkReasons.push(`missing internal link to targetPage ${post.targetPage}`);
    if (badInternal) linkReasons.push(`forbidden link to private route ${badInternal.href}`);
    if (outbound.length < 2 || outbound.length > 3) linkReasons.push(`outbound source count ${outbound.length} must be 2-3`);
    if (badOutbound) linkReasons.push(`invalid or unreachable outbound source ${badOutbound.url}`);
    gates.push({
      gate: 'Internal & Outbound Links',
      passed: linkReasons.length === 0,
      detail: linkReasons.length === 0 ? `${internalLinks.length} internal links (target included) + ${outbound.length} HTTPS sources.` : linkReasons.join('; '),
    });

    // 7. Images
    const feat = post.featuredImage;
    const validFeat = Boolean(feat && feat.src && feat.alt.trim().length >= 8 && feat.width >= 1200 && feat.height >= 630);
    const validInPost = (post.inPostImages || []).every((img) => Boolean(img.src && img.alt.trim().length >= 8 && img.width > 0 && img.height > 0));
    gates.push({
      gate: 'Images & Accessibility',
      passed: validFeat && validInPost,
      detail: validFeat && validInPost ? `Featured ${feat.width}x${feat.height} + ${post.inPostImages.length} in-post image(s) with alt text.` : 'Missing featured 1200x630 image or descriptive alt text.',
    });

    // 8. Schema & technical
    const schemaValid = Boolean(post.title && post.summary && post.isoPublishedAt && post.author?.name && post.faq.length >= 3);
    gates.push({
      gate: 'Schema & Technical',
      passed: schemaValid,
      detail: schemaValid ? 'BlogPosting, BreadcrumbList, and FAQPage data complete.' : 'Incomplete fields for BlogPosting/FAQPage JSON-LD.',
    });

    // 9. Duplication & cannibalization
    const dupSlug = existingCorpus.some((e) => e.slug === post.slug);
    const dupIntent = existingCorpus.some(
      (e) =>
        e.primaryKeyword &&
        e.intent &&
        e.primaryKeyword.toLowerCase() === kwLower &&
        e.intent === post.intent
    );
    gates.push({
      gate: 'Duplication & Cannibalization',
      passed: !dupSlug && !dupIntent,
      detail: dupSlug
        ? `Duplicate slug "${post.slug}".`
        : dupIntent
        ? `Cannibalizing existing post for (${post.primaryKeyword}, ${post.intent}).`
        : 'Unique slug and distinct keyword+intent slot.',
    });

    // 10. Tone & language
    const cliche = AI_CLICHE_PATTERNS.find((re) => re.test(plainText));
    const wordCountOkAnswer = extractWords(post.answer).length >= 25;
    gates.push({
      gate: 'Tone & Answer-Readiness',
      passed: !cliche && wordCountOkAnswer,
      detail: cliche ? `Detected AI cliché phrase matching ${cliche}` : !wordCountOkAnswer ? 'Quick Answer block too short (<25 words).' : 'Clean shop-desk tone and answer-first structure.',
    });

    const failures = gates.filter((g) => !g.passed).map((g) => `[${g.gate}] ${g.detail}`);

    return {
      passed: failures.length === 0,
      wordCount,
      keywordDensityPercent,
      maxSimilarity: Number(maxSimilarity.toFixed(4)),
      gates,
      failures,
    };
  }
}
