-- Migration: 20261202100200_integrity_constraints_triggers_and_booking_workflow
-- Purpose:
--   1. Install PostgreSQL CHECK constraints, partial unique indexes, and advisory-locked cross-booking
--      reservation overlap guard across bookings, reservations, uploads, ideas, posts, marketplace,
--      promotions, Khalti, and audit logs.
--   2. Install corrected fn_assert_booking_cardinality() aligned with BOOK-008, DEC-016, DEC-017,
--      BOOK-012, and CL-001 (no AlternativeProposed / Completed / mutual cancellation).
--   3. Install fn_expire_stale_booking_negotiations() helper for safe 24h negotiation hold release.
--   4. Install append-only immutability triggers (audit_logs, booking_history, project archive records)
--      and message-history protection triggers (booking_messages, idea_messages, idea_conversations).
--   5. Install same-parent integrity triggers for threaded comments, versions, and IdeaMedia intents.

SET search_path TO public, extensions;

-- ---------------------------------------------------------------------------
-- 1. Helper to replace CHECK constraints cleanly & idempotently
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.replace_check(
  p_table TEXT,
  p_cname TEXT,
  p_expr TEXT
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', p_table, p_cname);
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s)', p_table, p_cname, p_expr);
END $$;

-- ---------------------------------------------------------------------------
-- 2. Project / Version / Asset / UploadIntent / Activity Constraints
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS "versions_unique_final_per_project";
CREATE UNIQUE INDEX "versions_unique_final_per_project"
  ON "versions" ("projectId")
  WHERE ("status" = 'Final'::"VersionStatus" AND "removedFromActiveAt" IS NULL);

SELECT pg_temp.replace_check('assets', 'assets_file_size_positive_check', '"fileSize" > 0');
SELECT pg_temp.replace_check('post_media', 'post_media_file_size_positive_check', '"fileSize" > 0');
SELECT pg_temp.replace_check('idea_media', 'idea_media_file_size_positive_check', '"fileSize" > 0');

SELECT pg_temp.replace_check('idea_media', 'idea_media_storage_path_prefix_check',
  'starts_with("storagePath", ''ideas/'' || "ideaId" || ''/'') AND strpos("storagePath", ''..'') = 0 AND strpos("storagePath", ''\'') = 0 AND strpos("storagePath", ''%'') = 0 AND "storagePath" !~ ''[[:space:]]''');

DROP INDEX IF EXISTS "idea_media_unique_cover_per_idea";
CREATE UNIQUE INDEX "idea_media_unique_cover_per_idea"
  ON "idea_media" ("ideaId")
  WHERE ("kind" = 'Cover'::"IdeaMediaKind");

SELECT pg_temp.replace_check('upload_intents', 'upload_intents_file_size_positive_check', '"fileSize" > 0');

SELECT pg_temp.replace_check('upload_intents', 'upload_intents_context_target_exclusivity_check', '
  (
    ("contextType" = ''Project''::"UploadContextType" AND "ideaId" IS NULL AND "postId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL
      AND ("status" <> ''Pending''::"UploadIntentStatus" OR "projectId" IS NOT NULL))
    OR ("contextType" = ''Idea''::"UploadContextType" AND "ideaId" IS NOT NULL AND "projectId" IS NULL AND "postId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL)
    OR ("contextType" = ''Post''::"UploadContextType" AND "postId" IS NOT NULL AND "projectId" IS NULL AND "ideaId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL)
    OR ("contextType" = ''Service''::"UploadContextType" AND "serviceId" IS NOT NULL AND "projectId" IS NULL AND "ideaId" IS NULL AND "postId" IS NULL AND "productId" IS NULL)
    OR ("contextType" = ''Product''::"UploadContextType" AND "productId" IS NOT NULL AND "projectId" IS NULL AND "ideaId" IS NULL AND "postId" IS NULL AND "serviceId" IS NULL)
    OR ("contextType" = ''Profile''::"UploadContextType" AND "projectId" IS NULL AND "ideaId" IS NULL AND "postId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL)
  )
');

SELECT pg_temp.replace_check('upload_intents', 'upload_intents_storage_path_prefix_check', '
  (
    strpos("storagePath", ''..'') = 0
    AND strpos("storagePath", ''\'') = 0
    AND strpos("storagePath", ''%'') = 0
    AND "storagePath" !~ ''[[:space:]]''
    AND (
      ("contextType" = ''Project''::"UploadContextType" AND ("projectId" IS NULL OR starts_with("storagePath", ''projects/'' || "projectId" || ''/'')))
      OR ("contextType" = ''Idea''::"UploadContextType" AND starts_with("storagePath", ''ideas/'' || "ideaId" || ''/''))
      OR ("contextType" = ''Post''::"UploadContextType" AND starts_with("storagePath", ''posts/'' || "postId" || ''/''))
      OR ("contextType" = ''Service''::"UploadContextType" AND starts_with("storagePath", ''services/'' || "serviceId" || ''/''))
      OR ("contextType" = ''Product''::"UploadContextType" AND starts_with("storagePath", ''products/'' || "productId" || ''/''))
      OR ("contextType" = ''Profile''::"UploadContextType" AND starts_with("storagePath", ''profiles/'' || "uploaderId" || ''/''))
    )
  )
');

-- Recreate/verify baseline social integrity checks (especially for fresh DB path on posts)
SELECT pg_temp.replace_check('post_comments', 'post_comments_no_self_parent_check', '"parentId" IS NULL OR "parentId" <> id');
SELECT pg_temp.replace_check('activities', 'activities_type_version_check', '
  (type IN (''VersionPublished''::"ActivityType", ''VersionFinalized''::"ActivityType") AND "versionId" IS NOT NULL)
  OR (type IN (''ProjectPublished''::"ActivityType", ''PortfolioPublished''::"ActivityType") AND "versionId" IS NULL)
');

-- ---------------------------------------------------------------------------
-- 3. Same-Parent & UploadIntent Cross-Entity Integrity Triggers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_assert_same_parent_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_owner_id TEXT;
  v_version_owner_id TEXT;
  v_poll_post_id TEXT;
  v_option_poll_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'comments' THEN
    IF NEW."parentId" IS NOT NULL THEN
      SELECT "projectId" INTO v_parent_owner_id FROM "comments" WHERE id = NEW."parentId";
      IF v_parent_owner_id IS DISTINCT FROM NEW."projectId" THEN
        RAISE EXCEPTION 'Comment reply parent % does not belong to project %', NEW."parentId", NEW."projectId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "projectId" INTO v_version_owner_id FROM "versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM NEW."projectId" THEN
        RAISE EXCEPTION 'Comment version % does not belong to project %', NEW."versionId", NEW."projectId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'assets' THEN
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "projectId" INTO v_version_owner_id FROM "versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM NEW."projectId" THEN
        RAISE EXCEPTION 'Asset version % does not belong to project %', NEW."versionId", NEW."projectId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'activities' THEN
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "projectId" INTO v_version_owner_id FROM "versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM NEW."projectId" THEN
        RAISE EXCEPTION 'Activity version % does not belong to project %', NEW."versionId", NEW."projectId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'post_comments' THEN
    IF NEW."parentId" IS NOT NULL THEN
      SELECT "postId" INTO v_parent_owner_id FROM "post_comments" WHERE id = NEW."parentId";
      IF v_parent_owner_id IS DISTINCT FROM NEW."postId" THEN
        RAISE EXCEPTION 'PostComment reply parent % does not belong to post %', NEW."parentId", NEW."postId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "postId" INTO v_version_owner_id FROM "post_versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM NEW."postId" THEN
        RAISE EXCEPTION 'PostComment version % does not belong to post %', NEW."versionId", NEW."postId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'post_media' THEN
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "postId" INTO v_version_owner_id FROM "post_versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM NEW."postId" THEN
        RAISE EXCEPTION 'PostMedia version % does not belong to post %', NEW."versionId", NEW."postId"
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'post_poll_options' THEN
    IF NEW."versionId" IS NOT NULL THEN
      SELECT "postId" INTO v_poll_post_id FROM "post_polls" WHERE id = NEW."pollId";
      SELECT "postId" INTO v_version_owner_id FROM "post_versions" WHERE id = NEW."versionId";
      IF v_version_owner_id IS DISTINCT FROM v_poll_post_id THEN
        RAISE EXCEPTION 'PostPollOption version % does not belong to poll post %', NEW."versionId", v_poll_post_id
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'post_poll_votes' THEN
    SELECT "pollId" INTO v_option_poll_id FROM "post_poll_options" WHERE id = NEW."optionId";
    IF v_option_poll_id IS DISTINCT FROM NEW."pollId" THEN
      RAISE EXCEPTION 'PostPollVote option % does not belong to poll %', NEW."optionId", NEW."pollId"
        USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_comments_same_parent" ON "comments";
CREATE TRIGGER "trg_comments_same_parent"
  BEFORE INSERT OR UPDATE OF "parentId", "versionId", "projectId" ON "comments"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_assets_same_parent" ON "assets";
CREATE TRIGGER "trg_assets_same_parent"
  BEFORE INSERT OR UPDATE OF "versionId", "projectId" ON "assets"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_activities_same_parent" ON "activities";
CREATE TRIGGER "trg_activities_same_parent"
  BEFORE INSERT OR UPDATE OF "versionId", "projectId" ON "activities"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_post_comments_same_parent" ON "post_comments";
CREATE TRIGGER "trg_post_comments_same_parent"
  BEFORE INSERT OR UPDATE OF "parentId", "versionId", "postId" ON "post_comments"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_post_media_same_parent" ON "post_media";
CREATE TRIGGER "trg_post_media_same_parent"
  BEFORE INSERT OR UPDATE OF "versionId", "postId" ON "post_media"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_post_poll_options_same_parent" ON "post_poll_options";
CREATE TRIGGER "trg_post_poll_options_same_parent"
  BEFORE INSERT OR UPDATE OF "versionId", "pollId" ON "post_poll_options"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

DROP TRIGGER IF EXISTS "trg_post_poll_votes_same_parent" ON "post_poll_votes";
CREATE TRIGGER "trg_post_poll_votes_same_parent"
  BEFORE INSERT OR UPDATE OF "optionId", "pollId" ON "post_poll_votes"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_same_parent_integrity();

-- Validate IdeaMedia against its linked UploadIntent (contextType='Idea', ideaId, uploaderId, metadata)
CREATE OR REPLACE FUNCTION public.fn_assert_idea_media_intent_match()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_intent RECORD;
BEGIN
  IF NEW."uploadIntentId" IS NOT NULL THEN
    SELECT "contextType", "ideaId", "uploaderId", "storagePath", "mimeType", "fileSize"
    INTO v_intent
    FROM "upload_intents"
    WHERE id = NEW."uploadIntentId";

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced uploadIntentId % does not exist', NEW."uploadIntentId"
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF v_intent."contextType" <> 'Idea'::"UploadContextType"
       OR v_intent."ideaId" IS DISTINCT FROM NEW."ideaId"
       OR v_intent."uploaderId" IS DISTINCT FROM NEW."uploaderId"
       OR v_intent."storagePath" IS DISTINCT FROM NEW."storagePath"
       OR v_intent."mimeType" IS DISTINCT FROM NEW."mimeType"
       OR v_intent."fileSize" IS DISTINCT FROM NEW."fileSize" THEN
      RAISE EXCEPTION 'IdeaMedia % does not match UploadIntent % ownership/target/metadata', NEW.id, NEW."uploadIntentId"
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_idea_media_intent_match" ON "idea_media";
CREATE TRIGGER "trg_idea_media_intent_match"
  BEFORE INSERT OR UPDATE OF "uploadIntentId", "ideaId", "uploaderId", "storagePath", "mimeType", "fileSize"
  ON "idea_media"
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_idea_media_intent_match();

-- ---------------------------------------------------------------------------
-- 4. Booking Constraints, Partial Unique Indexes, Cardinality & Expiry Handling
-- ---------------------------------------------------------------------------
SELECT pg_temp.replace_check('bookings', 'chk_bookings_no_self_booking', '"clientId" <> "creatorId"');

SELECT pg_temp.replace_check('bookings', 'chk_bookings_canonical_timestamps', '
  "requestedStartsAt" < "requestedEndsAt"
  AND "durationMinutes" > 0 AND "durationMinutes" <= 1440
  AND "bufferMinutes" >= 0 AND "bufferMinutes" <= 240
  AND "indicativePriceInMinorUnits" >= 0
  AND "version" >= 1
  AND "proposalCounter" >= 0
  AND (
    ("confirmedStartsAt" IS NULL AND "confirmedEndsAt" IS NULL)
    OR ("confirmedStartsAt" IS NOT NULL AND "confirmedEndsAt" IS NOT NULL AND "confirmedStartsAt" < "confirmedEndsAt")
  )
  AND (
    ("alternativeStartsAt" IS NULL AND "alternativeEndsAt" IS NULL)
    OR ("alternativeStartsAt" IS NOT NULL AND "alternativeEndsAt" IS NOT NULL AND "alternativeStartsAt" < "alternativeEndsAt")
  )
  AND (
    "proposalStatus" <> ''Pending''::"BookingProposalStatus"
    OR (
      "alternativeStartsAt" IS NOT NULL
      AND "alternativeEndsAt" IS NOT NULL
      AND "alternativeProposalExpiresAt" IS NOT NULL
      AND "proposalActor" IS NOT NULL
      AND "pendingResponseFrom" IS NOT NULL
      AND "proposalActor" <> "pendingResponseFrom"
    )
  )
');

SELECT pg_temp.replace_check('booking_slot_reservations', 'chk_bsr_timestamps',
  '"startsAt" < "endsAt" AND "bufferMinutes" >= 0 AND "bufferMinutes" <= 240');

-- Partial unique indexes on active slot reservations
DROP INDEX IF EXISTS "idx_unique_active_primary_request";
DROP INDEX IF EXISTS "idx_unique_active_negotiation_original_slot";
CREATE UNIQUE INDEX "idx_unique_active_negotiation_original_slot"
  ON "booking_slot_reservations" ("bookingId")
  WHERE ("status" = 'Active'::"SlotReservationStatus" AND "slotType" = 'NegotiationOriginalSlot'::"SlotReservationType");

DROP INDEX IF EXISTS "idx_unique_active_tentative_alt";
CREATE UNIQUE INDEX "idx_unique_active_tentative_alt"
  ON "booking_slot_reservations" ("bookingId")
  WHERE ("status" = 'Active'::"SlotReservationStatus" AND "slotType" = 'TentativeAlternative'::"SlotReservationType");

DROP INDEX IF EXISTS "idx_unique_active_confirmed_slot";
CREATE UNIQUE INDEX "idx_unique_active_confirmed_slot"
  ON "booking_slot_reservations" ("bookingId")
  WHERE ("status" = 'Active'::"SlotReservationStatus" AND "slotType" = 'ConfirmedSlot'::"SlotReservationType");

-- Drop legacy whole-table exclusion constraint that erroneously blocked S1+S2 overlaps on the SAME booking.
-- Replace with a supporting GiST index + advisory-locked cross-booking overlap guard trigger so:
--   - Cross-booking active overlaps for the same creator remain strictly prohibited (23P01 exclusion_violation).
--   - Same-booking NegotiationOriginalSlot (S1) + TentativeAlternative (S2), and ConfirmedSlot + TentativeAlternative
--     during confirmed rescheduling, are permitted cleanly even when buffered intervals overlap.
ALTER TABLE "booking_slot_reservations"
  DROP CONSTRAINT IF EXISTS "no_overlapping_active_creator_reservations";

DROP INDEX IF EXISTS "idx_bsr_active_creator_buffered_range";
CREATE INDEX "idx_bsr_active_creator_buffered_range"
  ON "booking_slot_reservations"
  USING gist (
    "creatorId",
    public.fn_buffered_reservation_range("startsAt", "endsAt", "bufferMinutes")
  )
  WHERE ("status" = 'Active'::"SlotReservationStatus");

-- Safe lazy/scheduled negotiation hold expiry helper (DEC-017 24-hour negotiation timeout)
-- Releases NegotiationOriginalSlot (S1) and TentativeAlternative (S2) holds when 24h window elapses
-- without guessing unresolved CL-002 follow-up escalation transitions.
-- Optional filters (p_creator_id, p_exclude_booking_id) allow targeted lazy expiration inside reservation writes.
CREATE OR REPLACE FUNCTION public.fn_expire_stale_booking_negotiations(
  p_now TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  p_creator_id TEXT DEFAULT NULL,
  p_exclude_booking_id TEXT DEFAULT NULL
) RETURNS INT
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_row RECORD;
  v_count INT := 0;
BEGIN
  FOR v_row IN
    SELECT id, "creatorId", status, "proposalCounter"
    FROM "bookings"
    WHERE "proposalStatus" = 'Pending'::"BookingProposalStatus"
      AND "alternativeProposalExpiresAt" IS NOT NULL
      AND "alternativeProposalExpiresAt" <= p_now
      AND (p_creator_id IS NULL OR "creatorId" = p_creator_id)
      AND (p_exclude_booking_id IS NULL OR id <> p_exclude_booking_id)
    ORDER BY "alternativeProposalExpiresAt" ASC
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM pg_advisory_xact_lock(public.fn_creator_advisory_lock_key(v_row."creatorId"));

    UPDATE "booking_slot_reservations"
    SET status = 'Released'::"SlotReservationStatus",
        "updatedAt" = p_now
    WHERE "bookingId" = v_row.id
      AND status = 'Active'::"SlotReservationStatus"
      AND "slotType" IN ('NegotiationOriginalSlot'::"SlotReservationType", 'TentativeAlternative'::"SlotReservationType");

    UPDATE "bookings"
    SET "proposalStatus" = 'Expired'::"BookingProposalStatus",
        "pendingResponseFrom" = NULL,
        "version" = "version" + 1,
        "updatedAt" = p_now
    WHERE id = v_row.id
      AND "proposalStatus" = 'Pending'::"BookingProposalStatus";

    UPDATE "booking_negotiation_entries"
    SET "proposalStatus" = 'Expired'::"BookingProposalStatus",
        "respondedAt" = p_now
    WHERE "bookingId" = v_row.id
      AND "proposalStatus" = 'Pending'::"BookingProposalStatus";

    INSERT INTO "booking_history" ("id", "bookingId", "actorId", "actorRole", "action", "fromStatus", "toStatus", "payload", "createdAt")
    VALUES (
      gen_random_uuid()::text,
      v_row.id,
      NULL,
      'System'::"BookingActor",
      'PROPOSAL_EXPIRED',
      v_row.status,
      v_row.status,
      jsonb_build_object('expiredAt', p_now, 'proposalCounter', v_row."proposalCounter"),
      p_now
    );

    INSERT INTO "booking_outbox" ("id", "bookingId", "eventType", "idempotencyKey", "payload", "status", "nextRetryAt", "createdAt", "updatedAt")
    VALUES (
      gen_random_uuid()::text,
      v_row.id,
      'BookingAlternativeExpired',
      'booking-proposal-expired:' || v_row.id || ':r' || v_row."proposalCounter"::text,
      jsonb_build_object('bookingId', v_row.id, 'expiredAt', p_now, 'proposalCounter', v_row."proposalCounter"),
      'Pending'::"OutboxStatus",
      p_now,
      p_now,
      p_now
    )
    ON CONFLICT ("idempotencyKey") DO NOTHING;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Atomic per-creator advisory-locked cross-booking reservation overlap guard + lazy overdue hold expiry
CREATE OR REPLACE FUNCTION public.fn_guard_booking_slot_reservation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_booking RECORD;
  v_conflict RECORD;
  v_new_range tstzrange;
BEGIN
  SELECT id, "creatorId", status INTO v_booking
  FROM "bookings"
  WHERE id = NEW."bookingId";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking % does not exist for slot reservation %', NEW."bookingId", NEW.id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_booking."creatorId" IS DISTINCT FROM NEW."creatorId" THEN
    RAISE EXCEPTION 'Slot reservation % creatorId (%) must match booking % creatorId (%)',
      NEW.id, NEW."creatorId", NEW."bookingId", v_booking."creatorId"
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status <> 'Active'::"SlotReservationStatus" THEN
    RETURN NEW;
  END IF;

  IF v_booking.status IN ('DeclinedByCreator'::"BookingStatus", 'CancelledByClient'::"BookingStatus", 'CancelledByCreator'::"BookingStatus") THEN
    RAISE EXCEPTION 'Cannot hold Active reservation % for terminal booking % (status %)',
      NEW.id, NEW."bookingId", v_booking.status
      USING ERRCODE = 'check_violation';
  END IF;

  -- Serialize concurrent active reservation writes per creator
  PERFORM pg_advisory_xact_lock(public.fn_creator_advisory_lock_key(NEW."creatorId"));

  -- Lazily release any overdue 24h negotiation holds on OTHER bookings for this creator so
  -- expired holds never block new bookings even if pg_cron/external scheduler has not run yet.
  PERFORM public.fn_expire_stale_booking_negotiations(CURRENT_TIMESTAMP, NEW."creatorId", NEW."bookingId");

  v_new_range := public.fn_buffered_reservation_range(NEW."startsAt", NEW."endsAt", NEW."bufferMinutes");

  SELECT r.id, r."bookingId", r."slotType", r."startsAt", r."endsAt"
  INTO v_conflict
  FROM "booking_slot_reservations" r
  WHERE r."creatorId" = NEW."creatorId"
    AND r.status = 'Active'::"SlotReservationStatus"
    AND r."bookingId" <> NEW."bookingId"
    AND r.id <> NEW.id
    AND public.fn_buffered_reservation_range(r."startsAt", r."endsAt", r."bufferMinutes") && v_new_range
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'Creator % already has an active overlapping slot reservation % on booking % (% to %)',
      NEW."creatorId", v_conflict.id, v_conflict."bookingId", v_conflict."startsAt", v_conflict."endsAt"
      USING ERRCODE = 'exclusion_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_guard_booking_slot_reservation" ON "booking_slot_reservations";
CREATE TRIGGER "trg_guard_booking_slot_reservation"
  BEFORE INSERT OR UPDATE OF "bookingId", "creatorId", "slotType", "status", "startsAt", "endsAt", "bufferMinutes"
  ON "booking_slot_reservations"
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_booking_slot_reservation();

-- Corrected Deferred Booking Reservation Cardinality Trigger Function
CREATE OR REPLACE FUNCTION public.fn_assert_booking_cardinality()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_booking_id TEXT;
  v_booking RECORD;
  v_orig_hold_count INT;
  v_tentative_count INT;
  v_confirmed_count INT;
  v_res_orig RECORD;
  v_res_tentative RECORD;
  v_res_confirmed RECORD;
  v_is_active_proposal BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'bookings' THEN
    v_booking_id := NEW.id;
  ELSE
    IF TG_OP = 'DELETE' THEN
      v_booking_id := OLD."bookingId";
    ELSE
      v_booking_id := NEW."bookingId";
    END IF;
  END IF;

  SELECT * INTO v_booking FROM "bookings" WHERE id = v_booking_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_orig_hold_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'NegotiationOriginalSlot';

  SELECT count(*) INTO v_tentative_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'TentativeAlternative';

  SELECT count(*) INTO v_confirmed_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'ConfirmedSlot';

  v_is_active_proposal := (v_booking."proposalStatus"::text = 'Pending');

  CASE v_booking.status::text
    WHEN 'PendingReview', 'Selected' THEN
      -- BOOK-008 & DEC-016: Ordinary pending/selected bookings hold 0 reservations (multiple requests allowed).
      -- Active bidirectional negotiation (proposalStatus = Pending) holds S1 (NegotiationOriginalSlot) + S2 (TentativeAlternative).
      IF v_is_active_proposal THEN
        IF v_orig_hold_count <> 1 OR v_tentative_count <> 1 OR v_confirmed_count <> 0 THEN
          RAISE EXCEPTION 'Negotiating booking % in status % must have 1 active NegotiationOriginalSlot (S1), 1 active TentativeAlternative (S2), and 0 ConfirmedSlot (found %, %, %)',
            v_booking_id, v_booking.status, v_orig_hold_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;

        SELECT "creatorId", "startsAt", "endsAt" INTO v_res_orig
        FROM "booking_slot_reservations"
        WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'NegotiationOriginalSlot';
        IF v_res_orig."creatorId" <> v_booking."creatorId"
           OR v_res_orig."startsAt" <> v_booking."requestedStartsAt"
           OR v_res_orig."endsAt" <> v_booking."requestedEndsAt" THEN
          RAISE EXCEPTION 'Booking % NegotiationOriginalSlot reservation does not match requested slot or creator', v_booking_id
            USING ERRCODE = 'check_violation';
        END IF;

        SELECT "creatorId", "startsAt", "endsAt" INTO v_res_tentative
        FROM "booking_slot_reservations"
        WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'TentativeAlternative';
        IF v_res_tentative."creatorId" <> v_booking."creatorId"
           OR v_res_tentative."startsAt" <> v_booking."alternativeStartsAt"
           OR v_res_tentative."endsAt" <> v_booking."alternativeEndsAt" THEN
          RAISE EXCEPTION 'Booking % TentativeAlternative reservation does not match proposed alternative slot or creator', v_booking_id
            USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_orig_hold_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 0 THEN
          RAISE EXCEPTION 'Unconfirmed booking % in status % without active proposal must have 0 active reservations (found %, %, %)',
            v_booking_id, v_booking.status, v_orig_hold_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;

    WHEN 'Confirmed' THEN
      IF v_booking."confirmedStartsAt" IS NULL OR v_booking."confirmedEndsAt" IS NULL THEN
        RAISE EXCEPTION 'Booking % in Confirmed must have non-null confirmedStartsAt and confirmedEndsAt', v_booking_id
          USING ERRCODE = 'check_violation';
      END IF;

      IF v_is_active_proposal THEN
        IF v_orig_hold_count <> 0 OR v_tentative_count <> 1 OR v_confirmed_count <> 1 THEN
          RAISE EXCEPTION 'Negotiating Confirmed booking % must have 0 NegotiationOriginalSlot, 1 TentativeAlternative, and 1 ConfirmedSlot (found %, %, %)',
            v_booking_id, v_orig_hold_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
        SELECT "creatorId", "startsAt", "endsAt" INTO v_res_tentative
        FROM "booking_slot_reservations"
        WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'TentativeAlternative';
        IF v_res_tentative."creatorId" <> v_booking."creatorId"
           OR v_res_tentative."startsAt" <> v_booking."alternativeStartsAt"
           OR v_res_tentative."endsAt" <> v_booking."alternativeEndsAt" THEN
          RAISE EXCEPTION 'Confirmed booking % TentativeAlternative reservation does not match proposed alternative slot or creator', v_booking_id
            USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_orig_hold_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 1 THEN
          RAISE EXCEPTION 'Booking % in Confirmed must have 1 active ConfirmedSlot and 0 S1/S2 holds (found %, %, %)',
            v_booking_id, v_orig_hold_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;

      SELECT "creatorId", "startsAt", "endsAt" INTO v_res_confirmed
      FROM "booking_slot_reservations"
      WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'ConfirmedSlot';
      IF v_res_confirmed."creatorId" <> v_booking."creatorId"
         OR v_res_confirmed."startsAt" <> v_booking."confirmedStartsAt"
         OR v_res_confirmed."endsAt" <> v_booking."confirmedEndsAt" THEN
        RAISE EXCEPTION 'Booking % ConfirmedSlot reservation does not match confirmed appointment or creator', v_booking_id
          USING ERRCODE = 'check_violation';
      END IF;

    WHEN 'DeclinedByCreator', 'CancelledByClient', 'CancelledByCreator' THEN
      IF v_is_active_proposal THEN
        RAISE EXCEPTION 'Terminal booking % in status % cannot keep proposalStatus = Pending', v_booking_id, v_booking.status
          USING ERRCODE = 'check_violation';
      END IF;
      IF v_orig_hold_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 0 THEN
        RAISE EXCEPTION 'Terminal booking % in status % must have 0 active reservations (found %, %, %)',
          v_booking_id, v_booking.status, v_orig_hold_count, v_tentative_count, v_confirmed_count
          USING ERRCODE = 'check_violation';
      END IF;

    ELSE
      RAISE EXCEPTION 'Unhandled BookingStatus % for booking %', v_booking.status, v_booking_id
        USING ERRCODE = 'check_violation';
  END CASE;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS "trg_assert_booking_cardinality_bookings" ON "bookings";
CREATE CONSTRAINT TRIGGER "trg_assert_booking_cardinality_bookings"
  AFTER INSERT OR UPDATE ON "bookings"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_booking_cardinality();

DROP TRIGGER IF EXISTS "trg_assert_booking_cardinality_reservations" ON "booking_slot_reservations";
CREATE CONSTRAINT TRIGGER "trg_assert_booking_cardinality_reservations"
  AFTER INSERT OR UPDATE OR DELETE ON "booking_slot_reservations"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.fn_assert_booking_cardinality();

-- Re-verify Booking triggers exist cleanly
DROP TRIGGER IF EXISTS "trg_prevent_reservation_booking_reassignment" ON "booking_slot_reservations";
CREATE TRIGGER "trg_prevent_reservation_booking_reassignment"
  BEFORE UPDATE OF "bookingId" ON "booking_slot_reservations"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_reservation_booking_reassignment();

DROP TRIGGER IF EXISTS "trg_prevent_booking_history_update" ON "booking_history";
CREATE TRIGGER "trg_prevent_booking_history_update"
  BEFORE UPDATE ON "booking_history"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_booking_history_mutation();

DROP TRIGGER IF EXISTS "trg_prevent_booking_history_delete" ON "booking_history";
CREATE TRIGGER "trg_prevent_booking_history_delete"
  BEFORE DELETE ON "booking_history"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_booking_history_mutation();

-- ---------------------------------------------------------------------------
-- 5. Marketplace, Promotions & Khalti Payment Integrity
-- ---------------------------------------------------------------------------
SELECT pg_temp.replace_check('marketplace_products', 'marketplace_products_price_non_negative_check', '"priceInMinorUnits" >= 0');
SELECT pg_temp.replace_check('marketplace_inquiries', 'marketplace_inquiries_no_self_inquiry_check', '"sellerId" <> "buyerId"');
SELECT pg_temp.replace_check('marketplace_inquiries', 'marketplace_inquiries_non_empty_message_check', 'length(trim("message")) > 0');

SELECT pg_temp.replace_check('promotion_packages', 'promotion_packages_config_check', '
  ("durationHours" IS NULL OR "durationHours" > 0)
  AND ("priceInMinorUnits" IS NULL OR "priceInMinorUnits" >= 0)
');

SELECT pg_temp.replace_check('promotions', 'promotions_target_exclusivity_check', '
  (
    ("targetType" = ''Project''::"PromotionTargetType" AND "projectId" = "targetId" AND "postId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL)
    OR ("targetType" = ''Post''::"PromotionTargetType" AND "postId" = "targetId" AND "projectId" IS NULL AND "serviceId" IS NULL AND "productId" IS NULL)
    OR ("targetType" = ''Service''::"PromotionTargetType" AND "serviceId" = "targetId" AND "projectId" IS NULL AND "postId" IS NULL AND "productId" IS NULL)
    OR ("targetType" = ''Product''::"PromotionTargetType" AND "productId" = "targetId" AND "projectId" IS NULL AND "postId" IS NULL AND "serviceId" IS NULL)
  )
');

SELECT pg_temp.replace_check('promotions', 'promotions_window_check', '
  (
    ("startsAt" IS NULL AND "endsAt" IS NULL)
    OR ("startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "startsAt" < "endsAt")
  )
  AND (
    "status" <> ''Active''::"PromotionStatus"
    OR ("startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "activatedAt" IS NOT NULL)
  )
');

SELECT pg_temp.replace_check('khalti_payments', 'khalti_payments_amount_positive_check', '"amountInPaisa" > 0');
SELECT pg_temp.replace_check('khalti_payments', 'khalti_payments_verified_check', '
  "status" <> ''Completed''::"KhaltiPaymentStatus"
  OR ("verifiedAt" IS NOT NULL AND "khaltiTransactionId" IS NOT NULL)
');

-- ---------------------------------------------------------------------------
-- 6. Audit Log & Message History / Project Archive Immutability Triggers
-- ---------------------------------------------------------------------------
SELECT pg_temp.replace_check('audit_logs', 'audit_logs_inspection_justification_check', '
  "action" NOT ILIKE ''%INSPECT%''
  OR (
    ("relatedReportId" IS NOT NULL OR ("investigationRef" IS NOT NULL AND length(trim("investigationRef")) > 0))
    AND "justification" IS NOT NULL
    AND length(trim("justification")) > 0
  )
');

CREATE OR REPLACE FUNCTION public.fn_prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is strictly append-only; % operations are forbidden', TG_OP
    USING ERRCODE = 'feature_not_supported';
END;
$$;

DROP TRIGGER IF EXISTS "trg_prevent_audit_log_update" ON "audit_logs";
CREATE TRIGGER "trg_prevent_audit_log_update"
  BEFORE UPDATE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS "trg_prevent_audit_log_delete" ON "audit_logs";
CREATE TRIGGER "trg_prevent_audit_log_delete"
  BEFORE DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_audit_log_mutation();

-- Protect conversation message history against hard deletion or silent content tampering (DEC-013, BR-MSG-002).
-- Moderation hiding via isModeratedHidden & moderatedAt remains allowed.
CREATE OR REPLACE FUNCTION public.fn_protect_message_history()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% message history cannot be hard-deleted; use moderation hiding flags instead', TG_TABLE_NAME
      USING ERRCODE = 'feature_not_supported';
  END IF;

  IF TG_TABLE_NAME = 'booking_messages' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW."bookingId" IS DISTINCT FROM OLD."bookingId"
       OR NEW."senderId" IS DISTINCT FROM OLD."senderId"
       OR NEW."senderRole" IS DISTINCT FROM OLD."senderRole"
       OR NEW.content IS DISTINCT FROM OLD.content
       OR NEW."attachmentUrl" IS DISTINCT FROM OLD."attachmentUrl"
       OR NEW."attachmentType" IS DISTINCT FROM OLD."attachmentType"
       OR NEW."attachmentCaption" IS DISTINCT FROM OLD."attachmentCaption"
       OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
      RAISE EXCEPTION 'booking_messages content and attribution are immutable; only moderation flags may be updated'
        USING ERRCODE = 'feature_not_supported';
    END IF;
  ELSIF TG_TABLE_NAME = 'idea_messages' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW."conversationId" IS DISTINCT FROM OLD."conversationId"
       OR NEW."senderId" IS DISTINCT FROM OLD."senderId"
       OR NEW.content IS DISTINCT FROM OLD.content
       OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
      RAISE EXCEPTION 'idea_messages content and attribution are immutable; only moderation flags may be updated'
        USING ERRCODE = 'feature_not_supported';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_protect_booking_messages" ON "booking_messages";
CREATE TRIGGER "trg_protect_booking_messages"
  BEFORE UPDATE OR DELETE ON "booking_messages"
  FOR EACH ROW EXECUTE FUNCTION public.fn_protect_message_history();

DROP TRIGGER IF EXISTS "trg_protect_idea_messages" ON "idea_messages";
CREATE TRIGGER "trg_protect_idea_messages"
  BEFORE UPDATE OR DELETE ON "idea_messages"
  FOR EACH ROW EXECUTE FUNCTION public.fn_protect_message_history();

CREATE OR REPLACE FUNCTION public.fn_prevent_idea_conversation_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'idea_conversations cannot be hard-deleted to preserve collaboration message history'
    USING ERRCODE = 'feature_not_supported';
END;
$$;

DROP TRIGGER IF EXISTS "trg_prevent_idea_conversation_delete" ON "idea_conversations";
CREATE TRIGGER "trg_prevent_idea_conversation_delete"
  BEFORE DELETE ON "idea_conversations"
  FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_idea_conversation_delete();

-- Protect DEC-021 ProjectDeletionRecord & ProjectContributionRecord from hard deletion
-- while leaving retention/purge schedule policy governed by CL-004.
CREATE OR REPLACE FUNCTION public.fn_protect_project_archive_records()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% archive records are protected against hard deletion pending CL-004 retention policy', TG_TABLE_NAME
    USING ERRCODE = 'feature_not_supported';
END;
$$;

DROP TRIGGER IF EXISTS "trg_prevent_project_deletion_record_delete" ON "project_deletion_records";
CREATE TRIGGER "trg_prevent_project_deletion_record_delete"
  BEFORE DELETE ON "project_deletion_records"
  FOR EACH ROW EXECUTE FUNCTION public.fn_protect_project_archive_records();

DROP TRIGGER IF EXISTS "trg_prevent_project_contribution_record_delete" ON "project_contribution_records";
CREATE TRIGGER "trg_prevent_project_contribution_record_delete"
  BEFORE DELETE ON "project_contribution_records"
  FOR EACH ROW EXECUTE FUNCTION public.fn_protect_project_archive_records();
