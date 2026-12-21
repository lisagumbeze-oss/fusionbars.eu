'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { wholesaleInquirySchema } from '@/validation/schemas';
import { RateLimiterService } from '@/lib/rate-limiter';
import {
  ensureWholesaleConfigLoaded,
  listWholesaleInquiries,
  saveWholesaleConfig,
  saveWholesaleInquiry,
  setWholesaleCategoryRule,
  setWholesaleProductOverride,
  updateWholesaleInquiryStatus,
  WholesaleInquiryRecord,
} from '@/domain/commercial/WholesaleConfigStore';
import { WholesaleConfig, WholesaleOverrideRule } from '@/domain/commercial/WholesalePricingService';
import { WholesaleInvoiceStore } from '@/domain/commercial/WholesaleInvoiceStore';
import { CommerceRepository } from '@/lib/commerce-repository';
import { EmailService, dispatchEmailSafely } from '@/services/email/EmailService';
import { AdminAccess } from '@/domain/admin/AdminAccess';
import { RBACService } from '@/domain/auth/RBACService';
import { RoleName } from '@/types';
import { SUPPORTED_LOCALES } from '@/i18n';

function revalidateStorefrontPaths() {
  for (const locale of SUPPORTED_LOCALES) {
    revalidatePath(`/${locale}`);
    revalidatePath(`/${locale}/shop`);
    revalidatePath(`/${locale}/wholesale`);
    revalidatePath(`/${locale}/cart`);
  }
}

export async function submitWholesaleInquiryAction(rawInput: unknown) {
  try {
    const validated = wholesaleInquirySchema.parse(rawInput);

    // Honeypot check: silently accept to avoid tipping off bots
    if (validated.website && validated.website.trim().length > 0) {
      return {
        success: true,
        message: 'Thank you. Your wholesale inquiry has been received.',
      };
    }

    const headerList = await headers();
    const clientIp =
      headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      headerList.get('x-real-ip') ||
      'unknown';

    const rateKey = `${validated.email.toLowerCase()}:${clientIp}`;
    const rateCheck = await RateLimiterService.enforce('newsletter_contact', rateKey);
    if (!rateCheck.allowed) {
      return { success: false, error: rateCheck.error };
    }

    const config = ensureWholesaleConfigLoaded();
    const cleanEmail = validated.email.toLowerCase();

    const record = saveWholesaleInquiry({
      name: validated.name,
      email: cleanEmail,
      phone: validated.phone,
      company: validated.company || undefined,
      productInterest: validated.productInterest,
      estimatedQuantity: validated.estimatedQuantity,
      message: validated.message,
      locale: validated.locale,
    });

    await CommerceRepository.saveWholesaleInquiryDb({
      name: record.name,
      email: record.email,
      phone: record.phone,
      company: record.company,
      productInterest: record.productInterest,
      estimatedQuantity: record.estimatedQuantity,
      message: record.message,
      locale: record.locale,
      ipAddress: clientIp,
    });

    await dispatchEmailSafely('wholesale_inquiry', async () => {
      const res = await EmailService.sendWholesaleInquiryEmails({
        name: record.name,
        email: record.email,
        phone: record.phone,
        company: record.company,
        productInterest: record.productInterest,
        estimatedQuantity: record.estimatedQuantity,
        message: record.message,
        locale: record.locale,
        notifyEmail: config.notificationEmail,
      });
      return res.ops.success ? res.ops : res.customer;
    });

    CommerceRepository.logAudit({
      action: 'WHOLESALE_INQUIRY_SUBMITTED',
      entityType: 'WholesaleInquiry',
      entityId: record.id,
      actorRole: 'CUSTOMER',
      actorId: cleanEmail,
      metadata: JSON.stringify({
        productInterest: record.productInterest,
        estimatedQuantity: record.estimatedQuantity,
      }),
    });

    return {
      success: true,
      inquiryId: record.id,
      message: `Inquiry ${record.id} received. Our wholesale desk (${config.notificationEmail}) will reply within 1 business day.`,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error?.errors?.[0]?.message || error?.message || 'Unable to submit wholesale inquiry.',
    };
  }
}

export async function getWholesaleAdminStateAction(role: RoleName = 'SUPER_ADMIN') {
  if (!AdminAccess.can(role, 'pricing') && !AdminAccess.can(role, 'commercial-settings') && !AdminAccess.can(role, 'settings')) {
    return { success: false as const, error: `${role} cannot view wholesale settings.` };
  }
  const config = ensureWholesaleConfigLoaded();
  const inquiries = listWholesaleInquiries();
  const invoices = await WholesaleInvoiceStore.listInvoices(100);
  const canWrite = role === 'SUPER_ADMIN' || RBACService.hasPermission(role, 'finance:write') || RBACService.hasPermission(role, 'settings:write');
  return {
    success: true as const,
    config,
    inquiries,
    invoices,
    canWrite,
  };
}

export async function saveWholesaleSettingsAction(role: RoleName, patch: Partial<WholesaleConfig>) {
  if (role !== 'SUPER_ADMIN' && !RBACService.hasPermission(role, 'finance:write') && !RBACService.hasPermission(role, 'settings:write')) {
    return { success: false as const, error: `${role} cannot modify wholesale settings.` };
  }
  const saved = saveWholesaleConfig(patch);
  CommerceRepository.logAudit({
    action: 'WHOLESALE_SETTINGS_UPDATED',
    entityType: 'SiteSetting',
    entityId: 'wholesale_config',
    actorRole: role,
    actorId: 'admin.dashboard',
    metadata: JSON.stringify({
      enabled: saved.enabled,
      moq: saved.moq,
      tiers: saved.tiers.length,
      stackWithSalePrice: saved.stackWithSalePrice,
      allowCouponStacking: saved.allowCouponStacking,
    }),
  });
  revalidateStorefrontPaths();
  return { success: true as const, config: saved };
}

export async function saveWholesaleProductOverrideAction(
  role: RoleName,
  slug: string,
  override: WholesaleOverrideRule | null
) {
  if (role !== 'SUPER_ADMIN' && !RBACService.hasPermission(role, 'catalog:write') && !RBACService.hasPermission(role, 'finance:write')) {
    return { success: false as const, error: `${role} cannot modify product wholesale rules.` };
  }
  const saved = setWholesaleProductOverride(slug, override);
  revalidateStorefrontPaths();
  return { success: true as const, config: saved };
}

export async function saveWholesaleCategoryRuleAction(
  role: RoleName,
  categorySlug: string,
  rule: WholesaleOverrideRule | null
) {
  if (role !== 'SUPER_ADMIN' && !RBACService.hasPermission(role, 'catalog:write') && !RBACService.hasPermission(role, 'finance:write')) {
    return { success: false as const, error: `${role} cannot modify category wholesale rules.` };
  }
  const saved = setWholesaleCategoryRule(categorySlug, rule);
  revalidateStorefrontPaths();
  return { success: true as const, config: saved };
}

export async function updateWholesaleInquiryStatusAction(
  role: RoleName,
  id: string,
  status: WholesaleInquiryRecord['status']
) {
  if (!AdminAccess.can(role, 'orders') && role !== 'SUPER_ADMIN') {
    return { success: false as const, error: `${role} cannot update wholesale inquiries.` };
  }
  const updated = updateWholesaleInquiryStatus(id, status);
  if (!updated) return { success: false as const, error: 'Inquiry not found.' };
  return { success: true as const, inquiry: updated };
}
