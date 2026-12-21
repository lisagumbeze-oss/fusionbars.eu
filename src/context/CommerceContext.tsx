'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { CurrencyCode, LocaleCode } from '../types';
import { MoneyEngine } from '../lib/money';
import { AdminOverrides, StoreOperationsSettings } from '@/domain/admin/AdminOverrides';
import {
  WholesaleConfig,
  WholesaleNextTierResult,
  WholesalePricingService,
} from '@/domain/commercial/WholesalePricingService';
import {
  SeasonalPromoEvaluation,
  SeasonalPromoService,
} from '@/domain/commercial/SeasonalPromoService';
import { GBP_LAUNCH_MODE } from '@/domain/launch/launch-policy';
import { trackWholesaleEvent } from '@/lib/analytics';

export interface CartItem {
  id: string; // variantId
  productId: string;
  productSlug: string;
  categorySlug?: string;
  name: string;
  flavor: string;
  sku: string;
  unitPriceEUR: number; // retail unit price in cents
  unitPriceGBP: number; // retail unit price in pence
  quantity: number;
  image: string;
  stockLevel?: number;
}

export interface PricedCartItem extends CartItem {
  retailUnitPrice: number;
  effectiveUnitPrice: number;
  lineTotal: number;
  retailLineTotal: number;
  wholesaleSavings: number;
  tierLabel: string;
  discountPercent: number;
  isWholesaleApplied: boolean;
  nextTier: WholesaleNextTierResult | null;
}

interface CommerceContextType {
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  locale: LocaleCode;
  setLocale: (l: LocaleCode) => void;
  cart: CartItem[];
  pricedCart: PricedCartItem[];
  wholesaleConfig: WholesaleConfig;
  cartCount: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (item: Omit<CartItem, 'quantity'>, qty?: number) => void;
  addManyToCart: (entries: Array<{ item: Omit<CartItem, 'quantity'>; quantity: number }>) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  removeFromCart: (variantId: string) => void;
  clearCart: () => void;
  wishlist: string[];
  toggleWishlist: (variantId: string) => void;
  isWishlisted: (variantId: string) => boolean;
  retailSubtotal: number;
  wholesaleSavingsTotal: number;
  seasonalPromo: SeasonalPromoEvaluation;
  freeShippingThreshold: number;
  subtotal: number; // in selected currency (after wholesale tier discounts)
  shippingCost: number; // in selected currency
  qualifiesForFreeShipping: boolean;
  amountNeededForFreeShipping: number;
  total: number;
  nextCartTierNudge: {
    productName: string;
    productSlug: string;
    unitsNeeded: number;
    potentialDiscountPercent: number;
  } | null;
  formatMoney: (centsOrPence: number) => string;
}

const CommerceContext = createContext<CommerceContextType | undefined>(undefined);

export function CommerceProvider({
  children,
  initialLocale = 'en',
  operations = null,
  wholesaleSettings = null,
}: {
  children: React.ReactNode;
  initialLocale?: LocaleCode;
  operations?: StoreOperationsSettings | null;
  wholesaleSettings?: WholesaleConfig | null;
}) {
  if (operations) AdminOverrides.hydrate(operations);
  if (wholesaleSettings) WholesalePricingService.hydrate(wholesaleSettings);
  const activeWholesaleConfig = wholesaleSettings || WholesalePricingService.getConfig();
  const [currency, setCurrencyState] = useState<CurrencyCode>('EUR');
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);

  // Persistent storage hydration
  useEffect(() => {
    try {
      const savedCurrency = localStorage.getItem('fusion_eu_currency') as CurrencyCode;
      if (savedCurrency === 'EUR' || (savedCurrency === 'GBP' && GBP_LAUNCH_MODE !== 'DISABLED_FOR_LAUNCH')) {
        setCurrencyState(savedCurrency);
      }
      const savedCart = localStorage.getItem('fusion_eu_cart');
      if (savedCart) {
        setCart(JSON.parse(savedCart));
      }
      const savedWishlist = localStorage.getItem('fusion_eu_wishlist');
      if (savedWishlist) {
        setWishlist(JSON.parse(savedWishlist));
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  const setCurrency = (c: CurrencyCode) => {
    if (c === 'GBP' && GBP_LAUNCH_MODE === 'DISABLED_FOR_LAUNCH') return;
    setCurrencyState(c);
    try {
      localStorage.setItem('fusion_eu_currency', c);
    } catch {}
  };

  const setLocale = (l: LocaleCode) => {
    setLocaleState(l);
  };

  const saveCart = (items: CartItem[]) => {
    setCart(items);
    try {
      localStorage.setItem('fusion_eu_cart', JSON.stringify(items));
    } catch {}
  };

  const addToCart = (item: Omit<CartItem, 'quantity'>, qty = 1) => {
    const safeQty = Math.max(1, Math.min(1000000, Math.floor(qty)));
    const existing = cart.find((i) => i.id === item.id);
    let updated: CartItem[];
    if (existing) {
      updated = cart.map((i) => (i.id === item.id ? { ...i, quantity: Math.min(1000000, i.quantity + safeQty) } : i));
    } else {
      updated = [...cart, { ...item, quantity: safeQty }];
    }
    saveCart(updated);
    setIsCartOpen(true);

    const retailUnit = currency === 'EUR' ? item.unitPriceEUR : item.unitPriceGBP;
    const combinedQty = updated
      .filter((entry) => activeWholesaleConfig.countAcrossVariants ? entry.productSlug === item.productSlug : entry.id === item.id)
      .reduce((sum, entry) => sum + entry.quantity, 0);
    const tierInfo = WholesalePricingService.getUnitPrice(
      {
        id: item.productId,
        slug: item.productSlug,
        categorySlug: item.categorySlug,
        unitPriceMinor: retailUnit,
      },
      combinedQty,
      currency,
      activeWholesaleConfig
    );
    if (tierInfo.isWholesaleApplied) {
      trackWholesaleEvent('bulk_add_to_cart', {
        productSlug: item.productSlug,
        variantId: item.id,
        quantity: safeQty,
        totalProductQty: combinedQty,
        tier: tierInfo.tierLabel,
        discountPercent: tierInfo.discountPercent,
      });
      trackWholesaleEvent('bulk_tier_reached', {
        productSlug: item.productSlug,
        tier: tierInfo.tierLabel,
        discountPercent: tierInfo.discountPercent,
      });
    }
  };

  const addManyToCart = (entries: Array<{ item: Omit<CartItem, 'quantity'>; quantity: number }>) => {
    if (!entries.length) return;
    let updated = [...cart];
    for (const { item, quantity } of entries) {
      const safeQty = Math.max(1, Math.min(1000000, Math.floor(quantity)));
      const existingIndex = updated.findIndex((i) => i.id === item.id);
      if (existingIndex >= 0) {
        const existing = updated[existingIndex];
        updated[existingIndex] = { ...existing, quantity: Math.min(1000000, existing.quantity + safeQty) };
      } else {
        updated.push({ ...item, quantity: safeQty });
      }
    }
    saveCart(updated);
    setIsCartOpen(true);
    const totalAddedUnits = entries.reduce((sum, entry) => sum + entry.quantity, 0);
    trackWholesaleEvent('bulk_add_to_cart', {
      source: 'bulk_order_builder',
      lineCount: entries.length,
      quantity: totalAddedUnits,
    });
  };

  const updateQuantity = (variantId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(variantId);
      return;
    }
    const updated = cart.map((i) => (i.id === variantId ? { ...i, quantity } : i));
    saveCart(updated);
  };

  const removeFromCart = (variantId: string) => {
    const updated = cart.filter((i) => i.id !== variantId);
    saveCart(updated);
  };

  const clearCart = () => {
    saveCart([]);
  };

  const toggleWishlist = (variantId: string) => {
    let updated: string[];
    if (wishlist.includes(variantId)) {
      updated = wishlist.filter((id) => id !== variantId);
    } else {
      updated = [...wishlist, variantId];
    }
    setWishlist(updated);
    try {
      localStorage.setItem('fusion_eu_wishlist', JSON.stringify(updated));
    } catch {}
  };

  const isWishlisted = (variantId: string) => wishlist.includes(variantId);

  // Authoritative Mathematical Constants
  const FREE_SHIPPING_EUR = 30000; // €300.00
  const FREE_SHIPPING_GBP = 26000; // £260.00
  const STANDARD_SHIPPING_EUR = 1500; // €15.00
  const STANDARD_SHIPPING_GBP = 1300; // £13.00

  const tierQtyResolver = WholesalePricingService.resolveTierQuantityMap(
    cart.map((it) => ({
      id: it.id,
      productSlug: it.productSlug,
      categorySlug: it.categorySlug,
      quantity: it.quantity,
    })),
    activeWholesaleConfig
  );

  const pricedCart: PricedCartItem[] = cart.map((it) => {
    const retailUnitPrice = currency === 'EUR' ? it.unitPriceEUR : it.unitPriceGBP;
    const tierQty = tierQtyResolver.getTierQty({
      id: it.id,
      productSlug: it.productSlug,
      categorySlug: it.categorySlug,
      quantity: it.quantity,
    });
    const productInput = {
      id: it.productId,
      slug: it.productSlug,
      categorySlug: it.categorySlug,
      unitPriceMinor: retailUnitPrice,
      stockLevel: it.stockLevel,
    };
    const unitInfo = WholesalePricingService.getUnitPrice(productInput, tierQty, currency, activeWholesaleConfig);
    const nextTier = WholesalePricingService.getNextTier(productInput, tierQty, currency, activeWholesaleConfig);
    const lineTotal = MoneyEngine.multiply(unitInfo.unitPrice, it.quantity);
    const retailLineTotal = MoneyEngine.multiply(retailUnitPrice, it.quantity);
    const wholesaleSavings = MoneyEngine.subtract(retailLineTotal, lineTotal);

    return {
      ...it,
      retailUnitPrice,
      effectiveUnitPrice: unitInfo.unitPrice,
      lineTotal,
      retailLineTotal,
      wholesaleSavings,
      tierLabel: unitInfo.tierLabel,
      discountPercent: unitInfo.discountPercent,
      isWholesaleApplied: unitInfo.isWholesaleApplied,
      nextTier,
    };
  });

  const retailSubtotal = pricedCart.reduce((acc, it) => MoneyEngine.add(acc, it.retailLineTotal), 0);
  const subtotal = pricedCart.reduce((acc, it) => MoneyEngine.add(acc, it.lineTotal), 0);
  const wholesaleSavingsTotal = MoneyEngine.subtract(retailSubtotal, subtotal);
  const nonWholesaleSubtotal = pricedCart.reduce(
    (acc, it) => (it.isWholesaleApplied ? acc : MoneyEngine.add(acc, it.lineTotal)),
    0
  );
  const seasonalPromo = SeasonalPromoService.evaluateSpendAndSave({
    eligibleSubtotal: nonWholesaleSubtotal,
    currency,
  });
  const subtotalAfterPromo = MoneyEngine.subtract(subtotal, seasonalPromo.discountAmount);

  const nextCartTierNudge = (() => {
    let best: { productName: string; productSlug: string; unitsNeeded: number; potentialDiscountPercent: number } | null = null;
    for (const item of pricedCart) {
      if (!item.nextTier) continue;
      if (!best || item.nextTier.unitsNeeded < best.unitsNeeded) {
        best = {
          productName: item.name,
          productSlug: item.productSlug,
          unitsNeeded: item.nextTier.unitsNeeded,
          potentialDiscountPercent: item.nextTier.potentialDiscountPercent,
        };
      }
    }
    return best;
  })();

  const baseThreshold = currency === 'EUR' ? FREE_SHIPPING_EUR : FREE_SHIPPING_GBP;
  const freeShippingThreshold = SeasonalPromoService.getFreeShippingThreshold(currency, baseThreshold);
  const qualifiesForFreeShipping = subtotalAfterPromo >= freeShippingThreshold;
  const shippingCost = cart.length === 0 ? 0 : qualifiesForFreeShipping ? 0 : (currency === 'EUR' ? STANDARD_SHIPPING_EUR : STANDARD_SHIPPING_GBP);
  const amountNeededForFreeShipping = Math.max(0, freeShippingThreshold - subtotalAfterPromo);
  const total = subtotalAfterPromo + shippingCost;
  const cartCount = cart.reduce((acc, it) => acc + it.quantity, 0);

  const formatMoney = (amount: number) => {
    return MoneyEngine.format(amount, currency, locale);
  };

  return (
    <CommerceContext.Provider
      value={{
        currency,
        setCurrency,
        locale,
        setLocale,
        cart,
        pricedCart,
        wholesaleConfig: activeWholesaleConfig,
        cartCount,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        addManyToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        isWishlisted,
        retailSubtotal,
        wholesaleSavingsTotal,
        seasonalPromo,
        freeShippingThreshold,
        subtotal,
        shippingCost,
        qualifiesForFreeShipping,
        amountNeededForFreeShipping,
        total,
        nextCartTierNudge,
        formatMoney,
      }}
    >
      {children}
    </CommerceContext.Provider>
  );
}

export function useCommerce() {
  const ctx = useContext(CommerceContext);
  if (!ctx) {
    throw new Error('useCommerce must be used within a CommerceProvider');
  }
  return ctx;
}
