'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  ClipboardList,
  CheckCircle2,
  Truck,
  Sparkles,
  Download,
  Mail,
  FileSpreadsheet,
  X,
  ArrowRight,
} from 'lucide-react';
import { NormalizedProduct, NormalizedVariant } from '@/types';
import { useCommerce } from '@/context/CommerceContext';
import { WholesalePricingService } from '@/domain/commercial/WholesalePricingService';
import { isMinimumOrderMet, MINIMUM_ORDER_AMOUNT_MINOR } from '@/domain/payments/CryptoPaymentDiscount';
import { trackWholesaleEvent } from '@/lib/analytics';
import { MoneyEngine } from '@/lib/money';
import ContactChannelButtons from '@/components/contact/ContactChannelButtons';
import { getContactUiCopy } from '@/lib/contact-channels';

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
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currency, locale, wholesaleConfig, addManyToCart, formatMoney } = useCommerce();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);
  const [resumedToken, setResumedToken] = useState<string | null>(null);

  // Proforma invoice & buyer details state
  const [showBuyerDetails, setShowBuyerDetails] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [buyerVatId, setBuyerVatId] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [csvExportLoading, setCsvExportLoading] = useState(false);
  const [invoiceStatus, setInvoiceStatus] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  // Email modal state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailName, setEmailName] = useState('');
  const [emailCompany, setEmailCompany] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [emailCopyToStore, setEmailCopyToStore] = useState(
    Boolean(wholesaleConfig.invoiceSettings?.emailCopyToStoreDefault)
  );
  const [emailWebsiteTrap, setEmailWebsiteTrap] = useState('');
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [emailModalError, setEmailModalError] = useState<string | null>(null);
  const emailTriggerRef = useRef<HTMLButtonElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    const token = searchParams?.get('invoice');
    if (!token || resumedToken === token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/wholesale/invoice/resume?token=${encodeURIComponent(token)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.ok || !Array.isArray(data.lines)) return;
        const nextQty: Record<string, number> = {};
        for (const line of data.lines) {
          if (typeof line?.variantId === 'string' && Number.isInteger(line?.quantity) && line.quantity > 0) {
            nextQty[line.variantId] = Math.min(line.quantity, 1000000);
          }
        }
        setQuantities(nextQty);
        if (data.buyer) {
          if (data.buyer.name) setBuyerName(data.buyer.name);
          if (data.buyer.company) setBuyerCompany(data.buyer.company);
          if (data.buyer.vatId) setBuyerVatId(data.buyer.vatId);
          if (data.buyer.email) {
            setBuyerEmail(data.buyer.email);
            setEmailRecipient(data.buyer.email);
          }
          if (data.buyer.phone) setBuyerPhone(data.buyer.phone);
          if (data.buyer.note) setBuyerNote(data.buyer.note);
        }
        setResumedToken(token);
        setAddedBanner('Restored your saved Proforma Invoice selection.');
        trackWholesaleEvent('invoice_resume', { lineCount: data.lines.length });
      } catch {
        // Ignore invalid/expired token silently on load
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, resumedToken]);

  useEffect(() => {
    if (!emailModalOpen) return;
    const prevFocus = emailTriggerRef.current;
    const t = setTimeout(() => emailInputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmailModalOpen(false);
        prevFocus?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [emailModalOpen]);

  const tierQtyMap = useMemo(() => {
    const entries = allRows
      .map((row) => ({
        id: row.key,
        productSlug: row.product.slug,
        categorySlug: row.product.categorySlug,
        quantity: quantities[row.key] || 0,
      }))
      .filter((entry) => entry.quantity > 0);
    return WholesalePricingService.resolveTierQuantityMap(entries, wholesaleConfig);
  }, [allRows, quantities, wholesaleConfig]);

  const setRowQty = (variantId: string, nextRaw: number) => {
    const clean = Number.isFinite(nextRaw) ? Math.max(0, Math.min(1000000, Math.floor(nextRaw))) : 0;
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
      const tierQty = tierQtyMap.getTierQty({
        id: row.key,
        productSlug: row.product.slug,
        categorySlug: row.product.categorySlug,
        quantity: qty,
      });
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
  }, [allRows, quantities, currency, wholesaleConfig, tierQtyMap]);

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
      if (!row || !Number.isInteger(qty) || qty <= 0) {
        unmatched.push(sku);
        continue;
      }
      next[row.key] = Math.min(qty, 1000000);
      matched += 1;
    }

    setQuantities(next);
    setCsvStatus(
      `Loaded ${matched} SKU line(s).${unmatched.length ? ` Unmatched or unavailable: ${unmatched.slice(0, 5).join(', ')}` : ''}`
    );
  };

  const handleAddAll = (goToCheckout = false) => {
    if (!summary.selectedEntries.length) return;
    if (goToCheckout && !isMinimumOrderMet(summary.netTotal)) {
      setInvoiceError(`Minimum order for checkout is ${formatMoney(MINIMUM_ORDER_AMOUNT_MINOR)}.`);
      return;
    }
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
    if (goToCheckout) {
      if (resumedToken) {
        trackWholesaleEvent('invoice_to_checkout', { totalUnits: summary.totalUnits, currency });
      }
      router.push(`/${locale}/checkout`);
      return;
    }
    setAddedBanner(`Added ${summary.totalUnits} units across ${summary.selectedEntries.length} line(s) to your bag.`);
    setTimeout(() => setAddedBanner(null), 4000);
  };

  const buildInvoicePayload = (overrideBuyer?: Partial<{ name: string; company: string; email: string; note: string }>) => ({
    currency,
    locale,
    items: summary.selectedEntries.map(({ row, qty }) => ({
      variantId: row.variant.id,
      quantity: qty,
    })),
    buyer: {
      name: overrideBuyer?.name ?? buyerName,
      company: overrideBuyer?.company ?? buyerCompany,
      vatId: buyerVatId,
      email: overrideBuyer?.email ?? buyerEmail,
      phone: buyerPhone,
      note: overrideBuyer?.note ?? buyerNote,
    },
  });

  const handleDownloadPdf = async () => {
    if (summary.totalUnits < wholesaleConfig.moq || pdfLoading) return;
    setInvoiceError(null);
    setInvoiceStatus(null);
    setPdfLoading(true);
    trackWholesaleEvent('invoice_download_click', {
      totalUnits: summary.totalUnits,
      lineCount: summary.selectedEntries.length,
      currency,
    });
    try {
      const res = await fetch('/api/wholesale/invoice/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildInvoicePayload()),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Could not generate invoice PDF.');
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || 'fusionbars-proforma-invoice.pdf';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Fallback for iOS/Safari browsers ignoring download attribute on blob URLs
      if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) {
        window.open(url, '_blank', 'noopener');
      }
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setInvoiceStatus(`Proforma invoice ${filename.replace('.pdf', '')} downloaded.`);
      trackWholesaleEvent('invoice_generated', { filename, currency });
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Unable to download invoice.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!summary.selectedEntries.length || csvExportLoading) return;
    setInvoiceError(null);
    setCsvExportLoading(true);
    try {
      const res = await fetch('/api/wholesale/invoice/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency,
          locale,
          items: summary.selectedEntries.map(({ row, qty }) => ({
            variantId: row.variant.id,
            quantity: qty,
          })),
        }),
      });
      if (!res.ok) throw new Error('Could not export spreadsheet.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fusionbars-bulk-items.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Spreadsheet export failed.');
    } finally {
      setCsvExportLoading(false);
    }
  };

  const openEmailModal = () => {
    if (summary.totalUnits < wholesaleConfig.moq) return;
    setEmailRecipient((prev) => prev || buyerEmail);
    setEmailName((prev) => prev || buyerName);
    setEmailCompany((prev) => prev || buyerCompany);
    setEmailNote((prev) => prev || buyerNote);
    setEmailModalError(null);
    setEmailModalOpen(true);
  };

  const handleSendInvoiceEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailSubmitting) return;
    setEmailModalError(null);
    setInvoiceError(null);
    setEmailSubmitting(true);
    trackWholesaleEvent('invoice_email_submit', {
      totalUnits: summary.totalUnits,
      currency,
      copyToStore: emailCopyToStore,
    });
    try {
      const res = await fetch('/api/wholesale/invoice/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildInvoicePayload({
            email: emailRecipient,
            name: emailName,
            company: emailCompany,
            note: emailNote,
          }),
          recipientEmail: emailRecipient,
          emailCopyToStore,
          website: emailWebsiteTrap,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not send invoice email.');
      }
      setBuyerEmail(emailRecipient);
      setBuyerName(emailName);
      setBuyerCompany(emailCompany);
      setBuyerNote(emailNote);
      setEmailModalOpen(false);
      setInvoiceStatus(`Proforma invoice ${data.invoiceNumber} emailed to ${emailRecipient}.`);
      trackWholesaleEvent('invoice_email_sent', {
        invoiceNumber: data.invoiceNumber,
        currency,
      });
      emailTriggerRef.current?.focus();
    } catch (err) {
      setEmailModalError(err instanceof Error ? err.message : 'Unable to send invoice email.');
    } finally {
      setEmailSubmitting(false);
    }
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
                      const tierQty = qty > 0
                        ? tierQtyMap.getTierQty({
                            id: key,
                            productSlug: product.slug,
                            categorySlug: product.categorySlug,
                            quantity: qty,
                          })
                        : Math.max(1, tierQtyMap.totalEligibleUnits > 0 && wholesaleConfig.tierCountingMode === 'wholeCart' ? tierQtyMap.totalEligibleUnits : 1);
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
                          <td className="py-3 px-2 text-xs text-[#4A5D4E] font-medium">
                            Unlimited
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
                                  disabled={qty <= 0}
                                  onClick={() => setRowQty(key, qty - 1)}
                                  aria-label={`Decrease ${variant.flavor} quantity`}
                                  className="p-2 hover:bg-[#F0F4F1] disabled:opacity-30 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  value={qty || ''}
                                  placeholder="0"
                                  aria-label={`Quantity for ${product.name} - ${variant.flavor}`}
                                  onChange={(e) => setRowQty(key, parseInt(e.target.value, 10))}
                                  className="w-14 text-center font-mono text-xs font-semibold outline-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => setRowQty(key, qty + 1)}
                                  aria-label={`Increase ${variant.flavor} quantity`}
                                  className="p-2 hover:bg-[#F0F4F1] disabled:opacity-30 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setRowQty(key, wholesaleConfig.moq)}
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
                  const tierQty = qty > 0
                    ? tierQtyMap.getTierQty({
                        id: key,
                        productSlug: product.slug,
                        categorySlug: product.categorySlug,
                        quantity: qty,
                      })
                    : Math.max(1, tierQtyMap.totalEligibleUnits > 0 && wholesaleConfig.tierCountingMode === 'wholeCart' ? tierQtyMap.totalEligibleUnits : 1);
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
                          <p className="text-[11px] font-mono text-[#8E8B85]">
                            {variant.sku} &middot; <span className="font-sans text-[#4A5D4E] font-medium">Unlimited stock</span>
                          </p>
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
                            disabled={qty <= 0}
                            onClick={() => setRowQty(key, qty - 1)}
                            aria-label={`Decrease ${variant.flavor} quantity`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F0F4F1] disabled:opacity-30"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={qty || ''}
                            placeholder="0"
                            aria-label={`Quantity for ${product.name} - ${variant.flavor}`}
                            onChange={(e) => setRowQty(key, parseInt(e.target.value, 10))}
                            className="w-16 min-h-[44px] text-center font-mono text-sm font-semibold outline-none bg-transparent"
                          />
                          <button
                            type="button"
                            onClick={() => setRowQty(key, qty + 1)}
                            aria-label={`Increase ${variant.flavor} quantity`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F0F4F1] disabled:opacity-30"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRowQty(key, wholesaleConfig.moq)}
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

            <div aria-live="polite" className="sr-only">
              {invoiceStatus || invoiceError || ''}
            </div>

            {invoiceStatus && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{invoiceStatus}</span>
              </div>
            )}

            {invoiceError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {invoiceError}
              </div>
            )}

            {summary.selectedEntries.length > 0 && !isMinimumOrderMet(summary.netTotal) && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Minimum order amount for checkout is {formatMoney(MINIMUM_ORDER_AMOUNT_MINOR)}. Add{' '}
                {formatMoney(MINIMUM_ORDER_AMOUNT_MINOR - summary.netTotal)} more to proceed.
              </p>
            )}

            {/* Collapsible Optional Buyer Details for PDF Invoice */}
            {wholesaleConfig.invoiceSettings?.enabled !== false && summary.selectedEntries.length > 0 && (
              <div className="border-t border-[#E5E3DD] pt-2">
                <button
                  type="button"
                  onClick={() => setShowBuyerDetails((v) => !v)}
                  className="text-xs font-medium text-[#4A5D4E] hover:underline cursor-pointer"
                >
                  {showBuyerDetails ? 'Hide invoice buyer details' : '+ Add company / VAT details to invoice (optional)'}
                </button>
                {showBuyerDetails && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs">
                    <input
                      type="text"
                      value={buyerCompany}
                      onChange={(e) => setBuyerCompany(e.target.value)}
                      placeholder="Company name"
                      aria-label="Company name"
                      className="rounded-lg border border-[#E5E3DD] px-2.5 py-2 bg-[#FBFBF9]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Contact name"
                        aria-label="Contact name"
                        className="rounded-lg border border-[#E5E3DD] px-2.5 py-2 bg-[#FBFBF9]"
                      />
                      <input
                        type="text"
                        value={buyerVatId}
                        onChange={(e) => setBuyerVatId(e.target.value)}
                        placeholder="VAT ID (optional)"
                        aria-label="VAT ID"
                        className="rounded-lg border border-[#E5E3DD] px-2.5 py-2 bg-[#FBFBF9] font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {/* Primary CTA: Checkout */}
              <button
                type="button"
                onClick={() => handleAddAll(true)}
                disabled={summary.selectedEntries.length === 0 || !isMinimumOrderMet(summary.netTotal)}
                className="w-full min-h-[44px] py-3 px-4 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] disabled:bg-neutral-200 disabled:text-neutral-400 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
              >
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>
                  Checkout {summary.totalUnits > 0 ? `(${summary.totalUnits} units · ${formatMoney(summary.netTotal)})` : ''}
                </span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {/* Secondary Proforma Invoice Actions */}
              {wholesaleConfig.invoiceSettings?.enabled !== false && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={summary.totalUnits < wholesaleConfig.moq || pdfLoading}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-lg border border-[#121212] text-[#121212] hover:bg-[#FBFBF9] disabled:border-neutral-200 disabled:text-neutral-400 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>{pdfLoading ? 'Generating PDF invoice...' : 'Download your invoice'}</span>
                  </button>

                  <button
                    ref={emailTriggerRef}
                    type="button"
                    onClick={openEmailModal}
                    disabled={summary.totalUnits < wholesaleConfig.moq}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-lg border border-[#E5E3DD] text-[#121212] hover:bg-[#FBFBF9] disabled:border-neutral-200 disabled:text-neutral-400 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>Send invoice by email</span>
                  </button>

                  {summary.selectedEntries.length > 0 && summary.totalUnits < wholesaleConfig.moq && (
                    <p className="text-[11px] text-[#5C5852] text-center">
                      Select at least {wholesaleConfig.moq} units to generate a Proforma Invoice.
                    </p>
                  )}
                </>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleAddAll(false)}
                  disabled={summary.selectedEntries.length === 0}
                  className="text-xs font-medium text-[#4A5D4E] hover:underline disabled:text-neutral-400 cursor-pointer"
                >
                  Add all to bag
                </button>

                {wholesaleConfig.invoiceSettings?.spreadsheetExportEnabled !== false && summary.selectedEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    disabled={csvExportLoading}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5C5852] hover:text-[#121212] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{csvExportLoading ? 'Exporting...' : 'Export items as Excel'}</span>
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-[#E5E3DD]">
                <ContactChannelButtons
                  variant="product"
                  location="wholesale"
                  context="wholesale"
                  locale={locale}
                  currency={currency}
                  categorySlug={selectedCategory !== 'all' ? selectedCategory : undefined}
                  items={summary.selectedEntries.slice(0, 10).map(({ row, qty }) => ({
                    variantId: row.variant.id,
                    quantity: qty,
                  }))}
                  path={`/${locale}/wholesale`}
                  pageType="wholesale"
                  caption={getContactUiCopy(locale).needHelpWithOrder}
                />
              </div>
            </div>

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

      {/* Email Invoice Modal */}
      {emailModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-invoice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEmailModalOpen(false);
              emailTriggerRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E3DD] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="email-invoice-modal-title" className="font-serif text-xl font-bold text-[#121212]">
                  Send Proforma Invoice by Email
                </h3>
                <p className="mt-1 text-xs text-[#5C5852]">
                  We will email your itemized PDF proforma invoice ({summary.totalUnits} units &middot; {formatMoney(summary.netTotal)}) with a resume-to-checkout link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmailModalOpen(false);
                  emailTriggerRef.current?.focus();
                }}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5C5852] hover:bg-[#FBFBF9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvoiceEmail} className="space-y-3 text-xs">
              <div className="hidden" aria-hidden="true">
                <label>
                  Website
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={emailWebsiteTrap}
                    onChange={(e) => setEmailWebsiteTrap(e.target.value)}
                  />
                </label>
              </div>

              <label className="block font-medium text-[#121212]">
                Email address *
                <input
                  ref={emailInputRef}
                  type="email"
                  required
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  placeholder="buyer@company.eu"
                  className="mt-1 w-full min-h-[44px] rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block font-medium text-[#121212]">
                  Your name (optional)
                  <input
                    type="text"
                    value={emailName}
                    onChange={(e) => setEmailName(e.target.value)}
                    placeholder="Alex Weber"
                    className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block font-medium text-[#121212]">
                  Company (optional)
                  <input
                    type="text"
                    value={emailCompany}
                    onChange={(e) => setEmailCompany(e.target.value)}
                    placeholder="Retail GmbH"
                    className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block font-medium text-[#121212]">
                Note / PO reference (optional)
                <textarea
                  rows={2}
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="PO-2026-104 or delivery schedule request"
                  className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
                />
              </label>

              <label className="flex items-start gap-2.5 pt-1 text-xs text-[#5C5852] cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailCopyToStore}
                  onChange={(e) => setEmailCopyToStore(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#4A5D4E]"
                />
                <span>
                  Send a copy of this request to Fusion Mushroom Bars EU so they can contact me about this order
                </span>
              </label>

              {emailModalError && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {emailModalError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmailModalOpen(false);
                    emailTriggerRef.current?.focus();
                  }}
                  className="min-h-[44px] rounded-lg border border-[#E5E3DD] px-4 py-2 font-semibold text-[#121212] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailSubmitting}
                  className="min-h-[44px] rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white px-4 py-2 font-semibold cursor-pointer disabled:opacity-50"
                >
                  {emailSubmitting ? 'Sending...' : 'Send Proforma Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
