import crypto from 'crypto';
import { CurrencyCode, OrderStatus } from '@/types';
import {
  escapeHtml,
  renderAccentPanel,
  renderDetailRow,
  renderEmailShell,
  renderHeading,
  renderPrimaryButton,
  buildOrderStatusUrl,
} from '@/emails/shell';
import { MoneyEngine } from '@/lib/money';
import { PaymentConfigService } from '@/domain/payments/PaymentConfig';

export type OrderUpdateType = 'payment' | 'tracking' | 'message' | 'request';

export type OrderUpdateSubtype =
  | 'payment_instructions'
  | 'payment_reminder'
  | 'payment_link'
  | 'payment_received'
  | 'shipped'
  | 'out_for_delivery'
  | 'pickup_ready'
  | 'delay_notice'
  | 'delivered_proof'
  | 'custom_message'
  | 'info_request';

export interface CarrierConfig {
  id: string;
  name: string;
  trackingUrlPattern: string; // Use {tracking} placeholder
}

export const CONFIGURED_CARRIERS: CarrierConfig[] = [
  { id: 'dhl', name: 'DHL Express / Paket', trackingUrlPattern: 'https://www.dhl.com/en/express/tracking.html?AWB={tracking}' },
  { id: 'postnl', name: 'PostNL International', trackingUrlPattern: 'https://postnl.post/details/?barcodes={tracking}' },
  { id: 'dpd', name: 'DPD Europe', trackingUrlPattern: 'https://www.dpd.com/tracking?parcelNumber={tracking}' },
  { id: 'ups', name: 'UPS Europe', trackingUrlPattern: 'https://www.ups.com/track?tracknum={tracking}' },
  { id: 'gls', name: 'GLS Europe', trackingUrlPattern: 'https://gls-group.com/GROUP/en/parcel-tracking?match={tracking}' },
  { id: 'other', name: 'Other Carrier', trackingUrlPattern: '' },
];

export const ORDER_UPDATE_LIMITS = {
  maxPerOrderPerHour: 10,
  maxPerAdminPerHour: 60,
  maxNoteChars: 1000,
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB per file
  maxTotalAttachmentsBytes: 10 * 1024 * 1024, // 10 MB total
  previewTtlMs: 15 * 60 * 1000, // 15 minutes
};

export interface OrderSnapshotForUpdate {
  id: string;
  orderNumber: string;
  lookupToken?: string | null;
  status: OrderStatus;
  currency: CurrencyCode;
  subtotalAmount: number;
  shippingAmount: number;
  discountAmount: number;
  totalAmount: number;
  guestEmail?: string | null;
  paymentMethodCode: string;
  paymentReference?: string | null;
  carrierName?: string | null;
  trackingNumber?: string | null;
  createdAt: string;
  shippingAddress?: {
    firstName?: string;
    lastName?: string;
    streetAddress?: string;
    city?: string;
    postalCode?: string;
    countryCode?: string;
  } | null;
  items: Array<{
    id?: string;
    sku: string;
    productName: string;
    variantName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

export interface OrderUpdateAttachmentInput {
  filename: string;
  contentType: string;
  base64Content: string;
  sizeBytes: number;
}

export interface OrderUpdateAttachmentMeta {
  name: string;
  type: string;
  size: number;
}

export interface OrderUpdateStructuredFields {
  // Payment
  paymentMethod?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  bicSwift?: string;
  paymentReference?: string;
  dueDate?: string;
  instructionsText?: string;
  proofMethod?: string;
  paymentLinkUrl?: string;

  // Tracking
  carrierId?: string;
  carrierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  shippedDate?: string;
  estimatedDelivery?: string;
  includedItemSkus?: string[];
  pickupLocation?: string;
  pickupHours?: string;
  delayReason?: string;

  // Custom message
  headline?: string;
  bodyHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;

  // Request for information
  neededItem?: string;
  questionText?: string;
  responseDeadline?: string;
  responseMethod?: 'reply' | 'order_page';
  saveAwaitingNote?: boolean;
}

export interface OrderUpdateDraftInput {
  updateId: string;
  orderId: string;
  adminUserId: string;
  adminEmail: string;
  type: OrderUpdateType;
  subtype: OrderUpdateSubtype;
  subject?: string;
  note?: string;
  fields: OrderUpdateStructuredFields;
  attachments?: OrderUpdateAttachmentInput[];
  linkedStatusChange?: OrderStatus | null;
  copyToAdmin?: boolean;
  confirmPaidOverride?: boolean;
  confirmDuplicateSend?: boolean;
  recipientOverride?: {
    email: string;
    reason: string;
  } | null;
}

export interface StoredPreviewRecord {
  previewId: string;
  payloadHash: string;
  renderedHtmlHash: string;
  subject: string;
  html: string;
  text: string;
  recipient: string;
  warnings: string[];
  draft: OrderUpdateDraftInput;
  createdAtMs: number;
  expiresAtMs: number;
  consumed: boolean;
}

const previewStore = new Map<string, StoredPreviewRecord>();
const orderRateWindow = new Map<string, number[]>();
const adminRateWindow = new Map<string, number[]>();

const ALLOWED_GATEWAY_HOSTS = ['fusionbars.eu', 'checkout.stripe.com', 'paystack.com', 'checkout.paystack.com', 'checkout.flutterwave.com'];

export class OrderUpdateEmailService {
  static resetForTests(): void {
    previewStore.clear();
    orderRateWindow.clear();
    adminRateWindow.clear();
  }

  static buildCarrierTrackingUrl(carrierId: string | undefined, trackingNumber: string | undefined): string {
    const cleanNum = (trackingNumber || '').trim();
    if (!cleanNum || !carrierId) return '';
    const found = CONFIGURED_CARRIERS.find((c) => c.id === carrierId);
    if (!found || !found.trackingUrlPattern) return '';
    return found.trackingUrlPattern.replace('{tracking}', encodeURIComponent(cleanNum));
  }

  static sanitizeFilename(name: string): string {
    const clean = (name || 'attachment')
      .replace(/[^a-zA-Z0-9 ._-]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
    return clean.slice(0, 120) || 'attachment';
  }

  static validateAttachment(att: OrderUpdateAttachmentInput): { ok: true; meta: OrderUpdateAttachmentMeta; buffer: Buffer } | { ok: false; error: string } {
    if (!att || typeof att.base64Content !== 'string') {
      return { ok: false, error: 'Attachment payload is invalid.' };
    }
    const buf = Buffer.from(att.base64Content, 'base64');
    if (buf.length === 0) {
      return { ok: false, error: `Attachment "${att.filename}" is empty.` };
    }
    if (buf.length > ORDER_UPDATE_LIMITS.maxFileSizeBytes) {
      return { ok: false, error: `Attachment "${att.filename}" exceeds the 5 MB per-file limit.` };
    }

    const allowedTypes = new Set(['application/pdf', 'image/png', 'image/jpeg']);
    if (!allowedTypes.has(att.contentType)) {
      return { ok: false, error: `Attachment "${att.filename}" has unsupported type (${att.contentType}). Allowed: PDF, PNG, JPG.` };
    }

    // Verify magic bytes (never trust filename extension alone)
    const isPdf = buf.subarray(0, 4).toString('ascii') === '%PDF';
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

    if (
      (att.contentType === 'application/pdf' && !isPdf) ||
      (att.contentType === 'image/png' && !isPng) ||
      (att.contentType === 'image/jpeg' && !isJpg)
    ) {
      return { ok: false, error: `Attachment "${att.filename}" content does not match declared ${att.contentType} file signature.` };
    }

    return {
      ok: true,
      buffer: buf,
      meta: {
        name: this.sanitizeFilename(att.filename),
        type: att.contentType,
        size: buf.length,
      },
    };
  }

  static validateHttpsUrl(rawUrl: string, allowAnyHttpsHost = false): { valid: boolean; cleanUrl?: string; error?: string } {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return { valid: true, cleanUrl: '' };
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { valid: false, error: 'URL is not valid.' };
    }
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Only HTTPS URLs are permitted in customer emails.' };
    }
    if (!allowAnyHttpsHost) {
      const host = parsed.hostname.toLowerCase();
      const allowed = ALLOWED_GATEWAY_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
      if (!allowed) {
        return { valid: false, error: `URL domain "${host}" is not on the allowed store/payment gateway allowlist.` };
      }
    }
    return { valid: true, cleanUrl: parsed.toString() };
  }

  /**
   * Strict allowlist sanitizer for custom-message rich-text body:
   * allows only <p>, <strong>, <b>, <em>, <i>, <ul>, <ol>, <li>, <br>, and safe HTTPS <a> tags.
   */
  static sanitizeRichTextHtml(rawHtml: string): string {
    let clean = String(rawHtml || '');
    // Strip dangerous containers and their contents completely
    clean = clean.replace(/<(script|style|iframe|object|embed|form|input|textarea|select)[\s\S]*?>[\s\S]*?<\/\1>/gi, '');
    clean = clean.replace(/<(script|style|iframe|object|embed|form|input|textarea|select)[^>]*\/?>/gi, '');

    // Keep only allowlisted tags, stripping all attributes except safe HTTPS href on <a>
    clean = clean.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g, (full, tagName: string, attrs = '') => {
      const tag = tagName.toLowerCase();
      const isClose = full.startsWith('</');
      if (tag === 'br') return '<br />';
      if (['p', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li'].includes(tag)) {
        return isClose ? `</${tag}>` : `<${tag}>`;
      }
      if (tag === 'a') {
        if (isClose) return '</a>';
        const hrefMatch = String(attrs).match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const candidate = hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '';
        const checked = this.validateHttpsUrl(candidate, true);
        if (!checked.valid || !checked.cleanUrl) {
          return '<span>';
        }
        return `<a href="${escapeHtml(checked.cleanUrl)}" style="color:#4A5D4E;text-decoration:underline;">`;
      }
      return '';
    });

    return clean.trim();
  }

  static stripHtmlToText(html: string): string {
    return String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|tr|div|h[1-6])>/gi, '\n')
      .replace(/<li>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  static defaultSubject(type: OrderUpdateType, orderNumber: string): string {
    switch (type) {
      case 'payment':
        return `Payment details for your order ${orderNumber}`;
      case 'tracking':
        return `Your order ${orderNumber} has shipped: tracking inside`;
      case 'message':
        return `An update on your order ${orderNumber}`;
      case 'request':
        return `Action needed: please confirm your details for order ${orderNumber}`;
    }
  }

  static detectBankDetailsMismatch(fields: OrderUpdateStructuredFields): string | null {
    const bankCfg = PaymentConfigService.getBankConfig();
    if (!bankCfg || bankCfg.status !== 'ACTIVE' || !bankCfg.iban) return null;
    const norm = (s?: string) => (s || '').replace(/\s+/g, '').toUpperCase();
    const enteredIban = norm(fields.iban || fields.accountNumber);
    const configuredIban = norm(bankCfg.iban);
    if (enteredIban && configuredIban && enteredIban !== configuredIban) {
      return 'Details differ from your usual payment details configured for this store.';
    }
    if (
      fields.accountName &&
      bankCfg.accountHolder &&
      fields.accountName.trim().toLowerCase() !== bankCfg.accountHolder.trim().toLowerCase()
    ) {
      return 'Account holder name differs from your usual configured store bank details.';
    }
    return null;
  }

  static evaluateBusinessWarnings(params: {
    order: OrderSnapshotForUpdate;
    draft: OrderUpdateDraftInput;
    recentUpdates: Array<{ type: string; createdAt: string }>;
    recipientBounced: boolean;
  }): { warnings: string[]; blockedReason?: string } {
    const { order, draft, recentUpdates, recipientBounced } = params;
    const warnings: string[] = [];

    if (recipientBounced) {
      return {
        warnings,
        blockedReason: 'The customer email address has previously bounced. Contact the customer by phone or WhatsApp instead.',
      };
    }

    if (draft.type === 'payment' && draft.subtype !== 'payment_received') {
      if (['PAYMENT_VERIFIED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(order.status) && !draft.confirmPaidOverride) {
        warnings.push(`Order ${order.orderNumber} is already ${order.status}. Tick confirmation to send payment details anyway.`);
      }
    }

    if (draft.type === 'tracking') {
      if (['CANCELLED', 'REFUNDED'].includes(order.status)) {
        return {
          warnings,
          blockedReason: `Cannot send tracking updates for a ${order.status} order.`,
        };
      }
      if (order.status === 'PENDING_PAYMENT') {
        warnings.push(`Order ${order.orderNumber} is still PENDING_PAYMENT (unpaid). Verify payment before dispatching.`);
      }
    }

    if (draft.type === 'payment') {
      const mismatch = this.detectBankDetailsMismatch(draft.fields);
      if (mismatch) warnings.push(mismatch);
    }

    const tenMinAgo = Date.now() - 10 * 60 * 1000;
    const dup = recentUpdates.find((u) => u.type === draft.type && new Date(u.createdAt).getTime() >= tenMinAgo);
    if (dup && !draft.confirmDuplicateSend) {
      warnings.push(`You already sent a ${draft.type} update at ${new Date(dup.createdAt).toLocaleTimeString()}. Confirm before sending again.`);
    }

    if (draft.recipientOverride) {
      warnings.push(`Recipient override active: email will go to ${draft.recipientOverride.email} (Reason: ${draft.recipientOverride.reason}).`);
    }

    return { warnings };
  }

  static renderUpdateEmail(params: {
    order: OrderSnapshotForUpdate;
    draft: OrderUpdateDraftInput;
    attachmentMetas: OrderUpdateAttachmentMeta[];
    isTest?: boolean;
  }): { subject: string; html: string; text: string; renderedHtmlHash: string } {
    const { order, draft, attachmentMetas, isTest = false } = params;
    const fmt = (minor: number) => MoneyEngine.format(minor, order.currency, 'en');
    const customerName =
      [order.shippingAddress?.firstName, order.shippingAddress?.lastName].filter(Boolean).join(' ').trim() ||
      'Customer';
    const safeOrderUrl = buildOrderStatusUrl(order.orderNumber, order.lookupToken, 'en');
    const subjectBase = (draft.subject || '').trim() || this.defaultSubject(draft.type, order.orderNumber);
    if (/[\r\n]/.test(subjectBase)) {
      throw new Error('Subject line contains invalid newline characters.');
    }
    const subject = isTest ? `[TEST] ${subjectBase}` : subjectBase.slice(0, 160);

    const personalNote = (draft.note || '').trim().slice(0, ORDER_UPDATE_LIMITS.maxNoteChars);
    const noteHtml = personalNote
      ? `<div style="margin:18px 0;padding:14px 16px;background:#FFFFFF;border-left:3px solid #4A5D4E;border-radius:6px;">
           <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;color:#4A5D4E;">Note from our team</p>
           <p style="margin:0;font-size:14px;color:#121212;white-space:pre-wrap;">${escapeHtml(personalNote)}</p>
         </div>`
      : '';

    let typeBodyHtml = '';
    const f = draft.fields || {};

    if (draft.type === 'payment') {
      const rows = [
        renderDetailRow('Order Reference', order.orderNumber, true),
        renderDetailRow('Amount Due', fmt(order.totalAmount), true),
        f.paymentMethod ? renderDetailRow('Payment Method', f.paymentMethod) : '',
        f.bankName ? renderDetailRow('Bank Name', f.bankName) : '',
        f.accountName ? renderDetailRow('Account Holder', f.accountName) : '',
        f.iban ? renderDetailRow('IBAN', f.iban, true) : '',
        f.bicSwift ? renderDetailRow('BIC / SWIFT', f.bicSwift, true) : '',
        f.accountNumber ? renderDetailRow('Account Number', f.accountNumber, true) : '',
        f.paymentReference ? renderDetailRow('Payment Reference', f.paymentReference, true) : '',
        f.dueDate ? renderDetailRow('Due Date', f.dueDate) : '',
      ]
        .filter(Boolean)
        .join('');

      let linkHtml = '';
      if (f.paymentLinkUrl) {
        const checked = this.validateHttpsUrl(f.paymentLinkUrl, false);
        if (!checked.valid) throw new Error(checked.error);
        if (checked.cleanUrl) {
          linkHtml = renderPrimaryButton('Complete Payment Securely', checked.cleanUrl);
        }
      }

      typeBodyHtml =
        renderHeading(
          draft.subtype === 'payment_received'
            ? `Payment Confirmed for ${order.orderNumber}`
            : `Payment Details for Order ${order.orderNumber}`,
          draft.subtype === 'payment_received' ? 'success' : 'default'
        ) +
        `<p>Hello ${escapeHtml(customerName)},</p>` +
        renderAccentPanel('Payment Summary', rows) +
        (f.instructionsText ? `<p style="font-size:14px;color:#121212;">${escapeHtml(f.instructionsText)}</p>` : '') +
        (f.proofMethod ? `<p style="font-size:13px;color:#5C5852;"><strong>Proof of payment:</strong> ${escapeHtml(f.proofMethod)}</p>` : '') +
        linkHtml;
    } else if (draft.type === 'tracking') {
      const includedSkus = new Set(f.includedItemSkus || []);
      const partialMode = includedSkus.size > 0 && includedSkus.size < order.items.length;
      const shippedList = partialMode ? order.items.filter((i) => includedSkus.has(i.sku)) : order.items;
      const remainingList = partialMode ? order.items.filter((i) => !includedSkus.has(i.sku)) : [];

      const rows = [
        renderDetailRow('Order Reference', order.orderNumber, true),
        f.carrierName ? renderDetailRow('Carrier', f.carrierName) : '',
        f.trackingNumber ? renderDetailRow('Tracking Number', f.trackingNumber, true) : '',
        f.shippedDate ? renderDetailRow('Shipped Date', f.shippedDate) : '',
        f.estimatedDelivery ? renderDetailRow('Estimated Delivery', f.estimatedDelivery) : '',
        f.pickupLocation ? renderDetailRow('Pickup Location', f.pickupLocation) : '',
        f.pickupHours ? renderDetailRow('Pickup Hours', f.pickupHours) : '',
        f.delayReason ? renderDetailRow('Delivery Note', f.delayReason) : '',
      ]
        .filter(Boolean)
        .join('');

      let trackingBtn = '';
      if (f.trackingUrl) {
        const checked = this.validateHttpsUrl(f.trackingUrl, true);
        if (!checked.valid) throw new Error(checked.error);
        if (checked.cleanUrl) {
          trackingBtn = renderPrimaryButton('Track Your Parcel', checked.cleanUrl);
        }
      }

      const shippedItemsHtml = `<p style="margin:12px 0 4px;font-size:13px;font-weight:700;color:#121212;">Included in this shipment:</p><ul style="margin:4px 0 12px;padding-left:18px;font-size:13px;">${shippedList
        .map((i) => `<li>${escapeHtml(i.productName)} (${escapeHtml(i.variantName)}) &times; ${i.quantity}</li>`)
        .join('')}</ul>`;

      const remainingHtml =
        remainingList.length > 0
          ? `<p style="margin:8px 0 4px;font-size:13px;font-weight:700;color:#5C5852;">Still to come in a separate parcel:</p><ul style="margin:4px 0 12px;padding-left:18px;font-size:13px;color:#5C5852;">${remainingList
              .map((i) => `<li>${escapeHtml(i.productName)} (${escapeHtml(i.variantName)}) &times; ${i.quantity}</li>`)
              .join('')}</ul>`
          : '';

      typeBodyHtml =
        renderHeading(`Delivery Update for Order ${order.orderNumber}`) +
        `<p>Hello ${escapeHtml(customerName)},</p>` +
        renderAccentPanel('Tracking & Delivery Details', rows) +
        trackingBtn +
        shippedItemsHtml +
        remainingHtml;
    } else if (draft.type === 'message') {
      const safeHeadline = (f.headline || '').trim() || `Update on your order ${order.orderNumber}`;
      const sanitizedBody = this.sanitizeRichTextHtml(f.bodyHtml || '');
      let ctaHtml = '';
      if (f.ctaLabel && f.ctaUrl) {
        const checked = this.validateHttpsUrl(f.ctaUrl, false);
        if (!checked.valid) throw new Error(checked.error);
        if (checked.cleanUrl) {
          ctaHtml = renderPrimaryButton(f.ctaLabel, checked.cleanUrl);
        }
      }
      typeBodyHtml =
        renderHeading(safeHeadline) +
        `<p>Hello ${escapeHtml(customerName)},</p>` +
        `<div style="font-size:15px;line-height:1.65;color:#121212;">${sanitizedBody}</div>` +
        ctaHtml;
    } else {
      const rows = [
        renderDetailRow('Order Reference', order.orderNumber, true),
        f.neededItem ? renderDetailRow('Information Needed', f.neededItem) : '',
        f.responseDeadline ? renderDetailRow('Please Reply By', f.responseDeadline) : '',
      ]
        .filter(Boolean)
        .join('');

      typeBodyHtml =
        renderHeading(`Action Needed: Order ${order.orderNumber}`) +
        `<p>Hello ${escapeHtml(customerName)},</p>` +
        renderAccentPanel('Confirmation Request', rows) +
        (f.questionText ? `<p style="font-size:15px;color:#121212;">${escapeHtml(f.questionText)}</p>` : '') +
        `<p style="font-size:12px;color:#5C5852;background:#FAF9F5;padding:10px 12px;border-radius:8px;border:1px solid #E5E3DD;">Security notice: For your protection, never share passwords or full payment card numbers by email.</p>`;
    }

    const attachmentMentionHtml =
      attachmentMetas.length > 0
        ? `<p style="font-size:13px;color:#4A5D4E;margin:14px 0;"><strong>Attached (${attachmentMetas.length}):</strong> ${attachmentMetas
            .map((a) => `${escapeHtml(a.name)} (${Math.max(1, Math.round(a.size / 1024))} KB)`)
            .join(', ')}</p>`
        : '';

    const orderSummaryHtml = renderAccentPanel(
      'Order Summary',
      renderDetailRow('Order Number', order.orderNumber, true) +
        renderDetailRow('Items', order.items.map((i) => `${i.productName} × ${i.quantity}`).join(', ')) +
        renderDetailRow('Order Total', fmt(order.totalAmount), true)
    );

    const viewOrderCta = safeOrderUrl ? renderPrimaryButton('View Your Order', safeOrderUrl) : '';

    const fullBody = typeBodyHtml + noteHtml + attachmentMentionHtml + orderSummaryHtml + viewOrderCta;
    const html = renderEmailShell({
      title: subject,
      preheader: `Order ${order.orderNumber} update from Fusion Mushroom Bars EU`,
      bodyHtml: fullBody,
    });
    const text = this.stripHtmlToText(fullBody) + (safeOrderUrl ? `\n\nView your order: ${safeOrderUrl}` : '');
    const renderedHtmlHash = crypto.createHash('sha256').update(`${subject}\n${html}`).digest('hex');

    return { subject, html, text, renderedHtmlHash };
  }

  static computePayloadHash(draft: OrderUpdateDraftInput): string {
    const normalized = {
      orderId: draft.orderId,
      type: draft.type,
      subtype: draft.subtype,
      subject: (draft.subject || '').trim(),
      note: (draft.note || '').trim(),
      fields: draft.fields,
      attachmentNames: (draft.attachments || []).map((a) => `${a.filename}:${a.contentType}:${a.sizeBytes}`),
      linkedStatusChange: draft.linkedStatusChange || null,
      copyToAdmin: Boolean(draft.copyToAdmin),
      recipientOverride: draft.recipientOverride || null,
    };
    return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  }

  static createPreview(params: {
    order: OrderSnapshotForUpdate;
    draft: OrderUpdateDraftInput;
    recentUpdates: Array<{ type: string; createdAt: string }>;
    recipientBounced: boolean;
  }): {
    ok: true;
    previewId: string;
    subject: string;
    html: string;
    text: string;
    renderedHtmlHash: string;
    recipient: string;
    warnings: string[];
    attachmentMetas: OrderUpdateAttachmentMeta[];
  } | { ok: false; error: string } {
    const { order, draft, recentUpdates, recipientBounced } = params;
    const recipient = (draft.recipientOverride?.email || order.guestEmail || '').trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || /[\r\n,]/.test(recipient)) {
      return { ok: false, error: 'Order has no valid customer email address.' };
    }

    let totalBytes = 0;
    const attachmentMetas: OrderUpdateAttachmentMeta[] = [];
    for (const att of draft.attachments || []) {
      const validated = this.validateAttachment(att);
      if (!validated.ok) return { ok: false, error: 'error' in validated ? validated.error : 'Invalid attachment.' };
      totalBytes += validated.meta.size;
      if (totalBytes > ORDER_UPDATE_LIMITS.maxTotalAttachmentsBytes) {
        return { ok: false, error: 'Total attachments exceed the 10 MB email limit.' };
      }
      attachmentMetas.push(validated.meta);
    }

    const biz = this.evaluateBusinessWarnings({ order, draft, recentUpdates, recipientBounced });
    if (biz.blockedReason) {
      return { ok: false, error: biz.blockedReason };
    }

    const rendered = this.renderUpdateEmail({
      order,
      draft,
      attachmentMetas,
      isTest: false,
    });

    const previewId = `prev_${crypto.randomBytes(12).toString('hex')}`;
    const payloadHash = this.computePayloadHash(draft);
    const now = Date.now();
    previewStore.set(previewId, {
      previewId,
      payloadHash,
      renderedHtmlHash: rendered.renderedHtmlHash,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      recipient,
      warnings: biz.warnings,
      draft,
      createdAtMs: now,
      expiresAtMs: now + ORDER_UPDATE_LIMITS.previewTtlMs,
      consumed: false,
    });

    return {
      ok: true,
      previewId,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      renderedHtmlHash: rendered.renderedHtmlHash,
      recipient,
      warnings: biz.warnings,
      attachmentMetas,
    };
  }

  static verifyAndConsumePreview(previewId: string, draft: OrderUpdateDraftInput): { ok: true; record: StoredPreviewRecord } | { ok: false; error: string } {
    const rec = previewStore.get(previewId);
    if (!rec) {
      return { ok: false, error: 'Preview session not found. Please preview the email again before sending.' };
    }
    if (rec.consumed) {
      return { ok: false, error: 'This preview has already been used. Preview again to send a new update.' };
    }
    if (Date.now() > rec.expiresAtMs) {
      previewStore.delete(previewId);
      return { ok: false, error: 'Preview has expired. Please preview the email again.' };
    }
    const currentHash = this.computePayloadHash(draft);
    if (currentHash !== rec.payloadHash) {
      return { ok: false, error: 'Email fields changed after preview. Please preview again before sending.' };
    }
    rec.consumed = true;
    return { ok: true, record: rec };
  }

  static checkRateLimits(orderId: string, adminUserId: string): { allowed: true } | { allowed: false; error: string } {
    const now = Date.now();
    const hourAgo = now - 3600_000;

    const oHits = (orderRateWindow.get(orderId) || []).filter((t) => t > hourAgo);
    if (oHits.length >= ORDER_UPDATE_LIMITS.maxPerOrderPerHour) {
      return { allowed: false, error: `Rate limit: maximum ${ORDER_UPDATE_LIMITS.maxPerOrderPerHour} update emails per order per hour.` };
    }

    const aHits = (adminRateWindow.get(adminUserId) || []).filter((t) => t > hourAgo);
    if (aHits.length >= ORDER_UPDATE_LIMITS.maxPerAdminPerHour) {
      return { allowed: false, error: `Rate limit: maximum ${ORDER_UPDATE_LIMITS.maxPerAdminPerHour} update emails per admin per hour.` };
    }

    oHits.push(now);
    aHits.push(now);
    orderRateWindow.set(orderId, oHits);
    adminRateWindow.set(adminUserId, aHits);
    return { allowed: true };
  }
}
