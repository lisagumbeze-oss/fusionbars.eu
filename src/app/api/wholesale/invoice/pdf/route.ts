import { NextRequest } from 'next/server';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { WholesaleInvoiceService } from '@/domain/commercial/WholesaleInvoiceService';
import { WholesaleInvoicePdf } from '@/domain/commercial/WholesaleInvoicePdf';
import { WholesaleInvoiceStore } from '@/domain/commercial/WholesaleInvoiceStore';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';

export async function POST(request: NextRequest) {
  try {
    ensureAdminOverridesLoaded();
    const config = ensureWholesaleConfigLoaded();
    const body = await request.json();
    const currency = body?.currency === 'GBP' ? 'GBP' : 'EUR';
    const locale = typeof body?.locale === 'string' ? body.locale : 'en';

    const snapshot = await WholesaleInvoiceService.buildProformaInvoice({
      items: Array.isArray(body?.items) ? body.items : [],
      currency,
      buyer: body?.buyer || null,
      destinationCountry: typeof body?.destinationCountry === 'string' ? body.destinationCountry : 'NL',
      locale,
      config,
      fetchVariantsByIds: fetchAuthoritativeVariantsByIds,
    });

    await WholesaleInvoiceStore.saveInvoice(snapshot, { status: 'GENERATED' });
    const pdfBuffer = WholesaleInvoicePdf.buildPdf(snapshot, config.invoiceSettings);
    const datePart = snapshot.issueDateIso.slice(0, 10);
    const safeFilename = `Invoice-Fusion-EU-${snapshot.invoiceNumber}-${datePart}.pdf`.replace(/[^A-Za-z0-9 ._ -]/g, '');

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'private, no-store',
        'X-Invoice-Number': snapshot.invoiceNumber,
      },
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Unable to generate proforma invoice PDF.' },
      { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }
}
