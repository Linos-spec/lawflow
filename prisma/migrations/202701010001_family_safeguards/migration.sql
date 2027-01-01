ALTER TABLE "Client"
 ALTER COLUMN "permitEmail" SET DEFAULT false,
 ALTER COLUMN "permitText" SET DEFAULT false,
 ALTER COLUMN "permitVoicemail" SET DEFAULT false;
ALTER TABLE "Lead" ADD COLUMN "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];
