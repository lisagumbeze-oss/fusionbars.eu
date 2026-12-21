import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

interface PriceCutConfig {
  mode: 'permanent' | 'scheduled';
  minPercent: number;
  maxPercent: number;
  stepPercent: number;
  distribution: 'uniform' | 'marginWeighted';
  seed: string;
  marginFloorPercent: number;
  rounding: {
    strategy: string;
    endings: string[];
    increment: number;
  };
  onSaleProducts: 'adjustBoth' | 'skip';
  groupBy: 'familyKey';
  excludeCategories: string[];
  excludeProducts: string[];
  minimumPrice: number;
  showPriceDropBadge: boolean;
  showStrikethrough: boolean;
  scheduled: { start: string | null; end: string | null };
}

interface CatalogueVariant {
  id: string;
  sku: string;
  flavor: string;
  priceEUR: number;
  priceGBP: number;
  compareAtEUR?: number | null;
  compareAtGBP?: number | null;
  costPrice?: number | null;
  [key: string]: unknown;
}

interface CatalogueProduct {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  productType?: string;
  variants: CatalogueVariant[];
  [key: string]: unknown;
}

interface CatalogueRoot {
  products: CatalogueProduct[];
  [key: string]: unknown;
}

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'seo', 'price-cut.config.json');
const CATALOGUE_PATH = path.join(ROOT, 'src', 'data', 'consolidated-catalogue.json');
const ADJUSTMENTS_PATH = path.join(ROOT, 'seo', 'price-adjustments.json');

function readConfig(): PriceCutConfig {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as PriceCutConfig;
}

function readCatalogue(): CatalogueRoot {
  return JSON.parse(fs.readFileSync(CATALOGUE_PATH, 'utf8')) as CatalogueRoot;
}

/**
 * Deterministic SHA-256 hash mapped to [0, 1).
 */
function deterministicUnit(seed: string, groupKey: string): number {
  const digest = crypto.createHash('sha256').update(`${seed}::${groupKey}`).digest();
  const intVal = digest.readUInt32BE(0);
  return intVal / 0x100000000;
}

/**
 * Computes deterministic cut percentage in [minPercent, maxPercent] at `stepPercent` increments.
 */
function computeCutPercent(config: PriceCutConfig, groupKey: string): number {
  const u = deterministicUnit(config.seed, groupKey);
  const steps = Math.round((config.maxPercent - config.minPercent) / config.stepPercent);
  const stepIndex = Math.round(u * steps);
  const raw = config.minPercent + stepIndex * config.stepPercent;
  return Math.min(config.maxPercent, Math.max(config.minPercent, Number(raw.toFixed(2))));
}

/**
 * Applies percentage reduction in integer minor units, respecting store price endings (.00 / .50)
 * when the original price uses .00 / .50 endings and keeping effective reduction inside [min, max].
 */
function computeNewMinorPrice(
  originalMinor: number,
  percent: number,
  config: PriceCutConfig
): { newPrice: number; effectivePercent: number } {
  const rawTarget = Math.round(originalMinor * (1 - percent / 100));
  const minAllowed = Math.ceil(originalMinor * (1 - config.maxPercent / 100));
  const maxAllowed = Math.floor(originalMinor * (1 - config.minPercent / 100));

  const usesCleanIncrement = originalMinor % 50 === 0;
  let chosen = rawTarget;

  if (usesCleanIncrement && config.rounding.increment > 0) {
    const inc = config.rounding.increment;
    const rounded = Math.round(rawTarget / inc) * inc;
    if (rounded >= minAllowed && rounded <= maxAllowed && rounded >= config.minimumPrice) {
      chosen = rounded;
    } else {
      // Search nearest increment step inside [minAllowed, maxAllowed]
      const down = Math.floor(rawTarget / inc) * inc;
      const up = Math.ceil(rawTarget / inc) * inc;
      const candidates = [down, up].filter(
        (c) => c >= minAllowed && c <= maxAllowed && c >= config.minimumPrice
      );
      if (candidates.length > 0) {
        candidates.sort((a, b) => Math.abs(a - rawTarget) - Math.abs(b - rawTarget));
        chosen = candidates[0];
      }
    }
  }

  chosen = Math.max(config.minimumPrice, Math.max(1, chosen));
  const effectivePercent = Number((((originalMinor - chosen) / originalMinor) * 100).toFixed(2));
  return { newPrice: chosen, effectivePercent };
}

function formatMoney(minor: number, currency: 'EUR' | 'GBP'): string {
  return `${currency === 'GBP' ? '£' : '€'}${(minor / 100).toFixed(2)}`;
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

async function runPreview() {
  const config = readConfig();
  const catalogue = readCatalogue();
  const dateStr = new Date().toISOString().slice(0, 10);
  const csvPath = path.join(ROOT, 'seo', `price-cut-preview-${dateStr}.csv`);
  const htmlPath = path.join(ROOT, 'seo', `price-cut-preview-${dateStr}.html`);

  const rows: Array<Record<string, string | number>> = [];
  const histogram = new Map<string, number>();
  let changedProducts = 0;
  let skippedProducts = 0;
  let changedVariants = 0;
  let skippedVariants = 0;
  let totalEurBefore = 0;
  let totalEurAfter = 0;
  let totalGbpBefore = 0;
  let totalGbpAfter = 0;
  const percents: number[] = [];

  for (const product of catalogue.products) {
    const excluded =
      config.excludeCategories.includes(product.categorySlug) ||
      config.excludeProducts.includes(product.slug);

    const groupKey = product.slug;
    const cutPercent = excluded ? 0 : computeCutPercent(config, groupKey);

    if (excluded) {
      skippedProducts += 1;
    } else {
      changedProducts += 1;
      percents.push(cutPercent);
      const bucket = `${cutPercent.toFixed(1)}%`;
      histogram.set(bucket, (histogram.get(bucket) || 0) + 1);
    }

    for (const variant of product.variants) {
      const oldEur = variant.priceEUR;
      const oldGbp = variant.priceGBP;
      totalEurBefore += oldEur;
      totalGbpBefore += oldGbp;

      const invalidPrice = !Number.isInteger(oldEur) || oldEur <= 0 || !Number.isInteger(oldGbp) || oldGbp <= 0;
      const costAvailable = typeof variant.costPrice === 'number' && variant.costPrice > 0;

      if (excluded || invalidPrice) {
        skippedVariants += 1;
        totalEurAfter += oldEur;
        totalGbpAfter += oldGbp;
        rows.push({
          product: product.name,
          slug: product.slug,
          sku: variant.sku,
          variant: variant.flavor,
          category: product.categorySlug,
          oldEUR: formatMoney(oldEur, 'EUR'),
          newEUR: formatMoney(oldEur, 'EUR'),
          oldGBP: formatMoney(oldGbp, 'GBP'),
          newGBP: formatMoney(oldGbp, 'GBP'),
          targetPercent: '0.0%',
          effectivePercentEUR: '0.00%',
          effectivePercentGBP: '0.00%',
          costMarginBefore: costAvailable ? 'available' : 'N/A (no COGS)',
          costMarginAfter: costAvailable ? 'available' : 'N/A (no COGS)',
          flags: excluded ? 'excluded' : 'invalid_price',
        });
        continue;
      }

      const eurCalc = computeNewMinorPrice(oldEur, cutPercent, config);
      const gbpCalc = computeNewMinorPrice(oldGbp, cutPercent, config);
      changedVariants += 1;
      totalEurAfter += eurCalc.newPrice;
      totalGbpAfter += gbpCalc.newPrice;

      const flags: string[] = [];
      if (variant.compareAtEUR || variant.compareAtGBP) flags.push('on_sale');
      if (!costAvailable) flags.push('no_cost_data');

      rows.push({
        product: product.name,
        slug: product.slug,
        sku: variant.sku,
        variant: variant.flavor,
        category: product.categorySlug,
        oldEUR: formatMoney(oldEur, 'EUR'),
        newEUR: formatMoney(eurCalc.newPrice, 'EUR'),
        oldGBP: formatMoney(oldGbp, 'GBP'),
        newGBP: formatMoney(gbpCalc.newPrice, 'GBP'),
        targetPercent: `${cutPercent.toFixed(1)}%`,
        effectivePercentEUR: `${eurCalc.effectivePercent.toFixed(2)}%`,
        effectivePercentGBP: `${gbpCalc.effectivePercent.toFixed(2)}%`,
        costMarginBefore: 'N/A (no COGS)',
        costMarginAfter: 'N/A (no COGS)',
        flags: flags.join(', '),
      });
    }
  }

  const header = [
    'Product',
    'Slug',
    'SKU',
    'Variant',
    'Category',
    'Old Price (EUR)',
    'New Price (EUR)',
    'Old Price (GBP)',
    'New Price (GBP)',
    'Target Cut %',
    'Effective Cut % (EUR)',
    'Effective Cut % (GBP)',
    'Margin Before',
    'Margin After',
    'Flags',
  ];
  const csvLines = [
    header.map(csvCell).join(','),
    ...rows.map((r) =>
      [
        r.product,
        r.slug,
        r.sku,
        r.variant,
        r.category,
        r.oldEUR,
        r.newEUR,
        r.oldGBP,
        r.newGBP,
        r.targetPercent,
        r.effectivePercentEUR,
        r.effectivePercentGBP,
        r.costMarginBefore,
        r.costMarginAfter,
        r.flags,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  fs.writeFileSync(csvPath, csvLines.join('\r\n'), 'utf8');

  const sortedPercents = [...percents].sort((a, b) => a - b);
  const avgPercent = percents.length ? percents.reduce((s, v) => s + v, 0) / percents.length : 0;
  const medianPercent =
    sortedPercents.length === 0
      ? 0
      : sortedPercents.length % 2 === 1
        ? sortedPercents[(sortedPercents.length - 1) / 2]
        : (sortedPercents[sortedPercents.length / 2 - 1] + sortedPercents[sortedPercents.length / 2]) / 2;

  // Check DB variant count
  let dbVariantCount: number | string = 'unavailable';
  try {
    const prisma = new PrismaClient();
    dbVariantCount = await prisma.productVariant.count();
    await prisma.$disconnect();
  } catch {
    dbVariantCount = 'offline/unreachable';
  }

  // Deduplicated product-level summary for HTML
  const productSummaryMap = new Map<string, Record<string, string | number>>();
  for (const r of rows) {
    const k = String(r.slug);
    if (!productSummaryMap.has(k)) productSummaryMap.set(k, r);
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Catalog Price Cut Preview (${dateStr})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; color: #121212; background: #fbfbf9; }
    h1, h2 { margin-bottom: 8px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; }
    .card { background: #fff; border: 1px solid #e5e3dd; border-radius: 10px; padding: 14px; }
    .label { font-size: 12px; color: #5c5852; }
    .value { font-size: 20px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e5e3dd; margin-top: 12px; font-size: 13px; }
    th, td { border-bottom: 1px solid #e5e3dd; padding: 8px 10px; text-align: left; }
    th { background: #f3f1ec; }
    .mono { font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <h1>Catalog Price Cut — Dry-Run Preview (${dateStr})</h1>
  <p>Mode: <strong>${config.mode}</strong> | Seed: <span class="mono">${config.seed}</span> | DB ProductVariants: <strong>${dbVariantCount}</strong></p>
  <div class="cards">
    <div class="card"><div class="label">Products Changed / Skipped</div><div class="value">${changedProducts} / ${skippedProducts}</div></div>
    <div class="card"><div class="label">Variants Changed / Skipped</div><div class="value">${changedVariants} / ${skippedVariants}</div></div>
    <div class="card"><div class="label">Average / Median Cut</div><div class="value">${avgPercent.toFixed(2)}% / ${medianPercent.toFixed(2)}%</div></div>
    <div class="card"><div class="label">Sum of Variant EUR Prices</div><div class="value">${formatMoney(totalEurBefore, 'EUR')} &rarr; ${formatMoney(totalEurAfter, 'EUR')}</div></div>
    <div class="card"><div class="label">Sum of Variant GBP Prices</div><div class="value">${formatMoney(totalGbpBefore, 'GBP')} &rarr; ${formatMoney(totalGbpAfter, 'GBP')}</div></div>
  </div>
  <h2>Per-Product Cut Preview (Representative Variant)</h2>
  <table>
    <thead><tr><th>Product</th><th>Category</th><th>Target %</th><th>Old EUR</th><th>New EUR</th><th>Old GBP</th><th>New GBP</th><th>Effective EUR / GBP</th></tr></thead>
    <tbody>
      ${Array.from(productSummaryMap.values())
        .map(
          (r) =>
            `<tr><td>${r.product}</td><td>${r.category}</td><td class="mono">${r.targetPercent}</td><td class="mono">${r.oldEUR}</td><td class="mono"><strong>${r.newEUR}</strong></td><td class="mono">${r.oldGBP}</td><td class="mono"><strong>${r.newGBP}</strong></td><td class="mono">${r.effectivePercentEUR} / ${r.effectivePercentGBP}</td></tr>`
        )
        .join('\n')}
    </tbody>
  </table>
</body>
</html>`;
  fs.writeFileSync(htmlPath, html, 'utf8');

  console.log('=== DRY-RUN PRICE CUT PREVIEW (NO PRICES MODIFIED) ===');
  console.log(`Seed: ${config.seed}`);
  console.log(`Mode: ${config.mode} | Distribution: ${config.distribution}`);
  console.log(`Products changed: ${changedProducts} | Skipped: ${skippedProducts}`);
  console.log(`Variants changed: ${changedVariants} | Skipped: ${skippedVariants}`);
  console.log(`DB ProductVariant rows: ${dbVariantCount}`);
  console.log(`Average cut: ${avgPercent.toFixed(2)}% | Median cut: ${medianPercent.toFixed(2)}%`);
  console.log(`Histogram: ${Array.from(histogram.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`Sum of variant EUR prices: ${formatMoney(totalEurBefore, 'EUR')} -> ${formatMoney(totalEurAfter, 'EUR')}`);
  console.log(`Sum of variant GBP prices: ${formatMoney(totalGbpBefore, 'GBP')} -> ${formatMoney(totalGbpAfter, 'GBP')}`);
  console.log('\nPer-product summary:');
  for (const r of productSummaryMap.values()) {
    console.log(`- ${r.slug}: ${r.targetPercent} | EUR ${r.oldEUR} -> ${r.newEUR} (${r.effectivePercentEUR}) | GBP ${r.oldGBP} -> ${r.newGBP} (${r.effectivePercentGBP})`);
  }
  console.log(`\nWrote CSV: ${csvPath}`);
  console.log(`Wrote HTML: ${htmlPath}`);
}

async function runApply() {
  const config = readConfig();
  const catalogue = readCatalogue();

  // Check idempotency: never double-cut already adjusted products
  let existingAdjustments: Array<Record<string, unknown>> = [];
  if (fs.existsSync(ADJUSTMENTS_PATH)) {
    existingAdjustments = JSON.parse(fs.readFileSync(ADJUSTMENTS_PATH, 'utf8'));
  }
  const alreadyAdjustedIds = new Set(
    existingAdjustments.map((a) => `${a.variantId}:${a.seedId}`).filter(Boolean)
  );

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(ROOT, 'seo', `price-backup-${timestamp}.json`);
  const adjustmentId = `adj_${timestamp}`;

  const backupRecords: Array<Record<string, unknown>> = [];
  const newAdjustments: Array<Record<string, unknown>> = [];
  let updatedVariants = 0;

  for (const product of catalogue.products) {
    const excluded =
      config.excludeCategories.includes(product.categorySlug) ||
      config.excludeProducts.includes(product.slug);
    if (excluded) continue;

    const cutPercent = computeCutPercent(config, product.slug);

    for (const variant of product.variants) {
      if (alreadyAdjustedIds.has(`${variant.id}:${config.seed}`)) continue;
      if (!Number.isInteger(variant.priceEUR) || variant.priceEUR <= 0) continue;
      if (!Number.isInteger(variant.priceGBP) || variant.priceGBP <= 0) continue;

      const origEUR = variant.priceEUR;
      const origGBP = variant.priceGBP;
      const eurCalc = computeNewMinorPrice(origEUR, cutPercent, config);
      const gbpCalc = computeNewMinorPrice(origGBP, cutPercent, config);

      backupRecords.push({
        productId: product.id,
        slug: product.slug,
        variantId: variant.id,
        sku: variant.sku,
        priceEUR: origEUR,
        priceGBP: origGBP,
      });

      variant.priceEUR = eurCalc.newPrice;
      variant.priceGBP = gbpCalc.newPrice;
      updatedVariants += 1;

      newAdjustments.push(
        {
          adjustmentId,
          productId: product.id,
          variantId: variant.id,
          currency: 'EUR',
          originalPrice: origEUR,
          percent: cutPercent,
          newPrice: eurCalc.newPrice,
          effectivePercent: eurCalc.effectivePercent,
          appliedAt: new Date().toISOString(),
          mode: config.mode,
          seedId: config.seed,
        },
        {
          adjustmentId,
          productId: product.id,
          variantId: variant.id,
          currency: 'GBP',
          originalPrice: origGBP,
          percent: cutPercent,
          newPrice: gbpCalc.newPrice,
          effectivePercent: gbpCalc.effectivePercent,
          appliedAt: new Date().toISOString(),
          mode: config.mode,
          seedId: config.seed,
        }
      );
    }
  }

  if (updatedVariants === 0) {
    console.log('No eligible unadjusted variants found (idempotent no-op).');
    return;
  }

  fs.writeFileSync(
    backupPath,
    JSON.stringify({ adjustmentId, seed: config.seed, createdAt: new Date().toISOString(), variants: backupRecords }, null, 2),
    'utf8'
  );
  fs.writeFileSync(CATALOGUE_PATH, JSON.stringify(catalogue, null, 2) + '\n', 'utf8');
  fs.writeFileSync(ADJUSTMENTS_PATH, JSON.stringify([...existingAdjustments, ...newAdjustments], null, 2), 'utf8');

  // Sync PostgreSQL ProductVariant rows if present (single batched query for existing IDs)
  try {
    const prisma = new PrismaClient();
    const existingDbVariants = await prisma.productVariant.findMany({
      where: { id: { in: backupRecords.map((r) => String(r.variantId)) } },
      select: { id: true },
    });
    if (existingDbVariants.length > 0) {
      await prisma.$transaction(
        existingDbVariants.map((row) => {
          const eurAdj = newAdjustments.find((a) => a.variantId === row.id && a.currency === 'EUR');
          const gbpAdj = newAdjustments.find((a) => a.variantId === row.id && a.currency === 'GBP');
          return prisma.productVariant.update({
            where: { id: row.id },
            data: { priceEUR: Number(eurAdj!.newPrice), priceGBP: Number(gbpAdj!.newPrice) },
          });
        })
      );
      console.log(`Synced PostgreSQL ProductVariant table (${existingDbVariants.length} matching rows).`);
    }
    await prisma.$disconnect();
  } catch (err) {
    console.warn('Skipped PostgreSQL sync:', err instanceof Error ? err.message : err);
  }

  console.log(`Applied ${adjustmentId} to ${updatedVariants} variants.`);
  console.log(`Backup written to ${backupPath}`);
}

async function runRollback(adjustmentId?: string) {
  const files = fs
    .readdirSync(path.join(ROOT, 'seo'))
    .filter((f) => f.startsWith('price-backup-') && f.endsWith('.json'))
    .sort()
    .reverse();

  let backupFile: string | undefined;
  for (const f of files) {
    const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, 'seo', f), 'utf8'));
    if (!adjustmentId || parsed.adjustmentId === adjustmentId) {
      backupFile = path.join(ROOT, 'seo', f);
      break;
    }
  }
  if (!backupFile) {
    throw new Error(`No matching backup found for adjustmentId=${adjustmentId || 'latest'}`);
  }

  const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  const catalogue = readCatalogue();
  const byVariant = new Map<string, { priceEUR: number; priceGBP: number }>();
  for (const v of backup.variants) {
    byVariant.set(v.variantId, { priceEUR: v.priceEUR, priceGBP: v.priceGBP });
  }

  let restored = 0;
  for (const product of catalogue.products) {
    for (const variant of product.variants) {
      const orig = byVariant.get(variant.id);
      if (orig) {
        variant.priceEUR = orig.priceEUR;
        variant.priceGBP = orig.priceGBP;
        restored += 1;
      }
    }
  }
  fs.writeFileSync(CATALOGUE_PATH, JSON.stringify(catalogue, null, 2) + '\n', 'utf8');

  if (fs.existsSync(ADJUSTMENTS_PATH)) {
    const existing = JSON.parse(fs.readFileSync(ADJUSTMENTS_PATH, 'utf8')) as Array<Record<string, unknown>>;
    const remaining = existing.filter((a) => a.adjustmentId !== backup.adjustmentId);
    fs.writeFileSync(ADJUSTMENTS_PATH, JSON.stringify(remaining, null, 2), 'utf8');
  }

  try {
    const prisma = new PrismaClient();
    const count = await prisma.productVariant.count();
    if (count > 0) {
      for (const v of backup.variants) {
        await prisma.productVariant.updateMany({
          where: { id: String(v.variantId) },
          data: { priceEUR: Number(v.priceEUR), priceGBP: Number(v.priceGBP) },
        });
      }
    }
    await prisma.$disconnect();
  } catch {
    // Non-fatal
  }

  console.log(`Rolled back ${backup.adjustmentId}: restored ${restored} variants from ${backupFile}`);
}

const cmd = process.argv[2] || 'preview';
if (cmd === 'preview') {
  runPreview().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (cmd === 'apply') {
  runApply().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (cmd === 'rollback') {
  runRollback(process.argv[3]).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  console.error(`Unknown command: ${cmd}. Use preview | apply | rollback [adjustmentId]`);
  process.exit(1);
}
