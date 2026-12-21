-- CreateTable
CREATE TABLE "WholesaleInvoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "resumeTokenHash" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "retailSubtotal" INTEGER NOT NULL,
    "wholesaleSavingsTotal" INTEGER NOT NULL DEFAULT 0,
    "subtotal" INTEGER NOT NULL,
    "shippingAmount" INTEGER NOT NULL DEFAULT 0,
    "grandTotal" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "buyerName" TEXT,
    "buyerCompany" TEXT,
    "buyerEmail" TEXT,
    "buyerPhone" TEXT,
    "buyerAddress" TEXT,
    "buyerTaxId" TEXT,
    "poNumber" TEXT,
    "notes" TEXT,
    "linesJson" TEXT NOT NULL,
    "emailCopyToStore" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleInvoice_invoiceNumber_key" ON "WholesaleInvoice"("invoiceNumber");

-- CreateIndex
CREATE INDEX "WholesaleInvoice_buyerEmail_idx" ON "WholesaleInvoice"("buyerEmail");

-- CreateIndex
CREATE INDEX "WholesaleInvoice_status_idx" ON "WholesaleInvoice"("status");

-- CreateIndex
CREATE INDEX "WholesaleInvoice_createdAt_idx" ON "WholesaleInvoice"("createdAt");
