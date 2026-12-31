import { NextRequest, NextResponse } from 'next/server';
import { RateLimiterService } from '@/lib/rate-limiter';
import { ContactChannel, contactChannelsConfig } from '@/lib/contact-channels';
import {
  buildRedirectDestinationUrl,
  buildServerContactMessage,
  getServerChannelDestination,
  recordRedirectMetric,
} from '@/lib/contact-channels.server';

export const dynamic = 'force-dynamic';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
};

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip') || 'anonymous';
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ channel: string }> | { channel: string } }
) {
  const resolved = await context.params;
  const rawChannel = resolved.channel?.toLowerCase();

  // Strict allow-list: never an open redirect
  if (rawChannel !== 'whatsapp' && rawChannel !== 'telegram') {
    return new NextResponse('Not Found', { status: 404, headers: SECURITY_HEADERS });
  }
  const channel: ContactChannel = rawChannel;

  if (!contactChannelsConfig.enabled) {
    return new NextResponse('Contact channel disabled', { status: 404, headers: SECURITY_HEADERS });
  }

  const destination = getServerChannelDestination(channel);
  if (!destination) {
    return new NextResponse('Contact channel unavailable', { status: 503, headers: SECURITY_HEADERS });
  }

  // Rate limit per IP
  const ip = getClientIp(request);
  const limit = await RateLimiterService.consumeAsync('contact_redirect', ip);
  if (!limit.allowed) {
    return new NextResponse('Too many requests. Please try again shortly.', {
      status: 429,
      headers: {
        ...SECURITY_HEADERS,
        ...(limit.retryAfterSeconds ? { 'Retry-After': String(limit.retryAfterSeconds) } : {}),
      },
    });
  }

  const sp = request.nextUrl.searchParams;
  const message = buildServerContactMessage({
    channel,
    ctx: sp.get('ctx'),
    productSlug: sp.get('p'),
    variantId: sp.get('v'),
    quantity: sp.get('q'),
    currency: sp.get('cur'),
    locale: sp.get('loc'),
    source: sp.get('src'),
    path: sp.get('path'),
    items: sp.get('items'),
    categorySlug: sp.get('cat'),
    invoiceRef: sp.get('inv'),
    orderToken: sp.get('ot'),
  });

  recordRedirectMetric(channel, sp.get('src'));

  const targetUrl = buildRedirectDestinationUrl(channel, destination, message);
  return new NextResponse(null, {
    status: 302,
    headers: {
      ...SECURITY_HEADERS,
      Location: targetUrl,
    },
  });
}
