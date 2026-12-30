-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'PARTNER', 'ASSOCIATE', 'PARALEGAL');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('OPEN', 'ACTIVE', 'ON_HOLD', 'PENDING', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CaseType" AS ENUM ('CIVIL', 'PERSONAL_INJURY', 'EMPLOYMENT', 'WORKERS_COMP', 'CIVIL_RIGHTS', 'IMMIGRATION', 'FAMILY', 'CRIMINAL', 'ESTATE_PLANNING', 'ELDER_LAW', 'SOCIAL_SECURITY', 'CORPORATE', 'REAL_ESTATE', 'LANDLORD_TENANT', 'INTELLECTUAL_PROPERTY', 'TAX', 'BANKRUPTCY', 'OTHER');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "ClientType" AS ENUM ('INDIVIDUAL', 'BUSINESS_ENTITY', 'GOVERNMENT', 'NONPROFIT', 'TRUST', 'ESTATE');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('PROSPECT', 'ACTIVE', 'INACTIVE', 'FORMER', 'DECLINED');

-- CreateEnum
CREATE TYPE "ContactMethod" AS ENUM ('EMAIL', 'MOBILE_PHONE', 'WORK_PHONE', 'HOME_PHONE', 'MAIL', 'PORTAL');

-- CreateEnum
CREATE TYPE "BillingArrangement" AS ENUM ('HOURLY', 'FLAT_FEE', 'CONTINGENCY', 'RETAINER', 'EVERGREEN_RETAINER', 'PRO_BONO', 'MIXED');

-- CreateEnum
CREATE TYPE "BillingFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'MILESTONE', 'ON_COMPLETION', 'ANNUAL');

-- CreateEnum
CREATE TYPE "CollectionsStatus" AS ENUM ('CURRENT', 'PAST_DUE', 'IN_COLLECTIONS', 'WRITTEN_OFF');

-- CreateEnum
CREATE TYPE "RelationshipType" AS ENUM ('SPOUSE', 'FORMER_SPOUSE', 'PARTNER', 'DEPENDENT', 'CHILD', 'PARENT', 'GUARDIAN', 'BUSINESS_PARTNER', 'EMPLOYER', 'RELATED_COMPANY', 'SUBSIDIARY', 'AFFILIATE', 'PARENT_COMPANY', 'TRUSTEE', 'BENEFICIARY', 'EXECUTOR', 'POWER_OF_ATTORNEY', 'AUTHORIZED_REPRESENTATIVE', 'DECISION_MAKER', 'EMERGENCY_CONTACT', 'OTHER');

-- CreateEnum
CREATE TYPE "DeadlineType" AS ENUM ('FILING', 'COURT_APPEARANCE', 'DISCOVERY', 'STATUTE_OF_LIMITATIONS', 'CLIENT_MEETING', 'INTERNAL', 'OTHER');

-- CreateEnum
CREATE TYPE "DeadlineStatus" AS ENUM ('PENDING', 'COMPLETED', 'OVERDUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BillingType" AS ENUM ('HOURLY', 'FLAT_FEE', 'CONTINGENCY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'OUTSTANDING', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'CONVERTED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('PHONE', 'WEBSITE', 'REFERRAL', 'GOOGLE', 'WALK_IN', 'EMAIL', 'OTHER');

-- CreateEnum
CREATE TYPE "LeadStage" AS ENUM ('NEW', 'QUALIFYING', 'QUALIFIED', 'CONSULT_SCHEDULED', 'ENGAGED', 'CONVERTED', 'DISQUALIFIED', 'LOST');

-- CreateEnum
CREATE TYPE "IntakeReviewStatus" AS ENUM ('NEW', 'AI_PROCESSING', 'NEEDS_REVIEW', 'FOLLOW_UP', 'QUALIFIED', 'CONVERTED', 'DECLINED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ConflictStatus" AS ENUM ('PENDING', 'CLEAR', 'POTENTIAL', 'CONFLICT', 'WAIVED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('CONTRACT', 'PLEADING', 'COURT_FILING', 'CORRESPONDENCE', 'EVIDENCE', 'DISCOVERY', 'INVOICE', 'IDENTIFICATION', 'ENGAGEMENT_LETTER', 'MEMO', 'OTHER');

-- CreateEnum
CREATE TYPE "SignatureStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'SIGNED');

-- CreateEnum
CREATE TYPE "PortalSender" AS ENUM ('CLIENT', 'FIRM');

-- CreateEnum
CREATE TYPE "SignatureRequestStatus" AS ENUM ('PENDING', 'SIGNED', 'DECLINED', 'VOID');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'BLOCKED', 'WAITING_APPROVAL', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hashedPassword" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ASSOCIATE',
    "phone" TEXT,
    "barNumber" TEXT,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mfaSecret" TEXT,
    "mfaBackupCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "firmId" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessRequest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firmName" TEXT NOT NULL,
    "phone" TEXT,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "firmId" TEXT,

    CONSTRAINT "AccessRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Firm" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "publicId" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "calendarToken" TEXT,
    "aiModeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "aiAutoCreateMatter" BOOLEAN NOT NULL DEFAULT true,
    "aiAutoGenerateTasks" BOOLEAN NOT NULL DEFAULT true,
    "aiAutoEngagementLetter" BOOLEAN NOT NULL DEFAULT true,
    "deliveryConnected" BOOLEAN NOT NULL DEFAULT false,
    "deliveryApiEmail" TEXT,
    "deliveryApiPassword" TEXT,
    "deliveryCustomerId" TEXT,
    "deliveryPickupLine1" TEXT,
    "deliveryPickupLine2" TEXT,
    "deliveryPickupCity" TEXT,
    "deliveryPickupState" TEXT,
    "deliveryPickupPostal" TEXT,
    "mfaRequired" BOOLEAN NOT NULL DEFAULT false,
    "portalEnabled" BOOLEAN NOT NULL DEFAULT true,
    "portalDefaultRequirePin" BOOLEAN NOT NULL DEFAULT false,
    "portalDefaultExpiryDays" INTEGER,
    "calendlyUrl" TEXT,
    "calendlyToken" TEXT,
    "calendlyUserUri" TEXT,
    "calendlyOrgUri" TEXT,
    "calendlyName" TEXT,
    "calendlyWebhookUri" TEXT,
    "calendlySigningKey" TEXT,
    "termsAcceptedAt" TIMESTAMP(3),
    "termsVersion" TEXT,
    "termsAcceptedByEmail" TEXT,
    "termsAcceptedIp" TEXT,
    "trialEndsAt" TIMESTAMP(3),
    "stripeCustomerId" TEXT,
    "stripeSubscriptionId" TEXT,
    "subscriptionStatus" TEXT,
    "subscribedSeats" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "Firm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalMessage" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "firmId" TEXT NOT NULL,
    "sender" "PortalSender" NOT NULL,
    "authorName" TEXT,
    "body" TEXT NOT NULL,
    "readByFirm" BOOLEAN NOT NULL DEFAULT false,
    "readByClient" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "meetingChecked" BOOLEAN NOT NULL DEFAULT false,
    "meetingProposal" JSONB,
    "meetingDeadlineId" TEXT,

    CONSTRAINT "PortalMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "clientType" "ClientType" NOT NULL DEFAULT 'INDIVIDUAL',
    "status" "ClientStatus" NOT NULL DEFAULT 'PROSPECT',
    "legalName" TEXT,
    "preferredName" TEXT,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pronouns" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "placeOfBirth" TEXT,
    "nationality" TEXT,
    "preferredLanguage" TEXT,
    "interpreterRequired" BOOLEAN NOT NULL DEFAULT false,
    "photoUrl" TEXT,
    "company" TEXT,
    "legalBusinessName" TEXT,
    "dbaNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "entityType" TEXT,
    "formationState" TEXT,
    "formationCountry" TEXT,
    "formationDate" TIMESTAMP(3),
    "registrationNumber" TEXT,
    "taxId" TEXT,
    "registeredAgent" TEXT,
    "industry" TEXT,
    "website" TEXT,
    "parentCompany" TEXT,
    "email" TEXT,
    "secondaryEmail" TEXT,
    "phone" TEXT,
    "mobilePhone" TEXT,
    "workPhone" TEXT,
    "homePhone" TEXT,
    "preferredContactMethod" "ContactMethod",
    "bestTimeToContact" TEXT,
    "address" TEXT,
    "mailingAddress" TEXT,
    "previousAddress" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "emergencyContactRelation" TEXT,
    "communicationRestrictions" TEXT,
    "permitVoicemail" BOOLEAN NOT NULL DEFAULT true,
    "permitText" BOOLEAN NOT NULL DEFAULT true,
    "permitEmail" BOOLEAN NOT NULL DEFAULT true,
    "portalEnabled" BOOLEAN NOT NULL DEFAULT false,
    "billingContact" TEXT,
    "billingAddress" TEXT,
    "billingEmail" TEXT,
    "billingArrangement" "BillingArrangement",
    "hourlyRate" DECIMAL(12,2),
    "flatFee" DECIMAL(14,2),
    "contingencyPercent" DECIMAL(5,2),
    "retainerAmount" DECIMAL(14,2),
    "evergreenThreshold" DECIMAL(14,2),
    "trustBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "billingFrequency" "BillingFrequency",
    "invoiceDeliveryMethod" TEXT,
    "paymentTerms" TEXT,
    "taxStatus" TEXT,
    "taxVatNumber" TEXT,
    "purchaseOrderNumber" TEXT,
    "ebillingSystem" TEXT,
    "billingGuidelines" TEXT,
    "discountPercent" DECIMAL(5,2),
    "feeCap" DECIMAL(14,2),
    "acceptedPaymentMethods" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paymentPlanDetails" TEXT,
    "outstandingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "creditBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "collectionsStatus" "CollectionsStatus",
    "paymentProviderCustomerId" TEXT,
    "paymentMethodRef" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelatedContact" (
    "id" TEXT NOT NULL,
    "relationshipType" "RelationshipType" NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "organization" TEXT,
    "address" TEXT,
    "isPrimaryDecisionMaker" BOOLEAN NOT NULL DEFAULT false,
    "hasPowerOfAttorney" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "relatedClientId" TEXT,

    CONSTRAINT "RelatedContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Case" (
    "id" TEXT NOT NULL,
    "caseNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "CaseStatus" NOT NULL DEFAULT 'OPEN',
    "caseType" "CaseType" NOT NULL DEFAULT 'CIVIL',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "filingDate" TIMESTAMP(3),
    "openedDate" TIMESTAMP(3),
    "closingDate" TIMESTAMP(3),
    "courtName" TEXT,
    "judgeName" TEXT,
    "notes" TEXT,
    "practiceArea" TEXT,
    "matterSubtype" TEXT,
    "jurisdiction" TEXT,
    "venue" TEXT,
    "docketNumber" TEXT,
    "opposingParties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "opposingCounsel" TEXT,
    "claimValue" DECIMAL(19,2),
    "matterStage" TEXT,
    "nextAction" TEXT,
    "statuteOfLimitations" TIMESTAMP(3),
    "assignedTeamIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "customFields" JSONB,
    "billingType" "BillingType",
    "hourlyRate" INTEGER,
    "flatFee" INTEGER,
    "contingencyPct" INTEGER,
    "retainerAmount" INTEGER,
    "engagementLetterStatus" TEXT,
    "trustAccount" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "responsibleAttorneyId" TEXT,
    "aiAnalysis" JSONB,
    "aiAnalyzedAt" TIMESTAMP(3),
    "embedding" DOUBLE PRECISION[] DEFAULT ARRAY[]::DOUBLE PRECISION[],
    "embeddedAt" TIMESTAMP(3),
    "portalToken" TEXT,
    "portalEnabled" BOOLEAN NOT NULL DEFAULT false,
    "portalPinHash" TEXT,
    "portalExpiresAt" TIMESTAMP(3),

    CONSTRAINT "Case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deadline" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "deadlineType" "DeadlineType" NOT NULL DEFAULT 'OTHER',
    "status" "DeadlineStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "calendlyEventUri" TEXT,
    "firmId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,

    CONSTRAINT "Deadline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingRecord" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "billingType" "BillingType" NOT NULL DEFAULT 'HOURLY',
    "totalAmount" DECIMAL(19,4) NOT NULL,
    "paidAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,

    CONSTRAINT "BillingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingLineItem" (
    "id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "rate" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "billingRecordId" TEXT NOT NULL,

    CONSTRAINT "BillingLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeEntry" (
    "id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "hours" DECIMAL(10,2) NOT NULL,
    "rate" DECIMAL(19,4) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "billable" BOOLEAN NOT NULL DEFAULT true,
    "billed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "TimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntakeForm" (
    "id" TEXT NOT NULL,
    "prospectName" TEXT NOT NULL,
    "prospectEmail" TEXT,
    "prospectPhone" TEXT,
    "caseType" "CaseType" NOT NULL DEFAULT 'OTHER',
    "description" TEXT,
    "status" "IntakeStatus" NOT NULL DEFAULT 'PENDING',
    "conflictCheck" BOOLEAN NOT NULL DEFAULT false,
    "engagementLetter" BOOLEAN NOT NULL DEFAULT false,
    "idVerification" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "clientId" TEXT,

    CONSTRAINT "IntakeForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "source" "LeadSource" NOT NULL DEFAULT 'WEBSITE',
    "stage" "LeadStage" NOT NULL DEFAULT 'NEW',
    "intakeStatus" "IntakeReviewStatus" NOT NULL DEFAULT 'NEW',
    "caseType" "CaseType" NOT NULL DEFAULT 'OTHER',
    "description" TEXT,
    "adverseParties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "clientType" "ClientType" NOT NULL DEFAULT 'INDIVIDUAL',
    "preferredName" TEXT,
    "preferredContactMethod" "ContactMethod",
    "addressOrJurisdiction" TEXT,
    "referralSource" TEXT,
    "consultationPreference" TEXT,
    "consentToContact" BOOLEAN NOT NULL DEFAULT false,
    "importantDates" TEXT,
    "answers" JSONB,
    "qualified" BOOLEAN,
    "qualificationScore" INTEGER,
    "aiPriority" "Priority",
    "aiSummary" TEXT,
    "aiRiskFlags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "aiNextSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "retainerStructure" "BillingType",
    "retainerAmountLow" INTEGER,
    "retainerAmountHigh" INTEGER,
    "retainerRationale" TEXT,
    "conflictStatus" "ConflictStatus" NOT NULL DEFAULT 'PENDING',
    "nextFollowUpAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "convertedClientId" TEXT,
    "convertedCaseId" TEXT,
    "assignedToId" TEXT,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntakeEvent" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "firmId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromStatus" "IntakeReviewStatus",
    "toStatus" "IntakeReviewStatus",
    "actorId" TEXT,
    "actorLabel" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntakeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConflictCheck" (
    "id" TEXT NOT NULL,
    "status" "ConflictStatus" NOT NULL DEFAULT 'PENDING',
    "searchedNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "matches" JSONB NOT NULL DEFAULT '[]',
    "matchCount" INTEGER NOT NULL DEFAULT 0,
    "reviewed" BOOLEAN NOT NULL DEFAULT false,
    "reviewedBy" TEXT,
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firmId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,

    CONSTRAINT "ConflictCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL DEFAULT 'OTHER',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extractedText" TEXT,
    "aiSummary" TEXT,
    "aiParties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "aiSuggestedTitle" TEXT,
    "signatureStatus" "SignatureStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "caseId" TEXT,
    "clientId" TEXT,
    "uploadedBy" TEXT,
    "currentVersionId" TEXT,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA,
    "storageKey" TEXT,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryRequest" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "trackingNumber" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Requested',
    "serviceLevel" TEXT,
    "priority" TEXT,
    "recipientName" TEXT,
    "reference" TEXT,
    "isCourtFiling" BOOLEAN NOT NULL DEFAULT false,
    "dropoffSummary" TEXT,
    "proofDocumentId" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "caseId" TEXT,
    "documentId" TEXT,
    "createdBy" TEXT,

    CONSTRAINT "DeliveryRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignatureRequest" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" "SignatureRequestStatus" NOT NULL DEFAULT 'PENDING',
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT,
    "signatureData" TEXT,
    "signatureType" TEXT,
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "signedAt" TIMESTAMP(3),
    "signerIp" TEXT,
    "signerUserAgent" TEXT,
    "auditTrail" JSONB,
    "expiresAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "SignatureRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "dueDate" TIMESTAMP(3),
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "stepKey" TEXT,
    "workflowInstanceId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,
    "caseId" TEXT,
    "assigneeId" TEXT,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "practiceArea" TEXT,
    "description" TEXT,
    "steps" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "firmId" TEXT NOT NULL,

    CONSTRAINT "WorkflowTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "firmId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'data',
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityLabel" TEXT,
    "details" TEXT,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "AccessRequest_status_createdAt_idx" ON "AccessRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AccessRequest_email_idx" ON "AccessRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Firm_publicId_key" ON "Firm"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "Firm_calendarToken_key" ON "Firm"("calendarToken");

-- CreateIndex
CREATE UNIQUE INDEX "Firm_stripeCustomerId_key" ON "Firm"("stripeCustomerId");

-- CreateIndex
CREATE INDEX "Firm_organizationId_idx" ON "Firm"("organizationId");

-- CreateIndex
CREATE INDEX "PortalMessage_caseId_idx" ON "PortalMessage"("caseId");

-- CreateIndex
CREATE INDEX "PortalMessage_firmId_idx" ON "PortalMessage"("firmId");

-- CreateIndex
CREATE INDEX "Client_firmId_idx" ON "Client"("firmId");

-- CreateIndex
CREATE INDEX "Client_status_idx" ON "Client"("status");

-- CreateIndex
CREATE INDEX "RelatedContact_firmId_idx" ON "RelatedContact"("firmId");

-- CreateIndex
CREATE INDEX "RelatedContact_clientId_idx" ON "RelatedContact"("clientId");

-- CreateIndex
CREATE INDEX "RelatedContact_relatedClientId_idx" ON "RelatedContact"("relatedClientId");

-- CreateIndex
CREATE UNIQUE INDEX "Case_portalToken_key" ON "Case"("portalToken");

-- CreateIndex
CREATE INDEX "Case_firmId_idx" ON "Case"("firmId");

-- CreateIndex
CREATE INDEX "Case_clientId_idx" ON "Case"("clientId");

-- CreateIndex
CREATE INDEX "Case_status_idx" ON "Case"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Case_firmId_caseNumber_key" ON "Case"("firmId", "caseNumber");

-- CreateIndex
CREATE INDEX "Deadline_firmId_idx" ON "Deadline"("firmId");

-- CreateIndex
CREATE INDEX "Deadline_caseId_idx" ON "Deadline"("caseId");

-- CreateIndex
CREATE INDEX "Deadline_dueDate_idx" ON "Deadline"("dueDate");

-- CreateIndex
CREATE INDEX "Deadline_status_idx" ON "Deadline"("status");

-- CreateIndex
CREATE INDEX "Deadline_calendlyEventUri_idx" ON "Deadline"("calendlyEventUri");

-- CreateIndex
CREATE INDEX "BillingRecord_firmId_idx" ON "BillingRecord"("firmId");

-- CreateIndex
CREATE INDEX "BillingRecord_clientId_idx" ON "BillingRecord"("clientId");

-- CreateIndex
CREATE INDEX "BillingRecord_caseId_idx" ON "BillingRecord"("caseId");

-- CreateIndex
CREATE INDEX "BillingRecord_paymentStatus_idx" ON "BillingRecord"("paymentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "BillingRecord_firmId_invoiceNumber_key" ON "BillingRecord"("firmId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "BillingLineItem_billingRecordId_idx" ON "BillingLineItem"("billingRecordId");

-- CreateIndex
CREATE INDEX "TimeEntry_firmId_idx" ON "TimeEntry"("firmId");

-- CreateIndex
CREATE INDEX "TimeEntry_caseId_idx" ON "TimeEntry"("caseId");

-- CreateIndex
CREATE INDEX "TimeEntry_userId_idx" ON "TimeEntry"("userId");

-- CreateIndex
CREATE INDEX "TimeEntry_date_idx" ON "TimeEntry"("date");

-- CreateIndex
CREATE INDEX "IntakeForm_firmId_idx" ON "IntakeForm"("firmId");

-- CreateIndex
CREATE INDEX "IntakeForm_status_idx" ON "IntakeForm"("status");

-- CreateIndex
CREATE INDEX "Lead_firmId_idx" ON "Lead"("firmId");

-- CreateIndex
CREATE INDEX "Lead_stage_idx" ON "Lead"("stage");

-- CreateIndex
CREATE INDEX "Lead_intakeStatus_idx" ON "Lead"("intakeStatus");

-- CreateIndex
CREATE INDEX "Lead_source_idx" ON "Lead"("source");

-- CreateIndex
CREATE INDEX "Lead_conflictStatus_idx" ON "Lead"("conflictStatus");

-- CreateIndex
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- CreateIndex
CREATE INDEX "IntakeEvent_leadId_idx" ON "IntakeEvent"("leadId");

-- CreateIndex
CREATE INDEX "IntakeEvent_firmId_idx" ON "IntakeEvent"("firmId");

-- CreateIndex
CREATE INDEX "ConflictCheck_firmId_idx" ON "ConflictCheck"("firmId");

-- CreateIndex
CREATE INDEX "ConflictCheck_leadId_idx" ON "ConflictCheck"("leadId");

-- CreateIndex
CREATE INDEX "ConflictCheck_status_idx" ON "ConflictCheck"("status");

-- CreateIndex
CREATE INDEX "Document_firmId_idx" ON "Document"("firmId");

-- CreateIndex
CREATE INDEX "Document_caseId_idx" ON "Document"("caseId");

-- CreateIndex
CREATE INDEX "Document_clientId_idx" ON "Document"("clientId");

-- CreateIndex
CREATE INDEX "Document_documentType_idx" ON "Document"("documentType");

-- CreateIndex
CREATE INDEX "Document_signatureStatus_idx" ON "Document"("signatureStatus");

-- CreateIndex
CREATE INDEX "DocumentVersion_documentId_idx" ON "DocumentVersion"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion"("documentId", "versionNumber");

-- CreateIndex
CREATE INDEX "DeliveryRequest_firmId_idx" ON "DeliveryRequest"("firmId");

-- CreateIndex
CREATE INDEX "DeliveryRequest_caseId_idx" ON "DeliveryRequest"("caseId");

-- CreateIndex
CREATE INDEX "DeliveryRequest_status_idx" ON "DeliveryRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRequest_firmId_externalId_key" ON "DeliveryRequest"("firmId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "SignatureRequest_token_key" ON "SignatureRequest"("token");

-- CreateIndex
CREATE INDEX "SignatureRequest_firmId_idx" ON "SignatureRequest"("firmId");

-- CreateIndex
CREATE INDEX "SignatureRequest_documentId_idx" ON "SignatureRequest"("documentId");

-- CreateIndex
CREATE INDEX "SignatureRequest_token_idx" ON "SignatureRequest"("token");

-- CreateIndex
CREATE INDEX "Task_firmId_idx" ON "Task"("firmId");

-- CreateIndex
CREATE INDEX "Task_caseId_idx" ON "Task"("caseId");

-- CreateIndex
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");

-- CreateIndex
CREATE INDEX "Task_status_idx" ON "Task"("status");

-- CreateIndex
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");

-- CreateIndex
CREATE INDEX "WorkflowTemplate_firmId_idx" ON "WorkflowTemplate"("firmId");

-- CreateIndex
CREATE INDEX "WorkflowTemplate_practiceArea_idx" ON "WorkflowTemplate"("practiceArea");

-- CreateIndex
CREATE INDEX "AuditLog_firmId_createdAt_idx" ON "AuditLog"("firmId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Firm" ADD CONSTRAINT "Firm_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalMessage" ADD CONSTRAINT "PortalMessage_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalMessage" ADD CONSTRAINT "PortalMessage_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelatedContact" ADD CONSTRAINT "RelatedContact_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelatedContact" ADD CONSTRAINT "RelatedContact_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelatedContact" ADD CONSTRAINT "RelatedContact_relatedClientId_fkey" FOREIGN KEY ("relatedClientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_responsibleAttorneyId_fkey" FOREIGN KEY ("responsibleAttorneyId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingRecord" ADD CONSTRAINT "BillingRecord_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingRecord" ADD CONSTRAINT "BillingRecord_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingRecord" ADD CONSTRAINT "BillingRecord_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingLineItem" ADD CONSTRAINT "BillingLineItem_billingRecordId_fkey" FOREIGN KEY ("billingRecordId") REFERENCES "BillingRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeForm" ADD CONSTRAINT "IntakeForm_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeForm" ADD CONSTRAINT "IntakeForm_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeEvent" ADD CONSTRAINT "IntakeEvent_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConflictCheck" ADD CONSTRAINT "ConflictCheck_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "DeliveryRequest_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRequest" ADD CONSTRAINT "DeliveryRequest_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignatureRequest" ADD CONSTRAINT "SignatureRequest_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignatureRequest" ADD CONSTRAINT "SignatureRequest_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplate" ADD CONSTRAINT "WorkflowTemplate_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "Firm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
