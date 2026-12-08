-- Allow S1 (PrimaryRequest / ConfirmedSlot) and S2 (TentativeAlternative) of the same booking
-- to overlap during alternative-time negotiation (e.g. shifting 1:00-2:30 PM to 2:00-3:30 PM),
-- while strictly preventing overlapping active reservations across different bookings.

ALTER TABLE "booking_slot_reservations"
DROP CONSTRAINT IF EXISTS "no_overlapping_active_creator_reservations";

CREATE OR REPLACE FUNCTION fn_prevent_overlapping_creator_reservations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status <> 'Active' THEN
    RETURN NEW;
  END IF;

  -- Serialize active reservation checks per creator inside the transaction
  PERFORM pg_advisory_xact_lock(fn_creator_advisory_lock_key(NEW."creatorId"));

  IF EXISTS (
    SELECT 1
    FROM "booking_slot_reservations" other
    WHERE other."creatorId" = NEW."creatorId"
      AND other.status = 'Active'
      AND other.id <> NEW.id
      AND other."bookingId" <> NEW."bookingId"
      AND fn_buffered_reservation_range(other."startsAt", other."endsAt", other."bufferMinutes")
       && fn_buffered_reservation_range(NEW."startsAt", NEW."endsAt", NEW."bufferMinutes")
  ) THEN
    RAISE EXCEPTION 'Creator % already has an overlapping active booking slot reservation', NEW."creatorId"
      USING ERRCODE = 'exclusion_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_overlapping_creator_reservations ON "booking_slot_reservations";
CREATE TRIGGER trg_prevent_overlapping_creator_reservations
BEFORE INSERT OR UPDATE ON "booking_slot_reservations"
FOR EACH ROW
EXECUTE FUNCTION fn_prevent_overlapping_creator_reservations();

-- Update cardinality trigger so competing PendingReview/Selected bookings whose original slot S1
-- is already held by another booking can still hold TentativeAlternative (S2) without requiring
-- a duplicate PrimaryRequest on S1.
CREATE OR REPLACE FUNCTION fn_assert_booking_cardinality()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_booking_id TEXT;
  v_booking RECORD;
  v_primary_count INT;
  v_tentative_count INT;
  v_confirmed_count INT;
  v_res_primary RECORD;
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

  SELECT count(*) INTO v_primary_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'PrimaryRequest';

  SELECT count(*) INTO v_tentative_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'TentativeAlternative';

  SELECT count(*) INTO v_confirmed_count
  FROM "booking_slot_reservations"
  WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'ConfirmedSlot';

  v_is_active_proposal := v_booking."proposalStatus"::text IN ('Proposed', 'ProposedByCreator', 'ProposedByClient');

  CASE v_booking.status::text
    WHEN 'PendingReview', 'Selected' THEN
      IF v_is_active_proposal THEN
        IF v_primary_count > 1 OR v_tentative_count <> 1 OR v_confirmed_count <> 0 THEN
          RAISE EXCEPTION 'Negotiating booking % in status % must have 0 or 1 active PrimaryRequest (S1), 1 active TentativeAlternative (S2), and 0 confirmed (found % primary, % tentative, % confirmed)',
            v_booking_id, v_booking.status, v_primary_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
        IF v_primary_count = 1 THEN
          SELECT "startsAt", "endsAt" INTO v_res_primary
          FROM "booking_slot_reservations"
          WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'PrimaryRequest';
          IF v_res_primary."startsAt" <> v_booking."requestedStartsAt" OR v_res_primary."endsAt" <> v_booking."requestedEndsAt" THEN
            RAISE EXCEPTION 'Booking % PrimaryRequest reservation does not match protected original slot', v_booking_id
              USING ERRCODE = 'check_violation';
          END IF;
        END IF;
        SELECT "startsAt", "endsAt" INTO v_res_tentative
        FROM "booking_slot_reservations"
        WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'TentativeAlternative';
        IF v_res_tentative."startsAt" <> v_booking."alternativeStartsAt" OR v_res_tentative."endsAt" <> v_booking."alternativeEndsAt" THEN
          RAISE EXCEPTION 'Booking % TentativeAlternative reservation does not match proposed alternative slot', v_booking_id
            USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_primary_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 0 THEN
          RAISE EXCEPTION 'Unconfirmed booking % in status % without active proposal must have 0 active reservations (found % primary, % tentative, % confirmed)',
            v_booking_id, v_booking.status, v_primary_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;

    WHEN 'AlternativeProposed' THEN
      IF v_primary_count > 1 OR v_tentative_count <> 1 OR v_confirmed_count <> 0 THEN
        RAISE EXCEPTION 'Booking % in AlternativeProposed must have 0 or 1 active PrimaryRequest, 1 active TentativeAlternative, and 0 confirmed (found % primary, % tentative, % confirmed)',
          v_booking_id, v_primary_count, v_tentative_count, v_confirmed_count
          USING ERRCODE = 'check_violation';
      END IF;

    WHEN 'Confirmed' THEN
      IF v_booking."confirmedStartsAt" IS NULL OR v_booking."confirmedEndsAt" IS NULL THEN
        RAISE EXCEPTION 'Booking % in Confirmed must have non-null confirmedStartsAt and confirmedEndsAt', v_booking_id
          USING ERRCODE = 'check_violation';
      END IF;
      IF v_is_active_proposal THEN
        IF v_primary_count <> 0 OR v_tentative_count <> 1 OR v_confirmed_count <> 1 THEN
          RAISE EXCEPTION 'Negotiating Confirmed booking % must have 0 primary, 1 tentative, and 1 confirmed reservation (found % primary, % tentative, % confirmed)',
            v_booking_id, v_primary_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
      ELSE
        IF v_primary_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 1 THEN
          RAISE EXCEPTION 'Booking % in Confirmed must have 1 active ConfirmedSlot and 0 primary/tentative (found % primary, % tentative, % confirmed)',
            v_booking_id, v_primary_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
      SELECT "startsAt", "endsAt" INTO v_res_confirmed
      FROM "booking_slot_reservations"
      WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'ConfirmedSlot';
      IF v_res_confirmed."startsAt" <> v_booking."confirmedStartsAt" OR v_res_confirmed."endsAt" <> v_booking."confirmedEndsAt" THEN
        RAISE EXCEPTION 'Booking % ConfirmedSlot reservation does not match confirmed appointment', v_booking_id
          USING ERRCODE = 'check_violation';
      END IF;

    WHEN 'Completed' THEN
      IF v_primary_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 0 THEN
        RAISE EXCEPTION 'Booking % in Completed must have 0 active reservations (found % primary, % tentative, % confirmed)',
          v_booking_id, v_primary_count, v_tentative_count, v_confirmed_count
          USING ERRCODE = 'check_violation';
      END IF;
      IF v_booking."confirmedStartsAt" IS NULL OR v_booking."confirmedEndsAt" IS NULL THEN
        RAISE EXCEPTION 'Booking % in Completed must retain non-null confirmedStartsAt and confirmedEndsAt', v_booking_id
          USING ERRCODE = 'check_violation';
      END IF;

    ELSE
      IF v_primary_count <> 0 OR v_tentative_count <> 0 OR v_confirmed_count <> 0 THEN
        RAISE EXCEPTION 'Terminal booking % in status % must have 0 active reservations (found % primary, % tentative, % confirmed)',
          v_booking_id, v_booking.status, v_primary_count, v_tentative_count, v_confirmed_count
          USING ERRCODE = 'check_violation';
      END IF;
  END CASE;

  RETURN NULL;
END;
$$;
