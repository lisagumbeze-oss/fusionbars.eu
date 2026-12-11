# Fusion Mushroom Bars EU — SEO + GEO Audit, Implementation & 90-Day Roadmap

**Domain:** `https://fusionbars.eu`  
**Stack:** Next.js 16.3.8 (App Router, Turbopack, SSR/dynamic locale routes), React, Tailwind CSS, Prisma + PostgreSQL  
**Audit Date:** 2026-12-11  

> **Scope & Honesty Note:** No live analytics (GA4) or Search Console API credentials are connected to this repository (`analytics_setup.md` records a single 2026-10-08 Search Console baseline of 0 clicks, 5 impressions, 0% CTR, average position 25). Nothing in this document fabricates traffic, rankings, Core Web Vitals field data, reviews, or AI citations. Unmeasured metrics remain marked **Unspecified**.

---

## 1. Area Audit Scores (Pre-Fix vs. Post-Fix Code Readiness)

| Area | Baseline Score | Post-Fix Code Score | Primary Drivers |
|---|---:|---:|---|
| Crawling & Indexing | 78 / 100 | 94 / 100 | Added explicit AI retrieval bot rules (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, etc.), deterministic sitemap `lastmod`, custom `not-found.tsx`, permanent root redirect, and `manifest.ts`. |
| Rendering & CWV Readiness | 82 / 100 | 84 / 100 | SSR HTML across public pages, hero `Image` with `priority` + `sizes`, clean Tailwind CSS. Live Lighthouse / CrUX field metrics remain unmeasured until verified against production URL. |
| Security & Mobile | 92 / 100 | 92 / 100 | HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP, 44px tap targets, responsive mobile stacks, `X-Robots-Tag: noindex` on private paths. |
| On-Page & International i18n | 76 / 100 | 91 / 100 | Replaced 512×512 `og-image.png` with dynamic `1200×630` `/opengraph-image`, fixed `hreflang` on `/wholesale` (removed `noindex` locales), added reciprocal `hreflang` on multi-locale indexable legal routes, shortened overlong meta descriptions to 136–159 chars. |
| Structured Data (JSON-LD) | 80 / 100 | 94 / 100 | Added `ContactPoint` on `Organization`, `CollectionPage`/`ItemList` on `/shop`, `AboutPage` on `/about`, `ContactPage` on `/contact`, `image` on `BlogPosting`, and `seller`/`OfferShippingDetails`/`MerchantReturnPolicy` on `Product` offers. Kept `AggregateRating`/`sameAs` absent (no fabricated reviews or profiles). |
| GEO & E-E-A-T | 79 / 100 | 88 / 100 | Server-rendered `<QuickAnswer>` blocks on home/shop/about/faq/news, honest shop-desk attribution, factual `llms.txt` updated with `/en/wholesale` tiers, citation baseline prompt set added. Hub-copy alignment item flagged below for owner verification. |

---

## 2. Prioritized Findings & Resolutions

### Critical / High
1. **Unintentional `hreflang` pointer to `noindex` pages (`src/lib/wholesale-metadata.ts`):**
   - *Finding:* `buildWholesaleMetadata` emitted `languages` entries for `de, fr, es, it, nl`, even though non-English `/wholesale` pages carry `robots: noindex, follow` and canonicalize to `/en/wholesale`.
   - *Fix Applied:* Restricted `alternates.languages` on wholesale metadata to `{ en, 'x-default' }` pointing strictly to `https://fusionbars.eu/en/wholesale`, and added reciprocal 6-locale `hreflang` automatically in `src/lib/page-metadata.ts` only for indexable multi-locale legal routes (`/privacy`, `/terms`, `/shipping`, `/refunds`, and published `/legal/*` translations).
2. **Sub-optimal `og:image` dimensions (`512×512`) across shareable pages (`src/lib/page-metadata.ts`):**
   - *Finding:* Default Open Graph image was `/images/brand/og-image.png` (`512×512`).
   - *Fix Applied:* Added `src/app/opengraph-image.tsx` generating a crisp `1200×630` PNG brand card and updated `OG_IMAGE` in `src/lib/page-metadata.ts` (shared by `src/app/layout.tsx` and all `publicPageMetadata` callers).
3. **Editorial Hub Routing Copy vs. Runtime Hub Allocation (`docs` / Owner Verification Needed — No Copy Mutated Unilaterally):**
   - *Finding:* Editorial copy across `src/app/[locale]/page.tsx`, `src/app/[locale]/about/page.tsx`, `src/app/[locale]/faq/page.tsx`, `src/app/[locale]/shipping/page.tsx`, and `src/domain/content/news-posts.ts` states that **Italy, UK, and Ireland** ship from the **France hub**, whereas `src/domain/inventory/HubAllocationService.ts` routes **`IT -> ES`**, **`GB -> NL`**, **`IE -> NL`**.
   - *Recommendation:* Confirm which operational mapping reflects real warehouse dispatch (`HubAllocationService.ts` vs. storefront copy) and synchronize them before scaling country-level search traffic.

### Medium
4. **Missing Custom 404 (`src/app/not-found.tsx`), Web Manifest (`src/app/manifest.ts`), and Temporary Root Redirect (`src/app/page.tsx`):**
   - *Fix Applied:* Added branded `src/app/not-found.tsx`, `src/app/manifest.ts`, and switched root `/` from `redirect` (307) to `permanentRedirect` (308).
5. **Explicit AI Retrieval Bot Policy & Sitemap Freshness (`src/app/robots.ts`, `src/app/sitemap.ts`):**
   - *Fix Applied:* Explicitly listed `Googlebot`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User` with `allow: '/'` and private path exclusions. Replaced `new Date()` sitemap `lastmod` with deterministic build/publish dates (`isoDate(post.date)` for news posts).
6. **Overlong Meta Descriptions (>160 chars) on Core Landing Pages:**
   - *Fix Applied:* Tightened descriptions on `/[locale]` (home), `/[locale]/about`, `/[locale]/faq`, and `/[locale]/shipping` to 136–159 characters.
7. **Incomplete Schema Graph Coverage:**
   - *Fix Applied:* Added `CollectionPage` + `ItemList` on `/[locale]/shop`, `AboutPage` on `/[locale]/about`, `ContactPage` on `/[locale]/contact`, `ContactPoint` on `Organization`, `image` on `BlogPosting`, and `OfferShippingDetails` + `MerchantReturnPolicy` on `Product` JSON-LD offers.

### Low
8. **`public/llms.txt` Missing Wholesale Surface:**
   - *Fix Applied:* Added `/en/wholesale` and public bulk quantity tiers (`10–49: -5%`, `50–99: -10%`, `100+: -15%`). Note: `llms.txt` is an advisory markdown index and does not control search rankings.

---

## 3. Owner Action List (Outside Code Scope)

1. **Google Search Console (`sc-domain:fusionbars.eu`):**
   - Confirm property verification, submit `https://fusionbars.eu/sitemap.xml`, inspect live rendered HTML for `/en`, `/en/shop`, `/en/wholesale`, and a sample `/en/products/[slug]`.
2. **Bing Webmaster Tools (Feeds Microsoft Copilot & Bing Search):**
   - Verify `fusionbars.eu`, submit `https://fusionbars.eu/sitemap.xml`, and optionally configure IndexNow API key notification on content/product updates.
3. **GA4 & AI Referral Segmentation:**
   - Create/connect GA4 property, configure consent handling aligned with `src/app/[locale]/privacy`, mark completed orders as the primary conversion event, and create an **AI Search & Assistants** channel group capturing referrals matching `(chatgpt\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai|edgeservices\.bing\.com)`.
4. **Decide AI Training Bot Policy (`robots.txt`):**
   - Live search retrieval bots (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `Googlebot`, `Bingbot`) are explicitly allowed. Confirm whether you also want to disallow training crawlers (`GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`, `Applebot-Extended`). Also confirm Cloudflare / host WAF rules do not challenge AI retrieval user-agents.
5. **Confirm Shipping Hub Copy vs. Code:**
   - Decide whether `HubAllocationService.ts` (`IT -> ES`, `GB/IE -> NL`) or editorial copy (`IT/GB/IE -> FR`) represents actual operations and align the other side.
6. **Official Profiles & Business Verification:**
   - If/when you create a verified Google Business Profile or official social/directory profiles, supply the verified URLs so they can be linked cleanly via `sameAs` / `Organization`. Do not create or claim unverified profiles.
7. **Google Merchant Center Product Feed:**
   - Produce a structured product feed matching exact EUR prices, availability (`InStock`), SKUs, and absolute product images for Shopping & AI shopping surfaces.
8. **Run Production PageSpeed / Lighthouse Audits:**
   - Run mobile and desktop Lighthouse against live `https://fusionbars.eu/en`, `/en/shop`, `/en/wholesale`, and product pages after deploying to record field/lab LCP, INP, and CLS.

---

## 4. 30 / 60 / 90-Day SEO + GEO Roadmap & KPIs

### Days 1–30: Technical Verification & Measurement
- **Owner / Ops:** Verify GSC + Bing Webmaster Tools, submit `/sitemap.xml`, connect GA4 + AI referral channel, resolve hub-copy discrepancy.
- **Dev / Content:** Run post-deploy Lighthouse mobile + desktop benchmarks; run first manual 25-prompt pass in `docs/AI_CITATION_BASELINE.md` and log baseline results.
- **Merchant:** Generate & validate Google Merchant Center feed from `CatalogService` catalogue + EUR pricing.

### Days 31–60: Content Depth, Category Authority & Schema Expansion
- Add unique category editorial intros (stored & approved via catalogue governance) above/below the grid on filtered `/en/shop?category=...` views while maintaining canonical `/en/shop` discipline.
- Expand product specifications & usage tables where missing factual culinary/composition details (never adding unverified medical claims).
- Conduct first monthly Search Console query analysis + second AI citation benchmark run; fix any factual inaccuracies surfaced in AI answers directly on source pages.

### Days 61–90: Off-Site Corroboration & Iterative Refresh
- Honest third-party corroboration: submit verified business/brand listing to legitimate European specialty confectionery / artisanal food directories and collect genuine verified-buyer reviews (only real reviews may later feed `AggregateRating`).
- Refresh `news` articles with dated factual updates (`dateModified`) and expand FAQ entries strictly from real support desk (`sales@fusionbars.eu`) questions.

### KPI Framework (Targets set after Month 1 post-deploy baseline)
| Metric | Source | 2026-10-08 Baseline | Status |
|---|---|---:|---|
| Search Console Clicks / Impressions / Avg Position | Google Search Console | 0 clicks / 5 imp / pos 25.0 | Active monitoring after sitemap indexation |
| Indexed Canonical URLs (`/en/...`) vs. Submitted | GSC Index Coverage | Unspecified | Track weekly |
| Bing & Copilot Indexed Pages | Bing Webmaster Tools | Unspecified | Verify setup |
| Core Web Vitals (75th pct LCP ≤2.5s, INP ≤200ms, CLS ≤0.1) | CrUX / PageSpeed Insights | Unspecified | Measure post-deploy |
| Organic Conversions & Wholesale Orders | GA4 + Order DB | Unspecified | Track post-GA4 setup |
| AI Referral Sessions (`chatgpt.com`, `perplexity.ai`, etc.) | GA4 Channel Group | Unspecified | Track post-GA4 setup |
| Brand Mention & Citation Rate (25-prompt set) | `docs/AI_CITATION_BASELINE.md` | Unspecified (0 / 25 tested so far) | Run monthly |

---

## 5. Semrush Organic Positions & Keyword Baseline (2026-12-10 / 2026-12-11)

Recorded from Semrush exports for Germany (DE), Spain (ES), Italy (IT), and Italy Broad Match:

### Observed Organic Positions (`fusionbars.eu`)
| Market | Keyword | Pos | Search Vol | KD | Ranked URL | Est. Traffic |
|---|---|---:|---:|---:|---|---:|
| IT | `fusion bars` | 12 | 260 | 29 | `https://fusionbars.eu/en/shop` | 1 |
| IT | `fusion bars` | 16 | 260 | 29 | `http://fusionbars.eu/` *(HTTP)* | 0 |
| IT | `fusion bars` | 20 | 260 | 29 | `https://fusionbars.eu/en/products/fusion-mushroom-fruit-gummies` | 0 |
| ES | `fusion bars` | 20 | 140 | 17 | `https://fusionbars.eu/` | 0 |
| ES | `fusion chocolate` | 70 | 50 | 20 | `https://fusionbars.eu/` | 0 |
| DE | `fusion bar` | 32 | 140 | 16 | `https://fusionbars.eu/` | 0 |

### Italy Broad-Match Filtering (`fusion-bars_broad-match_it_2026-12-11`)
- Out of **100** broad-match terms returned, **98 are irrelevant homonyms** and excluded from targeting: hospitality/sushi/cocktail venues (e.g., *the fusion bar firenze*, *66 fusion bar*), Italian geographic/financial terms (*bari fusione*, *banca popolare di bari fusione*), and vehicle/kitesurfing accessories (*ford fusion roof bars*, *flysurfer fusion bar*).
- **2 valid commercial targets** remain: `fusion bars` (260/mo, KD 29 — currently #12) and `fusion bar` (210/mo, **KD 15** — quick-win opportunity triggering Image pack and People Also Ask SERP features).

### Cannibalization & Consolidation Actions
1. **HTTP / Bare Root `/` Split:** Signals for `fusion bars` in Italy were split across `/en/shop` (#12), `http://fusionbars.eu/` (#16), and gummies (#20), while DE and ES ranked the bare `/` URL. Switching `src/app/page.tsx` to `permanentRedirect('/en')` (308) and verifying HTTP → HTTPS permanent consolidation on Vercel Domains resolves this split.
2. **Shop Title Alignment (`src/app/[locale]/shop/page.tsx`):** Updated the shop `<title>` to `Shop Fusion Bars, Chocolate & Gummies | Fusion EU` (49 chars) so `/en/shop` explicitly aligns with `fusion bars` and `fusion bar` commercial intent without competing with the gummies product page.
3. **Striking-Distance Targets:** Push `fusion bars` (IT #12 → Top 10, ES #20 → Top 10) and capture `fusion bar` (IT KD 15, DE #32 → Top 20) using server-rendered `QuickAnswer` / FAQ blocks, `CollectionPage` + `Product` schema, and clean image alt text/filenames.
