'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Heart,
  ShoppingBag,
  Check,
  Truck,
  Plus,
  Minus,
  CheckCircle2,
  ChevronDown,
  Layers,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { NormalizedProduct, NormalizedVariant } from '@/types';
import { useCommerce } from '@/context/CommerceContext';
import CryptoDiscountNotice from '@/components/CryptoDiscountNotice';
import WhatsAppLink from '@/components/WhatsAppLink';
import { getDictionary } from '@/i18n';
import { applyCryptoDiscountCopy, calculateCryptoPaymentDiscount } from '@/domain/payments/CryptoPaymentDiscount';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';

interface ProductDetailClientProps {
  product: NormalizedProduct;
}

export default function ProductDetailClient({ product }: ProductDetailClientProps) {
  const { currency, addToCart, toggleWishlist, isWishlisted, formatMoney, locale, wholesaleConfig } = useCommerce();
  const dict = getDictionary(locale);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState<string>(
    product.variants[0]?.image || product.primaryImage,
  );
  const [isAdded, setIsAdded] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const selectedVariant: NormalizedVariant = product.variants[selectedVariantIndex] || product.variants[0];
  const baseUnitPrice = currency === 'EUR' ? selectedVariant.priceEUR : selectedVariant.priceGBP;
  const compareAt = currency === 'EUR' ? selectedVariant.compareAtEUR : selectedVariant.compareAtGBP;
  const wishlisted = isWishlisted(selectedVariant.id);

  const pricingInput = {
    id: product.id,
    slug: product.slug,
    categorySlug: product.categorySlug,
    unitPriceMinor: baseUnitPrice,
    stockLevel: selectedVariant.stockLevel,
  };

  const isBulkEligible = WholesalePricingService.isWholesaleEligible(pricingInput, wholesaleConfig);
  const tiers = WholesalePricingService.getTiers(pricingInput, currency, wholesaleConfig);
  const lineCalc = WholesalePricingService.getLineTotal(pricingInput, quantity, currency, wholesaleConfig);
  const nextTier = WholesalePricingService.getNextTier(pricingInput, quantity, currency, wholesaleConfig);

  const unitPrice = lineCalc.unitPrice;
  const lineTotal = lineCalc.lineTotal;
  const cryptoLineTotal = Math.max(0, lineTotal - calculateCryptoPaymentDiscount(lineTotal));

  const allImages = Array.from(new Set([selectedVariant.image, product.primaryImage, ...(product.galleryImages || [])])).filter(Boolean);

  const updateQuantitySafely = (nextQty: number) => {
    const clean = Math.max(1, Math.min(999, Math.floor(Number.isFinite(nextQty) ? nextQty : 1)));
    if (selectedVariant.stockLevel > 0 && clean > selectedVariant.stockLevel) {
      setStockError(
        `Requested ${clean} units exceeds available stock (${selectedVariant.stockLevel} in stock for ${selectedVariant.flavor}).`
      );
      setQuantity(selectedVariant.stockLevel);
      return;
    }
    setStockError(null);
    setQuantity(clean);
  };

  const handleAddToCart = () => {
    if (selectedVariant.stockStatus === 'OUT_OF_STOCK') return;
    if (selectedVariant.stockLevel > 0 && quantity > selectedVariant.stockLevel) {
      setStockError(`Only ${selectedVariant.stockLevel} units are available in stock.`);
      return;
    }
    addToCart(
      {
        id: selectedVariant.id,
        productId: product.id,
        productSlug: product.slug,
        categorySlug: product.categorySlug,
        name: product.name,
        flavor: selectedVariant.flavor,
        sku: selectedVariant.sku,
        unitPriceEUR: selectedVariant.priceEUR,
        unitPriceGBP: selectedVariant.priceGBP,
        image: selectedVariant.image || product.primaryImage,
        stockLevel: selectedVariant.stockLevel,
      },
      quantity
    );
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start pb-20 lg:pb-0">
        {/* Left: Gallery Column */}
        <div className="motion-rise lg:col-span-6 space-y-4">
          <div className="relative aspect-square bg-white rounded-2xl border border-[#E5E3DD] overflow-hidden p-8 flex items-center justify-center shadow-xs">
            <Image
              src={activeImage}
              alt={`${product.name} - ${selectedVariant.flavor}`}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-contain p-4 motion-safe:hover:scale-105 motion-safe:transition-transform motion-safe:duration-500"
              referrerPolicy="no-referrer"
            />

            <button
              onClick={() => toggleWishlist(selectedVariant.id)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className={`absolute top-4 right-4 p-3 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full border transition cursor-pointer ${
                wishlisted
                  ? 'bg-red-50 border-red-200 text-red-500'
                  : 'bg-white/90 border-[#E5E3DD] text-[#5C5852] hover:text-[#121212]'
              }`}
            >
              <Heart className={`w-5 h-5 ${wishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          {allImages.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {allImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImage(img)}
                  aria-label={`View product image ${idx + 1}`}
                  className={`relative w-16 h-16 rounded-lg bg-white border p-1 shrink-0 overflow-hidden transition cursor-pointer ${
                    activeImage === img ? 'border-[#4A5D4E] ring-2 ring-[#4A5D4E]/20' : 'border-[#E5E3DD] hover:border-[#121212]'
                  }`}
                >
                  <Image src={img} alt="Thumbnail" fill className="object-contain p-1" referrerPolicy="no-referrer" />
                </button>
              ))}
            </div>
          )}

          <div className="space-y-3 pt-2">
            <p className="text-sm text-[#5C5852] leading-relaxed font-normal">
              {product.headline}
            </p>
            <p className="text-sm text-[#5C5852] leading-relaxed">{product.description}</p>
            {selectedVariant.description && selectedVariant.description !== product.description && (
              <p className="text-sm text-[#5C5852] leading-relaxed">{selectedVariant.description}</p>
            )}
          </div>
        </div>

        {/* Right: Product Merchandising Column */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#4A5D4E] uppercase tracking-wider mb-1.5">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">&bull;</span>
              <span className="text-[#5C5852]">{selectedVariant.weightLabel}</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#121212] tracking-tight">
              {product.name}
            </h1>
          </div>

          {/* Price & Stock Display */}
          <div className="flex flex-wrap items-baseline gap-3 pt-2 border-t border-[#E5E3DD]" aria-live="polite">
            <span className="text-3xl font-bold text-[#121212] font-mono">
              {formatMoney(unitPrice)}
            </span>
            <span className="text-xs text-[#5C5852] font-medium">/ unit</span>
            {lineCalc.isWholesaleApplied ? (
              <>
                <span className="text-base text-[#8E8B85] line-through font-mono">
                  {formatMoney(baseUnitPrice)}
                </span>
                <span className="inline-flex items-center rounded-full bg-[#4A5D4E] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {lineCalc.tierLabel} &middot; {lineCalc.discountPercent}% OFF
                </span>
              </>
            ) : compareAt && compareAt > unitPrice ? (
              <span className="text-base text-[#8E8B85] line-through font-mono">
                {formatMoney(compareAt)}
              </span>
            ) : null}

            <div className="ml-auto text-xs font-medium">
              {selectedVariant.stockStatus === 'IN_STOCK' ? (
                <span className="text-[#4A5D4E] flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-4 h-4" /> In Stock ({selectedVariant.stockLevel} avail.) &bull; Dispatches 24h
                </span>
              ) : selectedVariant.stockStatus === 'LOW_STOCK' ? (
                <span className="text-amber-700 font-semibold">Low Stock &bull; Only {selectedVariant.stockLevel} left</span>
              ) : (
                <span className="text-neutral-500 font-semibold">Temporarily Allocated</span>
              )}
            </div>
          </div>

          <p className="text-xs font-medium text-amber-800" aria-live="polite">
            {dict.payment.cryptoDiscountPrice} {formatMoney(cryptoLineTotal)} ({quantity} {quantity === 1 ? 'unit' : 'units'}) &middot; {applyCryptoDiscountCopy(dict.payment.cryptoDiscountBadge)}
          </p>

          {/* Variant / Flavor Selection */}
          {product.variants.length > 1 && (
            <div className="space-y-2 pt-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="product-flavor" className="font-semibold text-[#121212]">
                  Flavor Selection: <strong className="text-[#4A5D4E]">{selectedVariant.flavor}</strong>
                </label>
                <span className="text-[#8E8B85] font-mono">SKU: {selectedVariant.sku}</span>
              </div>

              <div className="relative">
                <select
                  id="product-flavor"
                  value={selectedVariantIndex}
                  aria-label={`Select flavor for ${product.name}`}
                  onChange={(event) => {
                    const nextIndex = Number(event.target.value);
                    const nextVariant = product.variants[nextIndex];
                    setSelectedVariantIndex(nextIndex);
                    setStockError(null);
                    if (nextVariant?.image) {
                      setActiveImage(nextVariant.image);
                    }
                  }}
                  className="w-full min-h-[44px] appearance-none bg-[#FBFBF9] border border-[#E5E3DD] rounded-md pl-3 pr-9 py-2.5 text-xs text-[#121212] font-medium outline-none focus-visible:border-[#4A5D4E] cursor-pointer"
                >
                  {product.variants.map((variant, index) => (
                    <option key={variant.id} value={index}>
                      {variant.flavor}
                      {variant.stockStatus === 'LOW_STOCK' ? ' (Low Stock)' : ''}
                      {variant.stockStatus === 'OUT_OF_STOCK' ? ' (Unavailable)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8E8B85]"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          {/* Wholesale Tier Table & Stacked Mobile Cards */}
          {isBulkEligible && tiers.length > 1 && (
            <div className="rounded-xl border border-[#E5E3DD] bg-white p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#121212]">
                  <Layers className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
                  <span>{dict.wholesale.tierTableTitle}</span>
                </div>
                <span className="text-[11px] text-[#5C5852]">
                  MOQ for bulk: {lineCalc.moq} units
                </span>
              </div>

              {/* Desktop/Tablet Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E3DD] text-[#5C5852]">
                      <th scope="col" className="py-2 font-semibold">Tier</th>
                      <th scope="col" className="py-2 font-semibold">Quantity</th>
                      <th scope="col" className="py-2 font-semibold">Unit Price</th>
                      <th scope="col" className="py-2 text-right font-semibold">Savings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E3DD]/60">
                    {tiers.map((tier) => {
                      const isActive = tier.id === lineCalc.activeTier.id;
                      const rangeLabel = tier.maxQty ? `${tier.minQty}–${tier.maxQty}` : `${tier.minQty}+`;
                      return (
                        <tr
                          key={tier.id}
                          onClick={() => updateQuantitySafely(tier.minQty)}
                          className={`cursor-pointer transition ${
                            isActive ? 'bg-[#F0F4F1] font-semibold text-[#121212]' : 'hover:bg-[#FBFBF9] text-[#5C5852]'
                          }`}
                        >
                          <td className="py-2.5 pl-2">
                            <span className="inline-flex items-center gap-1.5">
                              {isActive && <span className="w-2 h-2 rounded-full bg-[#4A5D4E]" aria-hidden="true" />}
                              {tier.name}
                            </span>
                          </td>
                          <td className="py-2.5 font-mono">{rangeLabel}</td>
                          <td className="py-2.5 font-mono text-[#121212]">{formatMoney(tier.unitPriceMinor)}</td>
                          <td className="py-2.5 pr-2 text-right">
                            {tier.effectiveDiscountPercent > 0 ? (
                              <span className="inline-block rounded-full bg-[#4A5D4E]/15 px-2 py-0.5 text-[11px] font-semibold text-[#4A5D4E]">
                                Save {tier.effectiveDiscountPercent}%
                              </span>
                            ) : (
                              <span className="text-[#8E8B85]">Standard</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="grid grid-cols-2 gap-2 sm:hidden">
                {tiers.map((tier) => {
                  const isActive = tier.id === lineCalc.activeTier.id;
                  const rangeLabel = tier.maxQty ? `${tier.minQty}–${tier.maxQty}` : `${tier.minQty}+`;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => updateQuantitySafely(tier.minQty)}
                      className={`min-h-[44px] rounded-lg border p-2.5 text-left transition ${
                        isActive
                          ? 'border-[#4A5D4E] bg-[#F0F4F1] text-[#121212]'
                          : 'border-[#E5E3DD] bg-[#FBFBF9] text-[#5C5852]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>{tier.name}</span>
                        {tier.effectiveDiscountPercent > 0 && (
                          <span className="text-[#4A5D4E]">-{tier.effectiveDiscountPercent}%</span>
                        )}
                      </div>
                      <p className="font-mono text-xs font-bold text-[#121212] mt-0.5">{formatMoney(tier.unitPriceMinor)}</p>
                      <p className="text-[10px] text-[#5C5852]">{rangeLabel} units</p>
                    </button>
                  );
                })}
              </div>

              {/* Next-Tier Nudge & Live Savings */}
              <div
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FBFBF9] border border-[#E5E3DD] px-3 py-2 text-xs"
              >
                {nextTier ? (
                  <span className="text-[#121212]">
                    {dict.wholesale.addMoreNudge
                      .replace('{count}', String(nextTier.unitsNeeded))
                      .replace('{percent}', String(nextTier.potentialDiscountPercent))}{' '}
                    <span className="text-[#5C5852]">({formatMoney(nextTier.potentialUnitPrice)}/ea)</span>
                  </span>
                ) : (
                  <span className="font-semibold text-[#4A5D4E]">
                    {dict.wholesale.maxTierUnlocked.replace('{percent}', String(lineCalc.discountPercent))}
                  </span>
                )}
                {lineCalc.savingsTotal > 0 && (
                  <span className="font-mono font-semibold text-[#4A5D4E]">
                    Saving {formatMoney(lineCalc.savingsTotal)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                <Link
                  href={`/${locale}/wholesale#wholesale-inquiry`}
                  className="inline-flex items-center gap-1 font-semibold text-[#4A5D4E] hover:underline"
                >
                  {dict.wholesale.requestQuoteLink} <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
                {wholesaleConfig.countAcrossVariants && product.variants.length > 1 && (
                  <span className="text-[#5C5852]">Mix flavors in bag to reach tiers</span>
                )}
              </div>
            </div>
          )}

          {stockError && (
            <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{stockError}</span>
            </div>
          )}

          {/* Quantity and Add to Cart Section */}
          <div className="flex flex-col gap-3 border-t border-[#E5E3DD] pt-4 sm:flex-row sm:items-center">
            <div className="flex items-center border border-[#E5E3DD] rounded-lg bg-white overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => updateQuantitySafely(quantity - 1)}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#5C5852] hover:bg-[#F0F4F1] disabled:opacity-30 transition cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <label htmlFor="product-qty-input" className="sr-only">Quantity</label>
              <input
                id="product-qty-input"
                type="number"
                min={1}
                max={selectedVariant.stockLevel > 0 ? selectedVariant.stockLevel : 999}
                value={quantity}
                onChange={(e) => updateQuantitySafely(parseInt(e.target.value, 10))}
                className="w-14 min-h-[44px] font-mono text-sm font-semibold text-[#121212] text-center outline-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => updateQuantitySafely(quantity + 1)}
                aria-label="Increase quantity"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#5C5852] hover:bg-[#F0F4F1] transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={selectedVariant.stockStatus === 'OUT_OF_STOCK'}
                className={`flex-1 min-h-[44px] py-3.5 px-6 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm motion-safe:active:scale-[0.98] ${
                  isAdded
                    ? 'bg-emerald-600 text-white'
                    : selectedVariant.stockStatus === 'OUT_OF_STOCK'
                    ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                    : 'bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white'
                }`}
              >
                {isAdded ? (
                  <>
                    <Check className="w-4 h-4" /> Added to Shopping Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" /> Add to Bag &bull; {formatMoney(lineTotal)}
                  </>
                )}
              </button>
              <WhatsAppLink
                variant="button"
                message={`Hello, I have a question about ${product.name} (${selectedVariant.flavor}, qty ${quantity}).`}
                className="shrink-0 min-h-[44px]"
              />
            </div>
          </div>

          <CryptoDiscountNotice locale={locale} compact />

          <div className="p-3.5 rounded-xl bg-[#F0F4F1] border border-[#4A5D4E]/20 text-xs text-[#5C5852] flex items-center gap-3">
            <Truck className="w-4 h-4 text-[#4A5D4E] shrink-0" />
            <span>
              Orders over €300 receive <strong>Free European Express Shipping</strong>. Dispatched from NL, ES, DE, FR.
            </span>
          </div>

          <div className="pt-4 border-t border-[#E5E3DD] space-y-2 text-xs text-[#5C5852] leading-relaxed">
            <p>
              <strong className="text-[#121212]">Discreet dispatch:</strong> Orders leave in plain, odorless, tamper-evident outer cartons with no confectionery, brand, or botanical markings on the exterior.
            </p>
            <p>
              <strong className="text-[#121212]">Origin hubs:</strong> Netherlands, Spain, Germany, and France. Standard transit is 2–4 business days across continental Europe.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Add-to-Cart Bar reflecting live wholesale tier price */}
      <div
        className="lg:hidden fixed inset-x-0 z-30 border-t border-[#E5E3DD] bg-[#FBFBF9]/95 backdrop-blur-md px-4 py-2.5 shadow-[0_-4px_20px_rgba(18,18,18,0.08)]"
        style={{ bottom: 'calc(var(--mobile-bottom-nav-height, 4rem) + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-sm font-bold text-[#121212]">{formatMoney(lineTotal)}</span>
              <span className="text-[11px] text-[#5C5852]">({formatMoney(unitPrice)}/ea)</span>
            </div>
            {lineCalc.savingsTotal > 0 ? (
              <p className="text-[11px] font-semibold text-[#4A5D4E] truncate">
                {lineCalc.tierLabel} &middot; Save {formatMoney(lineCalc.savingsTotal)}
              </p>
            ) : (
              <p className="text-[11px] text-[#5C5852] truncate">
                Qty {quantity} &middot; {selectedVariant.flavor}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={selectedVariant.stockStatus === 'OUT_OF_STOCK'}
            className="min-h-[44px] px-4 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] disabled:bg-neutral-200 disabled:text-neutral-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{isAdded ? 'Added' : 'Add to Bag'}</span>
          </button>
        </div>
      </div>
    </>
  );
}
