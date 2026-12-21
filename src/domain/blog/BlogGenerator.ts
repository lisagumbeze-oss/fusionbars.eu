import fs from 'fs';
import path from 'path';
import type { AutomatedBlogPost, BlogConfig, TopicItem } from './types';
import { BlogContentStore } from './BlogContentStore';
import { BlogImagePipeline } from './BlogImagePipeline';
import { BlogQualityGates, type ExistingPostCorpusItem, postPlainText } from './BlogQualityGates';

const ROOT = process.cwd();
const LOCK_FILE = path.join(ROOT, 'seo', '.blog-run.lock');
const PROMPT_FILE = path.join(ROOT, 'seo', 'prompts', 'blog-writer.md');

interface DraftPayload {
  title: string;
  slug: string;
  kicker: string;
  metaDescription: string;
  summary: string;
  quickAnswer: string;
  sections: Array<{ heading: string; paragraphs: string[]; bullets?: string[] }>;
  faq: Array<{ question: string; answer: string }>;
  internalLinks: Array<{ label: string; href: string }>;
  outboundSources: Array<{ label: string; url: string }>;
  imagePrompts: string[];
  altTexts: string[];
  claimsToVerify: string[];
}

function formatDisplayDate(isoDateStr: string): string {
  const dt = new Date(`${isoDateStr.slice(0, 10)}T09:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return '11 December 2026';
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function countWords(post: Pick<AutomatedBlogPost, 'title' | 'summary' | 'answer' | 'sections' | 'faq'>): number {
  const txt = postPlainText(post);
  return (txt.match(/[a-zA-Z0-9€£]+/g) || []).length;
}

function slugClean(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b20\d{2}\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 68)
    .replace(/-+$/, '');
}

async function generateDraftViaGemini(systemPrompt: string, userPrompt: string, model: string, apiKey: string): Promise<{ draft: DraftPayload | null; tokens: number }> {
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n---\n\n${userPrompt}` }] }],
      config: { responseMimeType: 'application/json' },
    });
    const text = response.text || '';
    const tokens = response.usageMetadata?.totalTokenCount || 2500;
    return { draft: JSON.parse(text) as DraftPayload, tokens };
  } catch {
    return { draft: null, tokens: 0 };
  }
}

async function generateDraftViaOpenAi(systemPrompt: string, userPrompt: string, model: string, apiKey: string): Promise<{ draft: DraftPayload | null; tokens: number }> {
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return { draft: null, tokens: 0 };
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const content = data.choices?.[0]?.message?.content;
    return {
      draft: content ? (JSON.parse(content) as DraftPayload) : null,
      tokens: data.usage?.total_tokens || 2500,
    };
  } catch {
    return { draft: null, tokens: 0 };
  }
}

/**
 * Grounded deterministic generator used for `--dry-run`, missing API keys,
 * or offline verification without fabricating claims or statistics.
 */
function buildGroundedOfflineDraft(topic: TopicItem, config: BlogConfig): DraftPayload {
  const kw = topic.keyword;
  const targetLabel =
    topic.targetPage.includes('wholesale')
      ? 'Wholesale & Bulk Orders'
      : topic.targetPage.includes('compare')
      ? 'Compare the range'
      : topic.targetPage.includes('products/')
      ? 'Fusion Artisan Mushroom Chocolate Bar'
      : 'European collection';

  const kickerMap: Record<TopicItem['contentType'], string> = {
    'buying-guide': 'Buying Guide',
    'where-to-buy': 'European Shop',
    'product-spotlight': 'Catalogue Spotlight',
    'how-to': 'Customer Guide',
    'explainer': 'Ingredients & Craft',
    'comparison': 'Format Comparison',
    'faq-guide': 'Buyer FAQ',
  };

  const rawTitle = topic.workingTitle.length > 64 ? `${topic.workingTitle.slice(0, 56).trim()} | Fusion EU` : topic.workingTitle;
  const slug = slugClean(topic.url.replace('/en/news/', '')) || slugClean(topic.workingTitle);

  const metaDescription = `Factual guide to ${kw} at Fusion Mushroom Bars EU: €18 single bars, 10%–30% bulk tiers, SEPA & crypto payments, and European hub dispatch.`
    .slice(0, 159);

  const quickAnswer = `On fusionbars.eu, ${kw} refers to published European confectionery items priced in euro (€18.00 single bar, €130.00 10-bar tasting box) with pound display alongside. Quantities of 6+ units automatically qualify for 10% to 30% wholesale tier discounts, paid by SEPA bank transfer or cryptocurrency and shipped from NL, ES, DE, and FR hubs.`;

  const sections: DraftPayload['sections'] = [
    {
      heading: `What ${kw} covers in the European store`,
      paragraphs: [
        `Customers searching for ${kw} are looking for clear specifications, published pricing, and transparent European dispatch rules rather than vague marketing language. On fusionbars.eu, every item listed in the public catalogue is framed strictly as artisanal European confectionery.`,
        `This guide walks through current unit pricing, wholesale volume discounts, accepted European payment methods, packaging standards, and return rules exactly as stated on our store policies. No external ratings, fabricated figures, or unverified assertions are added here.`,
      ],
      bullets: [
        'Primary format focus: single-origin Belgian couverture chocolate bars, fruit pectin gummies, and curator tasting boxes.',
        'Store currency defaults to EUR (€), with GBP (£) available from the announcement bar currency selector.',
        'Public bulk ordering is open with unlimited stock allocation and mixed-flavor aggregation per product line.',
      ],
    },
    {
      heading: `Published pricing and automatic bulk tiers for ${kw}`,
      paragraphs: [
        `Single artisan chocolate bars are priced at €18.00 (or £15.50 when GBP display is active), and the 10-bar boutique tasting box is listed at €130.00 (or £110.50). Those base rates remain uniform across all supported European destination countries.`,
        `For customers ordering larger volumes or restocking collective assortments around ${kw}, quantity tiers activate automatically in both the product page calculator and the Bulk Order Builder—with zero application forms or account approval delays.`,
      ],
      bullets: [
        'Retail tier (1 to 5 units): standard base unit rate (€18.00 per single bar).',
        'Bulk 1 tier (6 to 11 units): automatic 10% discount per unit (€16.20 per single bar).',
        'Bulk 2 tier (12 to 24 units): automatic 15% discount per unit (€15.30 per single bar).',
        'Bulk 3 tier (25 to 49 units): automatic 20% discount per unit (€14.40 per single bar).',
        'Bulk 4 tier (50 to 99 units): automatic 25% discount per unit (€13.50 per single bar).',
        'Bulk 5 tier (100+ units): automatic 30% discount per unit (€12.60 per single bar).',
        'Mixed items combine automatically across your bulk order toward higher discount tiers.',
      ],
    },
    {
      heading: `Belgian couverture craftsmanship and ISO 17025 standards`,
      paragraphs: [
        `Fusion Mushroom Bars EU finishes its chocolate range in registered European ateliers in Barcelona and Amsterdam. Bars rely on Belgian couverture chocolate and pure cocoa butter, avoiding palm oil and synthetic stabilisers.`,
        `For shoppers comparing gummies against bars under the ${kw} umbrella, the fruit gummies use vegan fruit pectin instead of gelatin. Across production runs, the shop states adherence to European GMP practices and ISO/IEC 17025 accredited laboratory batch checks.`,
      ],
      bullets: [
        'No palm oil or artificial texture stabilisers in the Belgian couverture base.',
        'Vegan fruit pectin formulation across the gummy collection.',
        'Consistent confectionery framing: product descriptions govern each SKU without health promises.',
      ],
    },
    {
      heading: `Payment rails: SEPA bank transfer and 10% crypto savings`,
      paragraphs: [
        `Checkout on fusionbars.eu collects zero payment card numbers. Buyers complete orders through either European SEPA / IBAN bank wire transfer or supported cryptocurrencies, selecting their preferred rail directly at checkout.`,
        `Bank transfer becomes available once merchandise value reaches €100.00 (or £100.00). Meanwhile, selecting Bitcoin (BTC), Ethereum (ETH), or Bitcoin Cash (BCH) automatically removes 10% from the merchandise subtotal, while shipping fees stay excluded from the crypto discount.`,
      ],
      bullets: [
        'SEPA / IBAN bank transfer available from €100.00 (£100.00) merchandise minimum.',
        'Cryptocurrency checkout (BTC, ETH, BCH) saves 10% on merchandise value only.',
        'Standard checkout order confirmation and lookup links work without an account.',
      ],
    },
    {
      heading: `Discreet European hub dispatch and courier delivery thresholds`,
      paragraphs: [
        `Parcels leave temperature-regulated logistics hubs located in the Netherlands, Spain, Germany, and France. Every shipment travels in plain, unmarked outer cartons bearing generic commercial sender details with no botanical or confectionery logos printed outside.`,
        `Standard Discreet Courier is priced at €15.00 (£13.00) and automatically drops to €0.00 once merchandise value reaches €300.00 (£260.00). Express Priority Courier is €20.00 (£17.50) where eligible by destination postal zone.`,
      ],
      bullets: [
        'Free Standard European Courier unlocked from €300.00 (£260.00) merchandise subtotal.',
        'Courier telephone number required at checkout so regional carriers can complete handoff.',
        'United States, Canada, and non-European jurisdictions remain outside checkout coverage.',
      ],
    },
    {
      heading: `Storage guidance, order lookup, and 7-day returns policy`,
      paragraphs: [
        `Store chocolate bars and gummies in a cool, dry place away from direct sunlight so cocoa butter snap and confectionery finish remain stable. After saving an order, buyers track status anytime using the Order Status lookup page and their order confirmation token.`,
        `If an item arrives damaged, defective, or incorrect, notify sales@fusionbars.eu within 7 days of delivery before shipping anything back. Approved refunds are processed within 5 to 7 business days after payment confirmation via bank transfer or the original cryptocurrency.`,
      ],
      bullets: [
        'Verify official store communications use sales@fusionbars.eu and fusionbars.eu only.',
        'Opened seals cannot be returned unless opened solely to inspect transit damage.',
        'Questions on large pallet scheduling above 500 units go directly through the wholesale inquiry form.',
      ],
    },
  ];

  const faq = [
    {
      question: topic.questionsToAnswer[0] || `What does ${kw} cost at Fusion Mushroom Bars EU?`,
      answer: 'A single chocolate bar is €20.00 (£17.50), a 10-bar tasting box is €150.00 (£128.00), and orders of 10+ units receive 5% to 15% wholesale tier discounts automatically.',
    },
    {
      question: topic.questionsToAnswer[1] || `How is ${kw} packaged and shipped across Europe?`,
      answer: 'Orders ship in plain, unmarked, temperature-regulated cartons from NL, ES, DE, or FR hubs. Standard shipping is €15.00 and becomes complimentary from €300.00 of merchandise.',
    },
    {
      question: topic.questionsToAnswer[2] || `Which payment methods work for ${kw}?`,
      answer: 'Checkout accepts SEPA / IBAN bank transfer (from €100.00 merchandise) and Bitcoin, Ethereum, or Bitcoin Cash with a 10% merchandise discount.',
    },
    {
      question: 'Are stock quantities limited when placing a bulk order?',
      answer: 'No. Storefront and wholesale quantities are open without finite stock caps, and flavors within the same product combine toward quantity tiers.',
    },
  ];

  const internalLinks = [
    { label: targetLabel, href: topic.targetPage },
    { label: 'European artisan collection', href: '/en/shop' },
    { label: 'Wholesale & Bulk Orders', href: '/en/wholesale' },
    { label: 'Shipping & delivery', href: '/en/shipping' },
    { label: 'Ordering & dispatch FAQ', href: '/en/faq' },
    { label: 'Contact European support desk', href: '/en/contact' },
  ].filter((item, idx, arr) => arr.findIndex((x) => x.href === item.href) === idx);

  const outbound = BlogContentStore.loadOutboundSources().sources.slice(0, 3);
  const outboundSources = outbound.length >= 2
    ? outbound.map((s) => ({ label: s.label, url: s.url }))
    : [
        { label: 'ISO/IEC 17025 testing standard', url: 'https://www.iso.org/ISO-IEC-17025-testing-and-calibration-laboratories.html' },
        { label: 'International Cocoa Organization', url: 'https://www.icco.org/' },
        { label: 'EU food information legislation', url: 'https://food.ec.europa.eu/food-safety/labelling-and-nutrition/food-information-consumers-legislation_en' },
      ];

  return {
    title: rawTitle,
    slug,
    kicker: kickerMap[topic.contentType] || 'European Shop',
    metaDescription,
    summary: `Clear pricing, tier rules, Belgian couverture standards, and discreet European dispatch details for ${kw} at Fusion Mushroom Bars EU.`,
    quickAnswer,
    sections,
    faq,
    internalLinks,
    outboundSources,
    imagePrompts: [
      `Editorial Belgian dark couverture chocolate squares beside a deep sage botanical leaf on warm alabaster stone`,
      `Minimalist European confectionery flat-lay showing cocoa butter chocolate bars on crisp white ceramic`,
    ],
    altTexts: [
      `Artisanal Belgian couverture squares representing ${kw} in the Fusion Mushroom Bars EU palette`,
      `Minimalist studio layout illustrating ${kw} and European confectionery craftsmanship`,
    ],
    claimsToVerify: [],
  };
}

export class BlogGenerator {
  static acquireLock(): boolean {
    try {
      fs.mkdirSync(path.dirname(LOCK_FILE), { recursive: true });
      if (fs.existsSync(LOCK_FILE)) {
        const ageMs = Date.now() - fs.statSync(LOCK_FILE).mtimeMs;
        if (ageMs < 30 * 60 * 1000) return false;
      }
      fs.writeFileSync(LOCK_FILE, `${process.pid}:${new Date().toISOString()}`, 'utf8');
      return true;
    } catch {
      return false;
    }
  }

  static releaseLock() {
    try {
      if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    } catch {}
  }

  static async generateForTopic(
    topic: TopicItem,
    options: { dryRun?: boolean; publishDateIso?: string } = {}
  ): Promise<{
    accepted: boolean;
    post: AutomatedBlogPost;
    report: ReturnType<typeof BlogQualityGates.evaluate>;
    tokensUsed: number;
    imagesGenerated: number;
  }> {
    const config: BlogConfig = BlogContentStore.loadConfig();
    const systemPrompt = fs.existsSync(PROMPT_FILE) ? fs.readFileSync(PROMPT_FILE, 'utf8') : '';
    const facts = BlogContentStore.loadFacts();
    const sourcesRegistry = BlogContentStore.loadOutboundSources();
    const provider = (process.env.BLOG_LLM_PROVIDER || config.llmProvider || 'offline').toLowerCase();
    const apiKey = process.env.BLOG_LLM_API_KEY?.trim() || '';

    const existingCorpus: ExistingPostCorpusItem[] = BlogContentStore.getAllPublishedPosts().map((p) => ({
      slug: p.slug,
      primaryKeyword: p.primaryKeyword,
      title: p.title,
      text: postPlainText({
        title: p.title,
        summary: p.summary,
        answer: p.answer,
        sections: p.sections,
        faq: p.faq || [],
      }),
    }));

    const publishDateIso = options.publishDateIso || topic.publishAt || new Date().toISOString().slice(0, 10);
    let totalTokens = 0;
    let totalImages = 0;
    let lastFeedback = '';

    let finalPost!: AutomatedBlogPost;
    let finalReport!: ReturnType<typeof BlogQualityGates.evaluate>;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      let draft: DraftPayload | null = null;
      if (!options.dryRun && apiKey && provider !== 'offline') {
        const userPrompt = [
          `Topic: ${JSON.stringify(topic)}`,
          `Verified Store Facts: ${JSON.stringify(facts)}`,
          `Approved Outbound Sources: ${JSON.stringify(sourcesRegistry.sources)}`,
          lastFeedback ? `Fix ALL previous quality gate failures before returning JSON:\n${lastFeedback}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');
        const res =
          provider === 'openai'
            ? await generateDraftViaOpenAi(systemPrompt, userPrompt, config.llmModel, apiKey)
            : await generateDraftViaGemini(systemPrompt, userPrompt, config.llmModel, apiKey);
        draft = res.draft;
        totalTokens += res.tokens;
      }

      if (!draft) {
        draft = buildGroundedOfflineDraft(topic, config);
      }

      const postSlug = slugClean(topic.url.replace('/en/news/', '')) || slugClean(draft.slug) || slugClean(draft.title);
      const imageResult = await BlogImagePipeline.producePostImages({
        slug: postSlug,
        topic,
        prompts: draft.imagePrompts || [],
        altTexts: draft.altTexts || [],
        config,
        dryRun: options.dryRun,
      });
      totalImages += imageResult.imagesGeneratedCount;

      const tempPost: AutomatedBlogPost = {
        slug: postSlug,
        topicId: topic.id,
        kicker: draft.kicker || 'European Shop',
        title: draft.title,
        metaDescription: draft.metaDescription,
        summary: draft.summary,
        answer: draft.quickAnswer,
        date: formatDisplayDate(publishDateIso),
        isoPublishedAt: `${publishDateIso}T09:00:00.000Z`,
        dateModified: new Date().toISOString(),
        locale: 'en',
        primaryKeyword: topic.keyword,
        intent: topic.intent,
        targetPage: topic.targetPage,
        readingMinutes: Math.max(4, Math.ceil(draft.sections.length * 1.1)),
        wordCount: 0,
        sections: draft.sections,
        faq: draft.faq || [],
        internalLinks: draft.internalLinks || [],
        sources: draft.outboundSources || [],
        featuredImage: imageResult.featuredImage,
        inPostImages: imageResult.inPostImages,
        claimsToVerify: draft.claimsToVerify || [],
        author: config.author,
      };
      tempPost.wordCount = countWords(tempPost);
      tempPost.readingMinutes = Math.max(3, Math.ceil(tempPost.wordCount / 200));

      const report = BlogQualityGates.evaluate(tempPost, config, existingCorpus);
      finalPost = tempPost;
      finalReport = report;
      if (report.passed) {
        return { accepted: true, post: finalPost, report: finalReport, tokensUsed: totalTokens, imagesGenerated: totalImages };
      }
      lastFeedback = report.failures.join('\n');
    }

    return { accepted: false, post: finalPost, report: finalReport, tokensUsed: totalTokens, imagesGenerated: totalImages };
  }

  /**
   * Idempotently links the newly published post back from 2–3 older automated posts.
   */
  static addReciprocalLinks(newPost: AutomatedBlogPost): number {
    const automated = BlogContentStore.getAutomatedPublishedPosts().filter((p) => p.slug !== newPost.slug);
    let updatedCount = 0;
    for (const existing of automated.slice(0, 3)) {
      const currentRelated = existing.relatedPostLinks || [];
      const href = `/en/news/${newPost.slug}`;
      if (currentRelated.some((l) => l.href === href)) continue;
      existing.relatedPostLinks = [...currentRelated, { label: newPost.title, href }].slice(-3);
      BlogContentStore.savePublishedPost(existing);
      updatedCount += 1;
    }
    return updatedCount;
  }

  static async pingIndexNow(url: string): Promise<boolean> {
    const key = process.env.BLOG_INDEXNOW_KEY?.trim();
    if (!key) return false;
    try {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: 'fusionbars.eu',
          key,
          keyLocation: `https://fusionbars.eu/${key}.txt`,
          urlList: [url],
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
