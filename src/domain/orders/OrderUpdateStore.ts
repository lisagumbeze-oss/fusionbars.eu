import fs from 'fs';
import path from 'path';
import { prisma } from '@/lib/prisma';

const UPDATES_FILE = path.join(process.cwd(), 'data', 'order-updates.json');

export interface OrderUpdateRecord {
  id: string;
  updateId: string;
  orderId: string;
  orderNumber: string;
  adminUserId: string;
  adminRole: string;
  type: string;
  subtype: string;
  structuredFields: string;
  note?: string | null;
  subject: string;
  recipient: string;
  locale: string;
  attachments?: string | null;
  linkedStatusChange?: string | null;
  copyToAdmin: boolean;
  renderedHtmlHash: string;
  status: 'queued' | 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed';
  resendEmailId?: string | null;
  attempts: number;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

let loaded = false;
let cache: OrderUpdateRecord[] = [];
const bouncedEmails = new Set<string>();

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(UPDATES_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      cache = raw;
      for (const r of cache) {
        if (r.status === 'bounced' && r.recipient) {
          bouncedEmails.add(r.recipient.trim().toLowerCase());
        }
      }
    }
  } catch {
    cache = [];
  }
}

function persistFile() {
  try {
    fs.mkdirSync(path.dirname(UPDATES_FILE), { recursive: true });
    fs.writeFileSync(UPDATES_FILE, JSON.stringify(cache.slice(0, 1000), null, 2));
  } catch {
    // Serverless read-only fallback
  }
}

export class OrderUpdateStore {
  static resetForTests() {
    loaded = true;
    cache = [];
    bouncedEmails.clear();
  }

  static isRecipientBounced(email?: string | null): boolean {
    ensureLoaded();
    if (!email) return false;
    return bouncedEmails.has(email.trim().toLowerCase());
  }

  static findByUpdateId(updateId: string): OrderUpdateRecord | undefined {
    ensureLoaded();
    return cache.find((r) => r.updateId === updateId);
  }

  static async createOrUpdate(record: Omit<OrderUpdateRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<OrderUpdateRecord> {
    ensureLoaded();
    const now = new Date().toISOString();
    const existing = cache.find((r) => r.updateId === record.updateId);
    const saved: OrderUpdateRecord = existing
      ? { ...existing, ...record, updatedAt: now }
      : {
          ...record,
          id: `ou_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: now,
          updatedAt: now,
        };

    if (existing) {
      cache = cache.map((r) => (r.updateId === record.updateId ? saved : r));
    } else {
      cache.unshift(saved);
    }
    if (saved.status === 'bounced' && saved.recipient) {
      bouncedEmails.add(saved.recipient.trim().toLowerCase());
    }
    persistFile();

    try {
      await prisma.orderUpdate.upsert({
        where: { updateId: record.updateId },
        create: {
          updateId: record.updateId,
          orderId: record.orderId,
          orderNumber: record.orderNumber,
          adminUserId: record.adminUserId,
          adminRole: record.adminRole,
          type: record.type,
          subtype: record.subtype,
          structuredFields: record.structuredFields,
          note: record.note ?? null,
          subject: record.subject,
          recipient: record.recipient,
          locale: record.locale,
          attachments: record.attachments ?? null,
          linkedStatusChange: record.linkedStatusChange ?? null,
          copyToAdmin: record.copyToAdmin,
          renderedHtmlHash: record.renderedHtmlHash,
          status: record.status,
          resendEmailId: record.resendEmailId ?? null,
          attempts: record.attempts,
          lastError: record.lastError ?? null,
        },
        update: {
          status: record.status,
          resendEmailId: record.resendEmailId ?? null,
          attempts: record.attempts,
          lastError: record.lastError ?? null,
        },
      });
    } catch {
      // Fallback file/cache already saved
    }

    return saved;
  }

  static async listForOrder(orderId: string, orderNumber?: string): Promise<OrderUpdateRecord[]> {
    ensureLoaded();
    try {
      const dbRows = await prisma.orderUpdate.findMany({
        where: orderNumber ? { OR: [{ orderId }, { orderNumber }] } : { orderId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      if (dbRows.length > 0) {
        return dbRows.map((r) => ({
          ...r,
          status: r.status as OrderUpdateRecord['status'],
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        }));
      }
    } catch {
      // Fallback to JSON cache
    }
    return cache.filter((r) => r.orderId === orderId || (orderNumber && r.orderNumber === orderNumber));
  }

  static async applyWebhookStatus(resendEmailId: string, status: OrderUpdateRecord['status'], error?: string): Promise<void> {
    ensureLoaded();
    for (const r of cache) {
      if (r.resendEmailId === resendEmailId) {
        r.status = status;
        r.lastError = error || r.lastError;
        r.updatedAt = new Date().toISOString();
        if (status === 'bounced' && r.recipient) {
          bouncedEmails.add(r.recipient.trim().toLowerCase());
        }
      }
    }
    persistFile();
    try {
      await prisma.orderUpdate.updateMany({
        where: { resendEmailId },
        data: { status, lastError: error ?? undefined },
      });
    } catch {
      // Non-fatal
    }
  }
}
