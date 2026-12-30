-- AlterTable
ALTER TABLE "User" ADD COLUMN     "invitationPending" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AccessRequest" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "notifiedAt" TIMESTAMP(3),
ADD COLUMN     "policyVersion" TEXT;

-- AlterTable
ALTER TABLE "Firm" ADD COLUMN     "closureRequestedAt" TIMESTAMP(3),
ADD COLUMN     "exportedAt" TIMESTAMP(3),
ADD COLUMN     "invoiceCounter" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "BillingRecord" ADD COLUMN     "requestId" TEXT;

-- AlterTable
ALTER TABLE "BillingLineItem" ADD COLUMN     "timeEntryId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BillingRecord_firmId_requestId_key" ON "BillingRecord"("firmId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingLineItem_timeEntryId_key" ON "BillingLineItem"("timeEntryId");

-- Seed from the largest allocated suffix, including firms with deleted invoices.
UPDATE "Firm" f SET "invoiceCounter" = COALESCE((
 SELECT MAX(substring("invoiceNumber" from 5)::integer)
 FROM "BillingRecord" WHERE "firmId" = f.id AND "invoiceNumber" ~ '^INV-[0-9]+$'
),0);
