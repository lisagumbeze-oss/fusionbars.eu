export type TopicIntent = 'commercial' | 'transactional' | 'informational' | 'navigational';

export type BlogContentType =
  | 'buying-guide'
  | 'how-to'
  | 'comparison'
  | 'where-to-buy'
  | 'explainer'
  | 'faq-guide'
  | 'product-spotlight';

export type TopicStatus =
  | 'queued'
  | 'scheduled'
  | 'drafting'
  | 'published'
  | 'quarantined'
  | 'needs-refresh'
  | 'archived';

export interface BlogAuthorProfile {
  name: string;
  role: string;
  url: string;
}

export interface BlogConfig {
  enabled: boolean;
  postsPerWeek: number;
  publishDays: string[];
  publishTime: string;
  timezone: string;
  generateLeadDays: number;
  requireApproval: boolean;
  minWords: number;
  maxWords: number;
  languages: string[];
  author: BlogAuthorProfile;
  llmProvider: string;
  llmModel: string;
  imageProvider: string;
  imageModel: string;
  searchProvider: string;
  maxPostsPerRun: number;
  weeklyTokenCap: number;
  weeklyImageCap: number;
  weeklyCostCapUsd: number;
  refreshAfterDays: number;
  aiDisclosure: boolean;
  weeklyMix: string[];
  editorialStandardsUrl: string;
}

export interface KeywordEntry {
  keyword: string;
  variants: string[];
  priority: number;
  intent: TopicIntent;
  target: string;
  source: string;
}

export interface KeywordRegistry {
  mode: 'provided' | 'discovered';
  sourceFile: string;
  updatedAt: string;
  excludedHomonyms?: string[];
  keywords: KeywordEntry[];
}

export interface TopicItem {
  id: string;
  keyword: string;
  secondaryKeywords: string[];
  intent: TopicIntent;
  contentType: BlogContentType;
  workingTitle: string;
  angle: string;
  questionsToAnswer: string[];
  targetPage: string;
  priority: number;
  status: TopicStatus;
  publishAt: string;
  url: string;
}

export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface BlogLinkRef {
  label: string;
  href: string;
}

export interface BlogSourceRef {
  label: string;
  url: string;
}

export interface BlogImageAsset {
  role: 'featured' | 'in-post';
  src: string;
  alt: string;
  width: number;
  height: number;
  caption?: string;
  aiGenerated: boolean;
  generator: string;
}

export interface AutomatedBlogPost {
  slug: string;
  topicId: string;
  kicker: string;
  title: string;
  metaDescription: string;
  summary: string;
  answer: string;
  date: string;
  isoPublishedAt: string;
  dateModified: string;
  locale: string;
  primaryKeyword: string;
  intent: TopicIntent;
  targetPage: string;
  readingMinutes: number;
  wordCount: number;
  sections: BlogSection[];
  faq: BlogFaqItem[];
  internalLinks: BlogLinkRef[];
  relatedPostLinks?: BlogLinkRef[];
  sources: BlogSourceRef[];
  featuredImage: BlogImageAsset;
  inPostImages: BlogImageAsset[];
  claimsToVerify: string[];
  author: BlogAuthorProfile;
}

export interface UnifiedNewsPost {
  slug: string;
  kicker: string;
  title: string;
  summary: string;
  answer: string;
  date: string;
  isoPublishedAt?: string;
  dateModified?: string;
  metaDescription?: string;
  primaryKeyword?: string;
  targetPage?: string;
  readingMinutes?: number;
  sections: BlogSection[];
  faq?: BlogFaqItem[];
  internalLinks?: BlogLinkRef[];
  relatedPostLinks?: BlogLinkRef[];
  sources?: BlogSourceRef[];
  featuredImage?: BlogImageAsset;
  inPostImages?: BlogImageAsset[];
  isAutomated: boolean;
}

export interface QualityGateResult {
  gate: string;
  passed: boolean;
  detail: string;
}

export interface QualityGateReport {
  passed: boolean;
  wordCount: number;
  keywordDensityPercent: number;
  maxSimilarity: number;
  gates: QualityGateResult[];
  failures: string[];
}

export interface CalendarEntry {
  week: number;
  date: string;
  topicId: string;
  topic: string;
  primaryKeyword: string;
  contentType: BlogContentType;
  intent: TopicIntent;
  targetPage: string;
  status: TopicStatus;
  url: string;
  wordCount?: number;
  gateStatus?: 'PASSED' | 'FAILED' | 'PENDING';
  gateFailures?: string[];
  images?: string[];
  promotionChecklist: string[];
}

export interface ImageManifestEntry {
  slug: string;
  src: string;
  role: 'featured' | 'in-post';
  generator: string;
  aiGenerated: boolean;
  prompt: string;
  alt: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface BlogRunSummary {
  runId: string;
  action: 'plan' | 'generate' | 'publish' | 'check' | 'unpublish';
  timestamp: string;
  dryRun: boolean;
  postsPublished: string[];
  postsQuarantined: Array<{ slug: string; reasons: string[] }>;
  tokensUsed: number;
  imagesGenerated: number;
  estimatedCostUsd: number;
  errors: string[];
}
