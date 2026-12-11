import fs from 'fs';
import path from 'path';
import type { BlogConfig, BlogImageAsset, ImageManifestEntry, TopicItem } from './types';

const ROOT = process.cwd();
const IMAGE_OUTPUT_DIR = path.join(ROOT, 'public', 'images', 'blog');
const MANIFEST_PATH = path.join(ROOT, 'seo', 'image-manifest.json');

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function appendManifest(entry: ImageManifestEntry) {
  ensureDir(path.dirname(MANIFEST_PATH));
  let list: ImageManifestEntry[] = [];
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      list = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as ImageManifestEntry[];
    } catch {
      list = [];
    }
  }
  const filtered = list.filter((item) => item.src !== entry.src);
  filtered.unshift(entry);
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(filtered.slice(0, 200), null, 2)}\n`, 'utf8');
}

function buildBrandedSvg(opts: { width: number; height: number; seed: number; variant: 'featured' | 'inpost-a' | 'inpost-b' }): string {
  const { width, height, seed, variant } = opts;
  const shiftX = (seed % 7) * 28;
  const shiftY = (seed % 5) * 22;

  if (variant === 'featured') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FBFBF9"/>
      <stop offset="55%" stop-color="#F0F4F1"/>
      <stop offset="100%" stop-color="#E5E3DD"/>
    </linearGradient>
    <linearGradient id="cacao" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3B2A22"/>
      <stop offset="100%" stop-color="#1E1410"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <circle cx="${960 - shiftX}" cy="${160 + shiftY}" r="220" fill="#4A5D4E" opacity="0.12"/>
  <circle cx="${210 + shiftX}" cy="${520 - shiftY}" r="180" fill="#4A5D4E" opacity="0.09"/>
  <rect x="80" y="96" width="1040" height="438" rx="28" fill="#FFFFFF" stroke="#E5E3DD" stroke-width="2"/>
  <g transform="translate(${180 + (shiftX % 40)}, 175)">
    <rect x="0" y="0" width="380" height="270" rx="18" fill="url(#cacao)"/>
    <rect x="26" y="24" width="98" height="98" rx="8" fill="#4D372D" opacity="0.72"/>
    <rect x="140" y="24" width="98" height="98" rx="8" fill="#4D372D" opacity="0.82"/>
    <rect x="254" y="24" width="98" height="98" rx="8" fill="#4D372D" opacity="0.68"/>
    <rect x="26" y="142" width="98" height="98" rx="8" fill="#4D372D" opacity="0.78"/>
    <rect x="140" y="142" width="98" height="98" rx="8" fill="#4D372D" opacity="0.65"/>
    <rect x="254" y="142" width="98" height="98" rx="8" fill="#4D372D" opacity="0.85"/>
  </g>
  <g transform="translate(650, 180)">
    <path d="M120 20 C220 20, 290 95, 290 195 C190 195, 120 120, 120 20 Z" fill="#4A5D4E" opacity="0.88"/>
    <path d="M105 90 C45 125, 25 190, 60 250 C125 225, 145 155, 105 90 Z" fill="#6F8473" opacity="0.72"/>
    <circle cx="240" cy="235" r="24" fill="#3B2A22" opacity="0.85"/>
    <circle cx="185" cy="252" r="14" fill="#4D372D" opacity="0.75"/>
  </g>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
  <rect width="${width}" height="${height}" fill="#F0F4F1"/>
  <rect x="44" y="44" width="${width - 88}" height="${height - 88}" rx="20" fill="#FFFFFF" stroke="#E5E3DD" stroke-width="2"/>
  <circle cx="${Math.round(width * 0.35)}" cy="${Math.round(height * 0.52)}" r="${variant === 'inpost-a' ? 115 : 95}" fill="#3B2A22" opacity="0.86"/>
  <circle cx="${Math.round(width * 0.62)}" cy="${Math.round(height * 0.48)}" r="${variant === 'inpost-a' ? 130 : 115}" fill="#4A5D4E" opacity="0.78"/>
  <rect x="${Math.round(width * 0.44)}" y="${Math.round(height * 0.34)}" width="140" height="140" rx="16" fill="#E5E3DD" opacity="0.65"/>
</svg>`;
}

async function generateWithOpenAi(prompt: string, apiKey: string): Promise<Buffer | null> {
  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.BLOG_IMAGE_MODEL || 'gpt-image-1',
        prompt,
        size: '1536x1024',
        n: 1,
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const first = json.data?.[0];
    if (first?.b64_json) return Buffer.from(first.b64_json, 'base64');
    if (first?.url) {
      const imgRes = await fetch(first.url);
      if (imgRes.ok) return Buffer.from(await imgRes.arrayBuffer());
    }
    return null;
  } catch {
    return null;
  }
}

async function generateWithGemini(prompt: string, model: string, apiKey: string): Promise<Buffer | null> {
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateImages({
      model,
      prompt,
      config: { numberOfImages: 1, aspectRatio: '16:9' },
    });
    const b64 = response.generatedImages?.[0]?.image?.imageBytes;
    return b64 ? Buffer.from(b64, 'base64') : null;
  } catch {
    return null;
  }
}

function resolveCatalogProductImage(topic: TopicItem): string {
  const kw = topic.keyword.toLowerCase();
  if (kw.includes('gumm')) return '/images/products/berry-citrus-gummies.jpg';
  if (topic.targetPage.includes('wholesale') || topic.targetPage.includes('bundles')) {
    return '/images/products/fusion-100-bars-boutique-box.png';
  }
  return '/images/products/chocolate-bar.png';
}

export class BlogImagePipeline {
  static async producePostImages(params: {
    slug: string;
    topic: TopicItem;
    prompts: string[];
    altTexts: string[];
    config: BlogConfig;
    dryRun?: boolean;
  }): Promise<{ featuredImage: BlogImageAsset; inPostImages: BlogImageAsset[]; imagesGeneratedCount: number }> {
    const { slug, topic, prompts, altTexts, config, dryRun = false } = params;
    ensureDir(IMAGE_OUTPUT_DIR);

    const safeAltFeatured =
      altTexts[0]?.trim() || `${topic.workingTitle} — Belgian artisanal chocolate editorial illustration`;
    const safeAltInPost =
      altTexts[1]?.trim() || `${topic.keyword} format and packaging composition in European shop aesthetic`;

    const featuredPrompt = `${prompts[0] || `Belgian dark couverture chocolate squares on matte stone beside minimalist botanical motif, soft natural daylight`}. Minimal editorial style, #FBFBF9 and #4A5D4E palette, zero text, zero people, zero logos.`;

    const apiKey = process.env.BLOG_IMAGE_API_KEY?.trim() || '';
    const provider = (process.env.BLOG_IMAGE_PROVIDER || config.imageProvider || 'svg').toLowerCase();
    const model = process.env.BLOG_IMAGE_MODEL || config.imageModel || 'imagen-3.0-generate-002';

    let featuredBuffer: Buffer | null = null;
    let featuredGenerator = 'branded-svg-fallback';
    let featuredAiGenerated = false;
    let imagesGeneratedCount = 0;

    if (!dryRun && apiKey && provider !== 'svg') {
      for (let attempt = 0; attempt < 2 && !featuredBuffer; attempt += 1) {
        featuredBuffer =
          provider === 'openai'
            ? await generateWithOpenAi(featuredPrompt, apiKey)
            : await generateWithGemini(featuredPrompt, model, apiKey);
      }
      if (featuredBuffer) {
        featuredGenerator = `${provider}:${model}`;
        featuredAiGenerated = true;
        imagesGeneratedCount += 1;
      }
    }

    const featuredFileName = featuredBuffer ? `${slug}-featured.png` : `${slug}-featured.svg`;
    const featuredRelPath = `/images/blog/${featuredFileName}`;
    const featuredDiskPath = path.join(IMAGE_OUTPUT_DIR, featuredFileName);

    if (!dryRun) {
      if (featuredBuffer) {
        fs.writeFileSync(featuredDiskPath, featuredBuffer);
      } else {
        const seed = slug.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const svg = buildBrandedSvg({ width: 1200, height: 630, seed, variant: 'featured' });
        fs.writeFileSync(featuredDiskPath, svg, 'utf8');
      }
      appendManifest({
        slug,
        src: featuredRelPath,
        role: 'featured',
        generator: featuredGenerator,
        aiGenerated: featuredAiGenerated,
        prompt: featuredPrompt,
        alt: safeAltFeatured,
        width: 1200,
        height: 630,
        createdAt: new Date().toISOString(),
      });
    }

    const inPostImages: BlogImageAsset[] = [];
    if (topic.contentType === 'product-spotlight' || topic.targetPage.includes('/products/')) {
      const catalogSrc = resolveCatalogProductImage(topic);
      inPostImages.push({
        role: 'in-post',
        src: catalogSrc,
        alt: safeAltInPost,
        width: 800,
        height: 800,
        caption: `Official catalog format for ${topic.keyword}.`,
        aiGenerated: false,
        generator: 'catalog-product-photo',
      });
    } else {
      const inPostName = `${slug}-detail.svg`;
      const inPostRel = `/images/blog/${inPostName}`;
      if (!dryRun) {
        const seed = slug.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
        const svg = buildBrandedSvg({ width: 960, height: 540, seed, variant: 'inpost-a' });
        fs.writeFileSync(path.join(IMAGE_OUTPUT_DIR, inPostName), svg, 'utf8');
        appendManifest({
          slug,
          src: inPostRel,
          role: 'in-post',
          generator: 'branded-svg-fallback',
          aiGenerated: false,
          prompt: prompts[1] || safeAltInPost,
          alt: safeAltInPost,
          width: 960,
          height: 540,
          createdAt: new Date().toISOString(),
        });
      }
      inPostImages.push({
        role: 'in-post',
        src: inPostRel,
        alt: safeAltInPost,
        width: 960,
        height: 540,
        caption: `Structured reference illustration for ${topic.keyword}.`,
        aiGenerated: false,
        generator: 'branded-svg-fallback',
      });
    }

    return {
      featuredImage: {
        role: 'featured',
        src: dryRun ? '/opengraph-image' : featuredRelPath,
        alt: safeAltFeatured,
        width: 1200,
        height: 630,
        aiGenerated: featuredAiGenerated,
        generator: featuredGenerator,
      },
      inPostImages,
      imagesGeneratedCount,
    };
  }
}
