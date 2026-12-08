"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Info,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { CelestialSpark, CreativeSpaceMark } from "@/components/landing/CreativeSpaceBrand";
import {
  formatServicePrice,
  type ProfileServiceItem,
} from "@/data/mockProfiles";
import {
  getStoredBookings,
  saveStoredBookings,
  isSlotHeldInNegotiation,
  type UnifiedBookingItem,
} from "@/lib/bookingStore";
import {
  PRESET_BOOKING_TIME_SLOTS,
  buildBookingTimeSlotLabel,
  computeUtcSlotInterval,
  getDateConfirmedAvailability,
  resolveSlotStartMinutes,
  resolveVisibleBookingTimeSlots,
  type BookingTimeSlotOption,
  type ConfirmedSlotWindow,
} from "@/lib/service-slots";
import { BookingAvailabilityCalendar } from "@/components/bookings/BookingAvailabilityCalendar";

export type BookingSubStep = "schedule" | "requirements" | "review" | "confirmed";

export type { BookingTimeSlotOption };
export const BOOKING_TIME_SLOTS: BookingTimeSlotOption[] = PRESET_BOOKING_TIME_SLOTS;

export interface BookingFormData {
  preferredDate: string;
  timeSlotId: string;
  timezone: string;
  clientName: string;
  clientEmail: string;
  clientOrganization: string;
  clientHandle: string;
  projectTitle: string;
  projectBrief: string;
  selectedDeliverables: string[];
  customDeliverableNotes: string;
  referenceUrl: string;
  targetDeadline: string;
  additionalNotes: string;
  acceptedTerms: boolean;
}

export interface ClientBookingRequestFlowProps {
  service: ProfileServiceItem;
  providerName: string;
  providerUsername: string;
  onCancel: () => void;
  onComplete: () => void;
  onViewServiceDetails: () => void;
}

/** Parse notice hours from numeric service metadata or human label */
export function resolveMinNoticeHours(
  minNoticeText: string,
  minNoticeHours?: number
): number {
  if (typeof minNoticeHours === "number" && Number.isFinite(minNoticeHours) && minNoticeHours >= 0) {
    return minNoticeHours;
  }
  const lower = (minNoticeText || "").toLowerCase();
  if (lower.includes("same day")) return 0;
  const hourMatch = lower.match(/(\d+)\s*(?:hours?|hrs?)/);
  if (hourMatch) return Number(hourMatch[1]);
  const dayMatch = lower.match(/(\d+)\s*days?/);
  if (dayMatch) return Number(dayMatch[1]) * 24;
  const weekMatch = lower.match(/(\d+)\s*weeks?/);
  if (weekMatch) return Number(weekMatch[1]) * 7 * 24;
  return 24;
}

/** Match backend resolveSlotWindow start time in UTC ms for a YYYY-MM-DD date + slot */
function computeUtcSlotStartMs(
  dateStr: string,
  slot: Pick<BookingTimeSlotOption, "id" | "timeRange" | "title">
): number | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const startMin = resolveSlotStartMinutes(slot);
  return Date.UTC(year, month, day, 0, startMin, 0, 0);
}

/** Normalize optional URL so links without protocol prepend https:// cleanly */
function normalizeOptionalHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Helper to parse creator min notice and compute earliest selectable date */
export function calculateMinBookingDate(
  minNoticeText: string,
  minNoticeHours?: number
): {
  minDateString: string;
  minNoticeDays: number;
  minNoticeHours: number;
} {
  const hours = resolveMinNoticeHours(minNoticeText, minNoticeHours);
  const daysToAdd = hours <= 0 ? 0 : Math.ceil(hours / 24);
  const earliestInstant = new Date(Date.now() + hours * 3600 * 1000);
  const year = earliestInstant.getUTCFullYear();
  const month = String(earliestInstant.getUTCMonth() + 1).padStart(2, "0");
  const day = String(earliestInstant.getUTCDate()).padStart(2, "0");

  return {
    minDateString: `${year}-${month}-${day}`,
    minNoticeDays: daysToAdd,
    minNoticeHours: hours,
  };
}

/** Helper to add days to a date string */
export function addDaysToDateString(baseDateString: string, daysToAdd: number): string {
  const [y, m, d] = baseDateString.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + daysToAdd);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Format date string into human friendly format e.g. "Thursday, Dec 3, 2026" */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ClientBookingRequestFlow({
  service,
  providerName,
  providerUsername,
  onCancel,
  onComplete,
  onViewServiceDetails,
}: ClientBookingRequestFlowProps) {
  const scheduleFormId = useId();
  const requirementsFormId = useId();
  const reviewFormId = useId();

  const {
    minDateString,
    minNoticeDays,
    minNoticeHours,
  } = useMemo(
    () => calculateMinBookingDate(service.minNotice, service.minNoticeHours),
    [service.minNotice, service.minNoticeHours]
  );

  const maxAdvanceDays = useMemo(() => {
    return typeof service.maxAdvanceDays === "number" && service.maxAdvanceDays > 0
      ? service.maxAdvanceDays
      : 60;
  }, [service.maxAdvanceDays]);

  const maxDateString = useMemo(() => {
    const limit = new Date(Date.now() + maxAdvanceDays * 24 * 60 * 60 * 1000);
    const y = limit.getUTCFullYear();
    const m = String(limit.getUTCMonth() + 1).padStart(2, "0");
    const d = String(limit.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [maxAdvanceDays]);

  const visibleTimeSlots = useMemo(
    () => resolveVisibleBookingTimeSlots(service.availabilitySlots),
    [service.availabilitySlots]
  );

  const initialSafeDate = useMemo(() => {
    const defaultSlot = visibleTimeSlots[0] || BOOKING_TIME_SLOTS[0];
    const minNeededMs = Date.now() + minNoticeHours * 3600 * 1000 + 60_000;
    const startMs = computeUtcSlotStartMs(minDateString, defaultSlot);
    if (startMs !== null && startMs < minNeededMs) {
      return addDaysToDateString(minDateString, 1);
    }
    return minDateString;
  }, [minDateString, minNoticeHours, visibleTimeSlots]);

  const [step, setStep] = useState<BookingSubStep>("schedule");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [confirmationRef, setConfirmationRef] = useState<string>("");
  const [submitError, setSubmitError] = useState<{ message: string; isAuth?: boolean } | null>(null);
  const [confirmedSlots, setConfirmedSlots] = useState<ConfirmedSlotWindow[]>([]);
  const [isLoadingAvailability, setIsLoadingAvailability] = useState<boolean>(false);
  const [serviceTiming, setServiceTiming] = useState<{
    durationMinutes: number;
    bufferMinutes: number;
  }>({
    durationMinutes:
      typeof service.durationMinutes === "number" && service.durationMinutes > 0
        ? service.durationMinutes
        : 60,
    bufferMinutes:
      typeof service.bufferMinutes === "number" && service.bufferMinutes >= 0
        ? service.bufferMinutes
        : 0,
  });

  useEffect(() => {
    const fallbackDuration =
      typeof service.durationMinutes === "number" && service.durationMinutes > 0
        ? service.durationMinutes
        : 60;
    const fallbackBuffer =
      typeof service.bufferMinutes === "number" && service.bufferMinutes >= 0
        ? service.bufferMinutes
        : 0;
    setServiceTiming({
      durationMinutes: fallbackDuration,
      bufferMinutes: fallbackBuffer,
    });

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        service.id
      );

    if (!isUuid) {
      const localConfirmed: ConfirmedSlotWindow[] = [];
      for (const item of getStoredBookings()) {
        if (item.status !== "Confirmed") continue;
        if (
          item.creatorHandle &&
          providerUsername &&
          item.creatorHandle.toLowerCase() !== providerUsername.toLowerCase()
        ) {
          continue;
        }
        const dateCandidate = (item.scheduledDate || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateCandidate)) continue;
        const interval = computeUtcSlotInterval(
          dateCandidate,
          { id: item.serviceId, title: item.timeSlot, timeRange: item.timeSlot },
          fallbackDuration
        );
        if (interval) {
          localConfirmed.push({
            startsAt: new Date(interval.startsAtMs).toISOString(),
            endsAt: new Date(interval.endsAtMs).toISOString(),
            bufferMinutes: fallbackBuffer,
          });
        }
      }
      setConfirmedSlots(localConfirmed);
      setIsLoadingAvailability(false);
      return;
    }

    let cancelled = false;
    setIsLoadingAvailability(true);
    fetch(`/api/bookings/availability?serviceId=${encodeURIComponent(service.id)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.data) return;
        const slots = Array.isArray(json.data.confirmedSlots)
          ? (json.data.confirmedSlots as ConfirmedSlotWindow[])
          : [];
        setConfirmedSlots(slots);
        if (
          typeof json.data.durationMinutes === "number" ||
          typeof json.data.bufferMinutes === "number"
        ) {
          setServiceTiming({
            durationMinutes:
              typeof json.data.durationMinutes === "number" && json.data.durationMinutes > 0
                ? json.data.durationMinutes
                : fallbackDuration,
            bufferMinutes:
              typeof json.data.bufferMinutes === "number" && json.data.bufferMinutes >= 0
                ? json.data.bufferMinutes
                : fallbackBuffer,
          });
        }
      })
      .catch(() => {
        // Backend validation still guards against confirmed conflicts on submit
      })
      .finally(() => {
        if (!cancelled) setIsLoadingAvailability(false);
      });

    return () => {
      cancelled = true;
    };
  }, [service.id, service.durationMinutes, service.bufferMinutes, providerUsername]);

  // Form State
  const [formData, setFormData] = useState<BookingFormData>(() => ({
    preferredDate: initialSafeDate,
    timeSlotId: (visibleTimeSlots[0] || BOOKING_TIME_SLOTS[0]).id,
    timezone: "UTC",
    clientName: "",
    clientEmail: "",
    clientOrganization: "",
    clientHandle: "",
    projectTitle: "",
    projectBrief: "",
    selectedDeliverables: Array.isArray(service.deliverables) ? [...service.deliverables] : [],
    customDeliverableNotes: "",
    referenceUrl: "",
    targetDeadline: "",
    additionalNotes: "",
    acceptedTerms: false,
  }));

  useEffect(() => {
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detectedTz && detectedTz.length <= 80) {
        setFormData((prev) =>
          prev.timezone === "UTC" ? { ...prev, timezone: detectedTz } : prev
        );
      }
    } catch {
      // keep UTC fallback
    }
  }, []);

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const dateAvailability = useMemo(
    () =>
      getDateConfirmedAvailability({
        dateStr: formData.preferredDate,
        slots: visibleTimeSlots,
        durationMinutes: serviceTiming.durationMinutes,
        bufferMinutes: serviceTiming.bufferMinutes,
        confirmedSlots,
      }),
    [
      formData.preferredDate,
      visibleTimeSlots,
      serviceTiming.durationMinutes,
      serviceTiming.bufferMinutes,
      confirmedSlots,
    ]
  );

  useEffect(() => {
    if (dateAvailability.isFullyBooked) {
      if (formData.timeSlotId !== "") {
        setFormData((prev) => ({ ...prev, timeSlotId: "" }));
      }
      return;
    }

    const currentValid =
      Boolean(formData.timeSlotId) &&
      visibleTimeSlots.some((s) => s.id === formData.timeSlotId) &&
      !dateAvailability.unavailableSlotIds.has(formData.timeSlotId);

    if (!currentValid) {
      const firstOpen = visibleTimeSlots.find(
        (s) => !dateAvailability.unavailableSlotIds.has(s.id)
      );
      if (firstOpen && formData.timeSlotId !== firstOpen.id) {
        setFormData((prev) => ({ ...prev, timeSlotId: firstOpen.id }));
      }
    }
  }, [dateAvailability, visibleTimeSlots, formData.timeSlotId]);

  const selectedSlot = useMemo(() => {
    return visibleTimeSlots.find((s) => s.id === formData.timeSlotId) || null;
  }, [formData.timeSlotId, visibleTimeSlots]);

  const priceDisplay = formatServicePrice(service);

  // Check if selected slot on the preferred date is currently held in an active negotiation
  const isHeldInNegotiation = useMemo(() => {
    if (!selectedSlot) return false;
    return isSlotHeldInNegotiation(
      getStoredBookings(),
      formatDisplayDate(formData.preferredDate),
      selectedSlot.title
    );
  }, [formData.preferredDate, selectedSlot]);

  // Field change handler
  const updateField = <K extends keyof BookingFormData>(
    field: K,
    value: BookingFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (submitError) setSubmitError(null);
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  // Toggle deliverable checkbox
  const toggleDeliverable = (item: string) => {
    setFormData((prev) => {
      const exists = prev.selectedDeliverables.includes(item);
      const nextDeliverables = exists
        ? prev.selectedDeliverables.filter((d) => d !== item)
        : [...prev.selectedDeliverables, item];
      return { ...prev, selectedDeliverables: nextDeliverables };
    });
    if (errors.selectedDeliverables) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.selectedDeliverables;
        return next;
      });
    }
  };

  const toggleAllDeliverables = () => {
    setFormData((prev) => {
      if (prev.selectedDeliverables.length === service.deliverables.length) {
        return { ...prev, selectedDeliverables: [] };
      }
      return { ...prev, selectedDeliverables: [...service.deliverables] };
    });
  };

  // Step 1 Validation
  const validateScheduleStep = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.preferredDate) {
      newErrors.preferredDate = "Please select a preferred date.";
    } else if (formData.preferredDate < minDateString) {
      newErrors.preferredDate = `Please choose a date on or after ${formatDisplayDate(
        minDateString
      )} (${service.minNotice}).`;
    } else if (dateAvailability.isFullyBooked) {
      newErrors.preferredDate =
        "All time slots on this date already have confirmed bookings. Please choose another date.";
    } else if (selectedSlot) {
      const slotStartMs = computeUtcSlotStartMs(
        formData.preferredDate,
        selectedSlot
      );
      const nowMs = Date.now();
      if (slotStartMs !== null) {
        if (slotStartMs <= nowMs) {
          newErrors.preferredDate =
            "Requested booking slot must be in the future. Please choose a later time slot or date.";
        } else if (slotStartMs < nowMs + minNoticeHours * 3600 * 1000) {
          newErrors.preferredDate = `This service requires at least ${minNoticeHours} hours advance notice. Choose a later time slot or the next day.`;
        } else if (slotStartMs > nowMs + maxAdvanceDays * 24 * 3600 * 1000) {
          newErrors.preferredDate = `Bookings can be requested up to ${maxAdvanceDays} days in advance.`;
        }
      }
    }
    if (!selectedSlot) {
      newErrors.timeSlotId = dateAvailability.isFullyBooked
        ? "No time slots remain available on this date."
        : "Please choose an available time slot.";
    } else if (dateAvailability.unavailableSlotIds.has(selectedSlot.id)) {
      newErrors.timeSlotId =
        "This time slot is already confirmed and unavailable. Please select another slot or date.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Step 2 Validation
  const validateRequirementsStep = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.clientName.trim() || formData.clientName.trim().length < 2) {
      newErrors.clientName = "Please provide your full name (at least 2 characters).";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.clientEmail.trim() || !emailRegex.test(formData.clientEmail.trim())) {
      newErrors.clientEmail = "Please enter a valid email address.";
    }

    if (!formData.projectTitle.trim() || formData.projectTitle.trim().length < 3) {
      newErrors.projectTitle = "Please provide a project title or subject.";
    } else if (formData.projectTitle.trim().length > 160) {
      newErrors.projectTitle = "Project title cannot exceed 160 characters.";
    }

    if (!formData.projectBrief.trim() || formData.projectBrief.trim().length < 20) {
      newErrors.projectBrief = `Please share a creative brief with at least 20 characters (${formData.projectBrief.trim().length}/20).`;
    } else if (formData.projectBrief.trim().length > 5000) {
      newErrors.projectBrief = "Project brief cannot exceed 5000 characters.";
    }

    if (
      service.deliverables.length > 0 &&
      formData.selectedDeliverables.length === 0 &&
      !formData.customDeliverableNotes.trim()
    ) {
      newErrors.selectedDeliverables =
        "Please select at least one deliverable or specify custom notes.";
    }

    if (formData.referenceUrl.trim()) {
      if (normalizeOptionalHttpUrl(formData.referenceUrl) === null) {
        newErrors.referenceUrl = "Please provide a valid URL (e.g. https://...).";
      }
    }

    if (formData.targetDeadline && formData.preferredDate) {
      if (formData.targetDeadline < formData.preferredDate) {
        newErrors.targetDeadline =
          "Target delivery date cannot be earlier than your requested session date.";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Step 3 Validation
  const validateReviewStep = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.acceptedTerms) {
      newErrors.acceptedTerms =
        "Please acknowledge and agree to CreativeSpace's operational booking terms.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Navigations
  const handleProceedFromSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateScheduleStep()) {
      setStep("requirements");
    }
  };

  const handleProceedFromRequirements = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateRequirementsStep()) {
      setStep("review");
    }
  };

  const handleSubmitBooking = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitError(null);
    if (!validateReviewStep()) return;
    if (!selectedSlot || dateAvailability.unavailableSlotIds.has(selectedSlot.id)) {
      setStep("schedule");
      validateScheduleStep();
      return;
    }

    setIsSubmitting(true);
    const isDbService =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        service.id
      );

    const normalizedReferenceUrl =
      normalizeOptionalHttpUrl(formData.referenceUrl) || undefined;
    const sanitizedDeliverables = formData.selectedDeliverables
      .map((item) => item.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 25);
    const trimmedAdditionalNotes = formData.additionalNotes.trim().slice(0, 2000);

    let persistedFromServer: UnifiedBookingItem | null = null;
    if (isDbService) {
      try {
        const res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceId: service.id,
            preferredDate: formData.preferredDate,
            timeSlot: buildBookingTimeSlotLabel(selectedSlot),
            clientTimezone: (formData.timezone || "UTC").slice(0, 80),
            clientName: formData.clientName.trim().slice(0, 120) || "Client",
            clientEmail: formData.clientEmail.trim() || undefined,
            clientOrganization:
              formData.clientOrganization.trim().slice(0, 160) || undefined,
            projectTitle: formData.projectTitle.trim().slice(0, 160),
            projectBrief: formData.projectBrief.trim().slice(0, 5000),
            additionalNotes: trimmedAdditionalNotes || undefined,
            requestedDeliverables: sanitizedDeliverables,
            customDeliverableNotes:
              formData.customDeliverableNotes.trim().slice(0, 2000) || undefined,
            referenceUrl: normalizedReferenceUrl,
            targetDeadline: formData.targetDeadline || undefined,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          const message =
            res.status === 401
              ? "Please sign in to submit a booking request."
              : json?.error?.message ||
                "Could not submit booking request. Please verify your details and time slot.";
          setSubmitError({ message, isAuth: res.status === 401 });
          setIsSubmitting(false);
          return;
        }
        if (json?.data?.booking) {
          persistedFromServer = {
            ...json.data.booking,
            direction: "outgoing",
          } as UnifiedBookingItem;
        }
      } catch {
        setSubmitError({
          message: "Network error submitting booking request. Please try again.",
        });
        setIsSubmitting(false);
        return;
      }
    } else {
      await new Promise((res) => setTimeout(res, 400));
    }

    const generatedCode = `BK-${new Date().getFullYear()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    setConfirmationRef(persistedFromServer?.id || generatedCode);

    // Persist new booking to unified booking store so it appears in My Requests
    try {
      const currentBookings = getStoredBookings();
      const fallbackBooking: UnifiedBookingItem = {
        id: generatedCode,
        direction: "outgoing",
        creatorName: providerName,
        creatorHandle: providerUsername,
        creatorAvatarTone: "#3B4A44",
        clientName: formData.clientName.trim() || "Client",
        clientHandle: formData.clientHandle.trim() || "client",
        clientRole: formData.clientOrganization.trim() || "Client",
        clientInitials:
          formData.clientName.trim().slice(0, 2).toUpperCase() || "CL",
        clientAvatarTone: "#203B35",
        clientAvatarAccent: "#C8BDE0",
        clientEmail: formData.clientEmail.trim(),
        serviceId: service.id,
        serviceTitle: service.title,
        serviceCategory: service.category,
        priceAmount: service.priceAmount,
        currency: service.currency || "USD",
        deliverables: formData.selectedDeliverables,
        sessionFormat: service.sessionFormat,
        status: "Pending",
        dateRequested: "Just now",
        scheduledDate: formatDisplayDate(formData.preferredDate),
        timeSlot: buildBookingTimeSlotLabel(selectedSlot),
        originalDate: formatDisplayDate(formData.preferredDate),
        originalSlot: buildBookingTimeSlotLabel(selectedSlot),
        clientNote: formData.projectBrief.trim(),
        referenceUrl: formData.referenceUrl.trim() || undefined,
        targetDeadline: formData.targetDeadline
          ? formatDisplayDate(formData.targetDeadline)
          : undefined,
        customDeliverableNotes:
          formData.customDeliverableNotes.trim() || undefined,
        proposalStatus: "None",
        negotiationHistory: [],
        messages: [],
      };
      const finalBooking = persistedFromServer || fallbackBooking;
      saveStoredBookings([finalBooking, ...currentBookings.filter((b) => b.id !== finalBooking.id)]);
    } catch {
      // safe fallback
    }

    setIsSubmitting(false);
    setStep("confirmed");
  };

  const handleCopyRef = async () => {
    if (!confirmationRef) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(confirmationRef);
        setCopiedRef(true);
        setTimeout(() => setCopiedRef(false), 2000);
      }
    } catch {
      // safe fallback
    }
  };

  const handleResetForNewBooking = () => {
    let detectedTz = "UTC";
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && tz.length <= 80) detectedTz = tz;
    } catch {
      // keep UTC
    }
    setFormData({
      preferredDate: initialSafeDate,
      timeSlotId: (visibleTimeSlots[0] || BOOKING_TIME_SLOTS[0]).id,
      timezone: detectedTz,
      clientName: "",
      clientEmail: "",
      clientOrganization: "",
      clientHandle: "",
      projectTitle: "",
      projectBrief: "",
      selectedDeliverables: Array.isArray(service.deliverables) ? [...service.deliverables] : [],
      customDeliverableNotes: "",
      referenceUrl: "",
      targetDeadline: "",
      additionalNotes: "",
      acceptedTerms: false,
    });
    setErrors({});
    setSubmitError(null);
    setStep("schedule");
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#FAF8F3]">
      {/* Interactive Progress Stepper (Visible across schedule, requirements, review) */}
      {step !== "confirmed" && (
        <div className="border-b border-[#203B35]/10 px-5 sm:px-7 py-3.5 bg-[#FAF8F3]">
          <div className="flex items-center justify-between gap-2 max-w-2xl mx-auto">
            {/* Step 1 */}
            <button
              type="button"
              onClick={() => setStep("schedule")}
              className={`flex items-center gap-2 text-left group focus:outline-none ${
                step === "schedule"
                  ? "text-[#203B35] font-semibold"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-mono transition-colors ${
                  step === "schedule"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "bg-[#9DB5A5]/30 text-[#203B35]"
                }`}
              >
                {step !== "schedule" ? <Check className="h-3 w-3" /> : "1"}
              </span>
              <span className="hidden sm:inline text-[12.5px] tracking-tight">
                Date &amp; Time
              </span>
            </button>

            <div className="h-px flex-1 bg-[#203B35]/15 mx-1 sm:mx-2" />

            {/* Step 2 */}
            <button
              type="button"
              onClick={() => {
                if (validateScheduleStep()) setStep("requirements");
              }}
              className={`flex items-center gap-2 text-left group focus:outline-none ${
                step === "requirements"
                  ? "text-[#203B35] font-semibold"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-mono transition-colors ${
                  step === "requirements"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : step === "review"
                    ? "bg-[#9DB5A5]/30 text-[#203B35]"
                    : "bg-[#203B35]/10 text-[#5D635F]"
                }`}
              >
                {step === "review" ? <Check className="h-3 w-3" /> : "2"}
              </span>
              <span className="hidden sm:inline text-[12.5px] tracking-tight">
                Project Scope &amp; Brief
              </span>
            </button>

            <div className="h-px flex-1 bg-[#203B35]/15 mx-1 sm:mx-2" />

            {/* Step 3 */}
            <button
              type="button"
              onClick={() => {
                if (validateScheduleStep() && validateRequirementsStep()) {
                  setStep("review");
                }
              }}
              className={`flex items-center gap-2 text-left group focus:outline-none ${
                step === "review"
                  ? "text-[#203B35] font-semibold"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-mono transition-colors ${
                  step === "review"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "bg-[#203B35]/10 text-[#5D635F]"
                }`}
              >
                3
              </span>
              <span className="hidden sm:inline text-[12.5px] tracking-tight">
                Review &amp; Terms
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
        {/* ====================================================================
         * STEP 1: DATE AND TIME SELECTION
         * ================================================================== */}
        {step === "schedule" && (
          <form
            id={scheduleFormId}
            onSubmit={handleProceedFromSchedule}
            noValidate
            className="space-y-6 max-w-2xl mx-auto"
          >
            {/* Service Summary Banner */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                    {service.category}
                  </span>
                  <span className="text-[#5D635F]">·</span>
                  <span className="text-[12px] text-[#5D635F]">
                    with {providerName}
                  </span>
                </div>
                <h3 className="font-serif text-xl text-[#203B35] mt-0.5">
                  {service.title}
                </h3>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  {service.pricingModel}
                </p>
                <p className="font-serif text-xl font-normal text-[#203B35]">
                  {priceDisplay}
                </p>
              </div>
            </div>

            {/* Date Selection */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <label
                  htmlFor="booking-date"
                  className="block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                >
                  1. Preferred Session or Kickoff Date
                </label>
                <span className="text-[12px] text-[#5D635F] flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#9DB5A5]" />
                  <span>Lead Notice: {service.minNotice}</span>
                </span>
              </div>

              <BookingAvailabilityCalendar
                id="booking-date"
                value={formData.preferredDate}
                onChange={(nextDate) => updateField("preferredDate", nextDate)}
                minDate={minDateString}
                maxDate={maxDateString}
                slots={visibleTimeSlots}
                durationMinutes={serviceTiming.durationMinutes}
                bufferMinutes={serviceTiming.bufferMinutes}
                confirmedSlots={confirmedSlots}
                isLoading={isLoadingAvailability}
                hasError={Boolean(errors.preferredDate)}
                onBlur={() => markTouched("preferredDate")}
              />

              {/* Quick Date Presets */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Quick Pick:
                </span>
                {[
                  { label: `Earliest Available (${minNoticeDays}d)`, dateValue: initialSafeDate },
                  { label: "+1 Week", dateValue: addDaysToDateString(minDateString, 7) },
                  { label: "+2 Weeks", dateValue: addDaysToDateString(minDateString, 14) },
                  { label: "+1 Month", dateValue: addDaysToDateString(minDateString, 30) },
                ]
                  .filter((preset) => preset.dateValue <= maxDateString)
                  .map((preset) => {
                    const presetFull = getDateConfirmedAvailability({
                      dateStr: preset.dateValue,
                      slots: visibleTimeSlots,
                      durationMinutes: serviceTiming.durationMinutes,
                      bufferMinutes: serviceTiming.bufferMinutes,
                      confirmedSlots,
                    }).isFullyBooked;
                    const isActive = formData.preferredDate === preset.dateValue;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => updateField("preferredDate", preset.dateValue)}
                        className={`rounded-full px-3 py-1 text-[11.5px] border transition-colors ${
                          presetFull
                            ? isActive
                              ? "bg-[#ae361c] text-[#FAF8F3] border-[#ae361c] font-medium"
                              : "border-[#ae361c]/45 bg-[#ae361c]/10 text-[#ae361c] hover:bg-[#ae361c]/20"
                            : isActive
                            ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35] font-medium"
                            : "border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A] hover:bg-[#EFECE2]"
                        }`}
                      >
                        {preset.label}
                        {presetFull ? " · Booked" : ""}
                      </button>
                    );
                  })}
              </div>

              {errors.preferredDate && (
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#ae361c]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.preferredDate}</span>
                </p>
              )}
            </div>

            {/* Time Slot Selection */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <label className="block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#203B35]">
                  2. Preferred Time Slot / Window
                </label>
                <span className="font-mono text-[11px] text-[#5D635F]">
                  Est. Session: {service.estimatedDuration}
                </span>
              </div>

              {dateAvailability.isFullyBooked && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#ae361c]/35 bg-[#ae361c]/10 p-3 text-xs text-[#ae361c]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    All time slots on this date already have confirmed bookings. Please choose another date in the calendar above.
                  </span>
                </div>
              )}

              <div
                role="radiogroup"
                aria-label="Available time slots"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                {visibleTimeSlots.map((slot) => {
                  const isUnavailable = dateAvailability.unavailableSlotIds.has(slot.id);
                  const isSelected = !isUnavailable && selectedSlot?.id === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-disabled={isUnavailable}
                      disabled={isUnavailable}
                      onClick={() => {
                        if (isUnavailable) return;
                        updateField("timeSlotId", slot.id);
                      }}
                      className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 select-none ${
                        isUnavailable
                          ? "cursor-not-allowed border-[#ae361c]/25 bg-[#ae361c]/[0.05] opacity-75"
                          : isSelected
                          ? "cursor-pointer border-[#203B35] bg-[#9DB5A5]/15 shadow-sm ring-1 ring-[#203B35]"
                          : "cursor-pointer border-[#203B35]/15 bg-[#F6F3EB]/70 hover:border-[#203B35]/35 hover:bg-[#F6F3EB]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                            <span className="inline-flex rounded-full bg-[#FAF8F3] border border-[#203B35]/10 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#203B35]">
                              {slot.formatTag}
                            </span>
                            {isUnavailable && (
                              <span className="inline-flex items-center rounded-full bg-[#ae361c]/15 border border-[#ae361c]/35 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#ae361c] font-semibold">
                                Unavailable · Booked
                              </span>
                            )}
                          </div>
                          <h4
                            className={`font-serif text-[1.1rem] leading-tight ${
                              isUnavailable ? "text-[#5D635F] line-through" : "text-[#203B35]"
                            }`}
                          >
                            {slot.title}
                          </h4>
                          <p
                            className={`mt-1 text-[13px] font-medium tabular-nums ${
                              isUnavailable ? "text-[#5D635F]" : "text-[#203B35]"
                            }`}
                          >
                            {slot.timeRange}
                          </p>
                        </div>
                        <div
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            isUnavailable
                              ? "border-[#ae361c]/40 bg-[#ae361c]/10 text-[#ae361c]"
                              : isSelected
                              ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                              : "border-[#203B35]/30 bg-[#FAF8F3]"
                          }`}
                        >
                          {isUnavailable ? (
                            <X className="h-3 w-3" />
                          ) : (
                            isSelected && <Check className="h-3 w-3" />
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-[12px] leading-relaxed text-[#5D635F]">
                        {isUnavailable
                          ? "This slot is unavailable because a booking for this time is already confirmed."
                          : slot.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {errors.timeSlotId && (
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#ae361c]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.timeSlotId}</span>
                </p>
              )}
            </div>

            {/* Timezone Preference & Clarity */}
            <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-3.5 flex items-center justify-between text-[12.5px] text-[#5D635F]">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#9DB5A5]" />
                <span>Reference Timezone</span>
              </div>
              <span className="font-mono text-[11.5px] text-[#203B35] font-medium">
                {formData.timezone}
              </span>
            </div>

            {/* Active Negotiation Hold Notice (Requirement 6 / DEC-016) */}
            {isHeldInNegotiation && (
              <div className="rounded-2xl border border-[#E5A93C]/60 bg-[#E5A93C]/20 p-4 text-xs text-[#8E5A1C] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold">
                  <Clock className="h-4 w-4 text-[#8E5A1C]" />
                  <span>Slot In Active Negotiation</span>
                </div>
                <p className="text-[12px] leading-relaxed text-[#8E5A1C]/90">
                  This time slot is temporarily involved in an ongoing booking negotiation. You can still submit your request, and it will enter the creator&apos;s inquiries queue as a pending request without displacing active negotiation holds.
                </p>
              </div>
            )}

            {/* CreativeSpace Platform Booking Rule Callout (Multi-Client Slot Rule) */}
            <div className="rounded-2xl border border-[#9DB5A5]/60 bg-[#9DB5A5]/15 p-4 text-[13px] text-[#203B35] space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <Info className="h-4 w-4 text-[#203B35]" />
                <span>CreativeSpace Multi-Client Booking Policy</span>
              </div>
              <p className="text-[12.5px] text-[#282B2A]/85 leading-relaxed">
                Multiple clients may request this calendar slot. When a creator
                evaluates and selects a client to proceed, other pending
                requests are <strong>not</strong> immediately rejected; they
                remain active until manual confirmation. Alternative times can
                also be negotiated separately if necessary.
              </p>
            </div>
          </form>
        )}

        {/* ====================================================================
         * STEP 2: PROJECT REQUIREMENTS, BRIEF & BOOKING DETAILS
         * ================================================================== */}
        {step === "requirements" && (
          <form
            id={requirementsFormId}
            onSubmit={handleProceedFromRequirements}
            noValidate
            className="space-y-6 max-w-2xl mx-auto"
          >
            {/* Context Badge */}
            <div className="flex items-center justify-between gap-3 text-[12.5px] border-b border-[#203B35]/10 pb-3">
              <div>
                <span className="text-[#5D635F]">Booking Request for: </span>
                <strong className="font-medium text-[#203B35]">
                  {service.title}
                </strong>
              </div>
              <span className="font-mono text-[11.5px] text-[#203B35] bg-[#EFECE2] px-2.5 py-0.5 rounded-full">
                {formatDisplayDate(formData.preferredDate)}
              </span>
            </div>

            {/* Section A: Client Information */}
            <div className="space-y-3.5">
              <h4 className="font-serif text-lg text-[#203B35]">
                Your Contact Information
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-name"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                  >
                    Your Name <span className="text-[#ae361c]">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#9DB5A5]" />
                    <input
                      id="client-name"
                      type="text"
                      placeholder="e.g. Maya Lin"
                      value={formData.clientName}
                      onChange={(e) => updateField("clientName", e.target.value)}
                      onBlur={() => markTouched("clientName")}
                      className={`w-full h-11 rounded-xl border pl-10 pr-4 text-[14px] text-[#282B2A] transition-all bg-[#F6F3EB]/85 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                        errors.clientName
                          ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                          : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                      }`}
                    />
                  </div>
                  {errors.clientName && (
                    <p className="text-[11.5px] text-[#ae361c]">{errors.clientName}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="client-email"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                  >
                    Email Address <span className="text-[#ae361c]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#9DB5A5]" />
                    <input
                      id="client-email"
                      type="email"
                      placeholder="e.g. maya@studiored.com"
                      value={formData.clientEmail}
                      onChange={(e) => updateField("clientEmail", e.target.value)}
                      onBlur={() => markTouched("clientEmail")}
                      className={`w-full h-11 rounded-xl border pl-10 pr-4 text-[14px] text-[#282B2A] transition-all bg-[#F6F3EB]/85 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                        errors.clientEmail
                          ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                          : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                      }`}
                    />
                  </div>
                  {errors.clientEmail && (
                    <p className="text-[11.5px] text-[#ae361c]">{errors.clientEmail}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="client-organization"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                  >
                    Studio / Publication / Brand (Optional)
                  </label>
                  <input
                    id="client-organization"
                    type="text"
                    placeholder="e.g. Studio Red / Harper Press"
                    value={formData.clientOrganization}
                    onChange={(e) =>
                      updateField("clientOrganization", e.target.value)
                    }
                    className="w-full h-11 rounded-xl border border-[#203B35]/20 bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#9DB5A5]/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="client-handle"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                  >
                    Preferred Contact Handle (Optional)
                  </label>
                  <input
                    id="client-handle"
                    type="text"
                    placeholder="e.g. @mayalin_arch or Discord"
                    value={formData.clientHandle}
                    onChange={(e) => updateField("clientHandle", e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#203B35]/20 bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#9DB5A5]/40"
                  />
                </div>
              </div>
            </div>

            {/* Section B: Project Scope & Brief */}
            <div className="space-y-4 pt-2 border-t border-[#203B35]/10">
              <h4 className="font-serif text-lg text-[#203B35]">
                Project Scope &amp; Creative Brief
              </h4>

              <div className="space-y-1.5">
                <label
                  htmlFor="project-title"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                >
                  Project Title / Subject <span className="text-[#ae361c]">*</span>
                </label>
                <input
                  id="project-title"
                  type="text"
                  placeholder="e.g. Editorial botanical cover illustration for autumn issue"
                  value={formData.projectTitle}
                  onChange={(e) => updateField("projectTitle", e.target.value)}
                  onBlur={() => markTouched("projectTitle")}
                  className={`w-full h-11 rounded-xl border px-3.5 text-[14px] text-[#282B2A] transition-all bg-[#F6F3EB]/85 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                    errors.projectTitle
                      ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                      : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                  }`}
                />
                {errors.projectTitle && (
                  <p className="text-[11.5px] text-[#ae361c]">{errors.projectTitle}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="project-brief"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                  >
                    Creative Brief &amp; Objectives <span className="text-[#ae361c]">*</span>
                  </label>
                  <span
                    className={`font-mono text-[10.5px] ${
                      formData.projectBrief.trim().length >= 20
                        ? "text-[#4E9F76]"
                        : "text-[#5D635F]"
                    }`}
                  >
                    {formData.projectBrief.trim().length} / 20 min chars
                  </span>
                </div>
                <textarea
                  id="project-brief"
                  rows={4}
                  placeholder={`Describe your vision, key goals, aesthetic inspiration, and expectations for ${providerName}...`}
                  value={formData.projectBrief}
                  onChange={(e) => updateField("projectBrief", e.target.value)}
                  onBlur={() => markTouched("projectBrief")}
                  className={`w-full rounded-xl border p-3.5 text-[14px] leading-relaxed text-[#282B2A] transition-all bg-[#F6F3EB]/85 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                    errors.projectBrief
                      ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                      : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                  }`}
                />
                {errors.projectBrief && (
                  <p className="text-[11.5px] text-[#ae361c]">{errors.projectBrief}</p>
                )}
              </div>

              {/* Deliverables Checklist */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]">
                    Included Deliverables Needed
                  </label>
                  <button
                    type="button"
                    onClick={toggleAllDeliverables}
                    className="text-[11.5px] text-[#203B35] underline hover:text-[#162A26]"
                  >
                    {formData.selectedDeliverables.length === service.deliverables.length
                      ? "Deselect All"
                      : "Select All"}
                  </button>
                </div>

                <div className="space-y-2 rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] p-3.5">
                  {service.deliverables.length === 0 ? (
                    <p className="text-[12.5px] text-[#5D635F]">
                      No preset deliverables listed for this service. Specify any file or scope requirements below if needed.
                    </p>
                  ) : (
                    service.deliverables.map((item) => {
                      const checked = formData.selectedDeliverables.includes(item);
                      return (
                        <label
                          key={item}
                          className="flex items-start gap-2.5 cursor-pointer text-[13px] text-[#282B2A] select-none hover:text-[#203B35]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDeliverable(item)}
                            className="mt-0.5 h-4 w-4 rounded border-[#203B35]/30 text-[#203B35] focus:ring-[#203B35]"
                          />
                          <span className={checked ? "font-medium" : "text-[#5D635F]"}>
                            {item}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
                {errors.selectedDeliverables && (
                  <p className="text-[11.5px] text-[#ae361c]">
                    {errors.selectedDeliverables}
                  </p>
                )}
              </div>

              {/* Custom Deliverable Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="custom-deliverables"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                >
                  Custom Deliverable Requests / File Specifications (Optional)
                </label>
                <input
                  id="custom-deliverables"
                  type="text"
                  placeholder="e.g. Need high-res vector source files (.ai / .svg) in addition to raster selects."
                  value={formData.customDeliverableNotes}
                  onChange={(e) =>
                    updateField("customDeliverableNotes", e.target.value)
                  }
                  className="w-full h-11 rounded-xl border border-[#203B35]/20 bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#9DB5A5]/40"
                />
              </div>

              {/* Reference Links & Target Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reference-url"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                  >
                    Moodboard or Reference URL (Optional)
                  </label>
                  <input
                    id="reference-url"
                    type="url"
                    placeholder="https://figma.com/... or https://are.na/..."
                    value={formData.referenceUrl}
                    onChange={(e) => updateField("referenceUrl", e.target.value)}
                    className={`w-full h-11 rounded-xl border bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                      errors.referenceUrl
                        ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                        : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                    }`}
                  />
                  {errors.referenceUrl && (
                    <p className="text-[11.5px] text-[#ae361c]">{errors.referenceUrl}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="target-deadline"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                  >
                    Target Handover Date (Optional)
                  </label>
                  <input
                    id="target-deadline"
                    type="date"
                    min={formData.preferredDate || minDateString}
                    value={formData.targetDeadline}
                    onChange={(e) => updateField("targetDeadline", e.target.value)}
                    className={`w-full h-11 rounded-xl border bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 ${
                      errors.targetDeadline
                        ? "border-[#ae361c] focus:ring-[#ae361c]/30"
                        : "border-[#203B35]/20 focus:border-[#203B35] focus:ring-[#9DB5A5]/40"
                    }`}
                  />
                  {errors.targetDeadline && (
                    <p className="text-[11.5px] text-[#ae361c]">{errors.targetDeadline}</p>
                  )}
                </div>
              </div>

              {/* Additional notes / constraints */}
              <div className="space-y-1.5">
                <label
                  htmlFor="additional-notes"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]"
                >
                  Special Constraints or Notes (Optional)
                </label>
                <input
                  id="additional-notes"
                  type="text"
                  placeholder="e.g. Confidentiality or specific software requirements..."
                  value={formData.additionalNotes}
                  onChange={(e) => updateField("additionalNotes", e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#203B35]/20 bg-[#F6F3EB]/85 px-3.5 text-[14px] text-[#282B2A] transition-all focus:bg-[#FAF8F3] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#9DB5A5]/40"
                />
              </div>
            </div>
          </form>
        )}

        {/* ====================================================================
         * STEP 3: REVIEW & OPERATIONAL TERMS
         * ================================================================== */}
        {step === "review" && (
          <form
            id={reviewFormId}
            onSubmit={handleSubmitBooking}
            noValidate
            className="space-y-6 max-w-2xl mx-auto"
          >
            <div className="border-b border-[#203B35]/10 pb-2">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#5D635F]">
                Final Step
              </span>
              <h3 className="font-serif text-2xl text-[#203B35]">
                Review Booking Request
              </h3>
              <p className="text-[13px] text-[#5D635F] mt-0.5">
                Please verify your details and review CreativeSpace's booking
                rules before submitting your request.
              </p>
            </div>

            {/* Service & Pricing Card */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#203B35]/10 pb-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#5D635F]">
                    Service &amp; Creator
                  </span>
                  <h4 className="font-serif text-xl text-[#203B35]">
                    {service.title}
                  </h4>
                  <p className="text-[12.5px] text-[#5D635F]">
                    Offered by {providerName} (@{providerUsername})
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#5D635F]">
                    {service.pricingModel}
                  </span>
                  <p className="font-serif text-xl font-normal text-[#203B35]">
                    {priceDisplay}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12.5px]">
                <div>
                  <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                    Format
                  </span>
                  <span className="font-medium text-[#203B35]">
                    {service.sessionFormat}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                    Revisions
                  </span>
                  <span className="font-medium text-[#203B35]">
                    {service.revisionsIncluded}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                    Est. Duration
                  </span>
                  <span className="font-medium text-[#203B35]">
                    {service.estimatedDuration}
                  </span>
                </div>
              </div>
            </div>

            {/* Schedule Summary Card */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Requested Date &amp; Time
                </span>
                <button
                  type="button"
                  onClick={() => setStep("schedule")}
                  className="text-[12px] font-medium text-[#203B35] underline hover:text-[#162A26]"
                >
                  Edit Schedule
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <div>
                  <p className="font-serif text-[1.25rem] text-[#203B35]">
                    {formatDisplayDate(formData.preferredDate)}
                  </p>
                  <p className="text-[13.5px] font-medium text-[#203B35]">
                    {selectedSlot?.title ?? "Studio Session"}{selectedSlot?.timeRange ? ` · ${selectedSlot.timeRange}` : ""}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-flex rounded-full bg-[#FAF8F3] border border-[#203B35]/10 px-2.5 py-1 font-mono text-[10.5px] text-[#5D635F]">
                    {formData.timezone}
                  </span>
                </div>
              </div>
            </div>

            {/* Client & Contact Card */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Client Information
                </span>
                <button
                  type="button"
                  onClick={() => setStep("requirements")}
                  className="text-[12px] font-medium text-[#203B35] underline hover:text-[#162A26]"
                >
                  Edit Contact
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-[13.5px]">
                <div>
                  <span className="block text-[11px] font-mono uppercase text-[#5D635F]">
                    Client Name
                  </span>
                  <span className="font-medium text-[#203B35]">
                    {formData.clientName}
                  </span>
                  {formData.clientOrganization && (
                    <span className="block text-[12px] text-[#5D635F]">
                      {formData.clientOrganization}
                    </span>
                  )}
                </div>
                <div>
                  <span className="block text-[11px] font-mono uppercase text-[#5D635F]">
                    Contact Email &amp; Handle
                  </span>
                  <span className="font-medium text-[#203B35]">
                    {formData.clientEmail}
                  </span>
                  {formData.clientHandle && (
                    <span className="block text-[12px] text-[#5D635F]">
                      {formData.clientHandle}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Project Scope Card */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Project Requirements &amp; Scope
                </span>
                <button
                  type="button"
                  onClick={() => setStep("requirements")}
                  className="text-[12px] font-medium text-[#203B35] underline hover:text-[#162A26]"
                >
                  Edit Brief
                </button>
              </div>

              <div>
                <p className="font-serif text-[1.15rem] text-[#203B35]">
                  {formData.projectTitle}
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#282B2A]/90 whitespace-pre-wrap">
                  {formData.projectBrief}
                </p>
              </div>

              {formData.selectedDeliverables.length > 0 && (
                <div className="pt-2 border-t border-[#203B35]/10">
                  <span className="block font-mono text-[10px] uppercase text-[#5D635F] mb-1.5">
                    Selected Deliverables ({formData.selectedDeliverables.length})
                  </span>
                  <ul className="space-y-1">
                    {formData.selectedDeliverables.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2 text-[12.5px] text-[#203B35]"
                      >
                        <Check className="h-3 w-3 text-[#4E9F76] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {formData.customDeliverableNotes && (
                <div className="pt-2 border-t border-[#203B35]/10 text-[12.5px]">
                  <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                    Custom Deliverable Notes
                  </span>
                  <p className="text-[#203B35] mt-0.5">
                    {formData.customDeliverableNotes}
                  </p>
                </div>
              )}

              {(formData.referenceUrl ||
                formData.targetDeadline ||
                formData.additionalNotes) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#203B35]/10 text-[12.5px]">
                  {formData.referenceUrl && (
                    <div>
                      <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                        Reference URL
                      </span>
                      <a
                        href={normalizeOptionalHttpUrl(formData.referenceUrl) || formData.referenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#203B35] underline inline-flex items-center gap-1 hover:text-[#162A26] truncate max-w-full"
                      >
                        <span className="truncate">{formData.referenceUrl}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                  )}
                  {formData.targetDeadline && (
                    <div>
                      <span className="block font-mono text-[10px] uppercase text-[#5D635F]">
                        Target Handover Date
                      </span>
                      <span className="text-[#203B35] font-medium">
                        {formatDisplayDate(formData.targetDeadline)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Operational Booking Rules & Platform Policy Acknowledgement */}
            <div className="rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/70 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2 text-[#203B35]">
                <ShieldCheck className="h-4 w-4 text-[#4E9F76]" />
                <h4 className="font-serif text-[1.1rem]">
                  CreativeSpace Operational Booking Principles
                </h4>
              </div>

              <div className="space-y-2 text-[12.5px] text-[#282B2A]/85 leading-relaxed">
                <p>
                  • <strong>Direct External Settlement:</strong> CreativeSpace
                  facilitates pure operational scheduling with zero platform
                  commissions. Commercial payments are arranged directly with
                  the creator outside the platform.
                </p>
                <p>
                  • <strong>Multi-Client Slot Competition:</strong> Multiple
                  clients may submit booking requests for the same time slot. A
                  creator selecting one request does not immediately reject or
                  soft-hold other pending requests; competing requests remain
                  active until manual confirmation.
                </p>
                <p>
                  • <strong>Alternative-Time Negotiation:</strong> If scheduling
                  adjustments are needed, alternative dates and times can be
                  proposed separately with a 24-hour response window.
                </p>
              </div>

              <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-[#203B35]/15 select-none">
                <input
                  type="checkbox"
                  checked={formData.acceptedTerms}
                  onChange={(e) => updateField("acceptedTerms", e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[#203B35]/30 text-[#203B35] focus:ring-[#203B35]"
                />
                <span className="text-[13px] text-[#203B35] leading-snug">
                  I understand the operational booking workflow and agree to
                  direct external payment settlement with {providerName}.
                </span>
              </label>

              {errors.acceptedTerms && (
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#ae361c]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{errors.acceptedTerms}</span>
                </p>
              )}
            </div>
          </form>
        )}

        {/* ====================================================================
         * STEP 4: SUBMISSION CONFIRMATION
         * ================================================================== */}
        {step === "confirmed" && (
          <div className="space-y-6 max-w-xl mx-auto py-2 text-center">
            {/* Visual Header */}
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#203B35] text-[#F6F3EB] shadow-md ring-8 ring-[#9DB5A5]/25">
              <Sparkles className="h-6 w-6 text-[#C8BDE0]" />
            </div>

            <div className="space-y-1.5">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4E9F76] font-medium">
                Request Dispatched
              </span>
              <h3 className="font-serif text-3xl text-[#203B35]">
                Booking Request Submitted
              </h3>
              <p className="text-[14px] text-[#282B2A]/85 max-w-md mx-auto leading-relaxed">
                Your request has been routed to{" "}
                <strong className="font-medium text-[#203B35]">
                  {providerName}
                </strong>
                &apos;s inquiries queue as a pending request.
              </p>
            </div>

            {/* Reference Badge & Status */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-4 py-1.5">
                <span className="font-mono text-[11px] text-[#5D635F]">
                  Reference:
                </span>
                <span className="font-mono text-[12.5px] font-semibold text-[#203B35]">
                  {confirmationRef}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  aria-label="Copy booking reference"
                  className="text-[#5D635F] hover:text-[#203B35] p-0.5"
                >
                  {copiedRef ? (
                    <Check className="h-3.5 w-3.5 text-[#4E9F76]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5A93C]/50 bg-[#E5A93C]/20 px-3 py-1 font-mono text-[11px] font-semibold text-[#8E5A1C]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E5A93C] animate-pulse" />
                <span>Pending Creator Review</span>
              </span>
            </div>

            {/* Summary Box */}
            <div className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4 sm:p-5 text-left space-y-3">
              <div className="flex items-center justify-between border-b border-[#203B35]/10 pb-2.5 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase text-[#5D635F]">
                  Requested Service
                </span>
                <span className="font-medium text-[#203B35]">
                  {service.title}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-[#203B35]/10 pb-2.5 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase text-[#5D635F]">
                  Requested Date &amp; Time
                </span>
                <span className="font-medium text-[#203B35]">
                  {formatDisplayDate(formData.preferredDate)} ({selectedSlot?.title ?? "Studio Session"})
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-[#203B35]/10 pb-2.5 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase text-[#5D635F]">
                  Base Pricing Rate
                </span>
                <span className="font-serif text-[1.1rem] text-[#203B35]">
                  {priceDisplay}
                </span>
              </div>

              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-mono text-[10px] uppercase text-[#5D635F]">
                  Client Contact
                </span>
                <span className="text-[#203B35]">
                  {formData.clientName} ({formData.clientEmail})
                </span>
              </div>
            </div>

            {/* What Happens Next Roadmap */}
            <div className="rounded-2xl border border-[#9DB5A5]/40 bg-[#FAF8F3] p-4 sm:p-5 text-left space-y-3">
              <h4 className="font-serif text-[1.1rem] text-[#203B35] flex items-center gap-2">
                <CelestialSpark className="h-3.5 w-3.5 text-[#4E9F76]" />
                <span>What Happens Next</span>
              </h4>

              <ol className="space-y-2.5 text-[12.5px] text-[#282B2A]/85">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] font-mono text-[10.5px] font-semibold text-[#203B35]">
                    1
                  </span>
                  <span>
                    <strong>Creator Review:</strong> {providerName} will review
                    your creative brief and requested date slot.
                  </span>
                </li>

                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] font-mono text-[10.5px] font-semibold text-[#203B35]">
                    2
                  </span>
                  <span>
                    <strong>Multi-Client Selection:</strong> If other clients
                    requested this slot, the creator evaluates all briefs. A
                    creator selecting one client does not reject others.
                  </span>
                </li>

                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] font-mono text-[10.5px] font-semibold text-[#203B35]">
                    3
                  </span>
                  <span>
                    <strong>Alternative Proposals:</strong> If the creator
                    proposes an alternative time, you have 24 hours to accept,
                    decline, or submit a counter-proposal.
                  </span>
                </li>

                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] font-mono text-[10.5px] font-semibold text-[#203B35]">
                    4
                  </span>
                  <span>
                    <strong>Direct Payment:</strong> All commercial payments are
                    settled directly between you and the creator outside
                    CreativeSpace before final confirmation.
                  </span>
                </li>

                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] font-mono text-[10.5px] font-semibold text-[#203B35]">
                    5
                  </span>
                  <span>
                    <strong>Scoped Messaging:</strong> Once confirmed,
                    context-bound messaging will open for your session.
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Persistent Review / Submission Error Banner (always visible above footer) */}
      {step === "review" && (submitError || errors.acceptedTerms) && (
        <div
          role="alert"
          className="border-t border-[#ae361c]/20 bg-[#ae361c]/10 px-5 sm:px-7 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-medium text-[#ae361c]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{submitError?.message || errors.acceptedTerms}</span>
          </div>
          {submitError?.isAuth && (
            <Link
              href="/login"
              className="inline-flex items-center rounded-full bg-[#203B35] px-3 py-1 text-[11.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      )}

      {/* Contextual Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#203B35]/10 px-5 sm:px-7 py-4 bg-[#FAF8F3]">
        {step === "schedule" && (
          <>
            <button
              type="button"
              onClick={onViewServiceDetails}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>View Service Details</span>
            </button>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full px-4 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form={scheduleFormId}
                disabled={
                  dateAvailability.isFullyBooked ||
                  !selectedSlot ||
                  dateAvailability.unavailableSlotIds.has(selectedSlot.id)
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
              >
                <span>Continue to Project Brief</span>
                <ArrowRight className="h-4 w-4 text-[#9DB5A5]" />
              </button>
            </div>
          </>
        )}

        {step === "requirements" && (
          <>
            <button
              type="button"
              onClick={() => setStep("schedule")}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Schedule</span>
            </button>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full px-4 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form={requirementsFormId}
                className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
              >
                <span>Continue to Review</span>
                <ArrowRight className="h-4 w-4 text-[#9DB5A5]" />
              </button>
            </div>
          </>
        )}

        {step === "review" && (
          <>
            <button
              type="button"
              onClick={() => setStep("requirements")}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Requirements</span>
            </button>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full px-4 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitBooking()}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 rounded-full border-2 border-[#F6F3EB] border-t-transparent animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[#9DB5A5]" />
                    <span>Submit Booking Request</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {step === "confirmed" && (
          <>
            <button
              type="button"
              onClick={onViewServiceDetails}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium text-[#5D635F] hover:text-[#203B35] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>View Service Details</span>
            </button>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={handleResetForNewBooking}
                className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                Book Another Service
              </button>
              <button
                type="button"
                onClick={onComplete}
                className="rounded-full bg-[#203B35] px-6 py-2.5 text-[13.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
