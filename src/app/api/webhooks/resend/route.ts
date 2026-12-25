import { NextRequest } from 'next/server';
import { OrderUpdateStore } from '@/domain/orders/OrderUpdateStore';
import { EmailDeliveryLedger } from '@/services/email/EmailDeliveryLedger';

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload.type !== 'string') {
      return Response.json({ ok: false, error: 'Invalid webhook payload' }, { status: 400 });
    }

    const emailId: string | undefined = payload?.data?.email_id || payload?.data?.id;
    const eventType = payload.type;

    if (!emailId) {
      return Response.json({ ok: true, ignored: true });
    }

    if (eventType === 'email.delivered') {
      await OrderUpdateStore.applyWebhookStatus(emailId, 'delivered');
      EmailDeliveryLedger.applyProviderStatus(emailId, 'DELIVERED');
    } else if (eventType === 'email.bounced') {
      await OrderUpdateStore.applyWebhookStatus(emailId, 'bounced', 'Recipient email bounced');
      EmailDeliveryLedger.applyProviderStatus(emailId, 'BOUNCED');
    } else if (eventType === 'email.complained') {
      await OrderUpdateStore.applyWebhookStatus(emailId, 'complained', 'Spam complaint received');
      EmailDeliveryLedger.applyProviderStatus(emailId, 'REJECTED');
    } else if (eventType === 'email.delivery_failed') {
      await OrderUpdateStore.applyWebhookStatus(emailId, 'failed', 'Delivery failed at provider');
      EmailDeliveryLedger.applyProviderStatus(emailId, 'FAILED');
    }

    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
