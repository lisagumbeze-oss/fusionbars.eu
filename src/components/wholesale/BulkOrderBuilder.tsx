'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  Truck,
  Sparkles,
} from 'lucide-react';
import { NormalizedProduct, NormalizedVariant } from '@/types';
import { useCommerce } from '@/context/CommerceContext';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { MoneyEngine } from '@/lib/money';

interface BuilderRow {
  key: string;
  product: NormalizedProduct;
  variant: NormalizedVariant;
}

interface BulkOrderBuilderProps {
  products: NormalizedProduct[];
  categories: Array<{ name: string; slug: string }>;
}

export default function BulkOrderBuilder({ products, categories }: BulkOrderBuilderProps) {
  const { currency, locale, wholesaleConfig, addManyToCart, formatMoney } = useCommerce();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  const allRows: BuilderRow[] = useMemo(() => {
    const rows: BuilderRow[] = [];
    for (const product of products) {
      for (const variant of product.variants) {
        if (
          !WholesalePricingService.isWholesaleEligible(
            { id: product.id, slug: product.slug, categorySlug: product.categorySlug, unitPriceMinor: variant.priceEUR },
            wholesaleConfig
          )
        ) {
          continue;
        }
        rows.push({
          key: variant.id,
          product,
          variant,
        });
      }
    }
    return rows;
  }, [products, wholesaleConfig]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter(({ product, variant }) => {
      if (selectedCategory !== 'all' && product.categorySlug !== selectedCategory) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        variant.flavor.toLowerCase().includes(q) ||
        variant.sku.toLowerCase().includes(q) ||
        product.categoryName.toLowerCase().includes(q)
      );
    });
  }, [allRows, search, selectedCategory]);

  const aggregatedProductQtys = useMemo(() => {
    const entries = allRows
      .map((row) => ({ productSlug: row.product.slug, quantity: quantities[row.key] || 0 }))
      .filter((entry) => entry.quantity > 0);
    return WholesalePricingService.aggregateProductQuantities(entries, wholesaleConfig);
  }, [allRows, quantities, wholesaleConfig]);

  const setRowQty = (variantId: string, stockLevel: number, nextRaw: number) => {
    const maxAllowed = stockLevel > 0 ? Math.min(999, stockLevel) : 999;
    const clean = Number.isFinite(nextRaw) ? Math.max(0, Math.min(maxAllowed, Math.floor(nextRaw))) : 0;
    setQuantities((prev) => {
      if (clean === 0) {
        const copy = { ...prev };
        delete copy[variantId];
        return copy;
      }
      return { ...prev, [variantId]: clean };
    });
  };

  const summary = useMemo(() => {
    let totalUnits = 0;
    let retailTotal = 0;
    let netTotal = 0;
    const selectedEntries: Array<{
      row: BuilderRow;
      qty: number;
      unitPrice: number;
      retailUnitPrice: number;
      lineTotal: number;
      savings: number;
      tierLabel: string;
      discountPercent: number;
    }> = [];

    for (const row of allRows) {
      const qty = quantities[row.key] || 0;
      if (qty <= 0) continue;
      const baseRetail = currency === 'EUR' ? row.variant.priceEUR : row.variant.priceGBP;
      const tierQty = wholesaleConfig.countAcrossVariants
        ? (aggregatedProductQtys.get(row.product.slug) || qty)
        : qty;
      const unitInfo = WholesalePricingService.getUnitPrice(
        {
          id: row.product.id,
          slug: row.product.slug,
          categorySlug: row.product.categorySlug,
          unitPriceMinor: baseRetail,
          stockLevel: row.variant.stockLevel,
        },
        tierQty,
        currency,
        wholesaleConfig
      );
      const lineTotal = MoneyEngine.multiply(unitInfo.unitPrice, qty);
      const retailLine = MoneyEngine.multiply(baseRetail, qty);
      const savings = MoneyEngine.subtract(retailLine, lineTotal);

      totalUnits += qty;
      retailTotal = MoneyEngine.add(retailTotal, retailLine);
      netTotal = MoneyEngine.add(netTotal, lineTotal);

      selectedEntries.push({
        row,
        qty,
        unitPrice: unitInfo.unitPrice,
        retailUnitPrice: baseRetail,
        lineTotal,
        savings,
        tierLabel: unitInfo.tierLabel,
        discountPercent: unitInfo.discountPercent,
      });
    }

    const totalSavings = MoneyEngine.subtract(retailTotal, netTotal);
    const freeThreshold = currency === 'EUR' ? 30000 : 26000;
    return {
      totalUnits,
      retailTotal,
      netTotal,
      totalSavings,
      qualifiesFreeShipping: netTotal >= freeThreshold,
      remainingForFreeShipping: Math.max(0, freeThreshold - netTotal),
      selectedEntries,
    };
  }, [allRows, quantities, currency, wholesaleConfig, aggregatedProductQtys]);

  const handleApplyCsv = () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      setCsvStatus('Paste lines formatted as SKU,quantity (e.g. FUS-BAR-6G-BIRTHD,20).');
      return;
    }

    const bySku = new Map(allRows.map((row) => [row.variant.sku.toUpperCase(), row]));
    let matched = 0;
    const unmatched: string[] = [];
    const next = { ...quantities };

    for (const line of lines) {
      const parts = line.split(/[,;\t\s]+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length < 2) {
        unmatched.push(line);
        continue;
      }
      const sku = parts[0].toUpperCase();
      const qty = parseInt(parts[1], 10);
      const row = bySku.get(sku);
      if (!row || !Number.isInteger(qty) || qty <= 0 || row.variant.stockStatus === 'OUT_OF_STOCK') {
        unmatched.push(sku);
        continue;
      }
      const capped = row.variant.stockLevel > 0 ? Math.min(qty, row.variant.stockLevel) : Math.min(qty, 999);
      next[row.key] = capped;
      matched += 1;
    }

    setQuantities(next);
    setCsvStatus(
      `Loaded ${matched} SKU line(s).${unmatched.length ? ` Unmatched or unavailable: ${unmatched.slice(0, 5).join(', ')}` : ''}`
    );
  };

  const handleAddAll = () => {
    if (!summary.selectedEntries.length) return;
    addManyToCart(
      summary.selectedEntries.map(({ row, qty }) => ({
        item: {
          id: row.variant.id,
          productId: row.product.id,
          productSlug: row.product.slug,
          categorySlug: row.product.categorySlug,
          name: row.product.name,
          flavor: row.variant.flavor,
          sku: row.variant.sku,
          unitPriceEUR: row.variant.priceEUR,
          unitPriceGBP: row.variant.priceGBP,
          image: row.variant.image || row.product.primaryImage,
          stockLevel: row.variant.stockLevel,
        },
        quantity: qty,
      }))
    );
    setAddedBanner(`Added ${summary.totalUnits} units across ${summary.selectedEntries.length} line(s) to your bag.`);
    setTimeout(() => setAddedBanner(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="bg-white rounded-2xl border border-[#E5E3DD] p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E8B85] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <label htmlFor="bulk-builder-search" className="sr-only">Search products or SKUs</label>
            <input
              id="bulk-builder-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product, flavor, or SKU (e.g. Birthday Cake, FUS-BAR...)"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#FBFBF9] border border-[#E5E3DD] rounded-lg outline-none focus:border-[#4A5D4E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="bulk-builder-category" className="sr-only">Filter by category</label>
            <select
              id="bulk-builder-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-[#FBFBF9] border border-[#E5E3DD] rounded-lg outline-none focus:border-[#4A5D4E]"
            >
              <option value="all">All Categories ({allRows.length} SKUs)</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowCsvImport((v) => !v)}
              aria-expanded={showCsvImport}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#E5E3DD] bg-white hover:bg-[#F0F4F1] text-xs font-semibold text-[#121212] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
              <span>Paste SKU / CSV</span>
            </button>
          </div>
        </div>

        {showCsvImport && (
          <div className="rounded-xl border border-[#E5E3DD] bg-[#FBFBF9] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="bulk-csv-input" className="text-xs font-semibold text-[#121212]">
                Quick-Add by SKU &amp; Quantity (one per line: <code className="font-mono">SKU,qty</code>)
              </label>
              <button
                type="button"
                onClick={() => setCsvText('FUS-BAR-6G-BIRTHD,10\nFUS-GUM-4G-BERRY,10')}
                className="text-[11px] font-semibold text-[#4A5D4E] hover:underline cursor-pointer"
              >
                Insert example
              </button>
            </div>
            <textarea
              id="bulk-csv-input"
              rows={3}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'FUS-BAR-6G-BIRTHD,20\nFUS-GUM-4G-BERRY,50'}
              className="w-full rounded-lg border border-[#E5E3DD] bg-white p-2.5 font-mono text-xs outline-none focus:border-[#4A5D4E]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleApplyCsv}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold cursor-pointer"
              >
                Apply SKUs to Order Sheet
              </button>
              {csvStatus && <p className="text-xs text-[#4A5D4E] font-medium">{csvStatus}</p>}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Product Matrix */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E5E3DD] overflow-hidden shadow-xs">
          {filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5C5852]">
              No matching wholesale SKUs found. Try clearing your search or category filter.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FBFBF9] border-b border-[#E5E3DD] text-[#5C5852]">
                    <tr>
                      <th scope="col" className="py-3 pl-4 pr-2 font-semibold">Product &amp; Variant</th>
                      <th scope="col" className="py-3 px-2 font-semibold">Stock</th>
                      <th scope="col" className="py-3 px-2 font-semibold">Unit Price</th>
                      <th scope="col" className="py-3 px-2 font-semibold">Quantity</th>
                      <th scope="col" className="py-3 pl-2 pr-4 text-right font-semibold">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E3DD]">
                    {filteredRows.map(({ key, product, variant }) => {
                      const qty = quantities[key] || 0;
                      const baseRetail = currency === 'EUR' ? variant.priceEUR : variant.priceGBP;
                      const tierQty = wholesaleConfig.countAcrossVariants
                        ? Math.max(qty, aggregatedProductQtys.get(product.slug) || 0)
                        : Math.max(1, qty);
                      const unitInfo = WholesalePricingService.getUnitPrice(
                        {
                          id: product.id,
                          slug: product.slug,
                          categorySlug: product.categorySlug,
                          unitPriceMinor: baseRetail,
                          stockLevel: variant.stockLevel,
                        },
                        Math.max(1, tierQty),
                        currency,
                        wholesaleConfig
                      );
                      const lineTotal = qty > 0 ? MoneyEngine.multiply(unitInfo.unitPrice, qty) : 0;
                      const outOfStock = variant.stockStatus === 'OUT_OF_STOCK' || variant.stockLevel <= 0;

                      return (
                        <tr key={key} className={qty > 0 ? 'bg-[#F0F4F1]/40' : 'hover:bg-[#FBFBF9]'}>
                          <td className="py-3 pl-4 pr-2">
                            <div className="flex items-center gap-3">
                              <div className="relative w-10 h-10 rounded border border-[#E5E3DD] bg-white shrink-0 overflow-hidden">
                                <Image
                                  src={variant.image || product.primaryImage}
                                  alt={product.name}
                                  fill
                                  sizes="40px"
                                  className="object-contain p-1"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div className="min-w-0">
                                <Link
                                  href={`/${locale}/products/${product.slug}`}
                                  className="font-semibold text-[#121212] hover:text-[#4A5D4E] line-clamp-1"
                                >
                                  {product.name}
                                </Link>
                                <p className="text-[11px] text-[#5C5852]">
                                  {variant.flavor} &bull; <span className="font-mono">{variant.sku}</span>
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2 font-mono text-[11px] text-[#5C5852]">
                            {outOfStock ? <span className="text-rose-700">Out</span> : variant.stockLevel}
                          </td>
                          <td className="py-3 px-2 font-mono">
                            <span className="font-bold text-[#121212] block">{formatMoney(unitInfo.unitPrice)}</span>
                            {unitInfo.isWholesaleApplied && (
                              <span className="text-[10px] font-semibold text-[#4A5D4E]">
                                {unitInfo.tierLabel} (-{unitInfo.discountPercent}%)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-1.5">
                              <div className="inline-flex items-center border border-[#E5E3DD] rounded-lg bg-white overflow-hidden">
                                <button
                                  type="button"
                                  disabled={outOfStock || qty <= 0}
                                  onClick={() => setRowQty(key, variant.stockLevel, qty - 1)}
                                  aria-label={`Decrease ${variant.flavor} quantity`}
                                  className="p-2 hover:bg-[#F0F4F1] disabled:opacity-30 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={variant.stockLevel > 0 ? variant.stockLevel : 999}
                                  disabled={outOfStock}
                                  value={qty || ''}
                                  placeholder="0"
                                  aria-label={`Quantity for ${product.name} - ${variant.flavor}`}
                                  onChange={(e) => setRowQty(key, variant.stockLevel, parseInt(e.target.value, 10))}
                                  className="w-12 text-center font-mono text-xs font-semibold outline-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => setRowQty(key, variant.stockLevel, qty + 1)}
                                  aria-label={`Increase ${variant.flavor} quantity`}
                                  className="p-2 hover:bg-[#F0F4F1] disabled:opacity-30 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={outOfStock}
                                onClick={() => setRowQty(key, variant.stockLevel, wholesaleConfig.moq)}
                                className="px-2 py-1 rounded border border-[#E5E3DD] text-[10px] font-semibold text-[#4A5D4E] hover:bg-[#F0F4F1] cursor-pointer"
                                title={`Set quantity to ${wholesaleConfig.moq}`}
                              >
                                {wholesaleConfig.moq}+
                              </button>
                            </div>
                          </td>
                          <td className="py-3 pl-2 pr-4 text-right font-mono font-bold text-[#121212]">
                            {qty > 0 ? formatMoney(lineTotal) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards (< md) */}
              <div className="md:hidden divide-y divide-[#E5E3DD]">
                {filteredRows.map(({ key, product, variant }) => {
                  const qty = quantities[key] || 0;
                  const baseRetail = currency === 'EUR' ? variant.priceEUR : variant.priceGBP;
                  const tierQty = wholesaleConfig.countAcrossVariants
                    ? Math.max(qty, aggregatedProductQtys.get(product.slug) || 0)
                    : Math.max(1, qty);
                  const unitInfo = WholesalePricingService.getUnitPrice(
                    {
                      id: product.id,
                      slug: product.slug,
                      categorySlug: product.categorySlug,
                      unitPriceMinor: baseRetail,
                      stockLevel: variant.stockLevel,
                    },
                    Math.max(1, tierQty),
                    currency,
                    wholesaleConfig
                  );
                  const lineTotal = qty > 0 ? MoneyEngine.multiply(unitInfo.unitPrice, qty) : 0;
                  const outOfStock = variant.stockStatus === 'OUT_OF_STOCK' || variant.stockLevel <= 0;

                  return (
                    <div key={key} className={`p-4 space-y-3 ${qty > 0 ? 'bg-[#F0F4F1]/40' : ''}`}>
                      <div className="flex items-start gap-3">
                        <div className="relative w-14 h-14 rounded-lg border border-[#E5E3DD] bg-white shrink-0 overflow-hidden">
                          <Image
                            src={variant.image || product.primaryImage}
                            alt={product.name}
                            fill
                            sizes="56px"
                            className="object-contain p-1"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link href={`/${locale}/products/${product.slug}`} className="text-sm font-bold text-[#121212] line-clamp-2">
                            {product.name}
                          </Link>
                          <p className="text-xs text-[#5C5852] mt-0.5">{variant.flavor}</p>
                          <p className="text-[11px] font-mono text-[#8E8B85]">{variant.sku} &middot; Stock: {variant.stockLevel}</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-sm font-bold text-[#121212]">{formatMoney(unitInfo.unitPrice)}</span>
                          <span className="text-[11px] text-[#5C5852]"> / ea</span>
                          {unitInfo.isWholesaleApplied && (
                            <span className="ml-1.5 text-[11px] font-semibold text-[#4A5D4E]">
                              (-{unitInfo.discountPercent}%)
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-sm font-bold text-[#121212]">
                          {qty > 0 ? formatMoney(lineTotal) : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#E5E3DD] rounded-lg bg-white overflow-hidden">
                          <button
                            type="button"
                            disabled={outOfStock || qty <= 0}
                            onClick={() => setRowQty(key, variant.stockLevel, qty - 1)}
                            aria-label={`Decrease ${variant.flavor} quantity`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F0F4F1] disabled:opacity-30"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={variant.stockLevel > 0 ? variant.stockLevel : 999}
                            disabled={outOfStock}
                            value={qty || ''}
                            placeholder="0"
                            aria-label={`Quantity for ${product.name} - ${variant.flavor}`}
                            onChange={(e) => setRowQty(key, variant.stockLevel, parseInt(e.target.value, 10))}
                            className="w-14 min-h-[44px] text-center font-mono text-sm font-semibold outline-none bg-transparent"
                          />
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => setRowQty(key, variant.stockLevel, qty + 1)}
                            aria-label={`Increase ${variant.flavor} quantity`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F0F4F1] disabled:opacity-30"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => setRowQty(key, variant.stockLevel, wholesaleConfig.moq)}
                          className="min-h-[44px] px-3 rounded-lg border border-[#E5E3DD] text-xs font-semibold text-[#4A5D4E] bg-white"
                        >
                          Set {wholesaleConfig.moq}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Running Order Summary */}
        <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-4">
          <div className="bg-white rounded-2xl border border-[#E5E3DD] p-5 sm:p-6 space-y-4 shadow-xs" aria-live="polite">
            <div className="flex items-center justify-between border-b border-[#E5E3DD] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#121212]">Bulk Order Summary</h3>
              <span className="font-mono text-xs font-semibold text-[#4A5D4E] bg-[#F0F4F1] px-2.5 py-1 rounded-full">
                {summary.totalUnits} units
              </span>
            </div>

            {summary.selectedEntries.length === 0 ? (
              <p className="text-xs text-[#5C5852] leading-relaxed">
                Enter quantities in the sheet or paste SKUs to preview live tier discounts, savings, and free shipping qualification.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto divide-y divide-[#E5E3DD]/60 pr-1 text-xs">
                {summary.selectedEntries.map(({ row, qty, lineTotal, discountPercent }) => (
                  <div key={row.key} className="pt-2 first:pt-0 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#121212] truncate">{row.product.name}</p>
                      <p className="text-[11px] text-[#5C5852]">
                        {row.variant.flavor} &times; {qty}
                        {discountPercent > 0 ? ` (-${discountPercent}%)` : ''}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#121212] shrink-0">{formatMoney(lineTotal)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[#E5E3DD] pt-3 space-y-2 text-xs text-[#5C5852]">
              <div className="flex justify-between">
                <span>Retail Value</span>
                <span className="font-mono">{formatMoney(summary.retailTotal)}</span>
              </div>
              {summary.totalSavings > 0 && (
                <div className="flex justify-between text-[#4A5D4E] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Wholesale Savings
                  </span>
                  <span className="font-mono">&minus;{formatMoney(summary.totalSavings)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#121212] border-t border-[#E5E3DD] pt-2">
                <span>Bulk Subtotal</span>
                <span className="font-mono text-[#4A5D4E]">{formatMoney(summary.netTotal)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F0F4F1] border border-[#4A5D4E]/20 p-3 text-xs text-[#121212] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#4A5D4E] shrink-0" aria-hidden="true" />
              {summary.qualifiesFreeShipping ? (
                <span className="font-semibold text-[#4A5D4E]">Free Standard European Courier unlocked</span>
              ) : (
                <span>
                  Add <strong>{formatMoney(summary.remainingForFreeShipping)}</strong> for free courier shipping
                </span>
              )}
            </div>

            {addedBanner && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{addedBanner}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleAddAll}
              disabled={summary.selectedEntries.length === 0}
              className="w-full min-h-[44px] py-3 px-4 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] disabled:bg-neutral-200 disabled:text-neutral-400 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>
                Add all to cart {summary.totalUnits > 0 ? `(${summary.totalUnits} units · ${formatMoney(summary.netTotal)})` : ''}
              </span>
            </button>

            {summary.totalUnits > 0 && (
              <button
                type="button"
                onClick={() => setQuantities({})}
                className="w-full py-1.5 text-center text-xs text-[#5C5852] hover:text-[#121212] cursor-pointer"
              >
                Clear quantities
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
