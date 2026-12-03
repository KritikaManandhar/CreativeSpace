-- Migration: 20261202100100_reconcile_tables_backfills_and_relations
-- Purpose:
--   1. Reconcile all existing tables (column additions, renames, nullable adjustments,
--      safe data backfills, TIMESTAMPTZ(3) normalization, legacy column/table cleanup).
--   2. Create all new target schema tables (project_deletion_records, project_contribution_records,
--      audit_logs, idea_media, marketplace_products, marketplace_inquiries, promotion_packages,
--      promotions, khalti_payments).
--   3. Create composite uniqueness keys, all missing foreign keys (including corrected ON DELETE
--      RESTRICT/SET NULL policies & composite owner FKs), and all target schema indexes.

SET search_path TO public, extensions;

-- ---------------------------------------------------------------------------
-- 1. Drop obsolete constraints/FKs/tables/enums safely before column & table reconciliation
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS "notifications" DROP CONSTRAINT IF EXISTS "notifications_relatedConnectionId_fkey";
DROP INDEX IF EXISTS "notifications_relatedConnectionId_idx";
ALTER TABLE IF EXISTS "notifications" DROP COLUMN IF EXISTS "relatedConnectionId";

ALTER TABLE IF EXISTS "posts" DROP CONSTRAINT IF EXISTS "posts_projectId_fkey";
ALTER TABLE IF EXISTS "posts" DROP CONSTRAINT IF EXISTS "posts_ideaId_fkey";
ALTER TABLE IF EXISTS "posts" DROP COLUMN IF EXISTS "projectId";
ALTER TABLE IF EXISTS "posts" DROP COLUMN IF EXISTS "ideaId";
ALTER TABLE IF EXISTS "posts" DROP COLUMN IF EXISTS "collaborationSkills";

DROP TABLE IF EXISTS "connections";
DROP TABLE IF EXISTS "idea_application_messages";
DROP TABLE IF EXISTS "idea_compensation_proposals";

ALTER TABLE IF EXISTS "users" DROP COLUMN IF EXISTS "isAdmin";
ALTER TABLE IF EXISTS "users" DROP COLUMN IF EXISTS "socialPrivacy";

-- Drop unused legacy enums that no longer have dependent columns in Section 1
DROP TYPE IF EXISTS "ConnectionStatus";
DROP TYPE IF EXISTS "SocialPrivacy";

-- ---------------------------------------------------------------------------
-- 2. Reconcile users & verification_tokens
-- ---------------------------------------------------------------------------
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "emailVerified" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "bannerUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "isSuspended" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "suspensionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'emailVerified'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "users"
      ALTER COLUMN "emailVerified" TYPE TIMESTAMPTZ(3) USING ("emailVerified" AT TIME ZONE 'UTC');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "users"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'verification_tokens' AND column_name = 'id'
  ) THEN
    ALTER TABLE "verification_tokens" DROP CONSTRAINT IF EXISTS "verification_tokens_pkey";
    ALTER TABLE "verification_tokens" ADD COLUMN "id" TEXT;
    UPDATE "verification_tokens" SET "id" = gen_random_uuid()::text WHERE "id" IS NULL;
    ALTER TABLE "verification_tokens" ALTER COLUMN "id" SET NOT NULL;
    ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id");
  END IF;
END $$;

ALTER TABLE "verification_tokens"
  ADD COLUMN IF NOT EXISTS "userId" TEXT,
  ADD COLUMN IF NOT EXISTS "purpose" "VerificationTokenPurpose" NOT NULL DEFAULT 'EmailVerification',
  ADD COLUMN IF NOT EXISTS "usedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMPTZ(3);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'verification_tokens' AND column_name = 'expires'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "verification_tokens"
      ALTER COLUMN "expires" TYPE TIMESTAMPTZ(3) USING ("expires" AT TIME ZONE 'UTC'),
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

DROP INDEX IF EXISTS "verification_tokens_token_idx";
CREATE UNIQUE INDEX IF NOT EXISTS "verification_tokens_token_key" ON "verification_tokens" ("token");
CREATE UNIQUE INDEX IF NOT EXISTS "verification_tokens_identifier_token_key" ON "verification_tokens" ("identifier", "token");
CREATE INDEX IF NOT EXISTS "verification_tokens_userId_purpose_idx" ON "verification_tokens" ("userId", "purpose");
CREATE INDEX IF NOT EXISTS "verification_tokens_identifier_purpose_idx" ON "verification_tokens" ("identifier", "purpose");
CREATE INDEX IF NOT EXISTS "verification_tokens_expires_idx" ON "verification_tokens" ("expires");

-- ---------------------------------------------------------------------------
-- 3. Reconcile projects, project_collaborators, assets, versions, upload_intents
-- ---------------------------------------------------------------------------
ALTER TABLE "projects"
  ADD COLUMN IF NOT EXISTS "coverUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

-- Sync archivedAt for any existing Archived projects lacking timestamp
UPDATE "projects"
SET "archivedAt" = COALESCE("archivedAt", "updatedAt", "createdAt")
WHERE "status" = 'Archived'::"ProjectStatus" AND "archivedAt" IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'projects' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "projects"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'project_collaborators' AND column_name = 'invitedAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "project_collaborators"
      ALTER COLUMN "invitedAt" TYPE TIMESTAMPTZ(3) USING ("invitedAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "acceptedAt" TYPE TIMESTAMPTZ(3) USING ("acceptedAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "rejectedAt" TYPE TIMESTAMPTZ(3) USING ("rejectedAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "cancelledAt" TYPE TIMESTAMPTZ(3) USING ("cancelledAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

ALTER TABLE "assets"
  ADD COLUMN IF NOT EXISTS "removedFromActiveAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "removedFromActiveById" TEXT,
  ADD COLUMN IF NOT EXISTS "removalReason" TEXT,
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'assets' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "assets"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

ALTER TABLE "versions"
  ADD COLUMN IF NOT EXISTS "label" TEXT,
  ADD COLUMN IF NOT EXISTS "changelog" TEXT,
  ADD COLUMN IF NOT EXISTS "removedFromActiveAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "removedFromActiveById" TEXT,
  ADD COLUMN IF NOT EXISTS "removalReason" TEXT,
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'versions' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "versions"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

ALTER TABLE "upload_intents"
  ADD COLUMN IF NOT EXISTS "contextType" "UploadContextType" NOT NULL DEFAULT 'Project',
  ADD COLUMN IF NOT EXISTS "mediaRole" "UploadMediaRole",
  ADD COLUMN IF NOT EXISTS "ideaId" TEXT,
  ADD COLUMN IF NOT EXISTS "postId" TEXT,
  ADD COLUMN IF NOT EXISTS "serviceId" TEXT,
  ADD COLUMN IF NOT EXISTS "productId" TEXT;

ALTER TABLE "upload_intents" ALTER COLUMN "projectId" DROP NOT NULL;

UPDATE "upload_intents"
SET "mediaRole" = COALESCE("mediaRole", 'Asset'::"UploadMediaRole")
WHERE "contextType" = 'Project'::"UploadContextType" AND "projectId" IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'upload_intents' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "upload_intents"
      ALTER COLUMN "expiresAt" TYPE TIMESTAMPTZ(3) USING ("expiresAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Reconcile social / metadata / notification / report tables
-- ---------------------------------------------------------------------------
ALTER TABLE "comments"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'comments' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "comments"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['activities', 'categories', 'comment_likes', 'follows', 'likes']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'createdAt'
        AND data_type = 'timestamp without time zone'
    ) THEN
      EXECUTE format('ALTER TABLE %I ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE ''UTC'')', tbl);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'portfolios' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "portfolios"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "relatedIdeaId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedPostId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedProductId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedMarketplaceInquiryId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedPromotionId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedReportId" TEXT,
  ADD COLUMN IF NOT EXISTS "payload" JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "notifications"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

ALTER TABLE "reports"
  ADD COLUMN IF NOT EXISTS "category" "ReportCategory" NOT NULL DEFAULT 'Other',
  ADD COLUMN IF NOT EXISTS "reviewedById" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "actionTaken" TEXT,
  ADD COLUMN IF NOT EXISTS "resolutionNote" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ(3);

UPDATE "reports" SET "updatedAt" = COALESCE("updatedAt", "createdAt", CURRENT_TIMESTAMP) WHERE "updatedAt" IS NULL;
ALTER TABLE "reports" ALTER COLUMN "updatedAt" SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reports' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "reports"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 5. Reconcile Services & Booking tables with data preservation
-- ---------------------------------------------------------------------------
ALTER TABLE "creator_services"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT;
ALTER TABLE "creator_services" ALTER COLUMN "currency" SET DEFAULT 'NPR';
ALTER TABLE "creator_services" DROP COLUMN IF EXISTS "availabilitySlots";

-- Safe rename of bookings.agreedPriceInMinorUnits -> indicativePriceInMinorUnits
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'agreedPriceInMinorUnits'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'indicativePriceInMinorUnits'
  ) THEN
    ALTER TABLE "bookings" RENAME COLUMN "agreedPriceInMinorUnits" TO "indicativePriceInMinorUnits";
  END IF;
END $$;

ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "pendingResponseFrom" "BookingActor",
  ADD COLUMN IF NOT EXISTS "selectionReminderDueAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "selectionReminderSentAt" TIMESTAMPTZ(3);

ALTER TABLE "bookings" ALTER COLUMN "currency" SET DEFAULT 'NPR';

-- Backfill pendingResponseFrom from proposalActor for any active pending negotiation
UPDATE "bookings"
SET "pendingResponseFrom" = CASE
  WHEN "proposalActor" = 'Creator'::"BookingActor" THEN 'Client'::"BookingActor"
  WHEN "proposalActor" = 'Client'::"BookingActor" THEN 'Creator'::"BookingActor"
  ELSE "pendingResponseFrom"
END
WHERE "proposalStatus" = 'Pending'::"BookingProposalStatus"
  AND "pendingResponseFrom" IS NULL;

-- Backfill single 48-hour selectionReminderDueAt for any active Selected bookings
UPDATE "bookings"
SET "selectionReminderDueAt" = COALESCE("selectedAt", "updatedAt") + INTERVAL '48 hours'
WHERE "status" = 'Selected'::"BookingStatus"
  AND "selectionReminderDueAt" IS NULL;

-- Clear legacy indexes & columns removed by CL-001 / FIN-003 / DB normalization
DROP INDEX IF EXISTS "bookings_requestExpiresAt_idx";
DROP INDEX IF EXISTS "bookings_alternativeProposalExpiresAt_idx";

ALTER TABLE "bookings"
  DROP COLUMN IF EXISTS "requestExpiresAt",
  DROP COLUMN IF EXISTS "mutualCancellationRequestedBy",
  DROP COLUMN IF EXISTS "mutualCancellationRequestedAt",
  DROP COLUMN IF EXISTS "mutualCancellationExpiresAt",
  DROP COLUMN IF EXISTS "scheduledDateLabel",
  DROP COLUMN IF EXISTS "timeSlotLabel",
  DROP COLUMN IF EXISTS "originalDateLabel",
  DROP COLUMN IF EXISTS "originalSlotLabel",
  DROP COLUMN IF EXISTS "alternativeDateLabel",
  DROP COLUMN IF EXISTS "alternativeSlotLabel",
  DROP COLUMN IF EXISTS "completedAt";

ALTER TABLE "booking_negotiation_entries"
  ADD COLUMN IF NOT EXISTS "proposalRound" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "proposalStatus" "BookingProposalStatus" NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS "respondedAt" TIMESTAMPTZ(3);

ALTER TABLE "booking_negotiation_entries" ALTER COLUMN "proposedDate" DROP NOT NULL;
ALTER TABLE "booking_negotiation_entries" ALTER COLUMN "proposedSlot" DROP NOT NULL;

UPDATE "booking_negotiation_entries"
SET "proposalStatus" = CASE
  WHEN lower("action") LIKE '%accept%' THEN 'Accepted'::"BookingProposalStatus"
  WHEN lower("action") LIKE '%declin%' THEN 'Declined'::"BookingProposalStatus"
  WHEN lower("action") LIKE '%expir%' THEN 'Expired'::"BookingProposalStatus"
  WHEN lower("action") LIKE '%supersed%' THEN 'Superseded'::"BookingProposalStatus"
  ELSE 'Pending'::"BookingProposalStatus"
END
WHERE "proposalStatus" = 'Pending'::"BookingProposalStatus";

ALTER TABLE "booking_messages"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

-- booking_outbox: preserve retry scheduling via availableAt -> nextRetryAt backfill
ALTER TABLE "booking_outbox"
  ADD COLUMN IF NOT EXISTS "nextRetryAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ(3);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_outbox' AND column_name = 'availableAt'
  ) THEN
    UPDATE "booking_outbox" SET "nextRetryAt" = COALESCE("availableAt", "createdAt", CURRENT_TIMESTAMP);
  END IF;
END $$;

UPDATE "booking_outbox" SET "updatedAt" = COALESCE("updatedAt", "createdAt", CURRENT_TIMESTAMP) WHERE "updatedAt" IS NULL;
ALTER TABLE "booking_outbox" ALTER COLUMN "updatedAt" SET NOT NULL;

DROP INDEX IF EXISTS "booking_outbox_status_availableAt_idx";
ALTER TABLE "booking_outbox"
  DROP COLUMN IF EXISTS "maxRetries",
  DROP COLUMN IF EXISTS "availableAt",
  DROP COLUMN IF EXISTS "lockedBy";

-- ---------------------------------------------------------------------------
-- 6. Reconcile Ideas & Posts (snapshot role titles before relaxing FKs)
-- ---------------------------------------------------------------------------
ALTER TABLE "ideas"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ(3);

ALTER TABLE "idea_applications"
  ADD COLUMN IF NOT EXISTS "roleTitleSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "portfolioLinks" JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "idea_applications" ALTER COLUMN "roleId" DROP NOT NULL;

ALTER TABLE "idea_invitations"
  ADD COLUMN IF NOT EXISTS "roleTitleSnapshot" TEXT;
ALTER TABLE "idea_invitations" ALTER COLUMN "roleId" DROP NOT NULL;

ALTER TABLE "idea_participants"
  ADD COLUMN IF NOT EXISTS "roleTitleSnapshot" TEXT;
ALTER TABLE "idea_participants" ALTER COLUMN "roleId" DROP NOT NULL;

-- Preserve historical role title snapshots before any future role edits/deletions
UPDATE "idea_applications" a
SET "roleTitleSnapshot" = r."title"
FROM "idea_roles" r
WHERE a."roleId" = r."id" AND a."roleTitleSnapshot" IS NULL;

UPDATE "idea_invitations" i
SET "roleTitleSnapshot" = r."title"
FROM "idea_roles" r
WHERE i."roleId" = r."id" AND i."roleTitleSnapshot" IS NULL;

UPDATE "idea_participants" p
SET "roleTitleSnapshot" = r."title"
FROM "idea_roles" r
WHERE p."roleId" = r."id" AND p."roleTitleSnapshot" IS NULL;

-- Preserve existing out-of-scope compensation data from public.idea_roles (DEC-004, BR-IDEA-005, FIN-004).
-- Neither CreativeSpace_BRD.md (BR-IDEA-001, BR-IDEA-005, BRULE-009),
-- CreativeSpace_BRD_Stakeholder_Decision_Register_v2_0.md (FIN-004), nor prisma/schema.prisma
-- defines an approved Idea-level structured compensation representation. Rather than discarding
-- live values or inventing unapproved free-text transformations, archive full compensation values
-- and ownership/role context losslessly into _migration_archive (outside public schema)
-- before dropping the legacy public.idea_roles columns.
CREATE SCHEMA IF NOT EXISTS "_migration_archive";

CREATE TABLE IF NOT EXISTS "_migration_archive"."legacy_idea_role_compensation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ideaId" TEXT NOT NULL,
  "ownerId" TEXT,
  "ideaTitle" TEXT,
  "roleTitle" TEXT NOT NULL,
  "compensationType" TEXT,
  "compensationAmount" TEXT,
  "compensationCurrency" TEXT,
  "compensationRateType" TEXT,
  "sourceCreatedAt" TIMESTAMPTZ(3),
  "sourceUpdatedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "archiveReason" TEXT NOT NULL
);

DO $$
DECLARE
  v_has_comp_type BOOLEAN := false;
  v_has_comp_amt BOOLEAN := false;
  v_has_comp_curr BOOLEAN := false;
  v_has_comp_rate BOOLEAN := false;
  v_created_naive BOOLEAN := false;
  v_updated_naive BOOLEAN := false;
  v_archived_count INT := 0;
  v_sql TEXT;
BEGIN
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'compensationType') INTO v_has_comp_type;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'compensationAmount') INTO v_has_comp_amt;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'compensationCurrency') INTO v_has_comp_curr;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'compensationRateType') INTO v_has_comp_rate;

  IF v_has_comp_type OR v_has_comp_amt OR v_has_comp_curr OR v_has_comp_rate THEN
    SELECT (data_type = 'timestamp without time zone') INTO v_created_naive
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'createdAt';

    SELECT (data_type = 'timestamp without time zone') INTO v_updated_naive
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'idea_roles' AND column_name = 'updatedAt';

    v_sql := format(
      'INSERT INTO "_migration_archive"."legacy_idea_role_compensation" (
         "id", "ideaId", "ownerId", "ideaTitle", "roleTitle",
         "compensationType", "compensationAmount", "compensationCurrency", "compensationRateType",
         "sourceCreatedAt", "sourceUpdatedAt", "archiveReason"
       )
       SELECT
         r."id",
         r."ideaId",
         i."ownerId",
         i."title",
         r."title",
         %s,
         %s,
         %s,
         %s,
         %s,
         %s,
         ''FIN-004 / BR-IDEA-005: Legacy public.idea_roles compensation columns removed; no approved Idea-level target representation exists in prisma/schema.prisma.''
       FROM "public"."idea_roles" r
       LEFT JOIN "public"."ideas" i ON i."id" = r."ideaId"
       WHERE (%s IS NOT NULL OR %s IS NOT NULL OR %s IS NOT NULL OR %s IS NOT NULL)
       ON CONFLICT ("id") DO NOTHING',
      CASE WHEN v_has_comp_type THEN 'r."compensationType"::text' ELSE 'NULL::text' END,
      CASE WHEN v_has_comp_amt THEN 'r."compensationAmount"::text' ELSE 'NULL::text' END,
      CASE WHEN v_has_comp_curr THEN 'r."compensationCurrency"::text' ELSE 'NULL::text' END,
      CASE WHEN v_has_comp_rate THEN 'r."compensationRateType"::text' ELSE 'NULL::text' END,
      CASE WHEN v_created_naive THEN '(r."createdAt" AT TIME ZONE ''UTC'')::timestamptz(3)' ELSE 'r."createdAt"::timestamptz(3)' END,
      CASE WHEN v_updated_naive THEN '(r."updatedAt" AT TIME ZONE ''UTC'')::timestamptz(3)' ELSE 'r."updatedAt"::timestamptz(3)' END,
      CASE WHEN v_has_comp_type THEN 'r."compensationType"' ELSE 'NULL' END,
      CASE WHEN v_has_comp_amt THEN 'r."compensationAmount"' ELSE 'NULL' END,
      CASE WHEN v_has_comp_curr THEN 'r."compensationCurrency"' ELSE 'NULL' END,
      CASE WHEN v_has_comp_rate THEN 'r."compensationRateType"' ELSE 'NULL' END
    );
    EXECUTE v_sql;
    GET DIAGNOSTICS v_archived_count = ROW_COUNT;
    IF v_archived_count > 0 THEN
      RAISE NOTICE 'Archived % legacy idea_roles compensation row(s) into _migration_archive.legacy_idea_role_compensation before dropping columns.', v_archived_count;
    END IF;
  END IF;
END $$;

ALTER TABLE "idea_roles"
  DROP COLUMN IF EXISTS "quantityNeeded",
  DROP COLUMN IF EXISTS "compensationType",
  DROP COLUMN IF EXISTS "compensationAmount",
  DROP COLUMN IF EXISTS "compensationCurrency",
  DROP COLUMN IF EXISTS "compensationRateType";

ALTER TABLE "idea_applications"
  DROP COLUMN IF EXISTS "proposedAmount",
  DROP COLUMN IF EXISTS "proposedExplanation",
  DROP COLUMN IF EXISTS "agreedAmount",
  DROP COLUMN IF EXISTS "negotiationStatus";

-- Drop obsolete Idea compensation/negotiation enums only after columns & legacy tables are gone
DROP TYPE IF EXISTS "IdeaNegotiationStatus";
DROP TYPE IF EXISTS "IdeaCompensationRateType";
DROP TYPE IF EXISTS "IdeaCompensationType";

ALTER TABLE "idea_messages"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

ALTER TABLE "posts"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ(3);

ALTER TABLE "post_comments"
  ADD COLUMN IF NOT EXISTS "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMPTZ(3);

-- Normalize naive timestamps on pushed Post tables (Live DB path; fresh DB already uses TIMESTAMPTZ(3))
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'createdAt'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "posts"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "publishedAt" TYPE TIMESTAMPTZ(3) USING ("publishedAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_versions"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_media"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_polls"
      ALTER COLUMN "closedAt" TYPE TIMESTAMPTZ(3) USING ("closedAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_poll_votes"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_comments"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC'),
      ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING ("updatedAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_comment_likes"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_likes"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
    ALTER TABLE "post_bookmarks"
      ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING ("createdAt" AT TIME ZONE 'UTC');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 7. Create New Target Schema Tables (DEC-020, DEC-021, AuditLog, IdeaMedia, Marketplace, Promotions, Khalti)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_deletion_records" (
  "id" TEXT NOT NULL,
  "projectId" TEXT,
  "originalProjectUuid" TEXT NOT NULL,
  "originalOwnerId" TEXT NOT NULL,
  "deletedById" TEXT,
  "projectTitle" TEXT NOT NULL,
  "projectCategory" TEXT NOT NULL,
  "retentionPolicyStatus" TEXT NOT NULL DEFAULT 'PendingPolicy',
  "notes" TEXT,
  "deletedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_deletion_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "project_contribution_records" (
  "id" TEXT NOT NULL,
  "deletionRecordId" TEXT NOT NULL,
  "originalProjectUuid" TEXT NOT NULL,
  "contributorId" TEXT,
  "contributorUsername" TEXT NOT NULL,
  "contributorDisplayName" TEXT NOT NULL,
  "role" "CollaboratorRole" NOT NULL,
  "versionId" TEXT,
  "versionNumber" INTEGER,
  "versionLabel" TEXT,
  "versionStatus" "VersionStatus",
  "changelog" TEXT,
  "assetId" TEXT,
  "assetFileName" TEXT,
  "assetStoragePath" TEXT,
  "contributedAt" TIMESTAMPTZ(3) NOT NULL,
  "wasRemovedFromActive" BOOLEAN NOT NULL DEFAULT false,
  "removedFromActiveAt" TIMESTAMPTZ(3),
  "removedFromActiveById" TEXT,
  "assetRetentionState" TEXT NOT NULL DEFAULT 'PendingPolicy',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_contribution_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "relatedReportId" TEXT,
  "investigationRef" TEXT,
  "justification" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_media" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "uploaderId" TEXT NOT NULL,
  "uploadIntentId" TEXT,
  "kind" "IdeaMediaKind" NOT NULL DEFAULT 'Supporting',
  "storagePath" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "isRestricted" BOOLEAN NOT NULL DEFAULT false,
  "caption" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "idea_media_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "marketplace_products" (
  "id" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "priceInMinorUnits" BIGINT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NPR',
  "previewMedia" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "thumbnailUrl" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "moderationReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "marketplace_products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "marketplace_inquiries" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "buyerId" TEXT NOT NULL,
  "buyerDisplayName" TEXT NOT NULL,
  "buyerEmail" TEXT,
  "externalContactHandle" TEXT,
  "message" TEXT NOT NULL,
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "moderationReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "marketplace_inquiries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "promotion_packages" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "eligibleTargetTypes" "PromotionTargetType"[],
  "placementSlots" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "durationHours" INTEGER,
  "priceInMinorUnits" BIGINT,
  "currency" TEXT NOT NULL DEFAULT 'NPR',
  "commercialConfig" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "promotion_packages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "promotions" (
  "id" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "packageId" TEXT NOT NULL,
  "targetType" "PromotionTargetType" NOT NULL,
  "targetId" TEXT NOT NULL,
  "projectId" TEXT,
  "postId" TEXT,
  "serviceId" TEXT,
  "productId" TEXT,
  "placementSlot" TEXT,
  "commercialSnapshot" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "status" "PromotionStatus" NOT NULL DEFAULT 'PendingPayment',
  "startsAt" TIMESTAMPTZ(3),
  "endsAt" TIMESTAMPTZ(3),
  "activatedAt" TIMESTAMPTZ(3),
  "pausedAt" TIMESTAMPTZ(3),
  "pauseReason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "khalti_payments" (
  "id" TEXT NOT NULL,
  "promotionId" TEXT NOT NULL,
  "payerId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "pidx" TEXT,
  "khaltiTransactionId" TEXT,
  "amountInPaisa" BIGINT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NPR',
  "status" "KhaltiPaymentStatus" NOT NULL DEFAULT 'Initiated',
  "verifiedAt" TIMESTAMPTZ(3),
  "rawVerificationPayload" JSONB,
  "reconciliationNote" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "khalti_payments_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- 8. Composite Uniques Required Before Composite FKs
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS "projects_id_creatorId_key" ON "projects" ("id", "creatorId");
CREATE UNIQUE INDEX IF NOT EXISTS "ideas_id_ownerId_key" ON "ideas" ("id", "ownerId");
CREATE UNIQUE INDEX IF NOT EXISTS "posts_id_creatorId_key" ON "posts" ("id", "creatorId");
CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_products_id_sellerId_key" ON "marketplace_products" ("id", "sellerId");

CREATE UNIQUE INDEX IF NOT EXISTS "idea_conversations_ideaId_key" ON "idea_conversations" ("ideaId");
CREATE UNIQUE INDEX IF NOT EXISTS "idea_participants_ideaId_userId_key" ON "idea_participants" ("ideaId", "userId");
CREATE UNIQUE INDEX IF NOT EXISTS "idea_media_uploadIntentId_key" ON "idea_media" ("uploadIntentId");
CREATE UNIQUE INDEX IF NOT EXISTS "idea_media_storagePath_key" ON "idea_media" ("storagePath");

CREATE UNIQUE INDEX IF NOT EXISTS "post_versions_postId_versionNumber_key" ON "post_versions" ("postId", "versionNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "post_media_storagePath_key" ON "post_media" ("storagePath");
CREATE UNIQUE INDEX IF NOT EXISTS "post_polls_postId_key" ON "post_polls" ("postId");
CREATE UNIQUE INDEX IF NOT EXISTS "post_poll_votes_pollId_userId_key" ON "post_poll_votes" ("pollId", "userId");
CREATE UNIQUE INDEX IF NOT EXISTS "post_comment_likes_userId_commentId_key" ON "post_comment_likes" ("userId", "commentId");
CREATE UNIQUE INDEX IF NOT EXISTS "post_likes_userId_postId_key" ON "post_likes" ("userId", "postId");
CREATE UNIQUE INDEX IF NOT EXISTS "post_bookmarks_userId_postId_key" ON "post_bookmarks" ("userId", "postId");
CREATE UNIQUE INDEX IF NOT EXISTS "post_tags_postId_tagId_key" ON "post_tags" ("postId", "tagId");

CREATE UNIQUE INDEX IF NOT EXISTS "promotion_packages_code_key" ON "promotion_packages" ("code");
CREATE UNIQUE INDEX IF NOT EXISTS "khalti_payments_purchaseOrderId_key" ON "khalti_payments" ("purchaseOrderId");
CREATE UNIQUE INDEX IF NOT EXISTS "khalti_payments_pidx_key" ON "khalti_payments" ("pidx");
CREATE UNIQUE INDEX IF NOT EXISTS "khalti_payments_khaltiTransactionId_key" ON "khalti_payments" ("khaltiTransactionId");

-- ---------------------------------------------------------------------------
-- 9. Helper to idempotently replace/create FKs with exact ON DELETE rules
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.ensure_fk(
  p_table TEXT,
  p_cname TEXT,
  p_sql TEXT
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', p_table, p_cname);
  EXECUTE p_sql;
END $$;

-- VerificationToken & User relations
SELECT pg_temp.ensure_fk('verification_tokens', 'verification_tokens_userId_fkey',
  'ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

-- Projects, Collaborators, Assets, Versions, UploadIntents, Deletion/Contribution Archives
SELECT pg_temp.ensure_fk('projects', 'projects_deletedById_fkey',
  'ALTER TABLE "projects" ADD CONSTRAINT "projects_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('project_collaborators', 'project_collaborators_projectId_fkey',
  'ALTER TABLE "project_collaborators" ADD CONSTRAINT "project_collaborators_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('project_collaborators', 'project_collaborators_userId_fkey',
  'ALTER TABLE "project_collaborators" ADD CONSTRAINT "project_collaborators_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('assets', 'assets_projectId_fkey',
  'ALTER TABLE "assets" ADD CONSTRAINT "assets_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('assets', 'assets_uploaderId_fkey',
  'ALTER TABLE "assets" ADD CONSTRAINT "assets_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('assets', 'assets_removedFromActiveById_fkey',
  'ALTER TABLE "assets" ADD CONSTRAINT "assets_removedFromActiveById_fkey" FOREIGN KEY ("removedFromActiveById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('versions', 'versions_projectId_fkey',
  'ALTER TABLE "versions" ADD CONSTRAINT "versions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('versions', 'versions_createdById_fkey',
  'ALTER TABLE "versions" ADD CONSTRAINT "versions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('versions', 'versions_removedFromActiveById_fkey',
  'ALTER TABLE "versions" ADD CONSTRAINT "versions_removedFromActiveById_fkey" FOREIGN KEY ("removedFromActiveById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('upload_intents', 'upload_intents_projectId_fkey',
  'ALTER TABLE "upload_intents" ADD CONSTRAINT "upload_intents_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('upload_intents', 'upload_intents_ideaId_uploaderId_fkey',
  'ALTER TABLE "upload_intents" ADD CONSTRAINT "upload_intents_ideaId_uploaderId_fkey" FOREIGN KEY ("ideaId", "uploaderId") REFERENCES "ideas"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('upload_intents', 'upload_intents_postId_uploaderId_fkey',
  'ALTER TABLE "upload_intents" ADD CONSTRAINT "upload_intents_postId_uploaderId_fkey" FOREIGN KEY ("postId", "uploaderId") REFERENCES "posts"("id", "creatorId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('upload_intents', 'upload_intents_serviceId_uploaderId_fkey',
  'ALTER TABLE "upload_intents" ADD CONSTRAINT "upload_intents_serviceId_uploaderId_fkey" FOREIGN KEY ("serviceId", "uploaderId") REFERENCES "creator_services"("id", "creatorId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('upload_intents', 'upload_intents_productId_uploaderId_fkey',
  'ALTER TABLE "upload_intents" ADD CONSTRAINT "upload_intents_productId_uploaderId_fkey" FOREIGN KEY ("productId", "uploaderId") REFERENCES "marketplace_products"("id", "sellerId") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('project_deletion_records', 'project_deletion_records_projectId_fkey',
  'ALTER TABLE "project_deletion_records" ADD CONSTRAINT "project_deletion_records_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('project_deletion_records', 'project_deletion_records_deletedById_fkey',
  'ALTER TABLE "project_deletion_records" ADD CONSTRAINT "project_deletion_records_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('project_contribution_records', 'project_contribution_records_deletionRecordId_fkey',
  'ALTER TABLE "project_contribution_records" ADD CONSTRAINT "project_contribution_records_deletionRecordId_fkey" FOREIGN KEY ("deletionRecordId") REFERENCES "project_deletion_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('project_contribution_records', 'project_contribution_records_contributorId_fkey',
  'ALTER TABLE "project_contribution_records" ADD CONSTRAINT "project_contribution_records_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('project_contribution_records', 'project_contribution_records_removedFromActiveById_fkey',
  'ALTER TABLE "project_contribution_records" ADD CONSTRAINT "project_contribution_records_removedFromActiveById_fkey" FOREIGN KEY ("removedFromActiveById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

-- Comments, Notifications, Reports, AuditLogs
SELECT pg_temp.ensure_fk('comments', 'comments_projectId_fkey',
  'ALTER TABLE "comments" ADD CONSTRAINT "comments_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('comments', 'comments_authorId_fkey',
  'ALTER TABLE "comments" ADD CONSTRAINT "comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedProjectId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedProjectId_fkey" FOREIGN KEY ("relatedProjectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedBookingId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedBookingId_fkey" FOREIGN KEY ("relatedBookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedIdeaId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedIdeaId_fkey" FOREIGN KEY ("relatedIdeaId") REFERENCES "ideas"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedPostId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedPostId_fkey" FOREIGN KEY ("relatedPostId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedProductId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedProductId_fkey" FOREIGN KEY ("relatedProductId") REFERENCES "marketplace_products"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedMarketplaceInquiryId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedMarketplaceInquiryId_fkey" FOREIGN KEY ("relatedMarketplaceInquiryId") REFERENCES "marketplace_inquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedPromotionId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedPromotionId_fkey" FOREIGN KEY ("relatedPromotionId") REFERENCES "promotions"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('notifications', 'notifications_relatedReportId_fkey',
  'ALTER TABLE "notifications" ADD CONSTRAINT "notifications_relatedReportId_fkey" FOREIGN KEY ("relatedReportId") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('reports', 'reports_reviewedById_fkey',
  'ALTER TABLE "reports" ADD CONSTRAINT "reports_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('audit_logs', 'audit_logs_actorId_fkey',
  'ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('audit_logs', 'audit_logs_relatedReportId_fkey',
  'ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_relatedReportId_fkey" FOREIGN KEY ("relatedReportId") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE');

-- Services & Bookings
SELECT pg_temp.ensure_fk('creator_services', 'creator_services_creatorId_fkey',
  'ALTER TABLE "creator_services" ADD CONSTRAINT "creator_services_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('booking_messages', 'booking_messages_bookingId_fkey',
  'ALTER TABLE "booking_messages" ADD CONSTRAINT "booking_messages_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('booking_outbox', 'booking_outbox_bookingId_fkey',
  'ALTER TABLE "booking_outbox" ADD CONSTRAINT "booking_outbox_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE');

-- Ideas & IdeaMedia (includes fresh-DB FKs AND live-DB ON DELETE adjustments)
SELECT pg_temp.ensure_fk('ideas', 'ideas_ownerId_fkey',
  'ALTER TABLE "ideas" ADD CONSTRAINT "ideas_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_roles', 'idea_roles_ideaId_fkey',
  'ALTER TABLE "idea_roles" ADD CONSTRAINT "idea_roles_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_media', 'idea_media_ideaId_uploaderId_fkey',
  'ALTER TABLE "idea_media" ADD CONSTRAINT "idea_media_ideaId_uploaderId_fkey" FOREIGN KEY ("ideaId", "uploaderId") REFERENCES "ideas"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_media', 'idea_media_uploaderId_fkey',
  'ALTER TABLE "idea_media" ADD CONSTRAINT "idea_media_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_media', 'idea_media_uploadIntentId_fkey',
  'ALTER TABLE "idea_media" ADD CONSTRAINT "idea_media_uploadIntentId_fkey" FOREIGN KEY ("uploadIntentId") REFERENCES "upload_intents"("id") ON DELETE SET NULL ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('idea_applications', 'idea_applications_ideaId_fkey',
  'ALTER TABLE "idea_applications" ADD CONSTRAINT "idea_applications_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_applications', 'idea_applications_roleId_fkey',
  'ALTER TABLE "idea_applications" ADD CONSTRAINT "idea_applications_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "idea_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_applications', 'idea_applications_applicantId_fkey',
  'ALTER TABLE "idea_applications" ADD CONSTRAINT "idea_applications_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('idea_invitations', 'idea_invitations_ideaId_fkey',
  'ALTER TABLE "idea_invitations" ADD CONSTRAINT "idea_invitations_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_invitations', 'idea_invitations_roleId_fkey',
  'ALTER TABLE "idea_invitations" ADD CONSTRAINT "idea_invitations_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "idea_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_invitations', 'idea_invitations_inviterId_fkey',
  'ALTER TABLE "idea_invitations" ADD CONSTRAINT "idea_invitations_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_invitations', 'idea_invitations_inviteeId_fkey',
  'ALTER TABLE "idea_invitations" ADD CONSTRAINT "idea_invitations_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('idea_participants', 'idea_participants_ideaId_fkey',
  'ALTER TABLE "idea_participants" ADD CONSTRAINT "idea_participants_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_participants', 'idea_participants_roleId_fkey',
  'ALTER TABLE "idea_participants" ADD CONSTRAINT "idea_participants_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "idea_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_participants', 'idea_participants_userId_fkey',
  'ALTER TABLE "idea_participants" ADD CONSTRAINT "idea_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('idea_conversations', 'idea_conversations_ideaId_fkey',
  'ALTER TABLE "idea_conversations" ADD CONSTRAINT "idea_conversations_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_messages', 'idea_messages_conversationId_fkey',
  'ALTER TABLE "idea_messages" ADD CONSTRAINT "idea_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "idea_conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_messages', 'idea_messages_senderId_fkey',
  'ALTER TABLE "idea_messages" ADD CONSTRAINT "idea_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_activity_logs', 'idea_activity_logs_ideaId_fkey',
  'ALTER TABLE "idea_activity_logs" ADD CONSTRAINT "idea_activity_logs_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('idea_activity_logs', 'idea_activity_logs_actorId_fkey',
  'ALTER TABLE "idea_activity_logs" ADD CONSTRAINT "idea_activity_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

-- Posts (includes fresh-DB FKs AND live-DB ON DELETE adjustments)
SELECT pg_temp.ensure_fk('posts', 'posts_creatorId_fkey',
  'ALTER TABLE "posts" ADD CONSTRAINT "posts_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_versions', 'post_versions_postId_fkey',
  'ALTER TABLE "post_versions" ADD CONSTRAINT "post_versions_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_media', 'post_media_postId_fkey',
  'ALTER TABLE "post_media" ADD CONSTRAINT "post_media_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_media', 'post_media_versionId_fkey',
  'ALTER TABLE "post_media" ADD CONSTRAINT "post_media_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "post_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_polls', 'post_polls_postId_fkey',
  'ALTER TABLE "post_polls" ADD CONSTRAINT "post_polls_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_poll_options', 'post_poll_options_pollId_fkey',
  'ALTER TABLE "post_poll_options" ADD CONSTRAINT "post_poll_options_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "post_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_poll_options', 'post_poll_options_versionId_fkey',
  'ALTER TABLE "post_poll_options" ADD CONSTRAINT "post_poll_options_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "post_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_poll_votes', 'post_poll_votes_pollId_fkey',
  'ALTER TABLE "post_poll_votes" ADD CONSTRAINT "post_poll_votes_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "post_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_poll_votes', 'post_poll_votes_optionId_fkey',
  'ALTER TABLE "post_poll_votes" ADD CONSTRAINT "post_poll_votes_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "post_poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_poll_votes', 'post_poll_votes_userId_fkey',
  'ALTER TABLE "post_poll_votes" ADD CONSTRAINT "post_poll_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comments', 'post_comments_postId_fkey',
  'ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comments', 'post_comments_versionId_fkey',
  'ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "post_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comments', 'post_comments_authorId_fkey',
  'ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comments', 'post_comments_parentId_fkey',
  'ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "post_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comment_likes', 'post_comment_likes_commentId_fkey',
  'ALTER TABLE "post_comment_likes" ADD CONSTRAINT "post_comment_likes_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_comment_likes', 'post_comment_likes_userId_fkey',
  'ALTER TABLE "post_comment_likes" ADD CONSTRAINT "post_comment_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_likes', 'post_likes_postId_fkey',
  'ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_likes', 'post_likes_userId_fkey',
  'ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_bookmarks', 'post_bookmarks_postId_fkey',
  'ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_bookmarks', 'post_bookmarks_userId_fkey',
  'ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_tags', 'post_tags_postId_fkey',
  'ALTER TABLE "post_tags" ADD CONSTRAINT "post_tags_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('post_tags', 'post_tags_tagId_fkey',
  'ALTER TABLE "post_tags" ADD CONSTRAINT "post_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE');

-- Marketplace, Promotions & Khalti Payments
SELECT pg_temp.ensure_fk('marketplace_products', 'marketplace_products_sellerId_fkey',
  'ALTER TABLE "marketplace_products" ADD CONSTRAINT "marketplace_products_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('marketplace_inquiries', 'marketplace_inquiries_productId_sellerId_fkey',
  'ALTER TABLE "marketplace_inquiries" ADD CONSTRAINT "marketplace_inquiries_productId_sellerId_fkey" FOREIGN KEY ("productId", "sellerId") REFERENCES "marketplace_products"("id", "sellerId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('marketplace_inquiries', 'marketplace_inquiries_sellerId_fkey',
  'ALTER TABLE "marketplace_inquiries" ADD CONSTRAINT "marketplace_inquiries_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('marketplace_inquiries', 'marketplace_inquiries_buyerId_fkey',
  'ALTER TABLE "marketplace_inquiries" ADD CONSTRAINT "marketplace_inquiries_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('promotions', 'promotions_creatorId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('promotions', 'promotions_packageId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "promotion_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('promotions', 'promotions_projectId_creatorId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_projectId_creatorId_fkey" FOREIGN KEY ("projectId", "creatorId") REFERENCES "projects"("id", "creatorId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('promotions', 'promotions_postId_creatorId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_postId_creatorId_fkey" FOREIGN KEY ("postId", "creatorId") REFERENCES "posts"("id", "creatorId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('promotions', 'promotions_serviceId_creatorId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_serviceId_creatorId_fkey" FOREIGN KEY ("serviceId", "creatorId") REFERENCES "creator_services"("id", "creatorId") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('promotions', 'promotions_productId_creatorId_fkey',
  'ALTER TABLE "promotions" ADD CONSTRAINT "promotions_productId_creatorId_fkey" FOREIGN KEY ("productId", "creatorId") REFERENCES "marketplace_products"("id", "sellerId") ON DELETE RESTRICT ON UPDATE CASCADE');

SELECT pg_temp.ensure_fk('khalti_payments', 'khalti_payments_promotionId_fkey',
  'ALTER TABLE "khalti_payments" ADD CONSTRAINT "khalti_payments_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE');
SELECT pg_temp.ensure_fk('khalti_payments', 'khalti_payments_payerId_fkey',
  'ALTER TABLE "khalti_payments" ADD CONSTRAINT "khalti_payments_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE');

-- ---------------------------------------------------------------------------
-- 10. Drop obsolete indexes & Create all target Prisma @@index definitions
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS "upload_intents_uploaderId_status_idx";
DROP INDEX IF EXISTS "posts_status_visibility_createdAt_idx";

-- Users, Projects, Assets, UploadIntents, Versions
CREATE INDEX IF NOT EXISTS "users_isSuspended_idx" ON "users" ("isSuspended");
CREATE INDEX IF NOT EXISTS "users_deletedAt_idx" ON "users" ("deletedAt");

CREATE INDEX IF NOT EXISTS "projects_deletedById_idx" ON "projects" ("deletedById");
CREATE INDEX IF NOT EXISTS "projects_status_idx" ON "projects" ("status");
CREATE INDEX IF NOT EXISTS "projects_deletedAt_isModeratedHidden_idx" ON "projects" ("deletedAt", "isModeratedHidden");

CREATE INDEX IF NOT EXISTS "project_collaborators_invitedById_idx" ON "project_collaborators" ("invitedById");

CREATE INDEX IF NOT EXISTS "assets_uploaderId_idx" ON "assets" ("uploaderId");
CREATE INDEX IF NOT EXISTS "assets_removedFromActiveById_idx" ON "assets" ("removedFromActiveById");
CREATE INDEX IF NOT EXISTS "assets_projectId_removedFromActiveAt_idx" ON "assets" ("projectId", "removedFromActiveAt");

CREATE INDEX IF NOT EXISTS "upload_intents_ideaId_status_idx" ON "upload_intents" ("ideaId", "status");
CREATE INDEX IF NOT EXISTS "upload_intents_ideaId_uploaderId_idx" ON "upload_intents" ("ideaId", "uploaderId");
CREATE INDEX IF NOT EXISTS "upload_intents_postId_status_idx" ON "upload_intents" ("postId", "status");
CREATE INDEX IF NOT EXISTS "upload_intents_postId_uploaderId_idx" ON "upload_intents" ("postId", "uploaderId");
CREATE INDEX IF NOT EXISTS "upload_intents_serviceId_status_idx" ON "upload_intents" ("serviceId", "status");
CREATE INDEX IF NOT EXISTS "upload_intents_serviceId_uploaderId_idx" ON "upload_intents" ("serviceId", "uploaderId");
CREATE INDEX IF NOT EXISTS "upload_intents_productId_status_idx" ON "upload_intents" ("productId", "status");
CREATE INDEX IF NOT EXISTS "upload_intents_productId_uploaderId_idx" ON "upload_intents" ("productId", "uploaderId");
CREATE INDEX IF NOT EXISTS "upload_intents_uploaderId_contextType_status_idx" ON "upload_intents" ("uploaderId", "contextType", "status");

CREATE INDEX IF NOT EXISTS "versions_createdById_idx" ON "versions" ("createdById");
CREATE INDEX IF NOT EXISTS "versions_removedFromActiveById_idx" ON "versions" ("removedFromActiveById");
CREATE INDEX IF NOT EXISTS "versions_projectId_removedFromActiveAt_idx" ON "versions" ("projectId", "removedFromActiveAt");

CREATE INDEX IF NOT EXISTS "project_deletion_records_projectId_idx" ON "project_deletion_records" ("projectId");
CREATE INDEX IF NOT EXISTS "project_deletion_records_deletedById_idx" ON "project_deletion_records" ("deletedById");
CREATE INDEX IF NOT EXISTS "project_deletion_records_originalProjectUuid_idx" ON "project_deletion_records" ("originalProjectUuid");
CREATE INDEX IF NOT EXISTS "project_deletion_records_originalOwnerId_idx" ON "project_deletion_records" ("originalOwnerId");
CREATE INDEX IF NOT EXISTS "project_deletion_records_deletedAt_idx" ON "project_deletion_records" ("deletedAt");

CREATE INDEX IF NOT EXISTS "project_contribution_records_deletionRecordId_idx" ON "project_contribution_records" ("deletionRecordId");
CREATE INDEX IF NOT EXISTS "project_contribution_records_originalProjectUuid_idx" ON "project_contribution_records" ("originalProjectUuid");
CREATE INDEX IF NOT EXISTS "project_contribution_records_contributorId_idx" ON "project_contribution_records" ("contributorId");
CREATE INDEX IF NOT EXISTS "project_contribution_records_removedFromActiveById_idx" ON "project_contribution_records" ("removedFromActiveById");

-- Comments, Portfolios, Likes, ProjectTags, Notifications, Reports, AuditLogs
CREATE INDEX IF NOT EXISTS "comments_authorId_idx" ON "comments" ("authorId");
CREATE INDEX IF NOT EXISTS "portfolio_projects_projectId_idx" ON "portfolio_projects" ("projectId");
CREATE INDEX IF NOT EXISTS "likes_projectId_idx" ON "likes" ("projectId");
CREATE INDEX IF NOT EXISTS "project_tags_tagId_idx" ON "project_tags" ("tagId");

CREATE INDEX IF NOT EXISTS "notifications_userId_createdAt_idx" ON "notifications" ("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "notifications_relatedProjectId_idx" ON "notifications" ("relatedProjectId");
CREATE INDEX IF NOT EXISTS "notifications_relatedUserId_idx" ON "notifications" ("relatedUserId");
CREATE INDEX IF NOT EXISTS "notifications_relatedIdeaId_idx" ON "notifications" ("relatedIdeaId");
CREATE INDEX IF NOT EXISTS "notifications_relatedPostId_idx" ON "notifications" ("relatedPostId");
CREATE INDEX IF NOT EXISTS "notifications_relatedProductId_idx" ON "notifications" ("relatedProductId");
CREATE INDEX IF NOT EXISTS "notifications_relatedMarketplaceInquiryId_idx" ON "notifications" ("relatedMarketplaceInquiryId");
CREATE INDEX IF NOT EXISTS "notifications_relatedPromotionId_idx" ON "notifications" ("relatedPromotionId");
CREATE INDEX IF NOT EXISTS "notifications_relatedReportId_idx" ON "notifications" ("relatedReportId");

CREATE INDEX IF NOT EXISTS "reports_status_createdAt_idx" ON "reports" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "reports_targetType_targetId_idx" ON "reports" ("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "reports_reporterId_idx" ON "reports" ("reporterId");
CREATE INDEX IF NOT EXISTS "reports_reviewedById_idx" ON "reports" ("reviewedById");

CREATE INDEX IF NOT EXISTS "audit_logs_actorId_createdAt_idx" ON "audit_logs" ("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "audit_logs_action_createdAt_idx" ON "audit_logs" ("action", "createdAt");
CREATE INDEX IF NOT EXISTS "audit_logs_targetType_targetId_idx" ON "audit_logs" ("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "audit_logs_relatedReportId_idx" ON "audit_logs" ("relatedReportId");
CREATE INDEX IF NOT EXISTS "audit_logs_createdAt_idx" ON "audit_logs" ("createdAt");

-- Services & Bookings (normalize long index names to Prisma 63-char _idx suffix)
DROP INDEX IF EXISTS "creator_availability_templates_serviceId_creatorId_dayOfWeek_id";
CREATE INDEX IF NOT EXISTS "creator_availability_templates_serviceId_creatorId_dayOfWee_idx"
  ON "creator_availability_templates" ("serviceId", "creatorId", "dayOfWeek");

CREATE INDEX IF NOT EXISTS "creator_services_category_isActive_idx" ON "creator_services" ("category", "isActive");
DROP INDEX IF EXISTS "bookings_status_selectionReminderDueAt_selectionReminderSentAt_";
CREATE INDEX IF NOT EXISTS "bookings_status_selectionReminderDueAt_selectionReminderSen_idx"
  ON "bookings" ("status", "selectionReminderDueAt", "selectionReminderSentAt");
CREATE INDEX IF NOT EXISTS "bookings_proposalStatus_alternativeProposalExpiresAt_idx"
  ON "bookings" ("proposalStatus", "alternativeProposalExpiresAt");
DROP INDEX IF EXISTS "booking_slot_reservations_creatorId_status_slotType_startsAt_en";
CREATE INDEX IF NOT EXISTS "booking_slot_reservations_creatorId_status_slotType_startsA_idx"
  ON "booking_slot_reservations" ("creatorId", "status", "slotType", "startsAt", "endsAt");
CREATE INDEX IF NOT EXISTS "booking_slot_reservations_bookingId_creatorId_idx" ON "booking_slot_reservations" ("bookingId", "creatorId");
CREATE INDEX IF NOT EXISTS "booking_history_actorId_idx" ON "booking_history" ("actorId");
CREATE INDEX IF NOT EXISTS "booking_negotiation_entries_actorId_idx" ON "booking_negotiation_entries" ("actorId");
CREATE INDEX IF NOT EXISTS "booking_messages_senderId_idx" ON "booking_messages" ("senderId");
CREATE INDEX IF NOT EXISTS "booking_outbox_status_nextRetryAt_idx" ON "booking_outbox" ("status", "nextRetryAt");
CREATE INDEX IF NOT EXISTS "booking_outbox_status_lockedAt_idx" ON "booking_outbox" ("status", "lockedAt");

-- Ideas & IdeaMedia (including fresh-DB baseline indexes)
CREATE INDEX IF NOT EXISTS "ideas_ownerId_idx" ON "ideas" ("ownerId");
CREATE INDEX IF NOT EXISTS "ideas_status_idx" ON "ideas" ("status");
CREATE INDEX IF NOT EXISTS "ideas_category_idx" ON "ideas" ("category");
CREATE INDEX IF NOT EXISTS "ideas_status_category_idx" ON "ideas" ("status", "category");
CREATE INDEX IF NOT EXISTS "ideas_status_isModeratedHidden_deletedAt_idx" ON "ideas" ("status", "isModeratedHidden", "deletedAt");

CREATE INDEX IF NOT EXISTS "idea_roles_ideaId_idx" ON "idea_roles" ("ideaId");
CREATE INDEX IF NOT EXISTS "idea_media_ideaId_kind_order_idx" ON "idea_media" ("ideaId", "kind", "order");
CREATE INDEX IF NOT EXISTS "idea_media_ideaId_uploaderId_idx" ON "idea_media" ("ideaId", "uploaderId");
CREATE INDEX IF NOT EXISTS "idea_media_ideaId_isRestricted_idx" ON "idea_media" ("ideaId", "isRestricted");
CREATE INDEX IF NOT EXISTS "idea_media_uploaderId_idx" ON "idea_media" ("uploaderId");

CREATE INDEX IF NOT EXISTS "idea_applications_ideaId_status_idx" ON "idea_applications" ("ideaId", "status");
CREATE INDEX IF NOT EXISTS "idea_applications_roleId_idx" ON "idea_applications" ("roleId");
CREATE INDEX IF NOT EXISTS "idea_applications_applicantId_status_idx" ON "idea_applications" ("applicantId", "status");

CREATE INDEX IF NOT EXISTS "idea_invitations_ideaId_status_idx" ON "idea_invitations" ("ideaId", "status");
CREATE INDEX IF NOT EXISTS "idea_invitations_roleId_idx" ON "idea_invitations" ("roleId");
CREATE INDEX IF NOT EXISTS "idea_invitations_inviteeId_status_idx" ON "idea_invitations" ("inviteeId", "status");
CREATE INDEX IF NOT EXISTS "idea_invitations_inviterId_idx" ON "idea_invitations" ("inviterId");

CREATE INDEX IF NOT EXISTS "idea_participants_ideaId_status_idx" ON "idea_participants" ("ideaId", "status");
CREATE INDEX IF NOT EXISTS "idea_participants_userId_status_idx" ON "idea_participants" ("userId", "status");
CREATE INDEX IF NOT EXISTS "idea_participants_roleId_idx" ON "idea_participants" ("roleId");

CREATE INDEX IF NOT EXISTS "idea_messages_conversationId_createdAt_idx" ON "idea_messages" ("conversationId", "createdAt");
CREATE INDEX IF NOT EXISTS "idea_messages_senderId_idx" ON "idea_messages" ("senderId");
CREATE INDEX IF NOT EXISTS "idea_activity_logs_ideaId_createdAt_idx" ON "idea_activity_logs" ("ideaId", "createdAt");
CREATE INDEX IF NOT EXISTS "idea_activity_logs_actorId_idx" ON "idea_activity_logs" ("actorId");

-- Posts (including fresh-DB baseline indexes)
CREATE INDEX IF NOT EXISTS "posts_creatorId_idx" ON "posts" ("creatorId");
CREATE INDEX IF NOT EXISTS "posts_status_idx" ON "posts" ("status");
CREATE INDEX IF NOT EXISTS "posts_visibility_idx" ON "posts" ("visibility");
CREATE INDEX IF NOT EXISTS "posts_type_idx" ON "posts" ("type");
CREATE INDEX IF NOT EXISTS "posts_category_idx" ON "posts" ("category");
CREATE INDEX IF NOT EXISTS "posts_deletedAt_idx" ON "posts" ("deletedAt");
CREATE INDEX IF NOT EXISTS "posts_createdAt_idx" ON "posts" ("createdAt");
DROP INDEX IF EXISTS "posts_status_visibility_isModeratedHidden_deletedAt_createdAt_i";
CREATE INDEX IF NOT EXISTS "posts_status_visibility_isModeratedHidden_deletedAt_created_idx"
  ON "posts" ("status", "visibility", "isModeratedHidden", "deletedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "post_versions_postId_idx" ON "post_versions" ("postId");
CREATE INDEX IF NOT EXISTS "post_media_postId_idx" ON "post_media" ("postId");
CREATE INDEX IF NOT EXISTS "post_media_versionId_idx" ON "post_media" ("versionId");
CREATE INDEX IF NOT EXISTS "post_poll_options_pollId_idx" ON "post_poll_options" ("pollId");
CREATE INDEX IF NOT EXISTS "post_poll_options_versionId_idx" ON "post_poll_options" ("versionId");
CREATE INDEX IF NOT EXISTS "post_poll_votes_optionId_idx" ON "post_poll_votes" ("optionId");
CREATE INDEX IF NOT EXISTS "post_poll_votes_userId_idx" ON "post_poll_votes" ("userId");
CREATE INDEX IF NOT EXISTS "post_comments_postId_idx" ON "post_comments" ("postId");
CREATE INDEX IF NOT EXISTS "post_comments_versionId_idx" ON "post_comments" ("versionId");
CREATE INDEX IF NOT EXISTS "post_comments_authorId_idx" ON "post_comments" ("authorId");
CREATE INDEX IF NOT EXISTS "post_comments_parentId_idx" ON "post_comments" ("parentId");
CREATE INDEX IF NOT EXISTS "post_comment_likes_commentId_idx" ON "post_comment_likes" ("commentId");
CREATE INDEX IF NOT EXISTS "post_comment_likes_userId_idx" ON "post_comment_likes" ("userId");
CREATE INDEX IF NOT EXISTS "post_likes_postId_idx" ON "post_likes" ("postId");
CREATE INDEX IF NOT EXISTS "post_likes_userId_idx" ON "post_likes" ("userId");
CREATE INDEX IF NOT EXISTS "post_bookmarks_postId_idx" ON "post_bookmarks" ("postId");
CREATE INDEX IF NOT EXISTS "post_bookmarks_userId_idx" ON "post_bookmarks" ("userId");
CREATE INDEX IF NOT EXISTS "post_tags_postId_idx" ON "post_tags" ("postId");
CREATE INDEX IF NOT EXISTS "post_tags_tagId_idx" ON "post_tags" ("tagId");

-- Marketplace, Promotions, KhaltiPayments
CREATE INDEX IF NOT EXISTS "marketplace_products_sellerId_isActive_idx" ON "marketplace_products" ("sellerId", "isActive");
CREATE INDEX IF NOT EXISTS "marketplace_products_category_isActive_idx" ON "marketplace_products" ("category", "isActive");
CREATE INDEX IF NOT EXISTS "marketplace_products_isActive_isModeratedHidden_createdAt_idx" ON "marketplace_products" ("isActive", "isModeratedHidden", "createdAt");

CREATE INDEX IF NOT EXISTS "marketplace_inquiries_productId_sellerId_idx" ON "marketplace_inquiries" ("productId", "sellerId");
CREATE INDEX IF NOT EXISTS "marketplace_inquiries_productId_createdAt_idx" ON "marketplace_inquiries" ("productId", "createdAt");
CREATE INDEX IF NOT EXISTS "marketplace_inquiries_sellerId_createdAt_idx" ON "marketplace_inquiries" ("sellerId", "createdAt");
CREATE INDEX IF NOT EXISTS "marketplace_inquiries_buyerId_createdAt_idx" ON "marketplace_inquiries" ("buyerId", "createdAt");

CREATE INDEX IF NOT EXISTS "promotion_packages_isActive_idx" ON "promotion_packages" ("isActive");

CREATE INDEX IF NOT EXISTS "promotions_creatorId_status_idx" ON "promotions" ("creatorId", "status");
CREATE INDEX IF NOT EXISTS "promotions_packageId_idx" ON "promotions" ("packageId");
CREATE INDEX IF NOT EXISTS "promotions_targetType_targetId_status_idx" ON "promotions" ("targetType", "targetId", "status");
CREATE INDEX IF NOT EXISTS "promotions_status_startsAt_endsAt_idx" ON "promotions" ("status", "startsAt", "endsAt");
CREATE INDEX IF NOT EXISTS "promotions_projectId_idx" ON "promotions" ("projectId");
CREATE INDEX IF NOT EXISTS "promotions_projectId_creatorId_idx" ON "promotions" ("projectId", "creatorId");
CREATE INDEX IF NOT EXISTS "promotions_postId_idx" ON "promotions" ("postId");
CREATE INDEX IF NOT EXISTS "promotions_postId_creatorId_idx" ON "promotions" ("postId", "creatorId");
CREATE INDEX IF NOT EXISTS "promotions_serviceId_idx" ON "promotions" ("serviceId");
CREATE INDEX IF NOT EXISTS "promotions_serviceId_creatorId_idx" ON "promotions" ("serviceId", "creatorId");
CREATE INDEX IF NOT EXISTS "promotions_productId_idx" ON "promotions" ("productId");
CREATE INDEX IF NOT EXISTS "promotions_productId_creatorId_idx" ON "promotions" ("productId", "creatorId");

CREATE INDEX IF NOT EXISTS "khalti_payments_promotionId_idx" ON "khalti_payments" ("promotionId");
CREATE INDEX IF NOT EXISTS "khalti_payments_payerId_createdAt_idx" ON "khalti_payments" ("payerId", "createdAt");
CREATE INDEX IF NOT EXISTS "khalti_payments_status_idx" ON "khalti_payments" ("status");
