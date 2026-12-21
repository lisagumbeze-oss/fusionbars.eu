import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { prisma } from '@/lib/prisma';
import type { ProformaInvoiceSnapshot } from './WholesaleInvoiceService';

const INVOICES_FILE = path.join(process.cwd(), 'data', 'wholesale-invoices.json');

export interface WholesaleInvoiceRecord {
  id: string;
  invoiceNumber: string;
  currency: 'EUR' | 'GBP';
  totalUnits: number;
  retailSubtotal: number;
  wholesaleSavingsTotal: number;
  subtotal: number;
  shippingAmount: number;
  grandTotal: number;
  status: 'GENERATED' | 'EMAILED' | 'CONVERTED' | 'EXPIRED';
  buyerName?: string | null;
  buyerCompany?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  emailCopyToStore: boolean;
  linesCount: number;
  expiresAt: string;
  createdAt: string;
}

let loaded = false;
let cache: WholesaleInvoiceRecord[] = [];

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(INVOICES_FILE, 'utf8'));
    if (Array.isArray(raw)) cache = raw;
  } catch {
    cache = [];
  }
}

function persistFile() {
  try {
    fs.mkdirSync(path.dirname(INVOICES_FILE), { recursive: true });
    fs.writeFileSync(INVOICES_FILE, JSON.stringify(cache.slice(0, 500), null, 2));
  } catch {
    // Serverless read-only fallback
  }
}

export class WholesaleInvoiceStore {
  static async saveInvoice(
    snapshot: ProformaInvoiceSnapshot,
    options: { status: 'GENERATED' | 'EMAILED'; emailCopyToStore?: boolean } = { status: 'GENERATED' }
  ): Promise<WholesaleInvoiceRecord> {
    ensureLoaded();
    const record: WholesaleInvoiceRecord = {
      id: `wi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber: snapshot.invoiceNumber,
      currency: snapshot.currency,
      totalUnits: snapshot.totalUnits,
      retailSubtotal: snapshot.retailSubtotal,
      wholesaleSavingsTotal: snapshot.wholesaleSavingsTotal,
      subtotal: snapshot.subtotal,
      shippingAmount: snapshot.shippingAmount,
      grandTotal: snapshot.grandTotal,
      status: options.status,
      buyerName: snapshot.buyer.name || null,
      buyerCompany: snapshot.buyer.company || null,
      buyerEmail: snapshot.buyer.email || null,
      buyerPhone: snapshot.buyer.phone || null,
      emailCopyToStore: Boolean(options.emailCopyToStore),
      linesCount: snapshot.lines.length,
      expiresAt: snapshot.validUntilIso,
      createdAt: snapshot.issueDateIso,
    };

    const existingIdx = cache.findIndex((i) => i.invoiceNumber === snapshot.invoiceNumber);
    if (existingIdx >= 0) {
      cache[existingIdx] = { ...cache[existingIdx], ...record };
    } else {
      cache.unshift(record);
    }
    persistFile();

    const tokenHash = crypto.createHash('sha256').update(snapshot.resumeToken).digest('hex');
    if (!process.env.DATABASE_URL?.includes('localhost:5432')) {
      try {
        await prisma.wholesaleInvoice.upsert({
          where: { invoiceNumber: snapshot.invoiceNumber },
          update: {
            status: options.status,
            buyerName: record.buyerName,
            buyerCompany: record.buyerCompany,
            buyerEmail: record.buyerEmail,
            buyerPhone: record.buyerPhone,
            buyerAddress: snapshot.buyer.address || null,
            buyerTaxId: snapshot.buyer.taxId || null,
            poNumber: snapshot.buyer.poNumber || null,
            notes: snapshot.buyer.notes || null,
            emailCopyToStore: Boolean(options.emailCopyToStore),
          },
          create: {
            invoiceNumber: snapshot.invoiceNumber,
            resumeTokenHash: tokenHash,
            currency: snapshot.currency,
            retailSubtotal: snapshot.retailSubtotal,
            wholesaleSavingsTotal: snapshot.wholesaleSavingsTotal,
            subtotal: snapshot.subtotal,
            shippingAmount: snapshot.shippingAmount,
            grandTotal: snapshot.grandTotal,
            status: options.status,
            buyerName: record.buyerName,
            buyerCompany: record.buyerCompany,
            buyerEmail: record.buyerEmail,
            buyerPhone: record.buyerPhone,
            buyerAddress: snapshot.buyer.address || null,
            buyerTaxId: snapshot.buyer.taxId || null,
            poNumber: snapshot.buyer.poNumber || null,
            notes: snapshot.buyer.notes || null,
            linesJson: JSON.stringify(snapshot.lines),
            emailCopyToStore: Boolean(options.emailCopyToStore),
            expiresAt: new Date(snapshot.validUntilIso),
          },
        });
      } catch {
        // Fallback already persisted
      }
    }

    return record;
  }

  static async listInvoices(limit = 100): Promise<WholesaleInvoiceRecord[]> {
    ensureLoaded();
    const now = Date.now();
    if (!process.env.DATABASE_URL?.includes('localhost:5432')) {
      try {
        const rows = await prisma.wholesaleInvoice.findMany({
          orderBy: { createdAt: 'desc' },
          take: limit,
        });
        if (rows.length > 0) {
          return rows.map((r) => {
            let linesCount = 0;
            let totalUnits = 0;
            try {
              const parsed = JSON.parse(r.linesJson) as Array<{ quantity?: number }>;
              linesCount = parsed.length;
              totalUnits = parsed.reduce((s, l) => s + (l.quantity || 0), 0);
            } catch {}
            const isExpired = r.status !== 'CONVERTED' && r.expiresAt.getTime() < now;
            return {
              id: r.id,
              invoiceNumber: r.invoiceNumber,
              currency: r.currency === 'GBP' ? 'GBP' : 'EUR',
              totalUnits,
              retailSubtotal: r.retailSubtotal,
              wholesaleSavingsTotal: r.wholesaleSavingsTotal,
              subtotal: r.subtotal,
              shippingAmount: r.shippingAmount,
              grandTotal: r.grandTotal,
              status: isExpired ? 'EXPIRED' : (r.status as WholesaleInvoiceRecord['status']),
              buyerName: r.buyerName,
              buyerCompany: r.buyerCompany,
              buyerEmail: r.buyerEmail,
              buyerPhone: r.buyerPhone,
              emailCopyToStore: r.emailCopyToStore,
              linesCount,
              expiresAt: r.expiresAt.toISOString(),
              createdAt: r.createdAt.toISOString(),
            };
          });
        }
      } catch {
        // Fallback to local cache
      }
    }

    return cache.slice(0, limit).map((item) => {
      const isExpired = item.status !== 'CONVERTED' && new Date(item.expiresAt).getTime() < now;
      return isExpired ? { ...item, status: 'EXPIRED' } : item;
    });
  }
}
