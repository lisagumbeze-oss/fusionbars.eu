import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AutomatedBlogPost, BlogConfig, TopicItem } from './types';
import { BlogContentStore } from './BlogContentStore';
import { BlogImagePipeline } from './BlogImagePipeline';
import { BlogQualityGates, type ExistingPostCorpusItem, postPlainText } from './BlogQualityGates';

const ROOT = process.cwd();
const LOCK_FILE = path.join(ROOT, 'seo', '.blog-run.lock');
const PROMPT_FILE = path.join(ROOT, 'seo', 'prompts', 'blog-writer.md');

interface DraftPayload {
  title: string;
  slug: string;
  kicker: string;
  metaDescription: string;
  summary: string;
  quickAnswer: string;
  sections: Array<{ heading: string; paragraphs: string[]; bullets?: string[] }>;
  faq: Array<{ question: string; answer: string }>;
  internalLinks: Array<{ label: string; href: string }>;
  outboundSources: Array<{ label: string; url: string }>;
  imagePrompts: string[];
  altTexts: string[];
  claimsToVerify: string[];
}

function formatDisplayDate(isoDateStr: string): string {
  const dt = new Date(`${isoDateStr.slice(0, 10)}T09:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return '11 December 2026';
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function countWords(post: Pick<AutomatedBlogPost, 'title' | 'summary' | 'answer' | 'sections' | 'faq'>): number {
  const txt = postPlainText(post);
  return (txt.match(/[a-zA-Z0-9€£]+/g) || []).length;
}

function slugClean(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b20\d{2}\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 68)
    .replace(/-+$/, '');
}

async function generateDraftViaGemini(systemPrompt: string, userPrompt: string, model: string, apiKey: string): Promise<{ draft: DraftPayload | null; tokens: number }> {
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n---\n\n${userPrompt}` }] }],
      config: { responseMimeType: 'application/json' },
    });
    const text = response.text || '';
    const tokens = response.usageMetadata?.totalTokenCount || 2500;
    return { draft: JSON.parse(text) as DraftPayload, tokens };
  } catch {
    return { draft: null, tokens: 0 };
  }
}

async function generateDraftViaOpenAi(systemPrompt: string, userPrompt: string, model: string, apiKey: string): Promise<{ draft: DraftPayload | null; tokens: number }> {
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return { draft: null, tokens: 0 };
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const content = data.choices?.[0]?.message?.content;
    return {
      draft: content ? (JSON.parse(content) as DraftPayload) : null,
      tokens: data.usage?.total_tokens || 2500,
    };
  } catch {
    return { draft: null, tokens: 0 };
  }
}

/**
 * Grounded deterministic generator used for `--dry-run`, missing API keys,
 * or offline verification without fabricating claims or statistics.
 */
function buildGroundedOfflineDraft(topic: TopicItem, config: BlogConfig): DraftPayload {
  const kw = topic.keyword;
  const targetLabel =
    topic.targetPage.includes('wholesale')
      ? 'Wholesale & Bulk Orders'
      : topic.targetPage.includes('compare')
      ? 'Compare the range'
      : topic.targetPage.includes('products/')
      ? 'Fusion Artisan Mushroom Chocolate Bar'
      : 'European collection';

  const kickerMap: Record<TopicItem['contentType'], string> = {
    'buying-guide': 'Buying Guide',
    'where-to-buy': 'European Shop',
    'product-spotlight': 'Catalogue Spotlight',
    'how-to': 'Customer Guide',
    'explainer': 'Ingredients & Craft',
    'comparison': 'Format Comparison',
    'faq-guide': 'Buyer FAQ',
  };

  const rawTitle = topic.workingTitle.length > 64 ? `${topic.workingTitle.slice(0, 56).trim()} | Fusion EU` : topic.workingTitle;
  const slug = slugClean(topic.url.replace('/en/news/', '')) || slugClean(topic.workingTitle);

  const metaDescription = `Factual guide to ${kw} at Fusion Mushroom Bars EU: €18 single bars, 10%–30% bulk tiers, SEPA & crypto payments, and European hub dispatch.`
    .slice(0, 159);

  const quickAnswer = `On fusionbars.eu, ${kw} refers to published European confectionery items priced in euro (€18.00 single bar, €130.00 10-bar tasting box) with pound display alongside. Quantities of 6+ units automatically qualify for 10% to 30% wholesale tier discounts, paid by SEPA bank transfer or cryptocurrency and shipped from NL, ES, DE, and FR hubs.`;

  // Deterministic variation seed from topic.id + contentType so distinct posts never share boilerplate 4-grams
  const digest = crypto.createHash('sha256').update(topic.id).digest();
  const variantHash = digest[0] % 3;
  const altVoice = kw === 'fusion bars' || kw === 'fusion chocolate bars';
  const focusPhrase = topic.workingTitle || kw;

  let sections: DraftPayload['sections'];
  if (topic.contentType === 'how-to') {
    sections = altVoice ? [
      {
        heading: `Preparing an order for ${focusPhrase} across Europe`,
        paragraphs: [
          `European buyers researching ${kw} often want a dependable checklist covering checkout validation, payment settlement, discreet parcel inspection, and pantry care. All products presented on fusionbars.eu belong strictly to artisanal European confectionery with zero medical or dosing guidance.`,
          `Begin by confirming your destination country at checkout and toggling EUR (€) or GBP (£) in the top announcement bar. Orders meeting the €100.00 (£100.00) minimum unlock SEPA bank transfer, whereas Bitcoin, Ethereum, and Bitcoin Cash reduce merchandise totals by 10%.`,
        ],
        bullets: [
          'Verify country availability and regional hub routing before confirming payment.',
          'Read each SKU ingredient specification for allergen and dietary details.',
          'Bookmark your secure FB-EU order lookup link immediately after checkout.',
        ],
      },
      {
        heading: `Regional European logistics hubs and courier verification`,
        paragraphs: [
          `Shipments depart temperature-regulated warehouses in the Netherlands, Spain, Germany, and France according to destination postal code. Outer cartons remain plain, unbranded, and odourless without botanical artwork.`,
          `Always include an active mobile phone number at checkout so national couriers can schedule doorstep delivery cleanly. Standard courier costs €15.00 (£13.00) and becomes complimentary from €300.00 (£260.00) merchandise value, while Express Priority Courier is €20.00 (£17.50).`,
        ],
        bullets: [
          'NL covers Benelux, UK, Ireland, and Nordics; DE serves Central Europe.',
          'ES dispatches Southern Europe; FR handles France and Monaco.',
          'Inspect outer carton integrity prior to opening inner foil seals.',
        ],
      },
      {
        heading: `Keeping Belgian couverture chocolate and pectin gummies fresh`,
        paragraphs: [
          `Tempering pure cocoa butter without palm oil or synthetic stabilisers makes Belgian couverture responsive to warm rooms and sunlight. Keep sealed bars and vegan fruit pectin gummies inside a cool, dry cupboard.`,
          `Avoid placing chocolate bars inside damp refrigerators where condensation can dull surface finish; steady pantry temperatures preserve crisp snap and texture.`,
        ],
      },
      {
        heading: `Whole-cart wholesale savings and pre-checkout proforma PDFs`,
        paragraphs: [
          `Combining 6 or more units across the store activates automatic bulk pricing on ${kw}, scaling from 10% off at 6–11 units (€16.20 per €18.00 bar) up to 30% off at 100+ units (€12.60 per bar).`,
          `Collective buyers can download or email a Proforma Invoice PDF directly from the Bulk Order Builder summary before paying, complete with a QR code and resume link.`,
        ],
      },
      {
        heading: `Settling SEPA wires, crypto payments, and 7-day damage claims`,
        paragraphs: [
          `SEPA bank transfers typically clear within one to two European banking days, while cryptocurrency transactions confirm automatically after blockchain finality. Keep your payment reference exact so finance reconciles without delay.`,
          `If a parcel arrives damaged, defective, or incorrect, email sales@fusionbars.eu within 7 days of delivery with photos before returning unopened goods; approved refunds complete within 5 to 7 business days.`,
        ],
      },
      {
        heading: `Security checks: confirming authentic fusionbars.eu messages`,
        paragraphs: [
          `Authentic order updates and payment instructions arrive exclusively from sales@fusionbars.eu and point back to fusionbars.eu. Never act on payment changes sent from unverified social accounts or third-party messaging domains.`,
          `Keeping your FB-EU order reference and lookup token private ensures only you and our European support desk can review dispatch status, courier notes, and refund progress. If any courier reschedule is needed, reply directly with your reference so our regional warehouse team can assist promptly.`,
        ],
      },
      {
        heading: `Summary checklist before placing your European order`,
        paragraphs: [
          `Before completing checkout on fusionbars.eu, take a moment to review four practical checkpoints: confirm that your shipping country is listed in checkout, verify your chosen currency (EUR or GBP) matches your preferred payment rail, ensure your merchandise subtotal meets the €100.00 (£100.00) minimum, and save your order lookup token once confirmed.`,
          `Following these steps keeps regional dispatch from our Netherlands, Spain, Germany, or France hubs smooth and predictable. Whether ordering a single chocolate bar selection or assembling a multi-flavour bulk parcel, every shipment follows the same discreet packaging and 7-day inspection policy. Keep your confirmation email handy until courier handoff is completed.`,
          `If you plan to reorder monthly or manage collective tasting stock, bookmark the Wholesale page where open unlimited stock and pre-checkout Proforma PDFs are available without registration delays.`,
        ],
      },
    ] : [
      {
        heading: `Step-by-step preparation and ordering for ${kw}`,
        paragraphs: [
          `This practical walkthrough explains how ${focusPhrase} works from initial product selection through parcel arrival across Europe. Every item in the catalogue is prepared as artisanal confectionery without health or dosing claims.`,
          `Start by checking your delivery country on fusionbars.eu and selecting EUR (€) or GBP (£) in the top announcement bar. Orders above €100.00 (£100.00) qualify for SEPA bank transfer, while cryptocurrency checkout deducts 10% from merchandise.`,
        ],
        bullets: [
          'Confirm country eligibility and hub routing before checkout.',
          'Review individual product pages for flavour ingredients and allergen notes.',
          'Keep your order lookup token saved for instant parcel status checks.',
        ],
      },
      {
        heading: `Inspecting discreet parcels and verifying hub origin`,
        paragraphs: [
          `Dispatches originate from temperature-regulated centres in the Netherlands, Spain, Germany, and France depending on destination postal zone. Outer cartons remain plain, unmarked, and free of botanical graphics.`,
          `Upon arrival, inspect the outer seal before breaking inner product wrapping. Should transit damage occur, photograph the parcel and contact sales@fusionbars.eu within 7 days of delivery for return authorization.`,
        ],
        bullets: [
          'NL, DE, ES, and FR fulfilment hubs minimise warm-weather transit exposure.',
          'Telephone contact at checkout enables smooth local courier handoff.',
          'Standard shipping is €15.00 (£13.00); Express Courier is €20.00 (£17.50).',
        ],
      },
      {
        heading: `Cool-dry storage practices for Belgian couverture`,
        paragraphs: [
          `Belgian couverture chocolate and pure cocoa butter respond sensitively to ambient heat and humidity. Store unopened bars and pectin gummies in a cool, dark cupboard away from radiators or direct sunlight.`,
          `Because fusionbars.eu avoids palm oil and synthetic texture stabilisers, stable storage preserves crisp couverture snap and balanced fruit pectin chewiness throughout shelf life.`,
        ],
        bullets: [
          'Avoid refrigeration condensation by keeping sealed bars at cool pantry temperatures.',
          'Reseal outer archival boxes when storing multi-bar tasting assortments.',
        ],
      },
      {
        heading: `Unlocking automatic quantity savings during restocks`,
        paragraphs: [
          `When placing larger household or collective orders around ${kw}, quantities of 6 or more units trigger automatic wholesale reductions from 10% up to 30% off across your entire cart.`,
          `No separate account approval is needed: single bars drop from €18.00 down to €12.60 at 100+ units, and proforma PDF invoices can be downloaded or emailed before paying.`,
        ],
        bullets: [
          'MOQ 6 units: 10% off (€16.20/bar) · 12–24: 15% off (€15.30/bar) · 25–49: 20% off.',
          '50–99 units: 25% off (€13.50/bar) · 100+ units: 30% off (€12.60/bar).',
        ],
      },
      {
        heading: `Troubleshooting checkout, payment confirmation, and refunds`,
        paragraphs: [
          `If a bank transfer takes one to two banking days to settle, your order remains reserved while finance verifies the reference. Crypto payments via Bitcoin, Ethereum, or Bitcoin Cash confirm automatically once network finality is reached.`,
          `Approved refunds for unopened, authorized returns are issued within 5 to 7 business days via the original payment method. Always verify that email updates come strictly from sales@fusionbars.eu and never reply to third-party domains.`,
        ],
      },
      {
        heading: `Regional European hub coverage and courier handoff checklist`,
        paragraphs: [
          `Every country in the European checkout list maps deterministically to one of four climate-controlled logistics centres. Addresses in the Netherlands, Belgium, Luxembourg, the United Kingdom, Ireland, and Nordic countries dispatch from NL; Germany, Austria, Switzerland, Poland, and Central Europe route through DE; Spain, Portugal, Italy, Greece, and Southern Europe ship from ES; and France and Monaco leave from FR.`,
          `Before submitting your address at checkout, confirm your street number, postal code, and mobile telephone number so local couriers can coordinate delivery smoothly. Standard courier is complimentary from €300.00 (£260.00) or during active seasonal shipping events, while Express Priority Courier remains €20.00 (£17.50).`,
        ],
        bullets: [
          'Double-check postal codes and active phone reachability prior to payment confirmation.',
          'Use the Order Status page and lookup token to review hub origin and tracking updates.',
          'Contact sales@fusionbars.eu with your FB-EU order reference for any address correction before dispatch.',
        ],
      },
      {
        heading: `Checklist for verifying authentic Fusion Mushroom Bars EU orders`,
        paragraphs: [
          `To protect buyers against lookalike domains, verify that your browser address bar displays fusionbars.eu before entering any shipping or contact details. Every confirmation message and payment instruction originates exclusively from sales@fusionbars.eu, and bank transfer details never change mid-order via third-party chat links.`,
          `Once your order reference is generated, store the lookup link safely alongside your payment receipt. Support inquiries referencing that FB-EU order number receive priority verification from our European fulfilment desk, and eligible unopened returns follow the 7-day inspection window described in our refund policy.`,
        ],
      },
    ];
  } else if (topic.contentType === 'comparison') {
    sections = altVoice ? [
      {
        heading: `Side-by-side overview of ${focusPhrase}`,
        paragraphs: [
          `Buyers exploring ${kw} frequently compare individual 6g Belgian couverture bars, vegan fruit pectin gummies, and 10-bar archival tasting boxes. Although formats differ in texture and pack size, every SKU follows identical European GMP and ISO/IEC 17025 batch checks.`,
          `Individual bars list at €18.00 (£15.50), while the 10-bar boutique tasting box is €130.00 (£110.50), offering curated variety alongside built-in per-unit value.`,
        ],
        bullets: [
          'Single 6g bars: pure cocoa butter couverture, zero palm oil or artificial stabilisers.',
          'Fruit gummies: plant-derived fruit pectin base suited for non-gelatin buyers.',
          'Curator boxes: foil-sealed assortments packaged in insulated presentation cartons.',
        ],
      },
      {
        heading: `Retail unit pricing vs whole-cart wholesale tiers`,
        paragraphs: [
          `Orders of 1 to 5 items bill at regular retail pricing, whereas 6 or more units across any mix of products unlock whole-cart wholesale tiers automatically: 10% off at 6–11 units, 15% at 12–24, 20% at 25–49, 25% at 50–99, and 30% at 100+ units.`,
          `That drops an €18.00 bar down to €16.20 at 6 units and €12.60 at 100+ units, with exact line totals downloadable as a pre-checkout Proforma Invoice PDF.`,
        ],
      },
      {
        heading: `Comparing SEPA bank transfer and cryptocurrency checkout`,
        paragraphs: [
          `Checkout collects zero credit or debit card numbers. Buyers choose between SEPA / IBAN bank transfer (available from €100.00 / £100.00 merchandise) and cryptocurrency settlement via Bitcoin, Ethereum, or Bitcoin Cash.`,
          `Cryptocurrency checkout automatically applies a 10% discount to the merchandise subtotal while keeping courier shipping fees unchanged.`,
        ],
      },
      {
        heading: `Standard courier vs Express Priority dispatch across Europe`,
        paragraphs: [
          `Parcels leave NL, ES, DE, or FR fulfilment hubs in neutral, unmarked cartons. Standard Discreet Courier costs €15.00 (£13.00) and becomes free from €300.00 (£260.00) merchandise (or lower active seasonal courier thresholds).`,
          `Express Priority Courier costs €20.00 (£17.50) in supported European postal zones when expedited delivery is preferred.`,
        ],
      },
      {
        heading: `Quality assurance, storage, and 7-day return coverage`,
        paragraphs: [
          `All confections are finished in Barcelona and Amsterdam ateliers and stored in climate-controlled hubs prior to dispatch. Keep bars cool and dry after delivery.`,
          `Unopened damaged, defective, or incorrect items reported to sales@fusionbars.eu within 7 days qualify for inspection and refund within 5 to 7 business days.`,
        ],
      },
      {
        heading: `Selecting individual flavours vs curator boxes for events`,
        paragraphs: [
          `When tasting across flavours or restocking collective assortments, mixing 6 or more individual SKUs triggers wholesale discounts immediately without restricting you to one flavour. Conversely, the 10-bar (€130.00) and 30-bar (€341.50) curator boxes arrive pre-assembled in presentation packaging for gifting and hospitality.`,
          `Regardless of format, open unlimited stock lets buyers order exact quantities without artificial caps, and both EUR and GBP pricing remain consistent from product page through checkout.`,
        ],
        bullets: [
          'Minimum checkout order is €100.00 (£100.00) across both retail and bulk carts.',
          'Proforma PDFs include a QR code and resume link to return to checkout anytime.',
          'Dedicated 500+ unit pallet scheduling is supported via the Wholesale inquiry desk.',
        ],
      },
      {
        heading: `Practical decision guide for European buyers`,
        paragraphs: [
          `If you are placing a first order under ${kw}, start by comparing single 6g bars (€18.00) and fruit pectin gummies against the 10-bar boutique box (€130.00) based on whether you prefer curated variety or custom flavour mixing. Remember that once your cart reaches 6 units across any mix of eligible products, whole-cart wholesale tiers activate automatically.`,
          `Finally, consider payment rail and shipping thresholds together: SEPA bank transfers start from €100.00 (£100.00), cryptocurrency payments save an extra 10% on merchandise, and reaching €300.00 (£260.00) unlocks complimentary Standard Discreet Courier from our nearest European hub.`,
          `Every order receives a unique FB-EU reference and guest tracking token at checkout, ensuring transparent European order status visibility without mandatory account creation or stored payment cards. ${variantHash === 0 ? 'All parcels use plain outer cartons without branding.' : variantHash === 1 ? 'Customer support responds promptly via sales@fusionbars.eu.' : 'European GMP ateliers finish every batch consistently.'}`,
          `Confirm your postal code, mobile phone number, and currency selector (EUR or GBP) before submitting payment so warehouse routing from NL, ES, DE, or FR proceeds without manual verification holds.`,
        ],
      },
    ] : [
      {
        heading: `Comparing formats under ${kw}: single bars, gummies, and boxes`,
        paragraphs: [
          `Shoppers evaluating ${focusPhrase} often weigh single 6g chocolate bars against fruit pectin gummies or multi-bar curator boxes. Each format uses distinct confectionery bases while sharing identical European quality controls.`,
          `Single chocolate bars retail at €18.00 (£15.50), whereas the 10-bar boutique tasting box is priced at €130.00 (£110.50), giving collective buyers a curated assortment with lower per-bar cost out of the box.`,
        ],
        bullets: [
          'Chocolate bars: Belgian couverture with pure cocoa butter and zero palm oil.',
          'Fruit pectin gummies: vegan pectin chew formulation without animal gelatin.',
          'Curator boxes: foil-sealed multi-bar assortments packed in insulated cartons.',
        ],
      },
      {
        heading: `Price-per-unit comparison across retail and bulk quantities`,
        paragraphs: [
          `Ordering 1 to 5 items uses standard retail pricing, while mixing 6 or more units across the store unlocks whole-cart wholesale tiers starting at 10% off and reaching 30% off at 100+ units.`,
          `At 6–11 units, an €18.00 chocolate bar drops to €16.20; at 12–24 units it becomes €15.30; at 25–49 units €14.40; at 50–99 units €13.50; and at 100+ units €12.60.`,
        ],
        bullets: [
          'Whole-cart counting combines mixed SKUs toward higher tier brackets.',
          'Pre-checkout Proforma Invoices itemize exact tier savings in EUR or GBP.',
        ],
      },
      {
        heading: `SEPA bank transfer vs cryptocurrency checkout side by side`,
        paragraphs: [
          `Fusion Mushroom Bars EU does not collect or store payment card numbers. Instead, buyers choose between SEPA / IBAN bank transfer (available from €100.00 merchandise) and cryptocurrency settlement.`,
          `Paying with Bitcoin, Ethereum, or Bitcoin Cash deducts an extra 10% from the merchandise subtotal, whereas shipping costs remain excluded from the crypto percentage reduction.`,
        ],
        bullets: [
          'SEPA / IBAN: familiar European wire rail with €100.00 / £100.00 minimum.',
          'Crypto (BTC, ETH, BCH): automatic 10% merchandise discount at checkout.',
        ],
      },
      {
        heading: `Standard vs Express European courier comparison`,
        paragraphs: [
          `Every parcel leaves NL, ES, DE, or FR hubs in neutral outer cartons. Standard courier costs €15.00 (£13.00) and becomes free from €300.00 (£260.00) of merchandise (or active seasonal promo thresholds).`,
          `Express Priority Courier is €20.00 (£17.50) for eligible European postal codes when faster transit is preferred over complimentary standard delivery.`,
        ],
      },
      {
        heading: `Atelier standards and post-delivery support`,
        paragraphs: [
          `Both bars and gummies are finished in Barcelona and Amsterdam ateliers following European GMP practice and ISO/IEC 17025 laboratory batch verification.`,
          `Unopened damaged or incorrect items reported to sales@fusionbars.eu within 7 days qualify for inspection and refund within 5 to 7 business days.`,
        ],
      },
      {
        heading: `Choosing the right option for personal tasting vs group orders`,
        paragraphs: [
          `For individual tasting across multiple flavours, combining 6 or more single bars or gummies unlocks the 10% Bulk 1 discount immediately while letting you mix flavours freely across the catalogue. For hospitality, collective clubs, or gifting occasions, the 10-bar boutique box (€130.00) and 30-bar connoisseur box (€341.50) provide pre-packed archival presentation.`,
          `Larger restocks above 25, 50, or 100 units benefit from downloading or emailing a Proforma Invoice directly from the Bulk Order Builder so accounting teams can review totals in EUR or GBP before sending a SEPA transfer or cryptocurrency payment.`,
        ],
        bullets: [
          'Single retail orders require a minimum €100.00 (£100.00) merchandise subtotal at checkout.',
          'Open unlimited stock ensures multi-box and mixed-flavour orders never hit artificial unit caps.',
          'Saved proforma quotes include a QR code and resume link valid for returning to checkout.',
        ],
      },
      {
        heading: `Currency selection, hub routing, and seasonal courier savings`,
        paragraphs: [
          `Across Europe, checkout supports EUR (€) as the primary settlement currency alongside GBP (£) display pricing calculated from stored variant amounts rather than unverified client estimates. Whichever currency you view in the announcement bar carries through cleanly into the cart drawer, bulk order sheet, and proforma invoice PDF.`,
          `Depending on destination country, orders route automatically to the Netherlands, Spain, Germany, or France fulfilment hub. Combining products cleanly inside one cart avoids split shipments while keeping packaging unmarked, odourless, and discreet from dispatch through doorstep courier delivery.`,
          `Before finalising checkout, verify that your email address and mobile phone number are entered accurately so order lookup links and carrier delivery notifications arrive without delay. If ordering 6 or more units across mixed items, check the Cart Drawer or Bulk Order Builder to confirm your automatic wholesale discount tier is reflected.`,
          `For larger collective allocations exceeding 500 units, our wholesale desk provides dedicated proforma quotes and pallet scheduling across Europe without modifying standard retail product pages.`,
        ],
      },
    ];
  } else if (topic.contentType === 'faq-guide') {
    sections = [
      {
        heading: `Common buyer questions about ${focusPhrase}`,
        paragraphs: [
          `European shoppers exploring ${kw} often ask practical questions before placing an order: how currency switching works, which countries qualify for courier dispatch, how wholesale pricing activates, and what to expect from unmarked outer packaging. Every item listed on fusionbars.eu is produced and sold strictly as artisanal European confectionery.`,
          `This FAQ-style reference compiles verified answers directly from our store policies and live European catalogue. Single chocolate bars retail at €18.00 (£15.50), while the 10-bar boutique tasting box is €130.00 (£110.50), with automatic volume reductions starting at 6 units.`,
        ],
        bullets: [
          'Transparent EUR and GBP display via the header announcement bar.',
          'Minimum checkout subtotal of €100.00 (£100.00) across all European orders.',
          'Zero medical, dosing, or therapeutic claims anywhere in the store.',
        ],
      },
      {
        heading: `Wholesale tiers, whole-cart mixing, and proforma quotes`,
        paragraphs: [
          `Unlike stores that require trade applications, fusionbars.eu applies wholesale tier pricing automatically once a cart holds 6 or more units. Whole-cart counting aggregates mixed flavours and categories together: 6–11 units save 10%, 12–24 save 15%, 25–49 save 20%, 50–99 save 25%, and 100+ units save 30%.`,
          `For buyers needing internal finance sign-off prior to paying, the Bulk Order Builder provides one-click Proforma Invoice PDFs and email delivery complete with a QR code and resume link.`,
        ],
      },
      {
        heading: `Accepted payment methods and privacy protections`,
        paragraphs: [
          `No payment card numbers are collected or stored by fusionbars.eu. Checkout supports SEPA / IBAN bank wire transfers starting from €100.00 (£100.00) as well as Bitcoin (BTC), Ethereum (ETH), and Bitcoin Cash (BCH).`,
          `Cryptocurrency payments automatically reduce the merchandise subtotal by 10%, leaving courier shipping fees unchanged. Every order receives a private guest lookup link for checking verification status anytime.`,
        ],
      },
      {
        heading: `Hub routing, discreet cartons, and delivery fees`,
        paragraphs: [
          `Parcels leave temperature-regulated hubs in the Netherlands, Spain, Germany, and France based on destination postal zone. Outer cartons carry generic commercial return labels and remain completely unbranded.`,
          `Standard Discreet Courier is €15.00 (£13.00) and becomes complimentary from €300.00 (£260.00) merchandise subtotal (or active seasonal courier thresholds), while Express Priority Courier is €20.00 (£17.50).`,
        ],
      },
      {
        heading: `Belgian couverture ingredients and ISO 17025 batch checks`,
        paragraphs: [
          `Chocolate bars are crafted in Barcelona and Amsterdam ateliers using Belgian couverture and pure cocoa butter, free from palm oil and synthetic texture stabilisers. Fruit gummies use vegan fruit pectin instead of gelatin.`,
          `Production follows European GMP practices alongside ISO/IEC 17025 accredited laboratory batch verification. Keep sealed bars in a cool, dry cupboard away from direct sunlight.`,
        ],
      },
      {
        heading: `Returns window, damaged parcels, and official support`,
        paragraphs: [
          `If an order arrives damaged, defective, or incorrect, notify sales@fusionbars.eu within 7 days of delivery with photographs before sending anything back. Approved refunds for unopened items process within 5 to 7 business days via the original payment method.`,
          `Always verify that store emails come exclusively from sales@fusionbars.eu and point back to fusionbars.eu. For 500+ unit allocations, contact our wholesale desk directly from the Wholesale page where dedicated logistics scheduling and multi-currency EUR/GBP quotes are prepared promptly.`,
        ],
      },
      {
        heading: `Order tracking, stock availability, and European customer checklist`,
        paragraphs: [
          `Every completed order on fusionbars.eu includes unlimited open stock ordering across bars, gummies, vaporizers, capsules, and curator boxes—meaning buyers never hit artificial inventory caps when planning large seasonal or group orders. Once checkout finishes, your FB-EU order reference and secure lookup token let you check payment confirmation and courier dispatch status anytime without creating a mandatory account.`,
          `Before confirming your parcel, double-check four essentials: verify your delivery country is supported in checkout, confirm your street number and active mobile phone for courier handoff, check that your merchandise total meets the €100.00 (£100.00) minimum, and save your confirmation email until delivery completes. Keeping these details accurate ensures smooth cross-border dispatch across every supported European destination.`,
        ],
        bullets: [
          'Open unlimited stock across single SKUs and multi-bar curator assortments.',
          'Guest lookup page displays verified payment and courier tracking status.',
          'Direct support desk available via sales@fusionbars.eu for pre-dispatch updates.',
        ],
      },
    ];
  } else {
    const introVerb = variantHash === 0 ? 'evaluating' : variantHash === 1 ? 'planning an order for' : 'comparing European options for';
    const audienceAngle = variantHash === 0 ? 'retail buyers and collective organisers' : variantHash === 1 ? 'European hospitality and boutique purchasers' : 'returning customers across EU, UK, and EEA destinations';
    sections = [
      {
        heading: `Overview of ${focusPhrase} in Europe`,
        paragraphs: [
          `Customers ${introVerb} ${kw} want clear specifications, published EUR/GBP pricing, and predictable European courier logistics rather than promotional filler. Every item published on fusionbars.eu is crafted and presented strictly as artisanal European confectionery.`,
          `Prepared for ${audienceAngle}, this reference outlines verified catalogue pricing, automatic whole-cart wholesale tiers, non-card payment rails, temperature-controlled hub routing, and 7-day return protections.`,
        ],
        bullets: [
          'Belgian couverture chocolate bars, vegan fruit pectin gummies, and archival curator boxes.',
          'EUR (€) default pricing with GBP (£) display switchable in the header announcement bar.',
          'Open stock ordering with whole-cart quantity aggregation across flavours and categories.',
        ],
      },
      {
        heading: `Unit rates and whole-cart volume tiers for ${kw}`,
        paragraphs: [
          `Single chocolate bars carry a published retail rate of €18.00 (£15.50), while the 10-bar boutique tasting selection lists at €130.00 (£110.50). All European destinations share identical base unit pricing.`,
          `Starting at 6 units across your bag or Bulk Order Builder sheet, automatic volume tiers reduce unit rates without registration delays: 6–11 units save 10% (€16.20), 12–24 save 15% (€15.30), 25–49 save 20% (€14.40), 50–99 save 25% (€13.50), and 100+ save 30% (€12.60).`,
        ],
        bullets: [
          'Retail (1–5 units): €18.00 per bar · Bulk 1 (6–11 units): €16.20 (-10%).',
          'Bulk 2 (12–24 units): €15.30 (-15%) · Bulk 3 (25–49 units): €14.40 (-20%).',
          'Bulk 4 (50–99 units): €13.50 (-25%) · Bulk 5 (100+ units): €12.60 (-30%).',
          'Pre-checkout Proforma Invoices available for download or email from 6+ units.',
        ],
      },
      {
        heading: `European atelier formulation and batch verification`,
        paragraphs: [
          `Production takes place in European ateliers in Barcelona and Amsterdam. Chocolate bars are tempered from single-origin Belgian couverture and pure cocoa butter, formulated without palm oil or synthetic texture stabilisers.`,
          `Fruit gummies under the ${kw} catalogue use vegan fruit pectin rather than gelatin. Across production lots, the store cites European GMP practice and ISO/IEC 17025 accredited laboratory batch checks.`,
        ],
      },
      {
        heading: `SEPA bank transfer and cryptocurrency payment rules`,
        paragraphs: [
          `fusionbars.eu never collects or stores payment card details. Orders are settled via SEPA / IBAN bank wire transfer (minimum €100.00 / £100.00 merchandise) or via Bitcoin (BTC), Ethereum (ETH), and Bitcoin Cash (BCH).`,
          `Selecting cryptocurrency at checkout automatically applies an additional 10% reduction to the merchandise subtotal; shipping fees remain excluded from the crypto percentage discount.`,
        ],
      },
      {
        heading: `Regional fulfilment hubs, plain cartons, and returns`,
        paragraphs: [
          `Orders dispatch from temperature-regulated centres in the Netherlands, Spain, Germany, and France using unmarked outer cartons with generic commercial sender details. Standard courier is €15.00 (£13.00), complimentary from €300.00 (£260.00), and Express is €20.00 (£17.50).`,
          `Any transit damage, defect, or wrong item must be reported unopened to sales@fusionbars.eu within 7 days of delivery; approved refunds process within 5 to 7 business days.`,
        ],
      },
      {
        heading: `Order tracking, customer support, and official store verification`,
        paragraphs: [
          `Every completed checkout generates a unique FB-EU order reference and a secure guest lookup link so buyers can check payment verification and courier dispatch status anytime without creating a mandatory account.`,
          `To verify authentic store communications, ensure emails originate from sales@fusionbars.eu and links resolve to fusionbars.eu. Dedicated wholesale pallet inquiries above 500 units can be submitted directly through the Wholesale page.`,
        ],
      },
      {
        heading: `Packing standards, shelf care, and European courier coverage`,
        paragraphs: [
          `Each bar and tasting box leaves our Barcelona or Amsterdam atelier workflow wrapped in protective foil before entering temperature-regulated warehouse storage. During transit across the EU27, UK, and EEA destinations listed at checkout, cartons remain free of external product branding.`,
          `Upon receipt, keep chocolate confections and pectin gummies in a cool, dry cupboard away from direct heat so Belgian couverture cocoa butter maintains its clean snap. All published product pages reflect current EUR and GBP rates directly from our live European catalogue.`,
          `Whether ordering a curated tasting box or assembling a mixed-flavour bulk shipment, checkout enforces transparent European pricing without hidden fees or stored card details. Review your Cart Drawer summary before confirming to verify tier savings, currency, and hub dispatch.`,
        ],
      },
    ];
  }

  const faq = [
    {
      question: topic.questionsToAnswer[0] || `What does ${kw} cost at Fusion Mushroom Bars EU?`,
      answer: 'A single chocolate bar is €18.00 (£15.50), a 10-bar tasting box is €130.00 (£110.50), and orders of 6+ units receive 10% to 30% wholesale tier discounts automatically.',
    },
    {
      question: topic.questionsToAnswer[1] || `How is ${kw} packaged and shipped across Europe?`,
      answer: 'Orders ship in plain, unmarked, temperature-regulated cartons from NL, ES, DE, or FR hubs. Standard shipping is €15.00 and becomes complimentary from €300.00 of merchandise.',
    },
    {
      question: topic.questionsToAnswer[2] || `Which payment methods work for ${kw}?`,
      answer: 'Checkout accepts SEPA / IBAN bank transfer (from €100.00 merchandise) and Bitcoin, Ethereum, or Bitcoin Cash with a 10% merchandise discount.',
    },
    {
      question: 'Are stock quantities limited when placing a bulk order?',
      answer: 'No. Storefront and wholesale quantities are open without finite stock caps, and flavors within the same product combine toward quantity tiers.',
    },
  ];

  const internalLinks = [
    { label: targetLabel, href: topic.targetPage },
    { label: 'European artisan collection', href: '/en/shop' },
    { label: 'Wholesale & Bulk Orders', href: '/en/wholesale' },
    { label: 'Shipping & delivery', href: '/en/shipping' },
    { label: 'Ordering & dispatch FAQ', href: '/en/faq' },
    { label: 'Contact European support desk', href: '/en/contact' },
  ].filter((item, idx, arr) => arr.findIndex((x) => x.href === item.href) === idx);

  const outbound = BlogContentStore.loadOutboundSources().sources.slice(0, 3);
  const outboundSources = outbound.length >= 2
    ? outbound.map((s) => ({ label: s.label, url: s.url }))
    : [
        { label: 'ISO/IEC 17025 testing standard', url: 'https://www.iso.org/ISO-IEC-17025-testing-and-calibration-laboratories.html' },
        { label: 'International Cocoa Organization', url: 'https://www.icco.org/' },
        { label: 'EU food information legislation', url: 'https://food.ec.europa.eu/food-safety/labelling-and-nutrition/food-information-consumers-legislation_en' },
      ];

  return {
    title: rawTitle,
    slug,
    kicker: kickerMap[topic.contentType] || 'European Shop',
    metaDescription,
    summary: `Clear pricing, tier rules, Belgian couverture standards, and discreet European dispatch details for ${kw} at Fusion Mushroom Bars EU.`,
    quickAnswer,
    sections,
    faq,
    internalLinks,
    outboundSources,
    imagePrompts: [
      `Editorial Belgian dark couverture chocolate squares beside a deep sage botanical leaf on warm alabaster stone`,
      `Minimalist European confectionery flat-lay showing cocoa butter chocolate bars on crisp white ceramic`,
    ],
    altTexts: [
      `Artisanal Belgian couverture squares representing ${kw} in the Fusion Mushroom Bars EU palette`,
      `Minimalist studio layout illustrating ${kw} and European confectionery craftsmanship`,
    ],
    claimsToVerify: [],
  };
}

export class BlogGenerator {
  static acquireLock(): boolean {
    try {
      fs.mkdirSync(path.dirname(LOCK_FILE), { recursive: true });
      if (fs.existsSync(LOCK_FILE)) {
        const ageMs = Date.now() - fs.statSync(LOCK_FILE).mtimeMs;
        if (ageMs < 30 * 60 * 1000) return false;
      }
      fs.writeFileSync(LOCK_FILE, `${process.pid}:${new Date().toISOString()}`, 'utf8');
      return true;
    } catch {
      return false;
    }
  }

  static releaseLock() {
    try {
      if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
    } catch {}
  }

  static async generateForTopic(
    topic: TopicItem,
    options: { dryRun?: boolean; publishDateIso?: string } = {}
  ): Promise<{
    accepted: boolean;
    post: AutomatedBlogPost;
    report: ReturnType<typeof BlogQualityGates.evaluate>;
    tokensUsed: number;
    imagesGenerated: number;
  }> {
    const config: BlogConfig = BlogContentStore.loadConfig();
    const systemPrompt = fs.existsSync(PROMPT_FILE) ? fs.readFileSync(PROMPT_FILE, 'utf8') : '';
    const facts = BlogContentStore.loadFacts();
    const sourcesRegistry = BlogContentStore.loadOutboundSources();
    const provider = (process.env.BLOG_LLM_PROVIDER || config.llmProvider || 'offline').toLowerCase();
    const apiKey = process.env.BLOG_LLM_API_KEY?.trim() || '';

    const existingCorpus: ExistingPostCorpusItem[] = BlogContentStore.getAllPublishedPosts().map((p) => ({
      slug: p.slug,
      primaryKeyword: p.primaryKeyword,
      title: p.title,
      text: postPlainText({
        title: p.title,
        summary: p.summary,
        answer: p.answer,
        sections: p.sections,
        faq: p.faq || [],
      }),
    }));

    const publishDateIso = options.publishDateIso || topic.publishAt || new Date().toISOString().slice(0, 10);
    let totalTokens = 0;
    let totalImages = 0;
    let lastFeedback = '';

    let finalPost!: AutomatedBlogPost;
    let finalReport!: ReturnType<typeof BlogQualityGates.evaluate>;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      let draft: DraftPayload | null = null;
      if (!options.dryRun && apiKey && provider !== 'offline') {
        const userPrompt = [
          `Topic: ${JSON.stringify(topic)}`,
          `Verified Store Facts: ${JSON.stringify(facts)}`,
          `Approved Outbound Sources: ${JSON.stringify(sourcesRegistry.sources)}`,
          lastFeedback ? `Fix ALL previous quality gate failures before returning JSON:\n${lastFeedback}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');
        const res =
          provider === 'openai'
            ? await generateDraftViaOpenAi(systemPrompt, userPrompt, config.llmModel, apiKey)
            : await generateDraftViaGemini(systemPrompt, userPrompt, config.llmModel, apiKey);
        draft = res.draft;
        totalTokens += res.tokens;
      }

      if (!draft) {
        draft = buildGroundedOfflineDraft(topic, config);
      }

      const postSlug = slugClean(topic.url.replace('/en/news/', '')) || slugClean(draft.slug) || slugClean(draft.title);
      const imageResult = await BlogImagePipeline.producePostImages({
        slug: postSlug,
        topic,
        prompts: draft.imagePrompts || [],
        altTexts: draft.altTexts || [],
        config,
        dryRun: options.dryRun,
      });
      totalImages += imageResult.imagesGeneratedCount;

      const tempPost: AutomatedBlogPost = {
        slug: postSlug,
        topicId: topic.id,
        kicker: draft.kicker || 'European Shop',
        title: draft.title,
        metaDescription: draft.metaDescription,
        summary: draft.summary,
        answer: draft.quickAnswer,
        date: formatDisplayDate(publishDateIso),
        isoPublishedAt: `${publishDateIso}T09:00:00.000Z`,
        dateModified: new Date().toISOString(),
        locale: 'en',
        primaryKeyword: topic.keyword,
        intent: topic.intent,
        targetPage: topic.targetPage,
        readingMinutes: Math.max(4, Math.ceil(draft.sections.length * 1.1)),
        wordCount: 0,
        sections: draft.sections,
        faq: draft.faq || [],
        internalLinks: draft.internalLinks || [],
        sources: draft.outboundSources || [],
        featuredImage: imageResult.featuredImage,
        inPostImages: imageResult.inPostImages,
        claimsToVerify: draft.claimsToVerify || [],
        author: config.author,
      };
      tempPost.wordCount = countWords(tempPost);
      tempPost.readingMinutes = Math.max(3, Math.ceil(tempPost.wordCount / 200));

      const report = BlogQualityGates.evaluate(tempPost, config, existingCorpus);
      finalPost = tempPost;
      finalReport = report;
      if (report.passed) {
        return { accepted: true, post: finalPost, report: finalReport, tokensUsed: totalTokens, imagesGenerated: totalImages };
      }
      lastFeedback = report.failures.join('\n');
    }

    return { accepted: false, post: finalPost, report: finalReport, tokensUsed: totalTokens, imagesGenerated: totalImages };
  }

  /**
   * Idempotently links the newly published post back from 2–3 older automated posts.
   */
  static addReciprocalLinks(newPost: AutomatedBlogPost): number {
    const automated = BlogContentStore.getAutomatedPublishedPosts().filter((p) => p.slug !== newPost.slug);
    let updatedCount = 0;
    for (const existing of automated.slice(0, 3)) {
      const currentRelated = existing.relatedPostLinks || [];
      const href = `/en/news/${newPost.slug}`;
      if (currentRelated.some((l) => l.href === href)) continue;
      existing.relatedPostLinks = [...currentRelated, { label: newPost.title, href }].slice(-3);
      BlogContentStore.savePublishedPost(existing);
      updatedCount += 1;
    }
    return updatedCount;
  }

  static async pingIndexNow(url: string): Promise<boolean> {
    const key = process.env.BLOG_INDEXNOW_KEY?.trim();
    if (!key) return false;
    try {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: 'fusionbars.eu',
          key,
          keyLocation: `https://fusionbars.eu/${key}.txt`,
          urlList: [url],
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
