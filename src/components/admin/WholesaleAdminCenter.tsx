'use client';

import React, { useEffect, useState } from 'react';
import {
  getWholesaleAdminStateAction,
  saveWholesaleCategoryRuleAction,
  saveWholesaleProductOverrideAction,
  saveWholesaleSettingsAction,
  updateWholesaleInquiryStatusAction,
} from '@/actions/wholesale';
import { useAdminRole } from '@/components/admin/AdminShell';
import {
  TierCountingMode,
  WholesaleConfig,
  WholesaleInvoiceSettings,
  WholesaleTierRule,
} from '@/domain/commercial/WholesalePricingService';
import { WholesaleInquiryRecord } from '@/domain/commercial/WholesaleConfigStore';
import type { WholesaleInvoiceRecord } from '@/domain/commercial/WholesaleInvoiceStore';

interface WholesaleAdminCenterProps {
  products: Array<{ slug: string; name: string; categorySlug: string }>;
  categories: Array<{ slug: string; name: string }>;
}

export default function WholesaleAdminCenter({ products, categories }: WholesaleAdminCenterProps) {
  const { role } = useAdminRole();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [canWrite, setCanWrite] = useState(false);
  const [config, setConfig] = useState<WholesaleConfig | null>(null);
  const [inquiries, setInquiries] = useState<WholesaleInquiryRecord[]>([]);
  const [invoices, setInvoices] = useState<WholesaleInvoiceRecord[]>([]);
  const [invoiceSearch, setInvoiceSearch] = useState('');

  // Category & Product override forms
  const [selectedCategory, setSelectedCategory] = useState(categories[0]?.slug || '');
  const [catOptOut, setCatOptOut] = useState(false);
  const [catBulk1, setCatBulk1] = useState('5');
  const [catBulk2, setCatBulk2] = useState('10');
  const [catBulk3, setCatBulk3] = useState('15');

  const [selectedProduct, setSelectedProduct] = useState(products[0]?.slug || '');
  const [prodOptOut, setProdOptOut] = useState(false);
  const [prodBulk1, setProdBulk1] = useState('5');
  const [prodBulk2, setProdBulk2] = useState('10');
  const [prodBulk3, setProdBulk3] = useState('15');

  async function load() {
    setLoading(true);
    setError('');
    const res = await getWholesaleAdminStateAction(role);
    if (!res.success) {
      setError(res.error);
      setLoading(false);
      return;
    }
    setConfig(res.config);
    setInquiries(res.inquiries);
    setInvoices(res.invoices || []);
    setCanWrite(res.canWrite);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [role]);

  if (loading) return <p className="text-sm text-[#5C5852]">Loading wholesale settings...</p>;
  if (error) return <p className="text-sm text-rose-700">{error}</p>;
  if (!config) return null;

  const updateTier = (index: number, patch: Partial<WholesaleTierRule>) => {
    const nextTiers = config.tiers.map((tier, idx) => (idx === index ? { ...tier, ...patch } : tier));
    setConfig({ ...config, tiers: nextTiers });
  };

  const updateInvoiceSettings = (patch: Partial<WholesaleInvoiceSettings>) => {
    setConfig({
      ...config,
      invoiceSettings: {
        ...config.invoiceSettings,
        ...patch,
      },
    });
  };

  const filteredInvoices = invoices.filter((inv) => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.buyerEmail || '').toLowerCase().includes(q) ||
      (inv.buyerCompany || '').toLowerCase().includes(q) ||
      (inv.buyerName || '').toLowerCase().includes(q)
    );
  });

  const handleExportInvoicesCsv = () => {
    const header = ['Invoice Number', 'Date', 'Status', 'Currency', 'Units', 'Subtotal', 'Total', 'Buyer', 'Company', 'Email'];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.createdAt.slice(0, 10),
      inv.status,
      inv.currency,
      String(inv.totalUnits),
      (inv.subtotal / 100).toFixed(2),
      (inv.grandTotal / 100).toFixed(2),
      inv.buyerName || '',
      inv.buyerCompany || '',
      inv.buyerEmail || '',
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wholesale-proforma-invoices.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    const res = await saveWholesaleSettingsAction(role, config);
    if (!res.success) {
      setNotice(res.error);
      return;
    }
    setConfig(res.config);
    setNotice('Wholesale settings saved. Storefront, cart, and checkout now use these rules.');
  };

  const handleSaveCategoryRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) return;
    const rule = catOptOut
      ? { optedOut: true }
      : {
          optedOut: false,
          tiers: [
            { id: 'retail', name: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
            { id: 'bulk-1', name: 'Bulk 1', minQty: 10, maxQty: 49, discountPercent: Number(catBulk1) || 0 },
            { id: 'bulk-2', name: 'Bulk 2', minQty: 50, maxQty: 99, discountPercent: Number(catBulk2) || 0 },
            { id: 'bulk-3', name: 'Bulk 3', minQty: 100, maxQty: null, discountPercent: Number(catBulk3) || 0 },
          ],
        };
    const res = await saveWholesaleCategoryRuleAction(role, selectedCategory, rule);
    if (!res.success) {
      setNotice(res.error);
      return;
    }
    setConfig(res.config);
    setNotice(`Category rule saved for ${selectedCategory}.`);
  };

  const handleSaveProductOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    const override = prodOptOut
      ? { optedOut: true }
      : {
          optedOut: false,
          tiers: [
            { id: 'retail', name: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
            { id: 'bulk-1', name: 'Bulk 1', minQty: 10, maxQty: 49, discountPercent: Number(prodBulk1) || 0 },
            { id: 'bulk-2', name: 'Bulk 2', minQty: 50, maxQty: 99, discountPercent: Number(prodBulk2) || 0 },
            { id: 'bulk-3', name: 'Bulk 3', minQty: 100, maxQty: null, discountPercent: Number(prodBulk3) || 0 },
          ],
        };
    const res = await saveWholesaleProductOverrideAction(role, selectedProduct, override);
    if (!res.success) {
      setNotice(res.error);
      return;
    }
    setConfig(res.config);
    setNotice(`Product override saved for ${selectedProduct}.`);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div role="status" className="rounded-xl border border-[#4A5D4E]/30 bg-[#F0F4F1] px-4 py-3 text-sm text-[#121212]">
          {notice}
        </div>
      )}

      {/* Global Wholesale Settings */}
      <form onSubmit={handleSaveGlobal} className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#121212]">Global Wholesale Policy</h2>
          <label className="flex items-center justify-between text-sm">
            <span>Enable public wholesale tier pricing</span>
            <input
              type="checkbox"
              checked={config.enabled}
              disabled={!canWrite}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 accent-[#4A5D4E]"
            />
          </label>
          <label className="block text-sm">
            Global MOQ for bulk pricing
            <input
              type="number"
              min={1}
              max={500}
              disabled={!canWrite}
              value={config.moq}
              onChange={(e) => setConfig({ ...config, moq: Math.max(1, parseInt(e.target.value, 10) || 1) })}
              className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>Stack tier discounts with active sale prices</span>
            <input
              type="checkbox"
              checked={config.stackWithSalePrice}
              disabled={!canWrite}
              onChange={(e) => setConfig({ ...config, stackWithSalePrice: e.target.checked })}
              className="h-4 w-4 accent-[#4A5D4E]"
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>Allow coupon stacking with wholesale tiers</span>
            <input
              type="checkbox"
              checked={config.allowCouponStacking}
              disabled={!canWrite}
              onChange={(e) => setConfig({ ...config, allowCouponStacking: e.target.checked })}
              className="h-4 w-4 accent-[#4A5D4E]"
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>Count tier quantities across variants of same product</span>
            <input
              type="checkbox"
              checked={config.countAcrossVariants}
              disabled={!canWrite}
              onChange={(e) => setConfig({ ...config, countAcrossVariants: e.target.checked })}
              className="h-4 w-4 accent-[#4A5D4E]"
            />
          </label>
          <label className="block text-sm">
            Tier quantity counting mode
            <select
              disabled={!canWrite}
              value={config.tierCountingMode || 'wholeCart'}
              onChange={(e) => setConfig({ ...config, tierCountingMode: e.target.value as TierCountingMode })}
              className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm bg-white"
            >
              <option value="wholeCart">Whole cart / mixed catalog (Default)</option>
              <option value="perCategory">Per category</option>
              <option value="perProduct">Per product</option>
            </select>
          </label>
          <label className="block text-sm">
            Inquiry notification email
            <input
              type="email"
              required
              disabled={!canWrite}
              value={config.notificationEmail}
              onChange={(e) => setConfig({ ...config, notificationEmail: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            WhatsApp number (digits with country code, leave blank to hide)
            <input
              type="text"
              disabled={!canWrite}
              value={config.whatsappNumber}
              onChange={(e) => setConfig({ ...config, whatsappNumber: e.target.value })}
              placeholder="Configured via WHATSAPP_NUMBER env"
              className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#121212]">Quantity Tiers</h2>
          <div className="space-y-3">
            {config.tiers.map((tier, idx) => (
              <div key={tier.id} className="grid grid-cols-4 gap-2 items-end rounded-xl border border-[#E5E3DD] bg-[#FBFBF9] p-3 text-xs">
                <label className="block">
                  Name
                  <input
                    type="text"
                    disabled={!canWrite}
                    value={tier.name}
                    onChange={(e) => updateTier(idx, { name: e.target.value })}
                    className="mt-1 w-full rounded border border-[#E5E3DD] bg-white px-2 py-1.5"
                  />
                </label>
                <label className="block">
                  Min Qty
                  <input
                    type="number"
                    min={1}
                    disabled={!canWrite}
                    value={tier.minQty}
                    onChange={(e) => updateTier(idx, { minQty: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                    className="mt-1 w-full rounded border border-[#E5E3DD] bg-white px-2 py-1.5 font-mono"
                  />
                </label>
                <label className="block">
                  Max Qty
                  <input
                    type="number"
                    min={1}
                    disabled={!canWrite}
                    value={tier.maxQty ?? ''}
                    placeholder="∞"
                    onChange={(e) =>
                      updateTier(idx, {
                        maxQty: e.target.value === '' ? null : Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E5E3DD] bg-white px-2 py-1.5 font-mono"
                  />
                </label>
                <label className="block">
                  Discount %
                  <input
                    type="number"
                    min={0}
                    max={90}
                    disabled={!canWrite}
                    value={tier.discountPercent}
                    onChange={(e) =>
                      updateTier(idx, {
                        discountPercent: Math.min(90, Math.max(0, parseInt(e.target.value, 10) || 0)),
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E5E3DD] bg-white px-2 py-1.5 font-mono"
                  />
                </label>
              </div>
            ))}
          </div>
          {canWrite && (
            <button
              type="submit"
              className="rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              Save wholesale settings
            </button>
          )}
        </section>

        {/* Proforma Invoice Settings */}
        <section className="lg:col-span-2 rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-bold text-[#121212]">Proforma Invoice Settings</h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={config.invoiceSettings.enabled}
                disabled={!canWrite}
                onChange={(e) => updateInvoiceSettings({ enabled: e.target.checked })}
                className="h-4 w-4 accent-[#4A5D4E]"
              />
              <span>Enable proforma invoice download &amp; email</span>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <label className="block">
              Seller Legal Name
              <input
                type="text"
                disabled={!canWrite}
                value={config.invoiceSettings.legalName}
                onChange={(e) => updateInvoiceSettings({ legalName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              VAT Number (optional)
              <input
                type="text"
                disabled={!canWrite}
                value={config.invoiceSettings.vatNumber}
                placeholder="Only if registered"
                onChange={(e) => updateInvoiceSettings({ vatNumber: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block">
              Invoice Prefix
              <input
                type="text"
                disabled={!canWrite}
                value={config.invoiceSettings.invoicePrefix}
                onChange={(e) => updateInvoiceSettings({ invoicePrefix: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block">
              Validity Days
              <input
                type="number"
                min={1}
                max={90}
                disabled={!canWrite}
                value={config.invoiceSettings.validityDays}
                onChange={(e) => updateInvoiceSettings({ validityDays: Math.max(1, parseInt(e.target.value, 10) || 14) })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block">
              Paper Size
              <select
                disabled={!canWrite}
                value={config.invoiceSettings.paperSize}
                onChange={(e) => updateInvoiceSettings({ paperSize: e.target.value as 'A4' | 'LETTER' })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm bg-white"
              >
                <option value="A4">A4 (EU Standard)</option>
                <option value="LETTER">US Letter</option>
              </select>
            </label>
            <label className="block">
              Retention Days
              <input
                type="number"
                min={7}
                max={365}
                disabled={!canWrite}
                value={config.invoiceSettings.retentionDays}
                onChange={(e) => updateInvoiceSettings({ retentionDays: Math.max(7, parseInt(e.target.value, 10) || 90) })}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 text-sm">
              <input
                type="checkbox"
                checked={config.invoiceSettings.showSku}
                disabled={!canWrite}
                onChange={(e) => updateInvoiceSettings({ showSku: e.target.checked })}
                className="h-4 w-4 accent-[#4A5D4E]"
              />
              <span>Show SKU column in PDF</span>
            </label>
            <label className="flex items-center gap-2 pt-5 text-sm">
              <input
                type="checkbox"
                checked={config.invoiceSettings.spreadsheetExportEnabled}
                disabled={!canWrite}
                onChange={(e) => updateInvoiceSettings({ spreadsheetExportEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#4A5D4E]"
              />
              <span>Enable Excel/CSV export link</span>
            </label>
          </div>

          <label className="block text-sm">
            Bank / Payment Instructions on Proforma PDF
            <textarea
              rows={2}
              disabled={!canWrite}
              value={config.invoiceSettings.bankInstructions}
              onChange={(e) => updateInvoiceSettings({ bankInstructions: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
            />
          </label>
        </section>
      </form>

      {/* Per-Category & Per-Product Overrides */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#121212]">Category Rules</h2>
          <form onSubmit={handleSaveCategoryRule} className="space-y-3 text-xs">
            <label className="block">
              Category
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={catOptOut} onChange={(e) => setCatOptOut(e.target.checked)} />
              <span>Opt category out of wholesale pricing</span>
            </label>
            {!catOptOut && (
              <div className="grid grid-cols-3 gap-2">
                <label>10–49 (%) <input type="number" min={0} max={90} value={catBulk1} onChange={(e) => setCatBulk1(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
                <label>50–99 (%) <input type="number" min={0} max={90} value={catBulk2} onChange={(e) => setCatBulk2(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
                <label>100+ (%) <input type="number" min={0} max={90} value={catBulk3} onChange={(e) => setCatBulk3(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
              </div>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={!canWrite} className="rounded-lg bg-[#4A5D4E] text-white px-3 py-2 font-semibold cursor-pointer disabled:opacity-40">
                Save category rule
              </button>
              <button
                type="button"
                disabled={!canWrite}
                onClick={async () => {
                  const res = await saveWholesaleCategoryRuleAction(role, selectedCategory, null);
                  if (res.success) {
                    setConfig(res.config);
                    setNotice(`Cleared category rule for ${selectedCategory}.`);
                  }
                }}
                className="rounded-lg border border-[#E5E3DD] px-3 py-2 font-semibold cursor-pointer"
              >
                Reset to global
              </button>
            </div>
          </form>
          {Object.keys(config.categoryRules).length > 0 && (
            <ul className="text-xs text-[#5C5852] space-y-1 border-t border-[#E5E3DD] pt-3">
              {Object.entries(config.categoryRules).map(([slug, rule]) => (
                <li key={slug} className="font-mono">
                  {slug}: {rule.optedOut ? 'OPTED OUT' : rule.tiers?.map((t) => `${t.minQty}+=${t.discountPercent}%`).join(', ')}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#121212]">Product Overrides</h2>
          <form onSubmit={handleSaveProductOverride} className="space-y-3 text-xs">
            <label className="block">
              Product
              <select
                value={selectedProduct}
                onChange={(e) => setSelectedProduct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-sm"
              >
                {products.map((prod) => (
                  <option key={prod.slug} value={prod.slug}>
                    {prod.name.split('—')[0].trim()}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={prodOptOut} onChange={(e) => setProdOptOut(e.target.checked)} />
              <span>Opt product out of wholesale pricing</span>
            </label>
            {!prodOptOut && (
              <div className="grid grid-cols-3 gap-2">
                <label>10–49 (%) <input type="number" min={0} max={90} value={prodBulk1} onChange={(e) => setProdBulk1(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
                <label>50–99 (%) <input type="number" min={0} max={90} value={prodBulk2} onChange={(e) => setProdBulk2(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
                <label>100+ (%) <input type="number" min={0} max={90} value={prodBulk3} onChange={(e) => setProdBulk3(e.target.value)} className="mt-1 w-full rounded border border-[#E5E3DD] px-2 py-1.5 font-mono" /></label>
              </div>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={!canWrite} className="rounded-lg bg-[#4A5D4E] text-white px-3 py-2 font-semibold cursor-pointer disabled:opacity-40">
                Save product override
              </button>
              <button
                type="button"
                disabled={!canWrite}
                onClick={async () => {
                  const res = await saveWholesaleProductOverrideAction(role, selectedProduct, null);
                  if (res.success) {
                    setConfig(res.config);
                    setNotice(`Cleared product override for ${selectedProduct}.`);
                  }
                }}
                className="rounded-lg border border-[#E5E3DD] px-3 py-2 font-semibold cursor-pointer"
              >
                Reset to default
              </button>
            </div>
          </form>
          {Object.keys(config.productOverrides).length > 0 && (
            <ul className="text-xs text-[#5C5852] space-y-1 border-t border-[#E5E3DD] pt-3">
              {Object.entries(config.productOverrides).map(([slug, rule]) => (
                <li key={slug} className="font-mono">
                  {slug}: {rule.optedOut ? 'OPTED OUT' : rule.tiers?.map((t) => `${t.minQty}+=${t.discountPercent}%`).join(', ')}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Wholesale Inquiries Table */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
        <h2 className="font-serif text-lg font-bold text-[#121212]">
          Wholesale Quote Inquiries ({inquiries.length})
        </h2>
        {inquiries.length === 0 ? (
          <p className="text-sm text-[#5C5852]">No wholesale quote inquiries submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E3DD] text-[#5C5852]">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Contact</th>
                  <th className="py-2 pr-3">Interest</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Message</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3DD]">
                {inquiries.map((inq) => (
                  <tr key={inq.id} className="align-top">
                    <td className="py-3 pr-3 whitespace-nowrap font-mono">{inq.createdAt.slice(0, 10)}</td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#121212]">{inq.name}</p>
                      <p className="text-[#5C5852]">{inq.email}</p>
                      <p className="text-[#5C5852]">{inq.phone}</p>
                      {inq.company && <p className="text-[#4A5D4E]">{inq.company}</p>}
                    </td>
                    <td className="py-3 pr-3">{inq.productInterest}</td>
                    <td className="py-3 pr-3 font-mono font-bold">{inq.estimatedQuantity}</td>
                    <td className="py-3 pr-3 max-w-xs text-[#5C5852]">{inq.message}</td>
                    <td className="py-3">
                      <select
                        value={inq.status}
                        onChange={async (e) => {
                          const next = e.target.value as WholesaleInquiryRecord['status'];
                          const res = await updateWholesaleInquiryStatusAction(role, inq.id, next);
                          if (res.success) {
                            setInquiries((prev) =>
                              prev.map((row) => (row.id === inq.id ? res.inquiry : row))
                            );
                          }
                        }}
                        className="rounded border border-[#E5E3DD] px-2 py-1 text-xs"
                      >
                        <option value="NEW">NEW</option>
                        <option value="CONTACTED">CONTACTED</option>
                        <option value="QUOTED">QUOTED</option>
                        <option value="CLOSED">CLOSED</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Proforma Invoices List */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-bold text-[#121212]">
            Proforma Invoices ({filteredInvoices.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Search invoice #, buyer, email..."
              className="rounded-lg border border-[#E5E3DD] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleExportInvoicesCsv}
              disabled={filteredInvoices.length === 0}
              className="rounded-lg border border-[#E5E3DD] px-3 py-1.5 text-xs font-semibold hover:bg-[#FBFBF9] cursor-pointer disabled:opacity-40"
            >
              Export CSV
            </button>
          </div>
        </div>
        {filteredInvoices.length === 0 ? (
          <p className="text-sm text-[#5C5852]">No proforma invoices recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E3DD] text-[#5C5852]">
                <tr>
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Buyer</th>
                  <th className="py-2 pr-3">Units</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2">Valid Until</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3DD]">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#121212]">{inv.invoiceNumber}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono">{inv.createdAt.slice(0, 10)}</td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full bg-[#F0F4F1] text-[#4A5D4E] px-2 py-0.5 font-semibold">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#121212]">{inv.buyerName || inv.buyerCompany || 'Anonymous PDF'}</p>
                      {inv.buyerEmail && <p className="text-[#5C5852]">{inv.buyerEmail}</p>}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{inv.totalUnits}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">
                      {inv.currency === 'GBP' ? '£' : '€'}{(inv.grandTotal / 100).toFixed(2)}
                    </td>
                    <td className="py-2.5 font-mono text-[#5C5852]">{inv.expiresAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
