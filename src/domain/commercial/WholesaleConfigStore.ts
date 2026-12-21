import fs from 'fs';
import path from 'path';
import {
  WholesaleConfig,
  WholesaleOverrideRule,
  WholesalePricingService,
} from '@/domain/commercial/WholesalePricingService';

const SETTINGS_FILE = path.join(process.cwd(), 'data', 'wholesale-settings.json');
const INQUIRIES_FILE = path.join(process.cwd(), 'data', 'wholesale-inquiries.json');

export interface WholesaleInquiryRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  company?: string;
  productInterest: string;
  estimatedQuantity: number;
  message: string;
  locale: string;
  status: 'NEW' | 'CONTACTED' | 'QUOTED' | 'CLOSED';
  createdAt: string;
}

let loadedSettings = false;
let loadedInquiries = false;
let inquiryCache: WholesaleInquiryRecord[] = [];

function applyEnvOverrides(config: WholesaleConfig): WholesaleConfig {
  const next = { ...config };
  const enabledEnv = process.env.WHOLESALE_ENABLED?.trim().toLowerCase();
  if (enabledEnv === 'false' || enabledEnv === '0') next.enabled = false;
  if (enabledEnv === 'true' || enabledEnv === '1') next.enabled = true;

  const moqEnv = Number(process.env.WHOLESALE_MOQ);
  if (Number.isInteger(moqEnv) && moqEnv >= 1) next.moq = moqEnv;

  const emailEnv = process.env.WHOLESALE_NOTIFICATION_EMAIL?.trim();
  if (emailEnv) next.notificationEmail = emailEnv;

  const waEnv = process.env.WHOLESALE_WHATSAPP?.trim();
  if (waEnv !== undefined && process.env.WHOLESALE_WHATSAPP !== undefined) {
    next.whatsappNumber = waEnv.replace(/[^\d]/g, '');
  }

  const stackSaleEnv = process.env.WHOLESALE_STACK_WITH_SALE?.trim().toLowerCase();
  if (stackSaleEnv === 'true' || stackSaleEnv === '1') next.stackWithSalePrice = true;

  const couponStackEnv = process.env.WHOLESALE_ALLOW_COUPON_STACKING?.trim().toLowerCase();
  if (couponStackEnv === 'true' || couponStackEnv === '1') next.allowCouponStacking = true;

  const countingEnv = process.env.WHOLESALE_TIER_COUNTING_MODE?.trim();
  if (countingEnv === 'wholeCart' || countingEnv === 'perCategory' || countingEnv === 'perProduct') {
    next.tierCountingMode = countingEnv;
  }

  return next;
}

export function ensureWholesaleConfigLoaded(): WholesaleConfig {
  if (!loadedSettings) {
    loadedSettings = true;
    try {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) as Partial<WholesaleConfig>;
      const normalized = WholesalePricingService.normalizeConfig(raw);
      WholesalePricingService.hydrate(applyEnvOverrides(normalized));
    } catch {
      WholesalePricingService.hydrate(applyEnvOverrides(WholesalePricingService.defaultConfig()));
    }
  }
  return WholesalePricingService.getConfig();
}

export function saveWholesaleConfig(patch: Partial<WholesaleConfig>): WholesaleConfig {
  const current = ensureWholesaleConfigLoaded();
  const merged = WholesalePricingService.normalizeConfig({
    ...current,
    ...patch,
    categoryRules: patch.categoryRules ?? current.categoryRules,
    productOverrides: patch.productOverrides ?? current.productOverrides,
  });
  WholesalePricingService.hydrate(merged);
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(merged, null, 2));
  } catch {
    // Read-only filesystem fallback (serverless)
  }
  return merged;
}

export function setWholesaleProductOverride(slug: string, override: WholesaleOverrideRule | null): WholesaleConfig {
  const current = ensureWholesaleConfigLoaded();
  const productOverrides = { ...current.productOverrides };
  if (override === null) {
    delete productOverrides[slug];
  } else {
    productOverrides[slug] = override;
  }
  return saveWholesaleConfig({ productOverrides });
}

export function setWholesaleCategoryRule(categorySlug: string, rule: WholesaleOverrideRule | null): WholesaleConfig {
  const current = ensureWholesaleConfigLoaded();
  const categoryRules = { ...current.categoryRules };
  if (rule === null) {
    delete categoryRules[categorySlug];
  } else {
    categoryRules[categorySlug] = rule;
  }
  return saveWholesaleConfig({ categoryRules });
}

function ensureInquiriesLoaded(): void {
  if (loadedInquiries) return;
  loadedInquiries = true;
  try {
    const raw = JSON.parse(fs.readFileSync(INQUIRIES_FILE, 'utf8'));
    if (Array.isArray(raw)) inquiryCache = raw;
  } catch {
    inquiryCache = [];
  }
}

export function listWholesaleInquiries(): WholesaleInquiryRecord[] {
  ensureInquiriesLoaded();
  return [...inquiryCache].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function saveWholesaleInquiry(
  input: Omit<WholesaleInquiryRecord, 'id' | 'status' | 'createdAt'>
): WholesaleInquiryRecord {
  ensureInquiriesLoaded();
  const record: WholesaleInquiryRecord = {
    ...input,
    id: `wsq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    status: 'NEW',
    createdAt: new Date().toISOString(),
  };
  inquiryCache.unshift(record);
  try {
    fs.mkdirSync(path.dirname(INQUIRIES_FILE), { recursive: true });
    fs.writeFileSync(INQUIRIES_FILE, JSON.stringify(inquiryCache, null, 2));
  } catch {
    // Resilient memory fallback
  }
  return record;
}

export function updateWholesaleInquiryStatus(
  id: string,
  status: WholesaleInquiryRecord['status']
): WholesaleInquiryRecord | null {
  ensureInquiriesLoaded();
  const idx = inquiryCache.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  inquiryCache[idx] = { ...inquiryCache[idx], status };
  try {
    fs.mkdirSync(path.dirname(INQUIRIES_FILE), { recursive: true });
    fs.writeFileSync(INQUIRIES_FILE, JSON.stringify(inquiryCache, null, 2));
  } catch {
    // Resilient memory fallback
  }
  return inquiryCache[idx];
}
