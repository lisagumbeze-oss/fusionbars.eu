-- CreateTable
CREATE TABLE IF NOT EXISTS "OrderUpdate" (
    "id" TEXT NOT NULL,
    "updateId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "adminRole" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subtype" TEXT NOT NULL,
    "structuredFields" TEXT NOT NULL,
    "note" TEXT,
    "subject" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "attachments" TEXT,
    "linkedStatusChange" TEXT,
    "copyToAdmin" BOOLEAN NOT NULL DEFAULT false,
    "renderedHtmlHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "resendEmailId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "OrderUpdate_updateId_key" ON "OrderUpdate"("updateId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OrderUpdate_orderId_idx" ON "OrderUpdate"("orderId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OrderUpdate_orderNumber_idx" ON "OrderUpdate"("orderNumber");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OrderUpdate_resendEmailId_idx" ON "OrderUpdate"("resendEmailId");
