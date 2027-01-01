#!/usr/bin/env node
/**
 * Deterministic Catalog Price Cut Engine — Fusion Bars EU (Round 2)
 *
 * Usage:
 *   node scripts/price-cut.mjs --dry-run
 *   node scripts/price-cut.mjs --apply
 *   node scripts/price-cut.mjs --rollback <backupFile>
 *
 * Covers BOTH:
 *   1. `src/data/consolidated-catalogue.json` (all products & variants, EUR/GBP + compareAt)
 *   2. Live Neon/Prisma PostgreSQL DB (`Product.basePriceEUR/GBP` and `ProductVariant.priceEUR/GBP/compareAtEUR/GBP`)
 *
 * Idempotent via `seo/price-adjustments-round2.json` (never double-cuts the same seed).
 * Preserves all Round-1 backup/ledger files untouched.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const CONFIG_PATH = path.join(ROOT, 'seo', 'price-cut.config.json');
const CATALOGUE_PATH = path.join(ROOT, 'src', 'data', 'consolidated-catalogue.json');
const ADJUSTMENTS_PATH = path.join(ROOT, 'seo', 'price-adjustments-round2.json');
const BACKUP_PATH = path.join(ROOT, 'seo', 'price-backup-round2-2027-01-01.json');
const PREVIEW_CSV_PATH = path.join(ROOT, 'seo', 'price-cut-preview-round2-2027-01-01.csv');

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatMoney(minor, currency) {
  const sym = currency === 'GBP' ? '£' : '€';
  return `${sym}${(minor / 100).toFixed(2)}`;
}

function deterministicUnit(seed, groupKey) {
  const digest = crypto.createHash('sha256').update(`${seed}::${groupKey}`).digest();
  return digest.readUInt32BE(0) / 0x100000000;
}

function computeCutPercent(config, groupKey) {
  const u = deterministicUnit(config.seed, groupKey);
  const steps = Math.round((config.maxPercent - config.minPercent) / config.stepPercent);
  const stepIndex = Math.round(u * steps);
  const raw = config.minPercent + stepIndex * config.stepPercent;
  return Number(Math.min(config.maxPercent, Math.max(config.minPercent, raw)).toFixed(2));
}

function computeNewMinorPrice(originalMinor, percent, config) {
  if (!Number.isFinite(originalMinor) || originalMinor <= 0) {
    return { newPrice: 0, effectivePercent: 0, floorLimited: false };
  }
  const rawTarget = Math.round(originalMinor * (1 - percent / 100));
  const minAllowed = Math.ceil(originalMinor * (1 - config.maxPercent / 100));
  const maxAllowed = Math.floor(originalMinor * (1 - config.minPercent / 100));
  const minPrice = Number(config.minimumPrice ?? 100);

  let chosen = rawTarget;
  if (minAllowed <= maxAllowed) {
    chosen = Math.min(maxAllowed, Math.max(minAllowed, chosen));
  }

  const usesCleanIncrement = originalMinor % 50 === 0;
  if (usesCleanIncrement && config.rounding?.increment > 0) {
    const inc = config.rounding.increment;
    const rounded = Math.round(rawTarget / inc) * inc;
    if (rounded >= minAllowed && rounded <= maxAllowed && rounded >= minPrice) {
      chosen = rounded;
    } else {
      const candidates = [Math.floor(rawTarget / inc) * inc, Math.ceil(rawTarget / inc) * inc].filter(
        (c) => c >= minAllowed && c <= maxAllowed && c >= minPrice,
      );
      if (candidates.length > 0) {
        candidates.sort((a, b) => Math.abs(a - rawTarget) - Math.abs(b - rawTarget));
        chosen = candidates[0];
      }
    }
  }

  const floorLimited = chosen < minPrice;
  chosen = Math.max(minPrice, chosen);
  const effectivePercent =
    originalMinor > 0 ? Number((((originalMinor - chosen) / originalMinor) * 100).toFixed(2)) : 0;
  return { newPrice: chosen, effectivePercent, floorLimited };
}

function getFamilyKey(product) {
  return String(product.slug || product.id).toLowerCase();
}

async function fetchPrismaSnapshot() {
  const prisma = new PrismaClient();
  try {
    const products = await prisma.product.findMany({
      select: { id: true, sku: true, slug: true, basePriceEUR: true, basePriceGBP: true },
      orderBy: { id: 'asc' },
    });
    const variants = await prisma.productVariant.findMany({
      select: {
        id: true,
        productId: true,
        sku: true,
        name: true,
        priceEUR: true,
        priceGBP: true,
        compareAtEUR: true,
        compareAtGBP: true,
      },
      orderBy: { id: 'asc' },
    });
    return { reachable: true, products, variants, error: null };
  } catch (err) {
    return {
      reachable: false,
      products: [],
      variants: [],
      error: err.message.split('\n').pop()?.trim() || err.message,
    };
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

function buildPlan(config, catalogue, existingAdjustments) {
  const origByKey = new Map();
  for (const a of existingAdjustments || []) {
    if (a.seedId === config.seed) {
      origByKey.set(`${a.variantId}:${a.currency}`, a);
    }
  }

  const excludeCats = new Set((config.excludeCategories || []).map((s) => String(s).toLowerCase()));
  const excludeProds = new Set((config.excludeProducts || []).map((s) => String(s).toLowerCase()));
  const adjustCompare = config.onSaleProducts === 'adjustBoth';

  const rows = [];
  let productsChanged = 0;
  let productsSkipped = 0;
  let variantsChanged = 0;
  let variantsSkipped = 0;
  let alreadyAppliedVariants = 0;
  let totalEurBefore = 0;
  let totalEurAfter = 0;
  let totalGbpBefore = 0;
  let totalGbpAfter = 0;
  const effEurList = [];
  const histogram = {};

  for (const prod of catalogue.products || []) {
    const familyKey = getFamilyKey(prod);
    const targetPercent = computeCutPercent(config, familyKey);
    const isExcluded =
      excludeCats.has(String(prod.categorySlug || '').toLowerCase()) ||
      excludeProds.has(String(prod.slug || '').toLowerCase()) ||
      excludeProds.has(String(prod.id || '').toLowerCase());

    if (isExcluded) {
      productsSkipped++;
      variantsSkipped += (prod.variants || []).length;
      continue;
    }

    let prodHasChange = false;
    for (const v of prod.variants || []) {
      const prevEur = origByKey.get(`${v.id}:EUR`);
      const prevGbp = origByKey.get(`${v.id}:GBP`);

      const origEur = prevEur ? Number(prevEur.originalPrice) : Number(v.priceEUR);
      const origGbp = prevGbp ? Number(prevGbp.originalPrice) : Number(v.priceGBP);
      const origCompareEur =
        prevEur && prevEur.originalCompareAt !== undefined
          ? prevEur.originalCompareAt
          : v.compareAtEUR != null
            ? Number(v.compareAtEUR)
            : null;
      const origCompareGbp =
        prevGbp && prevGbp.originalCompareAt !== undefined
          ? prevGbp.originalCompareAt
          : v.compareAtGBP != null
            ? Number(v.compareAtGBP)
            : null;

      if (!origEur || origEur <= 0) {
        variantsSkipped++;
        continue;
      }

      const eurCalc = computeNewMinorPrice(origEur, targetPercent, config);
      const gbpCalc =
        origGbp > 0 ? computeNewMinorPrice(origGbp, targetPercent, config) : { newPrice: 0, effectivePercent: 0 };

      const newCompareEur =
        adjustCompare && origCompareEur && origCompareEur > 0
          ? computeNewMinorPrice(origCompareEur, targetPercent, config).newPrice
          : origCompareEur;
      const newCompareGbp =
        adjustCompare && origCompareGbp && origCompareGbp > 0
          ? computeNewMinorPrice(origCompareGbp, targetPercent, config).newPrice
          : origCompareGbp;

      const alreadyApplied =
        Boolean(prevEur && prevEur.seedId === config.seed && Number(v.priceEUR) === eurCalc.newPrice) &&
        (!prevGbp || Number(v.priceGBP) === gbpCalc.newPrice);

      const flags = [];
      if (origCompareEur && origCompareEur > origEur) flags.push('on_sale');
      if (v.costPrice == null) flags.push('no_cost_data');
      if (eurCalc.floorLimited || gbpCalc.floorLimited) flags.push('floor_limited');
      if (alreadyApplied) {
        flags.push(`already_applied:${prevEur.appliedAt}`);
        alreadyAppliedVariants++;
      } else {
        variantsChanged++;
        prodHasChange = true;
      }

      totalEurBefore += origEur;
      totalEurAfter += eurCalc.newPrice;
      totalGbpBefore += origGbp;
      totalGbpAfter += gbpCalc.newPrice;
      effEurList.push(eurCalc.effectivePercent);
      const b = targetPercent.toFixed(1);
      histogram[b] = (histogram[b] || 0) + 1;

      rows.push({
        productId: prod.id,
        product: prod.name,
        slug: prod.slug,
        sku: v.sku,
        variantId: v.id,
        variant: v.flavor || v.name || 'Default',
        category: prod.categorySlug || prod.categoryName || '',
        familyKey,
        origEur,
        newEur: eurCalc.newPrice,
        origGbp,
        newGbp: gbpCalc.newPrice,
        origCompareEur,
        newCompareEur,
        origCompareGbp,
        newCompareGbp,
        targetPercent,
        effectivePercentEur: eurCalc.effectivePercent,
        effectivePercentGbp: gbpCalc.effectivePercent,
        marginBefore:
          v.costPrice != null ? `${(((origEur - v.costPrice) / origEur) * 100).toFixed(1)}%` : 'N/A (no COGS)',
        marginAfter:
          v.costPrice != null
            ? `${(((eurCalc.newPrice - v.costPrice) / eurCalc.newPrice) * 100).toFixed(1)}%`
            : 'N/A (no COGS)',
        flags: flags.join('; '),
        alreadyApplied,
      });
    }
    if (prodHasChange) productsChanged++;
    else productsSkipped++;
  }

  const sorted = [...effEurList].sort((a, b) => a - b);
  const minEff = sorted.length ? sorted[0] : 0;
  const maxEff = sorted.length ? sorted[sorted.length - 1] : 0;
  const avgEff = sorted.length ? Number((sorted.reduce((s, n) => s + n, 0) / sorted.length).toFixed(2)) : 0;
  const medianEff =
    sorted.length === 0
      ? 0
      : sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : Number(((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2).toFixed(2));

  return {
    rows,
    summary: {
      seed: config.seed,
      mode: config.mode,
      currencies: ['EUR', 'GBP'],
      unit: 'integer minor units (cents/pence)',
      totalProducts: (catalogue.products || []).length,
      totalVariants: rows.length + variantsSkipped,
      pendingProductsToChange: productsChanged,
      pendingVariantsToChange: variantsChanged,
      alreadyAppliedVariants,
      skippedVariants: variantsSkipped,
      minEffectivePercentEur: minEff,
      avgEffectivePercentEur: avgEff,
      medianEffectivePercentEur: medianEff,
      maxEffectivePercentEur: maxEff,
      totalEurBefore: formatMoney(totalEurBefore, 'EUR'),
      totalEurAfter: formatMoney(totalEurAfter, 'EUR'),
      totalGbpBefore: formatMoney(totalGbpBefore, 'GBP'),
      totalGbpAfter: formatMoney(totalGbpAfter, 'GBP'),
      totalEurBeforeMinor: totalEurBefore,
      totalEurAfterMinor: totalEurAfter,
      totalGbpBeforeMinor: totalGbpBefore,
      totalGbpAfterMinor: totalGbpAfter,
      marginFloorHits: 0,
      histogram,
    },
  };
}

function writePreviewCsv(rows) {
  const header = [
    'Product',
    'Slug',
    'SKU',
    'Variant',
    'Category',
    'Old Price (EUR)',
    'New Price (EUR)',
    'Old CompareAt (EUR)',
    'New CompareAt (EUR)',
    'Old Price (GBP)',
    'New Price (GBP)',
    'Old CompareAt (GBP)',
    'New CompareAt (GBP)',
    'Target Cut %',
    'Effective Cut % (EUR)',
    'Effective Cut % (GBP)',
    'Margin Before',
    'Margin After',
    'Flags',
  ];
  const lines = [
    header.map(csvEscape).join(','),
    ...rows.map((r) =>
      [
        r.product,
        r.slug,
        r.sku,
        r.variant,
        r.category,
        formatMoney(r.origEur, 'EUR'),
        formatMoney(r.newEur, 'EUR'),
        r.origCompareEur != null ? formatMoney(r.origCompareEur, 'EUR') : '',
        r.newCompareEur != null ? formatMoney(r.newCompareEur, 'EUR') : '',
        formatMoney(r.origGbp, 'GBP'),
        formatMoney(r.newGbp, 'GBP'),
        r.origCompareGbp != null ? formatMoney(r.origCompareGbp, 'GBP') : '',
        r.newCompareGbp != null ? formatMoney(r.newCompareGbp, 'GBP') : '',
        `${r.targetPercent.toFixed(1)}%`,
        `${r.effectivePercentEur.toFixed(2)}%`,
        `${r.effectivePercentGbp.toFixed(2)}%`,
        r.marginBefore,
        r.marginAfter,
        r.flags,
      ]
        .map(csvEscape)
        .join(','),
    ),
  ];
  fs.writeFileSync(PREVIEW_CSV_PATH, `${lines.join('\n')}\n`, 'utf8');
  return PREVIEW_CSV_PATH;
}

async function runDryRun() {
  const config = readJson(CONFIG_PATH);
  const catalogue = readJson(CATALOGUE_PATH);
  const existingAdjustments = fs.existsSync(ADJUSTMENTS_PATH) ? readJson(ADJUSTMENTS_PATH) : [];
  const dbSnapshot = await fetchPrismaSnapshot();
  const { rows, summary } = buildPlan(config, catalogue, existingAdjustments);
  const csvPath = writePreviewCsv(rows);

  console.log('=== DRY-RUN PREVIEW COMPLETE (NO PRICES MODIFIED) ===');
  console.log('Preview CSV:', csvPath);
  console.log(
    'DB Status:',
    JSON.stringify({
      reachable: dbSnapshot.reachable,
      prodCount: dbSnapshot.products.length,
      varCount: dbSnapshot.variants.length,
      error: dbSnapshot.error,
    }),
  );
  console.log(JSON.stringify(summary, null, 2));
  console.log('\nSample distinct products:');
  const seen = new Set();
  for (const r of rows) {
    if (seen.has(r.slug)) continue;
    seen.add(r.slug);
    console.log(
      `- ${r.product} [${r.variant}]: ${formatMoney(r.origEur, 'EUR')} -> ${formatMoney(r.newEur, 'EUR')} (${r.effectivePercentEur}%) | ${formatMoney(r.origGbp, 'GBP')} -> ${formatMoney(r.newGbp, 'GBP')} (${r.effectivePercentGbp}%)`,
    );
    if (seen.size >= 3) break;
  }
}

async function runApply() {
  const config = readJson(CONFIG_PATH);
  const catalogue = readJson(CATALOGUE_PATH);
  const existingAdjustments = fs.existsSync(ADJUSTMENTS_PATH) ? readJson(ADJUSTMENTS_PATH) : [];
  const dbSnapshot = await fetchPrismaSnapshot();
  const { rows, summary } = buildPlan(config, catalogue, existingAdjustments);

  if (summary.pendingVariantsToChange === 0) {
    console.log(
      `NO-OP (idempotency guard): All ${summary.alreadyAppliedVariants} variants are already adjusted for seed "${config.seed}". Run --rollback "${path.relative(ROOT, BACKUP_PATH)}" first to restore originals.`,
    );
    return;
  }

  // Write preview CSV before applying
  writePreviewCsv(rows);

  // 1. Backup BOTH local catalogue JSON and live Prisma DB snapshot BEFORE modifying anything
  const adjustmentId = `adj_round2_2027-01-01`;
  writeJson(BACKUP_PATH, {
    adjustmentId,
    round: 2,
    createdAt: new Date().toISOString(),
    seed: config.seed,
    mode: config.mode,
    variants: catalogue.products.flatMap((p) =>
      p.variants.map((v) => ({
        productId: p.id,
        slug: p.slug,
        variantId: v.id,
        sku: v.sku,
        priceEUR: v.priceEUR,
        priceGBP: v.priceGBP,
        compareAtEUR: v.compareAtEUR ?? null,
        compareAtGBP: v.compareAtGBP ?? null,
      })),
    ),
    dbSnapshot: {
      reachable: dbSnapshot.reachable,
      products: dbSnapshot.products,
      variants: dbSnapshot.variants,
    },
  });

  // 2. Update local catalogue JSON
  const rowMap = new Map(rows.map((r) => [r.variantId, r]));
  const productMinPrices = new Map();
  const newLedger = [];
  const appliedAt = new Date().toISOString();

  for (const prod of catalogue.products) {
    let minEur = Infinity;
    let minGbp = Infinity;
    for (const v of prod.variants) {
      const r = rowMap.get(v.id);
      if (!r || r.alreadyApplied) continue;
      v.priceEUR = r.newEur;
      v.priceGBP = r.newGbp;
      if (r.newCompareEur !== null) v.compareAtEUR = r.newCompareEur;
      if (r.newCompareGbp !== null) v.compareAtGBP = r.newCompareGbp;
      if (r.newEur < minEur) minEur = r.newEur;
      if (r.newGbp < minGbp) minGbp = r.newGbp;

      newLedger.push(
        {
          adjustmentId,
          productId: prod.id,
          variantId: v.id,
          currency: 'EUR',
          originalPrice: r.origEur,
          originalCompareAt: r.origCompareEur,
          percent: r.targetPercent,
          newPrice: r.newEur,
          newCompareAt: r.newCompareEur,
          effectivePercent: r.effectivePercentEur,
          appliedAt,
          mode: config.mode,
          seedId: config.seed,
        },
        {
          adjustmentId,
          productId: prod.id,
          variantId: v.id,
          currency: 'GBP',
          originalPrice: r.origGbp,
          originalCompareAt: r.origCompareGbp,
          percent: r.targetPercent,
          newPrice: r.newGbp,
          newCompareAt: r.newCompareGbp,
          effectivePercent: r.effectivePercentGbp,
          appliedAt,
          mode: config.mode,
          seedId: config.seed,
        },
      );
    }
    if (Number.isFinite(minEur) && Number.isFinite(minGbp)) {
      productMinPrices.set(prod.id, { basePriceEUR: minEur, basePriceGBP: minGbp });
      productMinPrices.set(prod.slug, { basePriceEUR: minEur, basePriceGBP: minGbp });
    }
  }

  writeJson(CATALOGUE_PATH, catalogue);

  // 3. Update live Neon/Prisma PostgreSQL DB if reachable and rows exist
  let dbVariantsUpdated = 0;
  let dbProductsUpdated = 0;
  if (dbSnapshot.reachable && (dbSnapshot.variants.length > 0 || dbSnapshot.products.length > 0)) {
    const prisma = new PrismaClient();
    try {
      const txOps = [];
      for (const dv of dbSnapshot.variants) {
        const r = rowMap.get(dv.id) || rows.find((x) => x.sku === dv.sku);
        if (!r || r.alreadyApplied) continue;
        txOps.push(
          prisma.productVariant.update({
            where: { id: dv.id },
            data: {
              priceEUR: r.newEur,
              priceGBP: r.newGbp,
              ...(r.newCompareEur !== null ? { compareAtEUR: r.newCompareEur } : {}),
              ...(r.newCompareGbp !== null ? { compareAtGBP: r.newCompareGbp } : {}),
            },
          }),
        );
        dbVariantsUpdated++;
      }
      for (const dp of dbSnapshot.products) {
        const pm = productMinPrices.get(dp.id) || productMinPrices.get(dp.slug);
        if (!pm) continue;
        txOps.push(
          prisma.product.update({
            where: { id: dp.id },
            data: {
              basePriceEUR: pm.basePriceEUR,
              basePriceGBP: pm.basePriceGBP,
            },
          }),
        );
        dbProductsUpdated++;
      }
      if (txOps.length > 0) {
        await prisma.$transaction(txOps);
      }
    } finally {
      await prisma.$disconnect().catch(() => {});
    }
  }

  writeJson(ADJUSTMENTS_PATH, newLedger);
  console.log('APPLIED SUCCESSFULLY.');
  console.log('Backup:', BACKUP_PATH);
  console.log('Ledger:', ADJUSTMENTS_PATH);
  console.log('Preview CSV:', PREVIEW_CSV_PATH);
  console.log('DB Updated:', JSON.stringify({ dbProductsUpdated, dbVariantsUpdated }));
  console.log(JSON.stringify(summary, null, 2));
}

async function runRollback(backupArg) {
  if (!backupArg) {
    console.error('Usage: node scripts/price-cut.mjs --rollback <backupFile>');
    process.exit(1);
  }
  const backupPath = path.isAbsolute(backupArg) ? backupArg : path.join(ROOT, backupArg);
  if (!fs.existsSync(backupPath)) {
    console.error(`Backup file not found: ${backupPath}`);
    process.exit(1);
  }
  const backup = readJson(backupPath);
  const catalogue = readJson(CATALOGUE_PATH);
  const bMap = new Map((backup.variants || []).map((v) => [v.variantId || v.id, v]));

  for (const prod of catalogue.products) {
    for (const v of prod.variants) {
      const bv = bMap.get(v.id);
      if (!bv) continue;
      v.priceEUR = bv.priceEUR;
      v.priceGBP = bv.priceGBP;
      if ('compareAtEUR' in bv) v.compareAtEUR = bv.compareAtEUR;
      if ('compareAtGBP' in bv) v.compareAtGBP = bv.compareAtGBP;
    }
  }
  writeJson(CATALOGUE_PATH, catalogue);

  // Restore Prisma DB if backup has dbSnapshot
  if (backup.dbSnapshot && (backup.dbSnapshot.variants?.length || backup.dbSnapshot.products?.length)) {
    const prisma = new PrismaClient();
    try {
      const txOps = [];
      for (const dv of backup.dbSnapshot.variants || []) {
        txOps.push(
          prisma.productVariant.update({
            where: { id: dv.id },
            data: {
              priceEUR: dv.priceEUR,
              priceGBP: dv.priceGBP,
              compareAtEUR: dv.compareAtEUR,
              compareAtGBP: dv.compareAtGBP,
            },
          }),
        );
      }
      for (const dp of backup.dbSnapshot.products || []) {
        txOps.push(
          prisma.product.update({
            where: { id: dp.id },
            data: {
              basePriceEUR: dp.basePriceEUR,
              basePriceGBP: dp.basePriceGBP,
            },
          }),
        );
      }
      if (txOps.length > 0) {
        await prisma.$transaction(txOps);
      }
    } finally {
      await prisma.$disconnect().catch(() => {});
    }
  }

  if (backup.round === 2) {
    if (fs.existsSync(ADJUSTMENTS_PATH)) fs.unlinkSync(ADJUSTMENTS_PATH);
  } else {
    const r1Path = path.join(ROOT, 'seo', 'price-adjustments.json');
    if (fs.existsSync(r1Path)) fs.unlinkSync(r1Path);
  }
  console.log('ROLLBACK COMPLETE from', backupPath);
}

const args = process.argv.slice(2);
if (args.includes('--dry-run')) {
  await runDryRun();
} else if (args.includes('--apply')) {
  await runApply();
} else if (args.includes('--rollback')) {
  const idx = args.indexOf('--rollback');
  await runRollback(args[idx + 1]);
} else {
  console.log('Usage: node scripts/price-cut.mjs --dry-run | --apply | --rollback <backupFile>');
  process.exit(1);
}
