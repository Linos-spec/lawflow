-- CreateTable
CREATE TABLE "PartyChange" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "firmId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "baseline" TEXT NOT NULL,
    "proposed" JSONB NOT NULL,

    CONSTRAINT "PartyChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PartyChange_firmId_createdAt_idx" ON "PartyChange"("firmId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PartyChange_caseId_baseline_key" ON "PartyChange"("caseId", "baseline");

-- AddForeignKey
ALTER TABLE "PartyChange" ADD CONSTRAINT "PartyChange_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;
