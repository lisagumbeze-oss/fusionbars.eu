import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { WholesaleInvoiceService } from '@/domain/commercial/WholesaleInvoiceService';
import { WholesaleInvoicePdf } from '@/domain/commercial/WholesaleInvoicePdf';
import { WholesaleInvoiceStore } from '@/domain/commercial/WholesaleInvoiceStore';
import { EmailService } from '@/services/email/EmailService';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';
import { RateLimiterService } from '@/lib/rate-limiter';

const emailInvoiceSchema = z.object({
  email: z.string().trim().email('Valid email address is required').max(160),
  name: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
  copyToStore: z.boolean().optional(),
  website: z.string().optional(), // honeypot
  currency: z.enum(['EUR', 'GBP']).default('EUR'),
  locale: z.string().max(5).optional(),
  items: z.array(z.object({ variantId: z.string().min(1), quantity: z.number().int().positive() })).min(1),
  buyer: z.record(z.string(), z.any()).optional(),
});

// Simple hourly window for invoice emails (3/hour per IP & per email)
const hourlyIpWindow = new Map<string, number[]>();
const hourlyEmailWindow = new Map<string, number[]>();

function checkHourlyLimit(store: Map<string, number[]>, key: string, maxPerHour = 3): boolean {
  const now = Date.now();
  const cutoff = now - 3600_000;
  const recent = (store.get(key) || []).filter((ts) => ts > cutoff);
  if (recent.length >= maxPerHour) {
    store.set(key, recent);
    return false;
  }
  recent.push(now);
  store.set(key, recent);
  return true;
}

export async function POST(request: NextRequest) {
  try {
    ensureAdminOverridesLoaded();
    const config = ensureWholesaleConfigLoaded();
    const raw = await request.json();

    if (typeof raw?.website === 'string' && raw.website.trim().length > 0) {
      return Response.json(
        { success: false, error: 'Spam verification failed.' },
        { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    const parsed = emailInvoiceSchema.parse(raw);
    if (/[\r\n,]/.test(parsed.email)) {
      return Response.json(
        { success: false, error: 'Invalid recipient email address.' },
        { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rl = await RateLimiterService.enforce('newsletter_contact', `${ip}:${parsed.email.toLowerCase()}`);
    if (!rl.allowed) {
      return Response.json(
        { success: false, error: rl.error },
        { status: 429, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    if (
      !checkHourlyLimit(hourlyIpWindow, ip, 3) ||
      !checkHourlyLimit(hourlyEmailWindow, parsed.email.toLowerCase(), 3)
    ) {
      return Response.json(
        { success: false, error: 'Hourly limit reached (max 3 proforma invoice emails per hour). Please download the PDF directly.' },
        { status: 429, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    const snapshot = await WholesaleInvoiceService.buildProformaInvoice({
      items: parsed.items,
      currency: parsed.currency,
      buyer: {
        ...(parsed.buyer || {}),
        name: parsed.name || parsed.buyer?.name,
        email: parsed.email,
        notes: parsed.note || parsed.buyer?.notes,
      },
      locale: parsed.locale || 'en',
      config,
      fetchVariantsByIds: fetchAuthoritativeVariantsByIds,
    });

    const pdfBuffer = WholesaleInvoicePdf.buildPdf(snapshot, config.invoiceSettings);
    const filename = `Invoice-Fusion-EU-${snapshot.invoiceNumber}-${snapshot.issueDateIso.slice(0, 10)}.pdf`;
    const copyToStore = Boolean(parsed.copyToStore ?? config.invoiceSettings.emailCopyToStoreDefault);

    const delivery = await EmailService.sendWholesaleProformaInvoice({
      to: parsed.email,
      invoice: snapshot,
      pdfBuffer,
      filename,
      buyerName: parsed.name,
      note: parsed.note,
      copyToStore,
      storeNotificationEmail: config.notificationEmail,
    });

    if (!delivery.customer.success) {
      return Response.json(
        { success: false, error: delivery.customer.error || 'Could not send email right now. Please download the PDF instead.' },
        { status: 502, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    await WholesaleInvoiceStore.saveInvoice(snapshot, {
      status: 'EMAILED',
      emailCopyToStore: copyToStore,
    });

    return Response.json(
      {
        success: true,
        invoiceNumber: snapshot.invoiceNumber,
        message: `Invoice sent to ${parsed.email}`,
      },
      { status: 200, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } }
    );
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Unable to email proforma invoice.' },
      { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }
}
