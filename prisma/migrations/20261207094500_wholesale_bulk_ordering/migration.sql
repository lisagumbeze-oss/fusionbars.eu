-- Migration: wholesale_bulk_ordering
-- Forward migration for wholesale tier pricing snapshots, category/product overrides, and bulk inquiries.

-- AlterTable: Category
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "wholesaleTiersJson" TEXT;

-- AlterTable: Product
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "wholesaleOptOut" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "wholesaleTiersJson" TEXT;

-- AlterTable: Order
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "wholesaleSavingsTotal" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: OrderItem
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "retailUnitPrice" INTEGER;
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "wholesaleDiscountAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "wholesaleTierSnapshot" TEXT;

-- CreateTable: WholesaleInquiry
CREATE TABLE IF NOT EXISTS "WholesaleInquiry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "company" TEXT,
    "productInterest" TEXT NOT NULL,
    "estimatedQuantity" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WholesaleInquiry_email_idx" ON "WholesaleInquiry"("email");
CREATE INDEX IF NOT EXISTS "WholesaleInquiry_status_idx" ON "WholesaleInquiry"("status");
CREATE INDEX IF NOT EXISTS "WholesaleInquiry_createdAt_idx" ON "WholesaleInquiry"("createdAt");

-- Seed default public wholesale configuration in SiteSetting (idempotent)
INSERT INTO "SiteSetting" ("key", "value", "description", "isPublic", "updatedAt")
VALUES (
  'wholesale_config',
  '{"enabled":true,"moq":10,"stackWithSalePrice":false,"allowCouponStacking":false,"countAcrossVariants":true,"tiers":[{"id":"retail","name":"Retail","minQty":1,"maxQty":9,"discountPercent":0},{"id":"bulk-1","name":"Bulk 1","minQty":10,"maxQty":49,"discountPercent":5},{"id":"bulk-2","name":"Bulk 2","minQty":50,"maxQty":99,"discountPercent":10},{"id":"bulk-3","name":"Bulk 3","minQty":100,"maxQty":null,"discountPercent":15}]}',
  'Global wholesale quantity-tier pricing configuration',
  true,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;

-- ============================================================================
-- REVERSIBLE ROLLBACK SQL (run manually if reverting this migration):
-- DELETE FROM "SiteSetting" WHERE "key" = 'wholesale_config';
-- DROP TABLE IF EXISTS "WholesaleInquiry";
-- ALTER TABLE "OrderItem" DROP COLUMN IF EXISTS "wholesaleTierSnapshot", DROP COLUMN IF EXISTS "wholesaleDiscountAmount", DROP COLUMN IF EXISTS "retailUnitPrice";
-- ALTER TABLE "Order" DROP COLUMN IF EXISTS "wholesaleSavingsTotal";
-- ALTER TABLE "Product" DROP COLUMN IF EXISTS "wholesaleTiersJson", DROP COLUMN IF EXISTS "wholesaleOptOut";
-- ALTER TABLE "Category" DROP COLUMN IF EXISTS "wholesaleTiersJson";
-- ============================================================================
