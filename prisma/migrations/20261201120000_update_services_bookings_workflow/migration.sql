-- CreativeSpace: Services & Bookings Backend Alignment Migration

-- 1. Extend enums safely
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'BookingSelected';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'Selected';
ALTER TYPE "BookingProposalStatus" ADD VALUE IF NOT EXISTS 'ProposedByCreator';
ALTER TYPE "BookingProposalStatus" ADD VALUE IF NOT EXISTS 'ProposedByClient';

-- 2. Extend creator_services table
ALTER TABLE "creator_services"
  ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS "shortDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "coverUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "coverAlt" TEXT,
  ADD COLUMN IF NOT EXISTS "pricingModel" TEXT NOT NULL DEFAULT 'Fixed price',
  ADD COLUMN IF NOT EXISTS "estimatedDuration" TEXT,
  ADD COLUMN IF NOT EXISTS "availabilityStatus" TEXT NOT NULL DEFAULT 'Available',
  ADD COLUMN IF NOT EXISTS "availabilityDetail" TEXT,
  ADD COLUMN IF NOT EXISTS "sessionFormat" TEXT NOT NULL DEFAULT 'Remote / Async',
  ADD COLUMN IF NOT EXISTS "revisionsIncluded" TEXT NOT NULL DEFAULT '2 revisions included',
  ADD COLUMN IF NOT EXISTS "deliverables" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "availabilitySlots" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. Extend bookings table
ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "proposalActor" "BookingActor",
  ADD COLUMN IF NOT EXISTS "projectTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "projectBrief" TEXT,
  ADD COLUMN IF NOT EXISTS "requestedDeliverables" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "customDeliverableNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "referenceUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "targetDeadline" TEXT,
  ADD COLUMN IF NOT EXISTS "clientName" TEXT,
  ADD COLUMN IF NOT EXISTS "clientEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "clientOrganization" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledDateLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "timeSlotLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "originalDateLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "originalSlotLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "alternativeDateLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "alternativeSlotLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "selectedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMPTZ(3);

-- 4. Create booking_negotiation_entries table
CREATE TABLE IF NOT EXISTS "booking_negotiation_entries" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" "BookingActor" NOT NULL,
  "actorName" TEXT NOT NULL,
  "actorHandle" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "proposedDate" TEXT NOT NULL,
  "proposedSlot" TEXT NOT NULL,
  "startsAt" TIMESTAMPTZ(3),
  "endsAt" TIMESTAMPTZ(3),
  "note" TEXT,
  "expiresAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "booking_negotiation_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "booking_negotiation_entries_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "booking_negotiation_entries_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "booking_negotiation_entries_bookingId_createdAt_idx"
  ON "booking_negotiation_entries" ("bookingId", "createdAt");

-- 5. Create booking_messages table (scoped creator <-> selected/confirmed client messaging)
CREATE TABLE IF NOT EXISTS "booking_messages" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "senderRole" "BookingActor" NOT NULL,
  "content" TEXT NOT NULL,
  "attachmentUrl" TEXT,
  "attachmentType" TEXT,
  "attachmentCaption" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "booking_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "booking_messages_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "booking_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "booking_messages_bookingId_createdAt_idx"
  ON "booking_messages" ("bookingId", "createdAt");

-- 6. Update deferred cardinality trigger so:
-- - PendingReview & Selected do NOT reserve slots unless actively negotiating (PrimaryRequest S1 + TentativeAlternative S2)
-- - Multiple clients may request the same unconfirmed slot without contention
-- - Confirmed holds 1 active ConfirmedSlot (and optional TentativeAlternative during confirmed-state reschedule negotiation)
-- - Terminal states hold 0 active reservations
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
        IF v_primary_count <> 1 OR v_tentative_count <> 1 OR v_confirmed_count <> 0 THEN
          RAISE EXCEPTION 'Negotiating booking % in status % must have 1 active PrimaryRequest (S1), 1 active TentativeAlternative (S2), and 0 confirmed (found % primary, % tentative, % confirmed)',
            v_booking_id, v_booking.status, v_primary_count, v_tentative_count, v_confirmed_count
            USING ERRCODE = 'check_violation';
        END IF;
        SELECT "startsAt", "endsAt" INTO v_res_primary
        FROM "booking_slot_reservations"
        WHERE "bookingId" = v_booking_id AND status = 'Active' AND "slotType" = 'PrimaryRequest';
        IF v_res_primary."startsAt" <> v_booking."requestedStartsAt" OR v_res_primary."endsAt" <> v_booking."requestedEndsAt" THEN
          RAISE EXCEPTION 'Booking % PrimaryRequest reservation does not match protected original slot', v_booking_id
            USING ERRCODE = 'check_violation';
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
      IF v_primary_count <> 1 OR v_tentative_count <> 1 OR v_confirmed_count <> 0 THEN
        RAISE EXCEPTION 'Booking % in AlternativeProposed must have 1 active PrimaryRequest, 1 active TentativeAlternative, and 0 confirmed (found % primary, % tentative, % confirmed)',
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
