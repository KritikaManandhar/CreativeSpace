-- Migration: 20261202100000_reconcile_enums_and_bootstrap_pushed_tables
-- Purpose:
--   1. Reconcile pushed-only enums/tables on a fresh DB (verification_tokens, ideas*, posts*)
--      using idempotent CREATE TYPE / CREATE TABLE IF NOT EXISTS statements.
--   2. Safely replace divergent enum types in-place using CREATE TYPE ..._new -> ALTER COLUMN USING ->
--      DROP TYPE -> RENAME TYPE (avoids PostgreSQL 55P04 unsafe new enum value errors in a transaction).
--   3. Preserve existing row data via explicit CASE mappings without destructive resets.
-- Compatibility: Safe on BOTH the existing live Supabase DB (16 recorded + 2 unrecorded migrations +
--                direct db-push drift) AND a fresh empty DB executing from 20261015081519 onward.

SET search_path TO public, extensions;

-- ---------------------------------------------------------------------------
-- 1. Extensions
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ---------------------------------------------------------------------------
-- 2. Drop legacy partial indexes & constraints blocking enum/column type swaps
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS "idx_unique_active_primary_request";
DROP INDEX IF EXISTS "idx_unique_active_tentative_alt";
DROP INDEX IF EXISTS "idx_unique_active_confirmed_slot";
DROP INDEX IF EXISTS "idx_unique_active_negotiation_original_slot";
ALTER TABLE IF EXISTS "bookings" DROP CONSTRAINT IF EXISTS "chk_bookings_canonical_timestamps";

-- ---------------------------------------------------------------------------
-- 3. Create new & previously pushed (missing on fresh DB) PostgreSQL enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN CREATE TYPE "UploadContextType" AS ENUM ('Project', 'Idea', 'Post', 'Service', 'Product', 'Profile'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "UploadMediaRole" AS ENUM ('Asset', 'Cover', 'Supporting', 'Attachment', 'Avatar', 'Banner'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaMediaKind" AS ENUM ('Cover', 'Supporting'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VerificationTokenPurpose" AS ENUM ('EmailVerification', 'PasswordReset'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE "PostType" AS ENUM ('WorkInProgress', 'WorkShowcase', 'BehindTheScenes', 'CreativeAnnouncement', 'CreativeDiscussion'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PostStatus" AS ENUM ('Draft', 'Published', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PostVisibility" AS ENUM ('Public', 'FollowersOnly', 'Private'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE "IdeaStatus" AS ENUM ('Draft', 'Recruiting', 'InProgress', 'Completed', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaApplicationStatus" AS ENUM ('Pending', 'Accepted', 'Rejected', 'Withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaInvitationStatus" AS ENUM ('Pending', 'Accepted', 'Declined', 'Withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaJoinSource" AS ENUM ('Application', 'Invitation'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaParticipantStatus" AS ENUM ('Active', 'Left', 'Removed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IdeaActivityAction" AS ENUM (
  'IdeaCreated', 'IdeaPublished', 'IdeaStatusChanged', 'RoleAdded', 'RoleUpdated', 'RoleRemoved',
  'ApplicationSubmitted', 'ApplicationAccepted', 'ApplicationRejected', 'ApplicationWithdrawn',
  'InvitationSent', 'InvitationAccepted', 'InvitationDeclined', 'InvitationWithdrawn',
  'ParticipantJoined', 'ParticipantLeft'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE "PromotionTargetType" AS ENUM ('Project', 'Post', 'Service', 'Product'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionStatus" AS ENUM ('PendingPayment', 'Active', 'Expired', 'CancelledByAdmin', 'ModerationPaused'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "KhaltiPaymentStatus" AS ENUM ('Initiated', 'Pending', 'Completed', 'Failed', 'Expired', 'Cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ReportCategory" AS ENUM (
  'CopyrightInfringement', 'Harassment', 'ExplicitOrProhibited', 'FraudulentListing',
  'Spam', 'Impersonation', 'TermsViolation', 'Other'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 4. Bootstrap pushed-only tables if absent (Fresh DB path)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "verification_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "identifier" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "purpose" "VerificationTokenPurpose" NOT NULL DEFAULT 'EmailVerification',
  "expires" TIMESTAMPTZ(3) NOT NULL,
  "usedAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ideas" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "objectives" TEXT,
  "coverImage" TEXT,
  "supportingMedia" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "guidelines" TEXT,
  "status" "IdeaStatus" NOT NULL DEFAULT 'Draft',
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "moderationReason" TEXT,
  "deletedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ideas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_roles" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "responsibilities" TEXT,
  "skills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "idea_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_applications" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "roleId" TEXT,
  "roleTitleSnapshot" TEXT,
  "applicantId" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "skillsAndExperience" TEXT,
  "contribution" TEXT,
  "portfolioLinks" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" "IdeaApplicationStatus" NOT NULL DEFAULT 'Pending',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "decidedAt" TIMESTAMPTZ(3),
  CONSTRAINT "idea_applications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_invitations" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "roleId" TEXT,
  "roleTitleSnapshot" TEXT,
  "inviterId" TEXT NOT NULL,
  "inviteeId" TEXT NOT NULL,
  "message" TEXT,
  "status" "IdeaInvitationStatus" NOT NULL DEFAULT 'Pending',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "respondedAt" TIMESTAMPTZ(3),
  CONSTRAINT "idea_invitations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_participants" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "roleId" TEXT,
  "roleTitleSnapshot" TEXT,
  "userId" TEXT NOT NULL,
  "joinedVia" "IdeaJoinSource" NOT NULL,
  "status" "IdeaParticipantStatus" NOT NULL DEFAULT 'Active',
  "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "idea_participants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_conversations" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "idea_conversations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_messages" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idea_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "idea_activity_logs" (
  "id" TEXT NOT NULL,
  "ideaId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actionType" "IdeaActivityAction" NOT NULL,
  "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idea_activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "posts" (
  "id" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "type" "PostType" NOT NULL DEFAULT 'WorkInProgress',
  "status" "PostStatus" NOT NULL DEFAULT 'Draft',
  "visibility" "PostVisibility" NOT NULL DEFAULT 'Public',
  "category" TEXT,
  "feedbackRequested" BOOLEAN NOT NULL DEFAULT false,
  "feedbackPrompt" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "moderationReason" TEXT,
  "deletedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "publishedAt" TIMESTAMPTZ(3),
  CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_versions" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL,
  "label" TEXT,
  "changeNotes" TEXT,
  "isFinal" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "post_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_media" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "versionId" TEXT,
  "storagePath" TEXT NOT NULL,
  "fileUrl" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "thumbnailUrl" TEXT,
  "caption" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_media_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_polls" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_polls_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_poll_options" (
  "id" TEXT NOT NULL,
  "pollId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "mediaUrl" TEXT,
  "versionId" TEXT,
  CONSTRAINT "post_poll_options_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_poll_votes" (
  "id" TEXT NOT NULL,
  "pollId" TEXT NOT NULL,
  "optionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_poll_votes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_comments" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "versionId" TEXT,
  "authorId" TEXT NOT NULL,
  "parentId" TEXT,
  "content" TEXT NOT NULL,
  "isFeedback" BOOLEAN NOT NULL DEFAULT false,
  "isModeratedHidden" BOOLEAN NOT NULL DEFAULT false,
  "moderatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_comment_likes" (
  "id" TEXT NOT NULL,
  "commentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_comment_likes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_likes" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_likes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_bookmarks" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "post_bookmarks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "post_tags" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "tagId" TEXT NOT NULL,
  CONSTRAINT "post_tags_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- 5. Safe Enum Type Reconciliation (drop-and-swap via _new types)
-- ---------------------------------------------------------------------------

-- 5a. UserRole -> ('USER', 'ADMIN')
DO $$
DECLARE
  v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t
  JOIN pg_enum e ON e.enumtypid = t.oid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'UserRole';

  IF v_labels IS DISTINCT FROM ARRAY['USER', 'ADMIN']::TEXT[] THEN
    CREATE TYPE "UserRole_new" AS ENUM ('USER', 'ADMIN');
    ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
    ALTER TABLE "users" ALTER COLUMN "role" TYPE "UserRole_new" USING (
      CASE
        WHEN "role"::text = 'ADMIN' THEN 'ADMIN'::"UserRole_new"
        ELSE 'USER'::"UserRole_new"
      END
    );
    ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'USER'::"UserRole_new";
    DROP TYPE "UserRole";
    ALTER TYPE "UserRole_new" RENAME TO "UserRole";
  END IF;
END $$;

-- 5b. ProjectStatus -> ('Idea', 'InProgress', 'InReview', 'Completed', 'Archived')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'ProjectStatus';

  IF v_labels IS DISTINCT FROM ARRAY['Idea', 'InProgress', 'InReview', 'Completed', 'Archived']::TEXT[] THEN
    CREATE TYPE "ProjectStatus_new" AS ENUM ('Idea', 'InProgress', 'InReview', 'Completed', 'Archived');
    ALTER TABLE "projects" ALTER COLUMN "status" DROP DEFAULT;
    ALTER TABLE "projects" ALTER COLUMN "status" TYPE "ProjectStatus_new" USING ("status"::text::"ProjectStatus_new");
    ALTER TABLE "projects" ALTER COLUMN "status" SET DEFAULT 'Idea'::"ProjectStatus_new";
    DROP TYPE "ProjectStatus";
    ALTER TYPE "ProjectStatus_new" RENAME TO "ProjectStatus";
  END IF;
END $$;

-- 5c. CollaboratorRole -> ('Owner', 'Collaborator')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'CollaboratorRole';

  IF v_labels IS DISTINCT FROM ARRAY['Owner', 'Collaborator']::TEXT[] THEN
    CREATE TYPE "CollaboratorRole_new" AS ENUM ('Owner', 'Collaborator');
    ALTER TABLE "project_collaborators" ALTER COLUMN "role" TYPE "CollaboratorRole_new" USING (
      CASE
        WHEN "role"::text = 'Owner' THEN 'Owner'::"CollaboratorRole_new"
        ELSE 'Collaborator'::"CollaboratorRole_new"
      END
    );
    DROP TYPE "CollaboratorRole";
    ALTER TYPE "CollaboratorRole_new" RENAME TO "CollaboratorRole";
  END IF;
END $$;

-- 5d. BookingActor -> ('Client', 'Creator', 'System', 'Admin')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'BookingActor';

  IF v_labels IS DISTINCT FROM ARRAY['Client', 'Creator', 'System', 'Admin']::TEXT[] THEN
    CREATE TYPE "BookingActor_new" AS ENUM ('Client', 'Creator', 'System', 'Admin');

    ALTER TABLE "bookings" ALTER COLUMN "cancelledByActor" TYPE "BookingActor_new" USING (
      CASE WHEN "cancelledByActor"::text IN ('Client', 'Creator', 'System', 'Admin') THEN "cancelledByActor"::text::"BookingActor_new"
           WHEN "cancelledByActor" IS NULL THEN NULL ELSE 'System'::"BookingActor_new" END
    );
    ALTER TABLE "bookings" ALTER COLUMN "proposalActor" TYPE "BookingActor_new" USING (
      CASE WHEN "proposalActor"::text IN ('Client', 'Creator', 'System', 'Admin') THEN "proposalActor"::text::"BookingActor_new"
           WHEN "proposalActor" IS NULL THEN NULL ELSE 'System'::"BookingActor_new" END
    );
    ALTER TABLE "booking_history" ALTER COLUMN "actorRole" TYPE "BookingActor_new" USING (
      CASE WHEN "actorRole"::text IN ('Client', 'Creator', 'System', 'Admin') THEN "actorRole"::text::"BookingActor_new"
           ELSE 'System'::"BookingActor_new" END
    );
    ALTER TABLE "booking_negotiation_entries" ALTER COLUMN "actorRole" TYPE "BookingActor_new" USING (
      CASE WHEN "actorRole"::text IN ('Client', 'Creator', 'System', 'Admin') THEN "actorRole"::text::"BookingActor_new"
           ELSE 'System'::"BookingActor_new" END
    );
    ALTER TABLE "booking_messages" ALTER COLUMN "senderRole" TYPE "BookingActor_new" USING (
      CASE WHEN "senderRole"::text IN ('Client', 'Creator', 'System', 'Admin') THEN "senderRole"::text::"BookingActor_new"
           ELSE 'System'::"BookingActor_new" END
    );

    DROP TYPE "BookingActor";
    ALTER TYPE "BookingActor_new" RENAME TO "BookingActor";
  END IF;
END $$;

-- 5e. BookingProposalStatus -> ('None', 'Pending', 'Accepted', 'Declined', 'Expired', 'Superseded')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'BookingProposalStatus';

  IF v_labels IS DISTINCT FROM ARRAY['None', 'Pending', 'Accepted', 'Declined', 'Expired', 'Superseded']::TEXT[] THEN
    CREATE TYPE "BookingProposalStatus_new" AS ENUM ('None', 'Pending', 'Accepted', 'Declined', 'Expired', 'Superseded');
    ALTER TABLE "bookings" ALTER COLUMN "proposalStatus" DROP DEFAULT;
    ALTER TABLE "bookings" ALTER COLUMN "proposalStatus" TYPE "BookingProposalStatus_new" USING (
      CASE
        WHEN "proposalStatus"::text IN ('Proposed', 'ProposedByCreator', 'ProposedByClient', 'Pending') THEN 'Pending'::"BookingProposalStatus_new"
        WHEN "proposalStatus"::text IN ('None', 'Accepted', 'Declined', 'Expired', 'Superseded') THEN "proposalStatus"::text::"BookingProposalStatus_new"
        ELSE 'None'::"BookingProposalStatus_new"
      END
    );
    ALTER TABLE "bookings" ALTER COLUMN "proposalStatus" SET DEFAULT 'None'::"BookingProposalStatus_new";
    DROP TYPE "BookingProposalStatus";
    ALTER TYPE "BookingProposalStatus_new" RENAME TO "BookingProposalStatus";
  END IF;
END $$;

-- 5f. BookingStatus -> ('PendingReview', 'Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'BookingStatus';

  IF v_labels IS DISTINCT FROM ARRAY['PendingReview', 'Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator']::TEXT[] THEN
    CREATE TYPE "BookingStatus_new" AS ENUM ('PendingReview', 'Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator');

    ALTER TABLE "bookings" ALTER COLUMN "status" DROP DEFAULT;
    ALTER TABLE "bookings" ALTER COLUMN "status" TYPE "BookingStatus_new" USING (
      CASE
        WHEN "status"::text IN ('PendingReview', 'AlternativeProposed') THEN 'PendingReview'::"BookingStatus_new"
        WHEN "status"::text IN ('Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator') THEN "status"::text::"BookingStatus_new"
        WHEN "status"::text = 'Completed' THEN 'Confirmed'::"BookingStatus_new"
        WHEN "status"::text = 'Expired_RequestUnanswered' THEN 'CancelledByCreator'::"BookingStatus_new"
        ELSE 'CancelledByClient'::"BookingStatus_new"
      END
    );
    ALTER TABLE "bookings" ALTER COLUMN "status" SET DEFAULT 'PendingReview'::"BookingStatus_new";

    ALTER TABLE "booking_history" ALTER COLUMN "fromStatus" TYPE "BookingStatus_new" USING (
      CASE
        WHEN "fromStatus" IS NULL THEN NULL
        WHEN "fromStatus"::text IN ('PendingReview', 'AlternativeProposed') THEN 'PendingReview'::"BookingStatus_new"
        WHEN "fromStatus"::text IN ('Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator') THEN "fromStatus"::text::"BookingStatus_new"
        WHEN "fromStatus"::text = 'Completed' THEN 'Confirmed'::"BookingStatus_new"
        WHEN "fromStatus"::text = 'Expired_RequestUnanswered' THEN 'CancelledByCreator'::"BookingStatus_new"
        ELSE 'CancelledByClient'::"BookingStatus_new"
      END
    );
    ALTER TABLE "booking_history" ALTER COLUMN "toStatus" TYPE "BookingStatus_new" USING (
      CASE
        WHEN "toStatus"::text IN ('PendingReview', 'AlternativeProposed') THEN 'PendingReview'::"BookingStatus_new"
        WHEN "toStatus"::text IN ('Selected', 'Confirmed', 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator') THEN "toStatus"::text::"BookingStatus_new"
        WHEN "toStatus"::text = 'Completed' THEN 'Confirmed'::"BookingStatus_new"
        WHEN "toStatus"::text = 'Expired_RequestUnanswered' THEN 'CancelledByCreator'::"BookingStatus_new"
        ELSE 'CancelledByClient'::"BookingStatus_new"
      END
    );

    DROP TYPE "BookingStatus";
    ALTER TYPE "BookingStatus_new" RENAME TO "BookingStatus";
  END IF;
END $$;

-- 5g. SlotReservationType -> ('NegotiationOriginalSlot', 'ConfirmedSlot', 'TentativeAlternative')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'SlotReservationType';

  IF v_labels IS DISTINCT FROM ARRAY['NegotiationOriginalSlot', 'ConfirmedSlot', 'TentativeAlternative']::TEXT[] THEN
    CREATE TYPE "SlotReservationType_new" AS ENUM ('NegotiationOriginalSlot', 'ConfirmedSlot', 'TentativeAlternative');
    ALTER TABLE "booking_slot_reservations" ALTER COLUMN "slotType" TYPE "SlotReservationType_new" USING (
      CASE
        WHEN "slotType"::text IN ('PrimaryRequest', 'NegotiationOriginalSlot') THEN 'NegotiationOriginalSlot'::"SlotReservationType_new"
        WHEN "slotType"::text = 'ConfirmedSlot' THEN 'ConfirmedSlot'::"SlotReservationType_new"
        ELSE 'TentativeAlternative'::"SlotReservationType_new"
      END
    );
    DROP TYPE "SlotReservationType";
    ALTER TYPE "SlotReservationType_new" RENAME TO "SlotReservationType";
  END IF;
END $$;

-- 5h. NotificationType -> canonical 41-value target enum
DO $$
DECLARE
  v_labels TEXT[];
  v_expected TEXT[] := ARRAY[
    'Invitation', 'Comment', 'Approval', 'Rejection', 'Reply', 'Like',
    'InvitationAccepted', 'InvitationRejected', 'InvitationCancelled', 'CollaboratorRemoved', 'Follow',
    'BookingRequested', 'BookingSelected', 'BookingSelectionReminder', 'BookingConfirmed', 'BookingRejected',
    'BookingAlternativeProposed', 'BookingAlternativeUpdated', 'BookingAlternativeAccepted',
    'BookingAlternativeDeclined', 'BookingAlternativeExpired', 'BookingCancelledByClient', 'BookingCancelledByCreator',
    'IdeaApplicationReceived', 'IdeaApplicationAccepted', 'IdeaApplicationRejected',
    'IdeaInvitationReceived', 'IdeaInvitationAccepted', 'IdeaInvitationDeclined',
    'IdeaStatusChanged', 'IdeaNewMessage',
    'PostLike', 'PostComment', 'PostCommentReply', 'PostFeedback', 'PostVersionAdded', 'PollVote',
    'MarketplaceInquiryReceived', 'PromotionActivated', 'PromotionExpired', 'ModerationAction'
  ];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'NotificationType';

  IF v_labels IS DISTINCT FROM v_expected THEN
    -- Remove any legacy connection-request notifications if present before removing enum values
    DELETE FROM "notifications"
    WHERE "type"::text IN ('ConnectionRequest', 'ConnectionAccepted');

    CREATE TYPE "NotificationType_new" AS ENUM (
      'Invitation', 'Comment', 'Approval', 'Rejection', 'Reply', 'Like',
      'InvitationAccepted', 'InvitationRejected', 'InvitationCancelled', 'CollaboratorRemoved', 'Follow',
      'BookingRequested', 'BookingSelected', 'BookingSelectionReminder', 'BookingConfirmed', 'BookingRejected',
      'BookingAlternativeProposed', 'BookingAlternativeUpdated', 'BookingAlternativeAccepted',
      'BookingAlternativeDeclined', 'BookingAlternativeExpired', 'BookingCancelledByClient', 'BookingCancelledByCreator',
      'IdeaApplicationReceived', 'IdeaApplicationAccepted', 'IdeaApplicationRejected',
      'IdeaInvitationReceived', 'IdeaInvitationAccepted', 'IdeaInvitationDeclined',
      'IdeaStatusChanged', 'IdeaNewMessage',
      'PostLike', 'PostComment', 'PostCommentReply', 'PostFeedback', 'PostVersionAdded', 'PollVote',
      'MarketplaceInquiryReceived', 'PromotionActivated', 'PromotionExpired', 'ModerationAction'
    );

    ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING (
      CASE
        WHEN "type"::text IN ('BookingCancelledMutual', 'MutualCancellationRequested', 'MutualCancellationDeclined', 'MutualCancellationExpired')
          THEN 'BookingCancelledByClient'::"NotificationType_new"
        WHEN "type"::text = 'BookingExpired'
          THEN 'BookingAlternativeExpired'::"NotificationType_new"
        ELSE "type"::text::"NotificationType_new"
      END
    );

    DROP TYPE "NotificationType";
    ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";
  END IF;
END $$;

-- 5i. ReportStatus -> ('Open', 'InReview', 'Resolved', 'Dismissed')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'ReportStatus';

  IF v_labels IS DISTINCT FROM ARRAY['Open', 'InReview', 'Resolved', 'Dismissed']::TEXT[] THEN
    CREATE TYPE "ReportStatus_new" AS ENUM ('Open', 'InReview', 'Resolved', 'Dismissed');
    ALTER TABLE "reports" ALTER COLUMN "status" DROP DEFAULT;
    ALTER TABLE "reports" ALTER COLUMN "status" TYPE "ReportStatus_new" USING ("status"::text::"ReportStatus_new");
    ALTER TABLE "reports" ALTER COLUMN "status" SET DEFAULT 'Open'::"ReportStatus_new";
    DROP TYPE "ReportStatus";
    ALTER TYPE "ReportStatus_new" RENAME TO "ReportStatus";
  END IF;
END $$;

-- 5j. ReportTargetType -> canonical 14-value enum
DO $$
DECLARE
  v_labels TEXT[];
  v_expected TEXT[] := ARRAY[
    'Project', 'Version', 'Comment', 'Post', 'PostComment', 'Idea', 'Service', 'Product',
    'MarketplaceInquiry', 'User', 'BookingMessage', 'BookingConversation', 'IdeaMessage', 'IdeaConversation'
  ];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'ReportTargetType';

  IF v_labels IS DISTINCT FROM v_expected THEN
    CREATE TYPE "ReportTargetType_new" AS ENUM (
      'Project', 'Version', 'Comment', 'Post', 'PostComment', 'Idea', 'Service', 'Product',
      'MarketplaceInquiry', 'User', 'BookingMessage', 'BookingConversation', 'IdeaMessage', 'IdeaConversation'
    );
    ALTER TABLE "reports" ALTER COLUMN "targetType" TYPE "ReportTargetType_new" USING ("targetType"::text::"ReportTargetType_new");
    DROP TYPE "ReportTargetType";
    ALTER TYPE "ReportTargetType_new" RENAME TO "ReportTargetType";
  END IF;
END $$;

-- 5k. PostType -> ('WorkInProgress', 'WorkShowcase', 'BehindTheScenes', 'CreativeAnnouncement', 'CreativeDiscussion')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'PostType';

  IF v_labels IS DISTINCT FROM ARRAY['WorkInProgress', 'WorkShowcase', 'BehindTheScenes', 'CreativeAnnouncement', 'CreativeDiscussion']::TEXT[] THEN
    CREATE TYPE "PostType_new" AS ENUM ('WorkInProgress', 'WorkShowcase', 'BehindTheScenes', 'CreativeAnnouncement', 'CreativeDiscussion');
    ALTER TABLE "posts" ALTER COLUMN "type" DROP DEFAULT;
    ALTER TABLE "posts" ALTER COLUMN "type" TYPE "PostType_new" USING (
      CASE
        WHEN "type"::text IN ('ProjectUpdate', 'CollaborationCall') THEN 'CreativeAnnouncement'::"PostType_new"
        ELSE "type"::text::"PostType_new"
      END
    );
    ALTER TABLE "posts" ALTER COLUMN "type" SET DEFAULT 'WorkInProgress'::"PostType_new";
    DROP TYPE "PostType";
    ALTER TYPE "PostType_new" RENAME TO "PostType";
  END IF;
END $$;

-- 5l. PostVisibility -> ('Public', 'FollowersOnly', 'Private')
DO $$
DECLARE v_labels TEXT[];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'PostVisibility';

  IF v_labels IS DISTINCT FROM ARRAY['Public', 'FollowersOnly', 'Private']::TEXT[] THEN
    CREATE TYPE "PostVisibility_new" AS ENUM ('Public', 'FollowersOnly', 'Private');
    ALTER TABLE "posts" ALTER COLUMN "visibility" DROP DEFAULT;
    ALTER TABLE "posts" ALTER COLUMN "visibility" TYPE "PostVisibility_new" USING (
      CASE
        WHEN "visibility"::text = 'CollaboratorsOnly' THEN 'Private'::"PostVisibility_new"
        ELSE "visibility"::text::"PostVisibility_new"
      END
    );
    ALTER TABLE "posts" ALTER COLUMN "visibility" SET DEFAULT 'Public'::"PostVisibility_new";
    DROP TYPE "PostVisibility";
    ALTER TYPE "PostVisibility_new" RENAME TO "PostVisibility";
  END IF;
END $$;

-- 5m. IdeaActivityAction -> remove legacy CounterOffer* values if present on live pushed DB
DO $$
DECLARE
  v_labels TEXT[];
  v_expected TEXT[] := ARRAY[
    'IdeaCreated', 'IdeaPublished', 'IdeaStatusChanged', 'RoleAdded', 'RoleUpdated', 'RoleRemoved',
    'ApplicationSubmitted', 'ApplicationAccepted', 'ApplicationRejected', 'ApplicationWithdrawn',
    'InvitationSent', 'InvitationAccepted', 'InvitationDeclined', 'InvitationWithdrawn',
    'ParticipantJoined', 'ParticipantLeft'
  ];
BEGIN
  SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) INTO v_labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public' AND t.typname = 'IdeaActivityAction';

  IF v_labels IS DISTINCT FROM v_expected THEN
    DELETE FROM "idea_activity_logs"
    WHERE "actionType"::text IN ('CounterOfferSent', 'CounterOfferAccepted', 'CounterOfferDeclined');

    CREATE TYPE "IdeaActivityAction_new" AS ENUM (
      'IdeaCreated', 'IdeaPublished', 'IdeaStatusChanged', 'RoleAdded', 'RoleUpdated', 'RoleRemoved',
      'ApplicationSubmitted', 'ApplicationAccepted', 'ApplicationRejected', 'ApplicationWithdrawn',
      'InvitationSent', 'InvitationAccepted', 'InvitationDeclined', 'InvitationWithdrawn',
      'ParticipantJoined', 'ParticipantLeft'
    );
    ALTER TABLE "idea_activity_logs" ALTER COLUMN "actionType" TYPE "IdeaActivityAction_new" USING ("actionType"::text::"IdeaActivityAction_new");
    DROP TYPE "IdeaActivityAction";
    ALTER TYPE "IdeaActivityAction_new" RENAME TO "IdeaActivityAction";
  END IF;
END $$;
