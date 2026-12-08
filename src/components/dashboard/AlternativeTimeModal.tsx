"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Info,
  X,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import {
  PRESET_BOOKING_TIME_SLOTS,
  buildBookingTimeSlotLabel,
  buildTimeRangeLabel,
  computeUtcSlotInterval,
  getDateConfirmedAvailability,
  isSlotConfirmedUnavailable,
  resolveVisibleBookingTimeSlots,
  type BookingTimeSlotOption,
  type ConfirmedSlotWindow,
} from "@/lib/service-slots";
import { getStoredBookings, type UnifiedBookingItem } from "@/lib/bookingStore";
import { BookingAvailabilityCalendar } from "@/components/bookings/BookingAvailabilityCalendar";

export interface AlternativeProposalResult {
  ok: boolean;
  error?: string;
}

interface AlternativeTimeModalProps {
  booking: UnifiedBookingItem | null;
  actorRole: "creator" | "client";
  isOpen: boolean;
  onClose: () => void;
  onSubmitProposal: (
    bookingId: string,
    proposedDate: string,
    proposedSlot: string,
    note?: string,
    actorRole?: "creator" | "client"
  ) => Promise<AlternativeProposalResult | void> | AlternativeProposalResult | void;
}

const CUSTOM_SLOT_ID = "__custom_slot__";

function toLocalYmd(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AlternativeTimeModal({
  booking,
  actorRole,
  isOpen,
  onClose,
  onSubmitProposal,
}: AlternativeTimeModalProps) {
  const titleId = useId();

  const minDateString = toLocalYmd(new Date());
  const defaultTomorrowString = toLocalYmd(
    new Date(Date.now() + 24 * 60 * 60 * 1000)
  );

  const slotOptions: BookingTimeSlotOption[] = useMemo(() => {
    const resolved = resolveVisibleBookingTimeSlots(
      booking?.serviceAvailabilitySlots
    );
    return resolved.length > 0 ? resolved : PRESET_BOOKING_TIME_SLOTS;
  }, [booking?.serviceAvailabilitySlots]);

  const [date, setDate] = useState<string>(defaultTomorrowString);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    slotOptions[0]?.id || PRESET_BOOKING_TIME_SLOTS[0].id
  );
  const [customTitle, setCustomTitle] = useState<string>("Custom Session Window");
  const [customStartTime, setCustomStartTime] = useState<string>("11:00");
  const [customEndTime, setCustomEndTime] = useState<string>("12:30");
  const [note, setNote] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [confirmedSlots, setConfirmedSlots] = useState<ConfirmedSlotWindow[]>([]);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState<boolean>(false);
  const [timing, setTiming] = useState<{ durationMinutes: number; bufferMinutes: number }>({
    durationMinutes: 60,
    bufferMinutes: 0,
  });

  useEffect(() => {
    if (!isOpen || !booking) {
      setConfirmedSlots([]);
      setIsLoadingAvailability(false);
      return;
    }
    const tomorrowStr = toLocalYmd(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const scheduledMatch = booking.scheduledDate?.trim().match(/^\d{4}-\d{2}-\d{2}$/)
      ? booking.scheduledDate.trim()
      : null;
    const nextDefaultDate =
      scheduledMatch && scheduledMatch >= tomorrowStr ? scheduledMatch : tomorrowStr;

    setDate(nextDefaultDate);
    setSelectedSlotId(slotOptions[0]?.id || PRESET_BOOKING_TIME_SLOTS[0].id);
    setCustomTitle("Custom Session Window");
    setCustomStartTime("11:00");
    setCustomEndTime("12:30");
    setNote("");
    setError(null);
    setIsSubmitting(false);

    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const bookingIsUuid = uuidRe.test(booking.id);
    const serviceIsUuid = uuidRe.test(booking.serviceId || "");

    if (!bookingIsUuid && !serviceIsUuid) {
      const localConfirmed: ConfirmedSlotWindow[] = [];
      for (const item of getStoredBookings()) {
        if (item.status !== "Confirmed") continue;
        if (
          item.creatorHandle &&
          booking.creatorHandle &&
          item.creatorHandle.toLowerCase() !== booking.creatorHandle.toLowerCase()
        ) {
          continue;
        }
        const dateCandidate = (item.scheduledDate || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateCandidate)) continue;
        const interval = computeUtcSlotInterval(
          dateCandidate,
          { id: item.serviceId, title: item.timeSlot, timeRange: item.timeSlot },
          60
        );
        if (interval) {
          localConfirmed.push({
            startsAt: new Date(interval.startsAtMs).toISOString(),
            endsAt: new Date(interval.endsAtMs).toISOString(),
            bufferMinutes: 0,
          });
        }
      }
      setConfirmedSlots(localConfirmed);
      setIsLoadingAvailability(false);
      return;
    }

    let cancelled = false;
    setIsLoadingAvailability(true);
    const query = bookingIsUuid
      ? `bookingId=${encodeURIComponent(booking.id)}`
      : `serviceId=${encodeURIComponent(booking.serviceId)}`;

    fetch(`/api/bookings/availability?${query}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.data) return;
        const slots = Array.isArray(json.data.confirmedSlots)
          ? (json.data.confirmedSlots as ConfirmedSlotWindow[])
          : [];
        setConfirmedSlots(slots);
        setTiming({
          durationMinutes:
            typeof json.data.durationMinutes === "number" && json.data.durationMinutes > 0
              ? json.data.durationMinutes
              : 60,
          bufferMinutes:
            typeof json.data.bufferMinutes === "number" && json.data.bufferMinutes >= 0
              ? json.data.bufferMinutes
              : 0,
        });
      })
      .catch(() => {
        // Backend conflict validation still enforces slot safety on submit
      })
      .finally(() => {
        if (!cancelled) setIsLoadingAvailability(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, booking?.id, booking?.serviceId, booking?.scheduledDate, booking?.creatorHandle, slotOptions]);

  const dateAvailability = useMemo(
    () =>
      getDateConfirmedAvailability({
        dateStr: date,
        slots: slotOptions,
        durationMinutes: timing.durationMinutes,
        bufferMinutes: timing.bufferMinutes,
        confirmedSlots,
      }),
    [date, slotOptions, timing.durationMinutes, timing.bufferMinutes, confirmedSlots]
  );

  useEffect(() => {
    if (!isOpen || selectedSlotId === CUSTOM_SLOT_ID) return;
    if (dateAvailability.isFullyBooked) {
      if (selectedSlotId !== "") {
        setSelectedSlotId("");
      }
      return;
    }

    const currentValid =
      Boolean(selectedSlotId) &&
      slotOptions.some((s) => s.id === selectedSlotId) &&
      !dateAvailability.unavailableSlotIds.has(selectedSlotId);

    if (!currentValid) {
      const firstOpen = slotOptions.find(
        (s) => !dateAvailability.unavailableSlotIds.has(s.id)
      );
      if (firstOpen && selectedSlotId !== firstOpen.id) {
        setSelectedSlotId(firstOpen.id);
      }
    }
  }, [isOpen, selectedSlotId, dateAvailability, slotOptions]);

  const customSlotRange = useMemo(
    () => buildTimeRangeLabel(customStartTime, customEndTime),
    [customStartTime, customEndTime]
  );

  const isCustomSlotUnavailable = useMemo(() => {
    if (selectedSlotId !== CUSTOM_SLOT_ID || !customSlotRange || !date) return false;
    return isSlotConfirmedUnavailable({
      dateStr: date,
      slot: {
        id: CUSTOM_SLOT_ID,
        title: customTitle.trim() || "Custom Session Window",
        timeRange: customSlotRange,
      },
      durationMinutes: timing.durationMinutes,
      bufferMinutes: timing.bufferMinutes,
      confirmedSlots,
    });
  }, [
    selectedSlotId,
    customSlotRange,
    customTitle,
    date,
    timing.durationMinutes,
    timing.bufferMinutes,
    confirmedSlots,
  ]);

  if (!isOpen || !booking) return null;

  const isCounterProposal =
    booking.proposalStatus === "ProposedByCreator" ||
    booking.proposalStatus === "ProposedByClient";

  const selectedPresetSlot =
    slotOptions.find((s) => s.id === selectedSlotId) || null;

  const isCurrentSelectionBlocked =
    selectedSlotId === CUSTOM_SLOT_ID
      ? !customSlotRange || isCustomSlotUnavailable
      : !selectedPresetSlot || dateAvailability.unavailableSlotIds.has(selectedPresetSlot.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedDate = date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      setError("Please choose a valid proposed date.");
      return;
    }

    let slotString = "";
    if (selectedSlotId === CUSTOM_SLOT_ID) {
      if (!customSlotRange) {
        setError("End time must be later than start time for a custom slot.");
        return;
      }
      if (isCustomSlotUnavailable) {
        setError(
          "This custom time window conflicts with an already confirmed booking on this date."
        );
        return;
      }
      slotString = buildBookingTimeSlotLabel({
        title: customTitle.trim() || "Custom Session Window",
        timeRange: customSlotRange,
      });
    } else {
      if (!selectedPresetSlot || dateAvailability.unavailableSlotIds.has(selectedPresetSlot.id)) {
        setError(
          dateAvailability.isFullyBooked
            ? "All scheduled slots on this date already have confirmed bookings. Choose another date or a custom open window."
            : "This time slot is already confirmed and unavailable. Please select an available slot."
        );
        return;
      }
      slotString = buildBookingTimeSlotLabel(selectedPresetSlot);
    }

    if (!slotString || slotString.trim().length < 2) {
      setError("Please select a proposed time slot.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await onSubmitProposal(
        booking.id,
        trimmedDate,
        slotString,
        note.trim() || undefined,
        actorRole
      );
      if (result && typeof result === "object" && result.ok === false) {
        setError(
          result.error || "Could not send alternative proposal. Please check your selected time."
        );
        return;
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send alternative proposal. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const recipientLabel =
    actorRole === "creator" ? booking.clientName : booking.creatorName;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-[#282B2A]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#203B35]/10 pb-3.5">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
              <CelestialSpark className="h-3 w-3 text-[#9DB5A5]" />
              <span>
                {isCounterProposal
                  ? "Submit Counterproposal"
                  : "Propose Alternative Slot"}
              </span>
            </div>
            <h3
              id={titleId}
              className="mt-1 font-serif text-xl sm:text-2xl text-[#203B35]"
            >
              {isCounterProposal
                ? "Propose Counter-Time"
                : "Suggest Alternative Date & Time"}
            </h3>
            <p className="mt-0.5 text-xs text-[#5D635F]">
              Propose an alternative slot to <strong>{recipientLabel}</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-full text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Current Original Slot vs Active Proposal */}
        <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-[#5D635F] shrink-0">
              Original Slot (S1 · Protected)
            </span>
            <span className="font-medium text-[#203B35] text-right">
              {booking.originalDate} · {booking.originalSlot}
            </span>
          </div>

          {booking.proposedAlternativeDate && (
            <div className="flex items-center justify-between gap-2 border-t border-[#203B35]/10 pt-2 text-[#8E5A1C]">
              <span className="font-mono text-[10px] uppercase shrink-0">
                Current Alternative (S2 · Replaced on Submit)
              </span>
              <span className="font-medium text-right">
                {booking.proposedAlternativeDate} ·{" "}
                {booking.proposedAlternativeSlot}
              </span>
            </div>
          )}
        </div>

        {/* Proposal Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Date Picker */}
          <div className="space-y-1.5">
            <label
              htmlFor="alt-date-picker"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
            >
              Proposed New Date
            </label>
            <BookingAvailabilityCalendar
              id="alt-date-picker"
              value={date}
              onChange={(nextDate) => {
                setDate(nextDate);
                if (error) setError(null);
              }}
              minDate={minDateString}
              slots={slotOptions}
              durationMinutes={timing.durationMinutes}
              bufferMinutes={timing.bufferMinutes}
              confirmedSlots={confirmedSlots}
              isLoading={isLoadingAvailability}
              compact
            />
          </div>

          {/* Time Slot Cards */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]">
              Proposed Time Slot
            </label>
            {dateAvailability.isFullyBooked && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#ae361c]/35 bg-[#ae361c]/10 p-2.5 text-xs text-[#ae361c]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  All scheduled slots on this date already have confirmed bookings. Choose another date in the calendar or propose an open Custom Time Window.
                </span>
              </div>
            )}
            <div className="space-y-2">
              {slotOptions.map((slot) => {
                const isUnavailable = dateAvailability.unavailableSlotIds.has(slot.id);
                const isSelected = !isUnavailable && selectedSlotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={isUnavailable}
                    aria-disabled={isUnavailable}
                    onClick={() => {
                      if (isUnavailable) return;
                      setSelectedSlotId(slot.id);
                      if (error) setError(null);
                    }}
                    className={`w-full text-left rounded-xl border p-3 transition-all select-none ${
                      isUnavailable
                        ? "cursor-not-allowed border-[#ae361c]/25 bg-[#ae361c]/[0.05] opacity-75"
                        : isSelected
                        ? "cursor-pointer border-[#203B35] bg-[#9DB5A5]/15 ring-1 ring-[#203B35]"
                        : "cursor-pointer border-[#203B35]/15 bg-[#F6F3EB]/70 hover:bg-[#F6F3EB]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span
                          className={`font-serif text-sm font-medium ${
                            isUnavailable ? "text-[#5D635F] line-through" : "text-[#203B35]"
                          }`}
                        >
                          {slot.title}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-[#5D635F]">
                          {slot.timeRange}
                        </span>
                      </div>
                      {isUnavailable ? (
                        <span className="text-[10px] font-mono rounded-full bg-[#ae361c]/15 px-2 py-0.5 border border-[#ae361c]/35 text-[#ae361c] font-semibold shrink-0">
                          Unavailable · Booked
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono rounded-full bg-[#FAF8F3] px-2 py-0.5 border border-[#203B35]/10 text-[#5D635F] shrink-0">
                          {slot.formatTag}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Custom Time Window Option */}
              <button
                type="button"
                onClick={() => {
                  setSelectedSlotId(CUSTOM_SLOT_ID);
                  if (error) setError(null);
                }}
                className={`w-full text-left cursor-pointer rounded-xl border p-3 transition-all select-none ${
                  selectedSlotId === CUSTOM_SLOT_ID
                    ? "border-[#203B35] bg-[#9DB5A5]/15 ring-1 ring-[#203B35]"
                    : "border-[#203B35]/15 bg-[#F6F3EB]/70 hover:bg-[#F6F3EB]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-serif text-sm font-medium text-[#203B35]">
                      Custom Time Window
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-[#5D635F]">
                      {buildTimeRangeLabel(customStartTime, customEndTime) || "Set start & end"}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono rounded-full bg-[#FAF8F3] px-2 py-0.5 border border-[#203B35]/10 text-[#5D635F] shrink-0">
                    Custom
                  </span>
                </div>
              </button>

              {selectedSlotId === CUSTOM_SLOT_ID && (
                <div className="rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] p-3 space-y-2.5">
                  <div>
                    <label
                      htmlFor="alt-custom-title"
                      className="block font-mono text-[10px] uppercase text-[#5D635F] mb-1"
                    >
                      Window Label
                    </label>
                    <input
                      id="alt-custom-title"
                      type="text"
                      maxLength={60}
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Custom Session Window"
                      className="w-full h-9 rounded-lg border border-[#203B35]/20 bg-[#FAF8F3] px-3 text-xs text-[#282B2A] focus:border-[#203B35] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="alt-custom-start"
                        className="block font-mono text-[10px] uppercase text-[#5D635F] mb-1"
                      >
                        Start Time
                      </label>
                      <input
                        id="alt-custom-start"
                        type="time"
                        value={customStartTime}
                        onChange={(e) => {
                          setCustomStartTime(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full h-9 rounded-lg border border-[#203B35]/20 bg-[#FAF8F3] px-2.5 text-xs text-[#282B2A] focus:border-[#203B35] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="alt-custom-end"
                        className="block font-mono text-[10px] uppercase text-[#5D635F] mb-1"
                      >
                        End Time
                      </label>
                      <input
                        id="alt-custom-end"
                        type="time"
                        value={customEndTime}
                        onChange={(e) => {
                          setCustomEndTime(e.target.value);
                          if (error) setError(null);
                        }}
                        className="w-full h-9 rounded-lg border border-[#203B35]/20 bg-[#FAF8F3] px-2.5 text-xs text-[#282B2A] focus:border-[#203B35] focus:outline-none"
                      />
                    </div>
                  </div>
                  {isCustomSlotUnavailable && (
                    <div
                      role="alert"
                      className="flex items-center gap-1.5 rounded-lg border border-[#ae361c]/35 bg-[#ae361c]/10 px-2.5 py-2 text-[11.5px] text-[#ae361c]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        This custom time window overlaps an already confirmed booking on this date.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Note to the other party */}
          <div className="space-y-1.5">
            <label
              htmlFor="alt-note"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
            >
              Note / Explanation to {recipientLabel} (Optional)
            </label>
            <textarea
              id="alt-note"
              rows={3}
              placeholder="Share why this time works better or propose specific scheduling preferences..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB]/90 p-3 text-xs text-[#282B2A] focus:bg-[#FAF8F3] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#9DB5A5]/40"
            />
          </div>

          {/* Operational Negotiation Rule Notice */}
          <div className="rounded-xl border border-[#9DB5A5]/60 bg-[#9DB5A5]/15 p-3 text-[12px] text-[#203B35] space-y-1">
            <div className="flex items-center gap-1.5 font-medium">
              <Info className="h-3.5 w-3.5" />
              <span>Negotiation Concurrency Rules</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#282B2A]/85">
              Submitting this proposal will immediately release any previously
              superseded alternative slot. The new proposed slot and original
              slot (S1) are held simultaneously. A strict 24-hour response
              countdown resets for {recipientLabel}.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#ae361c]/30 bg-[#ae361c]/10 p-3 text-xs text-[#ae361c]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#203B35]/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:text-[#203B35] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isCurrentSelectionBlocked}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>
                {isSubmitting ? "Sending Proposal..." : "Send Alternative Proposal"}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#9DB5A5]" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
