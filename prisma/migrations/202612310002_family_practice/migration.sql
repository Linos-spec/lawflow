ALTER TABLE "Lead" ADD COLUMN "contactSafety" JSONB;
ALTER TABLE "ConflictCheck" ADD COLUMN "reviewVersion" TEXT;
ALTER TABLE "Case"
  ADD COLUMN "familyPlan" JSONB,
  ADD COLUMN "hearingReview" TEXT,
  ADD COLUMN "hearingOwnerId" TEXT,
  ADD COLUMN "hearingDeadlineId" TEXT;
