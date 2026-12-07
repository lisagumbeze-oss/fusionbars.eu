'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Heart, ShoppingBag, Check, Plus, Minus, Tag } from 'lucide-react';
import { NormalizedProduct, NormalizedVariant } from '@/types';
import { useCommerce } from '../context/CommerceContext';
import { getDictionary } from '../i18n';
import { applyCryptoDiscountCopy, calculateCryptoPaymentDiscount } from '../domain/payments/CryptoPaymentDiscount';
import { WholesalePricingService } from '../domain/commercial/WholesalePricingService';
import WhatsAppLink from './WhatsAppLink';

interface ProductCardProps {
  product: NormalizedProduct;
  wholesaleFocus?: boolean;
}

export default function ProductCard({ product, wholesaleFocus = false }: ProductCardProps) {
  const { locale, currency, wholesaleConfig, addToCart, toggleWishlist, isWishlisted, formatMoney } = useCommerce();
  const dict = getDictionary(locale);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [quantity, setQuantity] = useState(wholesaleFocus ? Math.max(1, wholesaleConfig.moq) : 1);
  const [isHovered, setIsHovered] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const selectedVariant: NormalizedVariant = product.variants[selectedVariantIndex] || product.variants[0];
  const baseUnitPrice = currency === 'EUR' ? selectedVariant.priceEUR : selectedVariant.priceGBP;
  const compareAt = currency === 'EUR' ? selectedVariant.compareAtEUR : selectedVariant.compareAtGBP;

  const productPricingInput = {
    id: product.id,
    slug: product.slug,
    categorySlug: product.categorySlug,
    unitPriceMinor: baseUnitPrice,
    stockLevel: selectedVariant.stockLevel,
  };

  const isBulkEligible = WholesalePricingService.isWholesaleEligible(productPricingInput, wholesaleConfig);
  const maxDiscountPercent = WholesalePricingService.getMaxDiscountPercent(productPricingInput, wholesaleConfig);
  const fromUnitPrice = WholesalePricingService.getFromPrice(productPricingInput, currency, wholesaleConfig);
  const tierResult = WholesalePricingService.getUnitPrice(productPricingInput, quantity, currency, wholesaleConfig);

  const unitPrice = tierResult.unitPrice;
  const cryptoUnitPrice = Math.max(0, unitPrice - calculateCryptoPaymentDiscount(unitPrice));
  const displayImage = isHovered && product.hoverImage ? product.hoverImage : (selectedVariant.image || product.primaryImage);
  const wishlisted = isWishlisted(selectedVariant.id);

  const updateQty = (next: number) => {
    const clean = Math.max(1, Math.min(999, Math.floor(next || 1)));
    if (selectedVariant.stockLevel > 0 && clean > selectedVariant.stockLevel) {
      setStockError(`Only ${selectedVariant.stockLevel} in stock`);
      setQuantity(selectedVariant.stockLevel);
      return;
    }
    setStockError(null);
    setQuantity(clean);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (selectedVariant.stockLevel > 0 && quantity > selectedVariant.stockLevel) {
      setStockError(`Only ${selectedVariant.stockLevel} available`);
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
    setTimeout(() => setIsAdded(false), 1500);
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-[#E5E3DD] bg-white shadow-sm transition duration-300 hover:shadow-lg motion-safe:hover:-translate-y-1"
    >
      {/* Product Image Frame */}
      <Link
        href={`/${locale}/products/${product.slug}`}
        className="relative aspect-square w-full bg-[#FBFBF9] overflow-hidden flex items-center justify-center p-3 sm:p-6 border-b border-[#E5E3DD]/60"
      >
        <Image
          src={displayImage}
          alt={`${product.name} - ${selectedVariant.flavor}`}
          fill
          sizes="(max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
          className="object-contain p-2 sm:p-4 motion-safe:group-hover:scale-105 motion-safe:transition-transform motion-safe:duration-500"
          referrerPolicy="no-referrer"
        />

        {/* Bulk Discount Badge */}
        {isBulkEligible && maxDiscountPercent > 0 && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#4A5D4E] px-2.5 py-1 text-[10px] font-semibold text-white shadow-xs">
            <Tag className="w-3 h-3" aria-hidden="true" />
            <span>
              <span className="sm:hidden">{dict.wholesale.badge}</span>
              <span className="hidden sm:inline">
                Buy {wholesaleConfig.moq}+ &middot; Save up to {maxDiscountPercent}%
              </span>
            </span>
          </span>
        )}

        {/* Wishlist Button */}
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(selectedVariant.id);
          }}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-3 right-3 p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full border transition cursor-pointer ${
            wishlisted
              ? 'bg-red-50 border-red-200 text-red-500'
              : 'bg-white/90 border-[#E5E3DD] text-[#5C5852] hover:text-[#121212]'
          }`}
        >
          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Stock Status Label */}
        <div className="absolute bottom-3 left-3 text-[11px] font-medium text-[#5C5852] bg-white/90 px-2 py-0.5 rounded border border-[#E5E3DD] backdrop-blur-xs">
          {selectedVariant.stockStatus === 'IN_STOCK' ? (
            <span className="text-[#4A5D4E] font-semibold">
              <span className="sm:hidden">In Stock</span>
              <span className="hidden sm:inline">In Stock · EU Hubs</span>
            </span>
          ) : selectedVariant.stockStatus === 'LOW_STOCK' ? (
            <span className="text-amber-700 font-semibold">Low Stock</span>
          ) : (
            <span className="text-neutral-500 font-semibold">Reserved</span>
          )}
        </div>
      </Link>

      {/* Card Content Area */}
      <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between space-y-2 sm:space-y-3">
        <div>
          <Link
            href={`/${locale}/products/${product.slug}`}
            className="block font-serif text-sm sm:text-base font-bold text-[#121212] group-hover:text-[#4A5D4E] transition-colors line-clamp-2 sm:line-clamp-1"
          >
            {product.name}
          </Link>
        </div>

        {/* Variant Selector (if multi-variant) */}
        {product.variants.length > 1 && (
          <div className="pt-1">
            <label className="block text-[10px] uppercase font-bold text-[#8E8B85] tracking-wider mb-1">
              Select Flavor ({product.variants.length} Available):
            </label>
            <select
              value={selectedVariantIndex}
              onChange={(e) => {
                setSelectedVariantIndex(Number(e.target.value));
                setStockError(null);
              }}
              aria-label={`Select flavor for ${product.name}`}
              className="w-full min-h-[40px] text-xs bg-[#FBFBF9] border border-[#E5E3DD] text-[#121212] rounded-md px-2.5 py-1.5 outline-none font-medium focus:border-[#4A5D4E]"
            >
              {product.variants.map((v, i) => (
                <option key={v.id} value={i}>
                  {v.flavor} {v.stockStatus === 'LOW_STOCK' ? '(Low Stock)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Quick Quantity Stepper for Bulk Pricing */}
        {isBulkEligible && selectedVariant.stockStatus !== 'OUT_OF_STOCK' && (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <div className="inline-flex items-center border border-[#E5E3DD] rounded-lg bg-[#FBFBF9] overflow-hidden">
              <button
                type="button"
                onClick={() => updateQty(quantity - 1)}
                disabled={quantity <= 1}
                aria-label={`Decrease quantity for ${product.name}`}
                className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[#5C5852] hover:bg-[#F0F4F1] disabled:opacity-30 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={1}
                max={selectedVariant.stockLevel > 0 ? selectedVariant.stockLevel : 999}
                value={quantity}
                onChange={(e) => updateQty(parseInt(e.target.value, 10))}
                aria-label={`Quantity for ${product.name}`}
                className="w-10 text-center font-mono text-xs font-semibold text-[#121212] bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => updateQty(quantity + 1)}
                aria-label={`Increase quantity for ${product.name}`}
                className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[#5C5852] hover:bg-[#F0F4F1] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {tierResult.isWholesaleApplied ? (
              <span className="text-[11px] font-semibold text-[#4A5D4E] bg-[#F0F4F1] px-2 py-0.5 rounded-full">
                {tierResult.tierLabel} &minus;{tierResult.discountPercent}%
              </span>
            ) : (
              <button
                type="button"
                onClick={() => updateQty(wholesaleConfig.moq)}
                className="text-[11px] font-semibold text-[#4A5D4E] hover:underline cursor-pointer"
              >
                Try {wholesaleConfig.moq}+ bulk
              </button>
            )}
          </div>
        )}
        {stockError && (
          <p role="alert" className="text-[11px] font-medium text-amber-700">
            {stockError}
          </p>
        )}

        {/* Pricing & Quick Add Button */}
        <div className="pt-2 border-t border-[#E5E3DD]/60 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div aria-live="polite">
            {wholesaleFocus && isBulkEligible && quantity === 1 ? (
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="text-[11px] uppercase font-bold text-[#4A5D4E]">{dict.wholesale.fromLabel}</span>
                <span className="text-sm sm:text-base font-bold text-[#4A5D4E] font-mono">
                  {formatMoney(fromUnitPrice)}
                </span>
                <span className="text-xs text-[#8E8B85] line-through font-mono">
                  {formatMoney(baseUnitPrice)}
                </span>
              </div>
            ) : (
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-bold text-[#121212] font-mono">
                  {formatMoney(unitPrice)}
                </span>
                {tierResult.isWholesaleApplied ? (
                  <span className="text-xs text-[#8E8B85] line-through font-mono">
                    {formatMoney(baseUnitPrice)}
                  </span>
                ) : compareAt && compareAt > unitPrice ? (
                  <span className="text-xs text-[#8E8B85] line-through font-mono">
                    {formatMoney(compareAt)}
                  </span>
                ) : null}
              </div>
            )}
            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
              {applyCryptoDiscountCopy(dict.payment.cryptoDiscountPrice)} {formatMoney(cryptoUnitPrice)}
            </p>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              onClick={handleQuickAdd}
              disabled={selectedVariant.stockStatus === 'OUT_OF_STOCK'}
              className={`min-w-0 min-h-[44px] sm:min-h-[38px] flex-1 justify-center px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer motion-safe:active:scale-[0.98] sm:flex-none ${
                isAdded
                  ? 'bg-emerald-600 text-white'
                  : selectedVariant.stockStatus === 'OUT_OF_STOCK'
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                  : 'bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white'
              }`}
              aria-label={`Add ${quantity} of ${product.name} to cart`}
            >
              {isAdded ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Added
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5" /> {quantity > 1 ? `Add ${quantity}` : 'Add'}
                </>
              )}
            </button>
            <WhatsAppLink
              message={`Hello, I have a question about ${product.name}.`}
              className="h-11 w-11 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[#25D366]/40"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
