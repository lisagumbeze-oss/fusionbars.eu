import { NextRequest } from 'next/server';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import { WholesaleInvoiceService } from '@/domain/commercial/WholesaleInvoiceService';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';

export async function POST(request: NextRequest) {
  try {
    ensureAdminOverridesLoaded();
    const config = ensureWholesaleConfigLoaded();
    if (!config.invoiceSettings.spreadsheetExportEnabled) {
      return Response.json(
        { success: false, error: 'Spreadsheet export is disabled.' },
        { status: 403, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      );
    }

    const body = await request.json();
    const currency = body?.currency === 'GBP' ? 'GBP' : 'EUR';
    const snapshot = await WholesaleInvoiceService.buildProformaInvoice({
      items: Array.isArray(body?.items) ? body.items : [],
      currency,
      buyer: body?.buyer || null,
      destinationCountry: typeof body?.destinationCountry === 'string' ? body.destinationCountry : 'NL',
      locale: typeof body?.locale === 'string' ? body.locale : 'en',
      config,
      fetchVariantsByIds: fetchAuthoritativeVariantsByIds,
    });

    const csv = WholesaleInvoiceService.buildCsvExport(snapshot);
    const filename = `Invoice-Fusion-EU-${snapshot.invoiceNumber}-${snapshot.issueDateIso.slice(0, 10)}.csv`;

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Unable to export proforma invoice CSV.' },
      { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }
}
