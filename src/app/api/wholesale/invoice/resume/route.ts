import { NextRequest } from 'next/server';
import { ensureWholesaleConfigLoaded } from '@/domain/commercial/WholesaleConfigStore';
import { ensureAdminOverridesLoaded } from '@/domain/admin/AdminOverrideStore';
import {
  WholesaleInvoiceService,
  verifyProformaResumeToken,
} from '@/domain/commercial/WholesaleInvoiceService';
import { fetchAuthoritativeVariantsByIds } from '@/lib/variant-lookup';

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') || '';
  const verified = verifyProformaResumeToken(token);
  if (!verified.valid || !verified.payload) {
    return Response.json(
      {
        success: false,
        expired: Boolean(verified.expired),
        error: verified.expired
          ? 'This proforma invoice link has expired. Please select your items again to generate a fresh quote.'
          : 'Invalid proforma invoice resume token.',
      },
      { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } }
    );
  }

  try {
    ensureAdminOverridesLoaded();
    const config = ensureWholesaleConfigLoaded();
    const recalculated = await WholesaleInvoiceService.buildProformaInvoice({
      items: verified.payload.items,
      currency: verified.payload.currency,
      invoiceNumber: verified.payload.invoiceNumber,
      config,
      fetchVariantsByIds: fetchAuthoritativeVariantsByIds,
    });

    const priceChanged = recalculated.subtotal !== verified.payload.quotedSubtotal;
    return Response.json(
      {
        success: true,
        invoiceNumber: verified.payload.invoiceNumber,
        currency: verified.payload.currency,
        items: verified.payload.items,
        priceChanged,
        notice: priceChanged
          ? 'Prices have updated since this proforma invoice was created; live store totals are shown.'
          : `Restored selection from proforma invoice ${verified.payload.invoiceNumber}.`,
      },
      { status: 200, headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' } }
    );
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Unable to restore proforma invoice selection.' },
      { status: 400, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }
}
