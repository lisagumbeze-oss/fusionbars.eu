import { CurrencyCode, MinorUnits } from '@/types';
import { MoneyEngine } from '@/lib/money';

export interface SeasonalSpendTier {
  id: string;
  label: string;
  minSubtotalEUR: MinorUnits;
  minSubtotalGBP: MinorUnits;
  discountPercent: number;
}

export interface SeasonalPromoConfig {
  id: string;
  code: string;
  name: string;
  shortLabel: string;
  startsAtIso: string;
  endsAtIso: string;
  enabled: boolean;
  maxDiscountPercent: number;
  freeShippingThresholdEUR: MinorUnits;
  freeShippingThresholdGBP: MinorUnits;
  spendTiers: SeasonalSpendTier[];
  featuredGiftSlugs: string[];
}

export interface SeasonalPromoEvaluation {
  active: boolean;
  promoId: string | null;
  promoCode: string | null;
  promoName: string | null;
  discountPercent: number;
  discountAmount: MinorUnits;
  activeTier: SeasonalSpendTier | null;
  nextTier: SeasonalSpendTier | null;
  amountNeededForNextTier: MinorUnits;
}

export const DEFAULT_SEASONAL_PROMO: SeasonalPromoConfig = {
  id: 'winter-solstice-2026',
  code: 'WINTER26',
  name: 'Winter Solstice & Holiday Spend-and-Save',
  shortLabel: 'Winter Holiday Event',
  startsAtIso: '2026-12-21T00:00:00+01:00',
  endsAtIso: '2027-01-03T23:59:59+01:00',
  enabled: true,
  maxDiscountPercent: 20,
  freeShippingThresholdEUR: 24000, // €240.00 (down from €300.00)
  freeShippingThresholdGBP: 21000, // £210.00 (down from £260.00)
  spendTiers: [
    {
      id: 'winter-tier-1',
      label: '10% off retail items from €150 / £130',
      minSubtotalEUR: 15000,
      minSubtotalGBP: 13000,
      discountPercent: 10,
    },
    {
      id: 'winter-tier-2',
      label: '15% off retail items from €220 / £190',
      minSubtotalEUR: 22000,
      minSubtotalGBP: 19000,
      discountPercent: 15,
    },
  ],
  featuredGiftSlugs: ['fusion-10-bar-boutique-box', 'fusion-30-bar-connoisseur-box'],
};

let activeConfig: SeasonalPromoConfig = { ...DEFAULT_SEASONAL_PROMO };

export class SeasonalPromoService {
  static getConfig(): SeasonalPromoConfig {
    return activeConfig;
  }

  static setConfigForTests(patch: Partial<SeasonalPromoConfig>) {
    activeConfig = { ...DEFAULT_SEASONAL_PROMO, ...patch };
  }

  static resetForTests() {
    activeConfig = { ...DEFAULT_SEASONAL_PROMO };
  }

  static isKillSwitched(): boolean {
    if (typeof process !== 'undefined' && process.env?.SEASONAL_PROMO_ENABLED === 'false') {
      return true;
    }
    return !activeConfig.enabled;
  }

  static getActivePromo(now: Date = new Date()): SeasonalPromoConfig | null {
    if (this.isKillSwitched()) return null;
    const nowMs = now.getTime();
    const startMs = new Date(activeConfig.startsAtIso).getTime();
    const endMs = new Date(activeConfig.endsAtIso).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
    if (nowMs < startMs || nowMs > endMs) return null;
    return activeConfig;
  }

  static getFreeShippingThreshold(
    currency: CurrencyCode,
    defaultThreshold: MinorUnits,
    now: Date = new Date()
  ): MinorUnits {
    const promo = this.getActivePromo(now);
    if (!promo) return defaultThreshold;
    const promoThreshold =
      currency === 'GBP' ? promo.freeShippingThresholdGBP : promo.freeShippingThresholdEUR;
    return Math.min(defaultThreshold, promoThreshold);
  }

  static evaluateSpendAndSave(params: {
    eligibleSubtotal: MinorUnits;
    currency: CurrencyCode;
    now?: Date;
  }): SeasonalPromoEvaluation {
    const { eligibleSubtotal, currency, now = new Date() } = params;
    const promo = this.getActivePromo(now);
    if (!promo || eligibleSubtotal <= 0) {
      return {
        active: false,
        promoId: null,
        promoCode: null,
        promoName: null,
        discountPercent: 0,
        discountAmount: 0,
        activeTier: null,
        nextTier: null,
        amountNeededForNextTier: 0,
      };
    }

    const sorted = [...promo.spendTiers].sort((a, b) => {
      const minA = currency === 'GBP' ? a.minSubtotalGBP : a.minSubtotalEUR;
      const minB = currency === 'GBP' ? b.minSubtotalGBP : b.minSubtotalEUR;
      return minA - minB;
    });

    let activeTier: SeasonalSpendTier | null = null;
    let nextTier: SeasonalSpendTier | null = null;

    for (const tier of sorted) {
      const threshold = currency === 'GBP' ? tier.minSubtotalGBP : tier.minSubtotalEUR;
      if (eligibleSubtotal >= threshold) {
        activeTier = tier;
      } else if (!nextTier) {
        nextTier = tier;
      }
    }

    const rawPercent = activeTier ? activeTier.discountPercent : 0;
    const cappedPercent = Math.min(promo.maxDiscountPercent, Math.max(0, rawPercent));
    const discountAmount = cappedPercent > 0 ? MoneyEngine.applyPercentageDiscount(eligibleSubtotal, cappedPercent) : 0;
    const nextMin = nextTier ? (currency === 'GBP' ? nextTier.minSubtotalGBP : nextTier.minSubtotalEUR) : 0;

    return {
      active: true,
      promoId: promo.id,
      promoCode: promo.code,
      promoName: promo.name,
      discountPercent: cappedPercent,
      discountAmount,
      activeTier,
      nextTier,
      amountNeededForNextTier: nextTier ? Math.max(0, nextMin - eligibleSubtotal) : 0,
    };
  }
}
