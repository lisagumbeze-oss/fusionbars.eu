'use server';

import { RBACService } from '@/domain/auth/RBACService';
import { CommerceRepository, DbOrder } from '@/lib/commerce-repository';
import {
  OrderSnapshotForUpdate,
  OrderUpdateAttachmentInput,
  OrderUpdateDraftInput,
  OrderUpdateEmailService,
} from '@/domain/orders/OrderUpdateEmailService';
import { OrderUpdateRecord, OrderUpdateStore } from '@/domain/orders/OrderUpdateStore';
import { EmailDeliveryLedger } from '@/services/email/EmailDeliveryLedger';
import { EmailService } from '@/services/email/EmailService';
import { PaymentConfigService } from '@/domain/payments/PaymentConfig';
import { updateOrderStatusAdminAction } from '@/actions/orders';
import { RoleName } from '@/types';

function toOrderSnapshot(order: DbOrder): OrderSnapshotForUpdate {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    lookupToken: order.lookupToken,
    status: order.status,
    currency: order.currency,
    subtotalAmount: order.subtotalAmount,
    shippingAmount: order.shippingAmount,
    discountAmount: order.discountAmount,
    totalAmount: order.totalAmount,
    guestEmail: order.guestEmail,
    paymentMethodCode: order.paymentMethodCode,
    paymentReference: order.paymentReference,
    carrierName: order.carrierName,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt,
    shippingAddress: order.shippingAddress,
    items: order.items.map((i) => ({
      id: i.id,
      sku: i.sku,
      productName: i.productName,
      variantName: i.variantName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
    })),
  };
}

export async function getOrderUpdateDefaultsAction(orderId: string, actorRole: RoleName) {
  try {
    RBACService.assertPermission(actorRole, 'orders:email_customer');
    const order = await CommerceRepository.findOrderByIdOrNumber(orderId);
    if (!order) return { success: false as const, error: `Order ${orderId} not found.` };

    const bankCfg = PaymentConfigService.getBankConfig();
    const history = await OrderUpdateStore.listForOrder(order.id, order.orderNumber);
    const ledgerAttempts = EmailDeliveryLedger.list().filter((a) => a.orderNumber === order.orderNumber);

    return {
      success: true as const,
      order: toOrderSnapshot(order),
      bankDefaults:
        bankCfg && bankCfg.status === 'ACTIVE'
          ? {
              bankName: bankCfg.bankName,
              accountName: bankCfg.accountHolder,
              iban: bankCfg.iban,
              bicSwift: bankCfg.bicSwift,
            }
          : null,
      bounced: OrderUpdateStore.isRecipientBounced(order.guestEmail),
      history,
      ledgerAttempts,
    };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Failed to load order update defaults.' };
  }
}

export async function previewOrderUpdateEmailAction(input: {
  actorRole: RoleName;
  draft: OrderUpdateDraftInput;
}) {
  try {
    RBACService.assertPermission(input.actorRole, 'orders:email_customer');
    const order = await CommerceRepository.findOrderByIdOrNumber(input.draft.orderId);
    if (!order) return { success: false as const, error: `Order ${input.draft.orderId} not found.` };

    if (input.draft.recipientOverride && input.actorRole !== 'SUPER_ADMIN') {
      return { success: false as const, error: 'Only SUPER_ADMIN may override the locked customer recipient email.' };
    }

    const recentUpdates = await OrderUpdateStore.listForOrder(order.id, order.orderNumber);
    const bounced = OrderUpdateStore.isRecipientBounced(input.draft.recipientOverride?.email || order.guestEmail);

    const preview = OrderUpdateEmailService.createPreview({
      order: toOrderSnapshot(order),
      draft: input.draft,
      recentUpdates,
      recipientBounced: bounced,
    });

    if (!preview.ok) {
      return { success: false as const, error: 'error' in preview ? preview.error : 'Preview failed.' };
    }

    return {
      success: true as const,
      previewId: preview.previewId,
      subject: preview.subject,
      html: preview.html,
      text: preview.text,
      renderedHtmlHash: preview.renderedHtmlHash,
      recipient: preview.recipient,
      warnings: preview.warnings,
      attachmentMetas: preview.attachmentMetas,
    };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Preview generation failed.' };
  }
}

export async function sendTestOrderUpdateEmailAction(input: {
  actorRole: RoleName;
  draft: OrderUpdateDraftInput;
}) {
  try {
    RBACService.assertPermission(input.actorRole, 'orders:email_customer');
    const order = await CommerceRepository.findOrderByIdOrNumber(input.draft.orderId);
    if (!order) return { success: false as const, error: `Order ${input.draft.orderId} not found.` };
    if (!input.draft.adminEmail || /[\r\n,]/.test(input.draft.adminEmail)) {
      return { success: false as const, error: 'Admin email address is required to send a test.' };
    }

    const rendered = OrderUpdateEmailService.renderUpdateEmail({
      order: toOrderSnapshot(order),
      draft: input.draft,
      attachmentMetas: [],
      isTest: true,
    });

    const sent = await EmailService.sendAdminOrderUpdate({
      to: input.draft.adminEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      orderNumber: order.orderNumber,
      updateType: `${input.draft.type}:test`,
    });

    CommerceRepository.logAudit({
      action: 'ORDER_UPDATE_EMAIL_TEST',
      entityType: 'Order',
      entityId: order.id,
      actorRole: input.actorRole,
      actorId: input.draft.adminUserId,
      metadata: JSON.stringify({ orderNumber: order.orderNumber, type: input.draft.type }),
    });

    return sent.customer.success
      ? { success: true as const, message: `Test email sent to ${input.draft.adminEmail}.` }
      : { success: false as const, error: sent.customer.error || 'Test email failed.' };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Test send failed.' };
  }
}

export async function sendOrderUpdateEmailAction(input: {
  actorRole: RoleName;
  previewId: string;
  draft: OrderUpdateDraftInput;
}) {
  try {
    RBACService.assertPermission(input.actorRole, 'orders:email_customer');

    if (input.draft.recipientOverride && input.actorRole !== 'SUPER_ADMIN') {
      return { success: false as const, error: 'Only SUPER_ADMIN may override the locked customer recipient email.' };
    }

    // Idempotency by updateId
    const existing = OrderUpdateStore.findByUpdateId(input.draft.updateId);
    if (existing && (existing.status === 'sent' || existing.status === 'delivered')) {
      return { success: true as const, update: existing, idempotentReplay: true };
    }

    const order = await CommerceRepository.findOrderByIdOrNumber(input.draft.orderId);
    if (!order) return { success: false as const, error: `Order ${input.draft.orderId} not found.` };

    const verified = OrderUpdateEmailService.verifyAndConsumePreview(input.previewId, input.draft);
    if (!verified.ok) {
      return { success: false as const, error: 'error' in verified ? verified.error : 'Preview verification failed.' };
    }

    const rate = OrderUpdateEmailService.checkRateLimits(order.id, input.draft.adminUserId);
    if (!rate.allowed) {
      return { success: false as const, error: 'error' in rate ? rate.error : 'Rate limit exceeded.' };
    }

    // Validate & decode attachments
    const attachmentsForSend: Array<{ filename: string; contentBase64: string; contentType: string }> = [];
    const attachmentMetas = [];
    for (const att of input.draft.attachments || []) {
      const checked = OrderUpdateEmailService.validateAttachment(att);
      if (!checked.ok) return { success: false as const, error: 'error' in checked ? checked.error : 'Invalid attachment.' };
      attachmentMetas.push(checked.meta);
      attachmentsForSend.push({
        filename: checked.meta.name,
        contentBase64: checked.buffer.toString('base64'),
        contentType: checked.meta.type,
      });
    }

    // Optional linked status transition (suppresses duplicate automatic email)
    let linkedStatusApplied: string | null = null;
    if (input.draft.linkedStatusChange && input.draft.linkedStatusChange !== order.status) {
      const statusRes = await updateOrderStatusAdminAction({
        orderId: order.id,
        newStatus: input.draft.linkedStatusChange,
        actorRole: input.actorRole,
        actorId: input.draft.adminUserId,
        note: `Linked to ${input.draft.type} email update (${input.draft.updateId})`,
        trackingNumber: input.draft.fields.trackingNumber,
        carrierName: input.draft.fields.carrierName,
        emailMode: 'linked-update',
      });
      if (!statusRes.success) {
        return { success: false as const, error: statusRes.error || 'Linked status transition failed.' };
      }
      linkedStatusApplied = input.draft.linkedStatusChange;
    } else if (input.draft.type === 'tracking' && (input.draft.fields.trackingNumber || input.draft.fields.carrierName)) {
      order.trackingNumber = input.draft.fields.trackingNumber?.trim() || order.trackingNumber;
      order.carrierName = input.draft.fields.carrierName?.trim() || order.carrierName;
    } else if (input.draft.type === 'payment' && input.draft.fields.paymentReference) {
      order.paymentReference = input.draft.fields.paymentReference.trim();
    }

    const sendRes = await EmailService.sendAdminOrderUpdate({
      to: verified.record.recipient,
      subject: verified.record.subject,
      html: verified.record.html,
      text: verified.record.text,
      attachments: attachmentsForSend.length > 0 ? attachmentsForSend : undefined,
      copyToAdmin: Boolean(input.draft.copyToAdmin),
      adminEmail: input.draft.adminEmail,
      orderNumber: order.orderNumber,
      updateType: input.draft.type,
    });

    const savedRecord = await OrderUpdateStore.createOrUpdate({
      updateId: input.draft.updateId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      adminUserId: input.draft.adminUserId,
      adminRole: input.actorRole,
      type: input.draft.type,
      subtype: input.draft.subtype,
      structuredFields: JSON.stringify(input.draft.fields),
      note: input.draft.note || null,
      subject: verified.record.subject,
      recipient: verified.record.recipient,
      locale: 'en',
      attachments: attachmentMetas.length > 0 ? JSON.stringify(attachmentMetas) : null,
      linkedStatusChange: linkedStatusApplied,
      copyToAdmin: Boolean(input.draft.copyToAdmin),
      renderedHtmlHash: verified.record.renderedHtmlHash,
      status: sendRes.customer.success ? 'sent' : 'failed',
      resendEmailId: sendRes.customer.messageId || null,
      attempts: (existing?.attempts || 0) + 1,
      lastError: sendRes.customer.success ? null : sendRes.customer.error || 'Provider rejected email',
    });

    const ledgerEventId = `order-update:${input.draft.updateId}`;
    EmailDeliveryLedger.claim(ledgerEventId, {
      template: `manual:${input.draft.type}:${input.draft.subtype}`,
      recipient: verified.record.recipient,
      provider: EmailService.getProvider().name,
      orderNumber: order.orderNumber,
    });
    EmailDeliveryLedger.complete(ledgerEventId, sendRes.customer);

    CommerceRepository.logAudit({
      action: 'ORDER_UPDATE_EMAIL_SENT',
      entityType: 'Order',
      entityId: order.id,
      actorRole: input.actorRole,
      actorId: input.draft.adminUserId,
      metadata: JSON.stringify({
        updateId: input.draft.updateId,
        type: input.draft.type,
        subtype: input.draft.subtype,
        linkedStatusChange: linkedStatusApplied,
        copyToAdmin: Boolean(input.draft.copyToAdmin),
        status: savedRecord.status,
      }),
    });

    if (!sendRes.customer.success) {
      return {
        success: false as const,
        error: sendRes.customer.error || 'Email delivery failed. Order status was preserved; you can retry.',
        update: savedRecord,
      };
    }

    return {
      success: true as const,
      update: savedRecord,
      adminCopySent: Boolean(sendRes.adminCopy?.success),
    };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Failed to send order update.' };
  }
}

export async function generateOrderAttachmentPdfAction(orderId: string, actorRole: RoleName) {
  try {
    RBACService.assertPermission(actorRole, 'orders:email_customer');
    const order = await CommerceRepository.findOrderByIdOrNumber(orderId);
    if (!order) return { success: false as const, error: `Order ${orderId} not found.` };

    const { WholesaleInvoicePdf } = await import('@/domain/commercial/WholesaleInvoicePdf');
    const { ensureWholesaleConfigLoaded } = await import('@/domain/commercial/WholesaleConfigStore');
    const cfg = ensureWholesaleConfigLoaded();
    const pdfBuf = WholesaleInvoicePdf.buildPdf(
      {
        invoiceNumber: order.orderNumber,
        issueDateIso: order.createdAt || new Date().toISOString(),
        validUntilIso: order.createdAt || new Date().toISOString(),
        validityDays: 14,
        currency: order.currency,
        seller: {
          legalName: cfg.invoiceSettings.legalName,
          email: cfg.notificationEmail,
          website: 'https://fusionbars.eu',
          storeAddress: 'Avinguda Alcora 412, 12006 Castelló de la Plana, Spain',
          ukBranchAddress: '519 Beverley Dr, Stoke-on-Trent ST2 0QB, UK',
          vatNumber: cfg.invoiceSettings.vatNumber,
          bankInstructions: cfg.invoiceSettings.bankInstructions,
        },
        buyer: {
          name: [order.shippingAddress?.firstName, order.shippingAddress?.lastName].filter(Boolean).join(' '),
          email: order.guestEmail || undefined,
        },
        lines: order.items.map((item, idx) => ({
          lineNumber: idx + 1,
          productId: item.variantId,
          productSlug: item.sku,
          variantId: item.variantId,
          sku: item.sku,
          name: item.productName,
          flavor: item.variantName,
          weightLabel: '',
          availabilityLabel: 'EU',
          imageUrl: null,
          quantity: item.quantity,
          retailUnitPrice: item.unitPrice,
          unitPrice: item.unitPrice,
          unitSavings: 0,
          discountPercent: 0,
          tierLabel: 'Order',
          lineTotal: item.lineTotal,
        })),
        totalUnits: order.items.reduce((s, i) => s + i.quantity, 0),
        retailSubtotal: order.subtotalAmount,
        wholesaleSavingsTotal: order.wholesaleSavingsTotal || 0,
        subtotal: order.subtotalAmount,
        shippingAmount: order.shippingAmount,
        shippingLabel: 'European Courier',
        taxNote: 'Tax included where applicable',
        grandTotal: order.totalAmount,
        resumeToken: '',
        resumeUrl: `https://fusionbars.eu/en/orders/lookup`,
        terms: [`Order reference: ${order.orderNumber}`],
      },
      cfg.invoiceSettings
    );

    const attachment: OrderUpdateAttachmentInput = {
      filename: `${order.orderNumber}-summary.pdf`,
      contentType: 'application/pdf',
      base64Content: pdfBuf.toString('base64'),
      sizeBytes: pdfBuf.length,
    };
    return { success: true as const, attachment };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Failed to generate order PDF.' };
  }
}
