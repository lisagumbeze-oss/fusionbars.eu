// ==============================================================================
// FUSION MUSHROOM BARS EU - TRANSACTIONAL EMAIL SERVICE
// ==============================================================================

import { EmailTemplates, EmailRenderContext } from '@/emails/templates';
import { buildOrderStatusUrl } from '@/emails/shell';
import { EmailProductionReadinessService } from '@/services/email/EmailProductionReadinessService';
import {
  ITransactionalEmailProvider,
  MockEmailProvider,
  ResendEmailProvider,
  PostmarkEmailProvider,
  SendEmailResult,
  SendEmailOptions,
} from './EmailProvider';
import { DbOrder } from '@/lib/commerce-repository';
import { CountryRegistry } from '@/domain/countries/CountryRegistry';

function readEnv(name: string): string {
  const raw = firstEnvValue(name);
  if (!raw) return '';
  let value = raw.trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function firstEnvValue(name: string): string {
  const dynamic = process.env[name];
  if (typeof dynamic === 'string' && dynamic.trim()) return dynamic;
  const known: Record<string, string | undefined> = {
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    EMAIL_PROVIDER_KEY: process.env.EMAIL_PROVIDER_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,
    EMAIL_OPS_INBOX: process.env.EMAIL_OPS_INBOX,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  return known[name] || '';
}

function usableResendKey(): string {
  const key = readEnv('EMAIL_PROVIDER_KEY') || readEnv('RESEND_API_KEY');
  if (key.length < 16 || /mock|placeholder|test_only/i.test(key)) return '';
  return key;
}

function providerNameFromEnv(): string {
  const named = readEnv('EMAIL_PROVIDER').toLowerCase();
  if (process.env.NODE_ENV === 'production' && usableResendKey() && (named === '' || named === 'mock')) return 'resend';
  return named || 'mock';
}

export class EmailService {
  private static provider: ITransactionalEmailProvider = new MockEmailProvider();
  private static defaultFrom: string = 'Fusion Mushroom Bars EU <sales@fusionbars.eu>';
  private static defaultReplyTo: string = 'sales@fusionbars.eu';
  private static opsInbox: string = 'sales@fusionbars.eu';
  private static baseUrl: string = 'https://fusionbars.eu';
  private static initialized = false;
  private static providerPinned = false;

  static resolveProviderName(input: { vercelEnv?: string; configured?: string }): string {
    if (input.vercelEnv === 'preview') return 'mock';
    return input.configured || 'mock';
  }

  static initializeFromConfig(config?: {
    providerName?: string;
    apiKey?: string;
    from?: string;
    replyTo?: string;
    opsInbox?: string;
    baseUrl?: string;
  }): void {
    const namedProvider = (config?.providerName || providerNameFromEnv()).toLowerCase();
    const resendKey = usableResendKey();
    const providerName = this.resolveProviderName({
      vercelEnv: readEnv('VERCEL_ENV'),
      configured: namedProvider || 'mock',
    }).toLowerCase();
    const apiKey = providerName === 'resend'
      ? (config?.apiKey || resendKey)
      : providerName === 'mock'
        ? ''
        : (config?.apiKey || readEnv('EMAIL_PROVIDER_KEY'));
    this.defaultFrom =
      config?.from ||
      readEnv('EMAIL_FROM') ||
      'Fusion Mushroom Bars EU <sales@fusionbars.eu>';
    this.defaultReplyTo = config?.replyTo || readEnv('EMAIL_REPLY_TO') || 'sales@fusionbars.eu';
    this.opsInbox = config?.opsInbox || readEnv('EMAIL_OPS_INBOX') || this.defaultReplyTo;
    this.baseUrl = 'https://fusionbars.eu';

    if (providerName === 'resend' && apiKey) {
      this.provider = new ResendEmailProvider(apiKey, this.defaultFrom);
    } else if (providerName === 'postmark' && apiKey) {
      this.provider = new PostmarkEmailProvider(apiKey, this.defaultFrom);
    } else {
      if (process.env.NODE_ENV === 'production' && providerName === 'resend' && !apiKey) {
        console.error('[EmailService] No Resend key in production; falling back to mock provider.');
      }
      this.provider = new MockEmailProvider();
    }
    this.initialized = true;
    this.providerPinned = false;
  }

  private static ensureReady(): void {
    if (this.providerPinned) return;
    const key = usableResendKey();
    const wantsResend = this.resolveProviderName({
      vercelEnv: readEnv('VERCEL_ENV'),
      configured: providerNameFromEnv(),
    }).toLowerCase() === 'resend';
    const storedProviderIsStale = this.provider.name === 'mock' && wantsResend && key.length >= 16;
    if (!this.initialized || storedProviderIsStale) {
      this.initializeFromConfig();
    }
  }

  static setProvider(provider: ITransactionalEmailProvider): void {
    this.provider = provider;
    this.initialized = true;
    this.providerPinned = true;
  }

  static getProvider(): ITransactionalEmailProvider {
    this.ensureReady();
    return this.provider;
  }

  static getOpsInbox(): string {
    this.ensureReady();
    return this.opsInbox;
  }

  static getBaseUrl(): string {
    this.ensureReady();
    return this.baseUrl;
  }

  private static orderStatusUrl(orderNumber: string, locale = 'en'): string {
    return buildOrderStatusUrl(this.baseUrl, locale, orderNumber);
  }

  private static buildRenderContext(order: DbOrder): EmailRenderContext {
    const customerName =
      `${order.shippingAddress?.firstName || ''} ${order.shippingAddress?.lastName || ''}`.trim() ||
      'Customer';
    const items = (order.items || []).map((it) => ({
      name: `${it.productName} (${it.variantName})`,
      quantity: it.quantity,
      price: it.unitPrice || Math.round((it.lineTotal || 0) / (it.quantity || 1)),
    }));

    return {
      orderNumber: order.orderNumber,
      customerName,
      totalAmount: order.totalAmount,
      currency: (order.currency as any) || 'EUR',
      wholesaleSavingsTotal: order.wholesaleSavingsTotal ?? 0,
      items,
      supportEmail: this.defaultReplyTo,
    };
  }

  private static statusFacts(order: DbOrder, statusLabel: string) {
    const ctx = this.buildRenderContext(order);
    return {
      statusLabel,
      totalAmount: ctx.totalAmount,
      currency: ctx.currency,
      items: ctx.items,
    };
  }

  private static recipientForOrder(order: DbOrder): string {
    return (order.guestEmail || '').trim();
  }

  private static async deliver(options: SendEmailOptions, purpose: 'transactional' | 'controlled' | 'desk' = 'transactional'): Promise<SendEmailResult> {
    this.ensureReady();
    const recipient = options.to?.trim() || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || /[\r\n,]/.test(recipient)) {
      return { success: false, error: 'Recipient is not valid.' };
    }
    if (this.provider.name === 'mock') {
      if (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview') {
        return {
          success: false,
          error: 'Production email is not configured. Add EMAIL_PROVIDER=resend and EMAIL_PROVIDER_KEY, or RESEND_API_KEY, on the Production environment and redeploy.',
        };
      }
    } else {
      const fromHeader = options.from || this.defaultFrom;
      const fromEmail = (fromHeader.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '').toLowerCase();
      if (fromEmail !== 'sales@fusionbars.eu') {
        return { success: false, error: 'Sender is not the production sender.' };
      }
      if (EmailProductionReadinessService.state() === 'DISABLED') {
        return { success: false, error: 'Production email is disabled.' };
      }
      if (purpose === 'controlled' && !EmailProductionReadinessService.controlledTestPermitted()) {
        return { success: false, error: 'Controlled production email is not permitted until the provider and DNS checks pass.' };
      }
    }
    const replyTo = options.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options.replyTo) && !/[\r\n]/.test(options.replyTo)
      ? options.replyTo
      : this.defaultReplyTo;
    return this.provider.sendEmail({ ...options, to: recipient, from: this.defaultFrom, replyTo });
  }

  static async sendSepaOrderConfirmation(
    order: DbOrder,
    sepaDetails: {
      iban: string;
      bicSwift?: string;
      bic?: string;
      accountHolder: string;
      bankName: string;
      reference: string;
    }
  ): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderSepaOrderConfirmation({
      ...ctx,
      iban: sepaDetails.iban,
      bic: sepaDetails.bic || sepaDetails.bicSwift || '',
      bankName: sepaDetails.bankName,
      accountHolder: sepaDetails.accountHolder,
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: [{ name: 'type', value: 'order_sepa_confirmation' }],
    });
  }

  static async sendCryptoOrderConfirmation(
    order: DbOrder,
    cryptoDetails: {
      cryptoName: string;
      network: string;
      receivingAddress: string;
      wallets?: Array<{ name: string; symbol: string; network: string; address: string; amount?: string }>;
    }
  ): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderCryptoOrderConfirmation({ ...ctx, ...cryptoDetails });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: [{ name: 'type', value: 'order_crypto_confirmation' }],
    });
  }

  static async sendAdminOrderAlert(
    order: DbOrder,
    paymentMethodName: string
  ): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const address = order.shippingAddress;
    const country = CountryRegistry.getCountry(address.countryCode);
    const rendered = EmailTemplates.renderAdminOrderAlert({
      ...ctx,
      firstName: address.firstName,
      lastName: address.lastName,
      paymentMethodName,
      email: order.guestEmail,
      phone: address.phone || order.guestPhone || '',
      streetAddress: address.streetAddress,
      houseNumber: address.houseNumber,
      postalCode: address.postalCode,
      city: address.city,
      country: country ? `${country.name} (${address.countryCode})` : address.countryCode,
      shippingMethod: order.shippingMethodCode === 'EXPRESS' ? 'Express Priority Courier' : 'Standard Discreet Courier',
    });

    return this.deliver({
      to: this.opsInbox,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: [{ name: 'type', value: 'admin_order_alert' }],
    });
  }

  static async sendPaymentProofSubmitted(order: DbOrder, proofReference: string): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderPaymentProofSubmittedNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      referenceOrTxid: proofReference,
      supportEmail: this.defaultReplyTo,
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendPaymentVerified(order: DbOrder): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderPaymentVerifiedNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Payment verified'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendPaymentRejected(order: DbOrder, reason?: string, locale = 'en'): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderPaymentRejectedNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      reason,
      orderStatusUrl: this.orderStatusUrl(order.orderNumber, locale),
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Payment not verified'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendOrderProcessing(order: DbOrder, locale = 'en'): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderOrderProcessingNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      orderStatusUrl: this.orderStatusUrl(order.orderNumber, locale),
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Being prepared'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendOrderShipped(order: DbOrder): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderOrderShippedNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      trackingNumber: order.trackingNumber,
      carrierName: order.carrierName,
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Shipped'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendOrderDelivered(order: DbOrder): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderOrderDeliveredNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Delivered'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendOrderCancelled(order: DbOrder, reason?: string): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const rendered = EmailTemplates.renderOrderCancelledNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      reason: reason || 'Order cancelled by customer or operations',
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Cancelled'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendOrderRefunded(order: DbOrder, reason?: string): Promise<SendEmailResult> {
    this.ensureReady();
    const ctx = this.buildRenderContext(order);
    const refundAmountFormatted = MoneyFormat(order.totalAmount || 0, order.currency);
    const rendered = EmailTemplates.renderOrderRefundedNotice({
      orderNumber: order.orderNumber,
      customerName: ctx.customerName,
      refundAmountFormatted,
      reason,
      supportEmail: this.defaultReplyTo,
      ...this.statusFacts(order, 'Refunded'),
    });

    return this.deliver({
      to: this.recipientForOrder(order),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendCustomerWelcome(email: string, firstName: string, locale = 'en'): Promise<SendEmailResult> {
    this.ensureReady();
    const rendered = EmailTemplates.renderCustomerWelcomeNotice({
      customerName: firstName,
      accountUrl: `${this.baseUrl.replace(/\/$/, '')}/${locale}/account`,
      supportEmail: this.defaultReplyTo,
    });

    return this.deliver({
      to: email,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendPasswordReset(
    email: string,
    firstName: string,
    resetUrl: string
  ): Promise<SendEmailResult> {
    this.ensureReady();
    const rendered = EmailTemplates.renderPasswordResetEmail({
      customerName: firstName,
      resetUrl,
      supportEmail: this.defaultReplyTo,
    });

    return this.deliver({
      to: email,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendEmailVerification(
    email: string,
    firstName: string,
    verifyUrl: string
  ): Promise<SendEmailResult> {
    this.ensureReady();
    const rendered = EmailTemplates.renderEmailVerificationEmail({
      customerName: firstName,
      verifyUrl,
      supportEmail: this.defaultReplyTo,
    });

    return this.deliver({
      to: email,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
  }

  static async sendContactInquiryEmails(input: {
    name: string;
    email: string;
    subjectCategory: string;
    message: string;
    locale: string;
  }): Promise<{ customer: SendEmailResult; ops: SendEmailResult }> {
    this.ensureReady();
    const customerRendered = EmailTemplates.renderContactInquiryConfirmation({
      customerName: input.name,
      subjectCategory: input.subjectCategory,
      supportEmail: this.defaultReplyTo,
      message: input.message,
    });
    const opsRendered = EmailTemplates.renderContactInquiryOpsAlert({
      customerName: input.name,
      customerEmail: input.email,
      subjectCategory: input.subjectCategory,
      message: input.message,
      locale: input.locale,
    });

    const [customer, ops] = await Promise.all([
      this.deliver({
        to: input.email,
        from: this.defaultFrom,
        replyTo: this.defaultReplyTo,
        subject: customerRendered.subject,
        html: customerRendered.html,
        text: customerRendered.text,
        tags: [{ name: 'template', value: 'contact-confirmation' }],
      }, 'desk'),
      this.deliver({
        to: this.opsInbox,
        from: this.defaultFrom,
        replyTo: input.email,
        subject: opsRendered.subject,
        html: opsRendered.html,
        text: opsRendered.text,
        tags: [{ name: 'template', value: 'contact-ops-alert' }],
      }, 'desk'),
    ]);

    if (!customer.success) {
      console.error('[EmailService] contact confirmation failed:', customer.error);
    }
    if (!ops.success) {
      console.error('[EmailService] contact ops alert failed:', ops.error);
    }

    return { customer, ops };
  }

  static async sendNewsletterConfirmation(email: string, locale = 'en'): Promise<{ subscriber: SendEmailResult; ops: SendEmailResult }> {
    this.ensureReady();
    const rendered = EmailTemplates.renderNewsletterConfirmation({
      email,
      supportEmail: this.defaultReplyTo,
    });
    const opsRendered = EmailTemplates.renderNewsletterOpsAlert({ email, locale });

    const subscriber = await this.deliver({
      to: email,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: [{ name: 'template', value: 'newsletter-confirmation' }],
    }, 'desk');
    const ops = await this.deliver({
      to: this.opsInbox,
      from: this.defaultFrom,
      replyTo: email,
      subject: opsRendered.subject,
      html: opsRendered.html,
      text: opsRendered.text,
      tags: [{ name: 'template', value: 'newsletter-ops-alert' }],
    }, 'desk');

    if (!subscriber.success) console.error('[EmailService] newsletter confirmation failed:', subscriber.error);
    if (!ops.success) console.error('[EmailService] newsletter ops alert failed:', ops.error);

    return { subscriber, ops };
  }

  static async sendWholesaleInquiryEmails(input: {
    name: string;
    email: string;
    phone: string;
    company?: string;
    productInterest: string;
    estimatedQuantity: number;
    message: string;
    locale: string;
    notifyEmail?: string;
  }): Promise<{ customer: SendEmailResult; ops: SendEmailResult }> {
    this.ensureReady();
    const opsRecipient = input.notifyEmail?.trim() || this.opsInbox;
    const customerRendered = EmailTemplates.renderWholesaleInquiryConfirmation({
      customerName: input.name,
      productInterest: input.productInterest,
      estimatedQuantity: input.estimatedQuantity,
      supportEmail: this.defaultReplyTo,
    });
    const opsRendered = EmailTemplates.renderWholesaleInquiryOpsAlert({
      name: input.name,
      email: input.email,
      phone: input.phone,
      company: input.company,
      productInterest: input.productInterest,
      estimatedQuantity: input.estimatedQuantity,
      message: input.message,
      locale: input.locale,
      supportEmail: this.defaultReplyTo,
    });

    const [customer, ops] = await Promise.all([
      this.deliver({
        to: input.email,
        from: this.defaultFrom,
        replyTo: this.defaultReplyTo,
        subject: customerRendered.subject,
        html: customerRendered.html,
        text: customerRendered.text,
        tags: [{ name: 'template', value: 'wholesale-inquiry-confirmation' }],
      }, 'desk'),
      this.deliver({
        to: opsRecipient,
        from: this.defaultFrom,
        replyTo: input.email,
        subject: opsRendered.subject,
        html: opsRendered.html,
        text: opsRendered.text,
        tags: [{ name: 'template', value: 'wholesale-inquiry-ops-alert' }],
      }, 'desk'),
    ]);

    return { customer, ops };
  }

  static async sendTestProbe(input: {
    recipientEmail: string;
    initiatedBy: string;
    templateName?: string;
  }): Promise<SendEmailResult> {
    this.ensureReady();
    if (/[\r\n]/.test(input.recipientEmail) || input.recipientEmail.includes(',')) {
      return { success: false, error: 'Recipient is not valid.' };
    }
    const rendered = EmailTemplates.renderTestEmailProbe({
      recipientEmail: input.recipientEmail,
      providerName: this.provider.name,
      initiatedBy: input.initiatedBy,
      templateName: input.templateName,
    });

    const eventId = `fusion-production-email-test:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
    const result = await this.deliver({
      to: input.recipientEmail,
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    }, 'controlled');
    return { ...result, eventId };
  }

  static async sendWholesaleProformaInvoice(input: {
    to: string;
    invoice: {
      invoiceNumber: string;
      validUntilIso: string;
      currency: 'EUR' | 'GBP';
      retailSubtotal: number;
      wholesaleSavingsTotal: number;
      subtotal: number;
      shippingAmount: number;
      grandTotal: number;
      resumeUrl: string;
      lines: Array<{ name: string; flavor: string; sku: string; quantity: number; unitPrice: number; lineTotal: number; tierLabel: string }>;
    };
    pdfBuffer: Buffer;
    filename: string;
    buyerName?: string;
    note?: string;
    copyToStore?: boolean;
    storeNotificationEmail?: string;
  }): Promise<{ customer: SendEmailResult; store?: SendEmailResult }> {
    this.ensureReady();
    if (/[\r\n,]/.test(input.to)) {
      return { customer: { success: false, error: 'Invalid recipient email address.' } };
    }
    const fmt = (minor: number) => MoneyFormat(minor, input.invoice.currency);
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

    const rowsHtml = input.invoice.lines
      .slice(0, 50)
      .map(
        (l) =>
          `<tr><td style="padding:6px;border-bottom:1px solid #E5E3DD;">${esc(l.name)} (${esc(l.flavor)})<br/><small>${esc(l.sku)} &middot; ${esc(l.tierLabel)}</small></td><td style="padding:6px;border-bottom:1px solid #E5E3DD;text-align:center;">${l.quantity}</td><td style="padding:6px;border-bottom:1px solid #E5E3DD;text-align:right;">${fmt(l.unitPrice)}</td><td style="padding:6px;border-bottom:1px solid #E5E3DD;text-align:right;"><strong>${fmt(l.lineTotal)}</strong></td></tr>`
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;color:#121212;max-width:640px;margin:0 auto;">
        <h2 style="color:#4A5D4E;margin-bottom:4px;">Proforma Invoice ${esc(input.invoice.invoiceNumber)}</h2>
        <p style="font-size:13px;color:#5C5852;margin-top:0;">Valid until ${esc(input.invoice.validUntilIso.slice(0, 10))}. This proforma quote is not a payment receipt.</p>
        ${input.buyerName ? `<p style="font-size:13px;">Prepared for: <strong>${esc(input.buyerName)}</strong></p>` : ''}
        ${input.note ? `<p style="font-size:13px;background:#FBFBF9;padding:10px;border:1px solid #E5E3DD;">Note: ${esc(input.note)}</p>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin:14px 0;">
          <thead>
            <tr style="background:#F0F4F1;text-align:left;">
              <th style="padding:8px;">Product</th>
              <th style="padding:8px;text-align:center;">Qty</th>
              <th style="padding:8px;text-align:right;">Unit</th>
              <th style="padding:8px;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p style="font-size:13px;">
          Retail Value: ${fmt(input.invoice.retailSubtotal)}<br/>
          Wholesale Savings: <strong style="color:#4A5D4E;">-${fmt(input.invoice.wholesaleSavingsTotal)}</strong><br/>
          Merchandise Subtotal: <strong>${fmt(input.invoice.subtotal)}</strong><br/>
          Estimated Standard Shipping: ${fmt(input.invoice.shippingAmount)}<br/>
          <strong>Estimated Grand Total: ${fmt(input.invoice.grandTotal)}</strong>
        </p>
        <p style="margin:18px 0;">
          <a href="${esc(input.invoice.resumeUrl)}" style="background:#4A5D4E;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold;font-size:13px;">Resume Order &amp; Checkout</a>
        </p>
        <p style="font-size:11px;color:#8E8B85;">Fusion Mushroom Bars EU &middot; sales@fusionbars.eu</p>
      </div>
    `;

    const text = `Proforma Invoice ${input.invoice.invoiceNumber} from Fusion Mushroom Bars EU\nValid until: ${input.invoice.validUntilIso.slice(0, 10)}\nSubtotal: ${fmt(input.invoice.subtotal)}\nSavings: -${fmt(input.invoice.wholesaleSavingsTotal)}\nEstimated Grand Total: ${fmt(input.invoice.grandTotal)}\nResume your order: ${input.invoice.resumeUrl}\n`;

    const customer = await this.deliver({
      to: input.to.trim(),
      from: this.defaultFrom,
      replyTo: this.defaultReplyTo,
      subject: `Your proforma invoice ${input.invoice.invoiceNumber} from Fusion Mushroom Bars EU`,
      html,
      text,
      attachments: [
        {
          filename: input.filename,
          contentBase64: input.pdfBuffer.toString('base64'),
          contentType: 'application/pdf',
        },
      ],
      tags: [{ name: 'type', value: 'wholesale_proforma_invoice' }],
    }, 'desk');

    let store: SendEmailResult | undefined;
    if (input.copyToStore) {
      const storeRecipient = input.storeNotificationEmail || this.opsInbox;
      store = await this.deliver({
        to: storeRecipient,
        from: this.defaultFrom,
        replyTo: input.to.trim(),
        subject: `[Wholesale Lead] Proforma ${input.invoice.invoiceNumber} (${fmt(input.invoice.grandTotal)})`,
        html: `<p>Customer requested follow-up for Proforma Invoice <strong>${esc(input.invoice.invoiceNumber)}</strong> (${esc(input.to.trim())}).</p>${html}`,
        text: `Wholesale Lead ${input.to.trim()}\n${text}`,
        attachments: [
          {
            filename: input.filename,
            contentBase64: input.pdfBuffer.toString('base64'),
            contentType: 'application/pdf',
          },
        ],
        tags: [{ name: 'type', value: 'wholesale_proforma_lead' }],
      }, 'desk');
    }

    return { customer, store };
  }

  static async sendAdminOrderUpdate(input: {
    to: string;
    subject: string;
    html: string;
    text: string;
    attachments?: Array<{ filename: string; contentBase64: string; contentType: string }>;
    copyToAdmin?: boolean;
    adminEmail?: string;
    orderNumber: string;
    updateType: string;
  }): Promise<{ customer: SendEmailResult; adminCopy?: SendEmailResult }> {
    this.ensureReady();
    if (/[\r\n,]/.test(input.to) || /[\r\n]/.test(input.subject)) {
      return { customer: { success: false, error: 'Invalid recipient or subject header.' } };
    }

    const customer = await this.deliver(
      {
        to: input.to.trim(),
        from: this.defaultFrom,
        replyTo: this.defaultReplyTo,
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments,
        tags: [
          { name: 'type', value: 'admin_order_update' },
          { name: 'update_type', value: input.updateType },
          { name: 'order_number', value: input.orderNumber },
        ],
      },
      'controlled'
    );

    let adminCopy: SendEmailResult | undefined;
    if (input.copyToAdmin && input.adminEmail && !/[\r\n,]/.test(input.adminEmail)) {
      adminCopy = await this.deliver(
        {
          to: input.adminEmail.trim(),
          from: this.defaultFrom,
          replyTo: this.defaultReplyTo,
          subject: `[Copy] ${input.subject}`,
          html: `<p style="font-family:sans-serif;font-size:12px;color:#5C5852;background:#F0F4F1;padding:8px 12px;border-radius:6px;">Admin copy of order update sent to <strong>${input.to.trim()}</strong> for order <strong>${input.orderNumber}</strong>.</p>${input.html}`,
          text: `[Admin Copy - Sent to ${input.to.trim()} for ${input.orderNumber}]\n\n${input.text}`,
          tags: [{ name: 'type', value: 'admin_order_update_copy' }],
        },
        'controlled'
      );
    }

    return { customer, adminCopy };
  }
}

function MoneyFormat(amount: number, currency?: string): string {
  const code = currency === 'GBP' ? 'GBP' : 'EUR';
  const symbol = code === 'GBP' ? '£' : '€';
  return `${symbol}${(amount / 100).toFixed(2)}`;
}

/** Fire-and-forget helper — never throws to callers. */
export async function dispatchEmailSafely(
  label: string,
  task: () => Promise<SendEmailResult>
): Promise<void> {
  try {
    const result = await task();
    if (!result.success) {
      console.error(`[EmailService] ${label} failed:`, result.error);
    }
  } catch (error) {
    console.error(`[EmailService] ${label} threw:`, error);
  }
}

// Auto-init on module load for serverless handlers
EmailService.initializeFromConfig();
