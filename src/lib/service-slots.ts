export interface BookingTimeSlotOption {
  id: string;
  title: string;
  timeRange: string;
  description: string;
  formatTag: string;
}

export interface CreatorTimeSlotConfig extends BookingTimeSlotOption {
  visible: boolean;
  isPreset?: boolean;
}

export const PRESET_BOOKING_TIME_SLOTS: BookingTimeSlotOption[] = [
  {
    id: "slot-morning",
    title: "Morning Studio Kickoff",
    timeRange: "10:00 AM – 11:30 AM",
    description:
      "Initial vision alignment, creative direction review, and reference material walkthrough.",
    formatTag: "Live Studio Call",
  },
  {
    id: "slot-afternoon",
    title: "Mid-Day Creative Sprint",
    timeRange: "2:00 PM – 3:30 PM",
    description:
      "Interactive composition review, aesthetic benchmarks, and technical scope exploration.",
    formatTag: "Live Workshop",
  },
  {
    id: "slot-evening",
    title: "Late Afternoon Review",
    timeRange: "4:30 PM – 6:00 PM",
    description:
      "End-of-day checkpoint to establish milestone checkpoints and feedback timelines.",
    formatTag: "Milestone Alignment",
  },
  {
    id: "slot-async",
    title: "Flexible Async Kickoff",
    timeRange: "Milestone Day · Asynchronous",
    description:
      "No live call required. Creator begins kickoff review asynchronously on the selected date.",
    formatTag: "Async Studio",
  },
];

export const MAX_SERIALIZED_SLOT_LENGTH = 320;

export function parseTimeTokenToMinutes(token: string): number | null {
  const cleaned = token.trim().toUpperCase();
  const m12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (m12) {
    let hours = parseInt(m12[1], 10);
    const mins = m12[2] ? parseInt(m12[2], 10) : 0;
    const ampm = m12[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (ampm === "AM") {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
    return hours * 60 + mins;
  }

  const m24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const hours = parseInt(m24[1], 10);
    const mins = parseInt(m24[2], 10);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }

  return null;
}

export function formatTime24To12(time24: string): string {
  const match = time24.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24.trim();
  const rawHours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  if (rawHours < 0 || rawHours > 23 || mins < 0 || mins > 59) return time24.trim();
  const suffix = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 === 0 ? 12 : rawHours % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

export function buildTimeRangeLabel(startTime24: string, endTime24: string): string | null {
  const startMin = parseTimeTokenToMinutes(startTime24);
  const endMin = parseTimeTokenToMinutes(endTime24);
  if (startMin === null || endMin === null || endMin <= startMin) {
    return null;
  }
  return `${formatTime24To12(startTime24)} – ${formatTime24To12(endTime24)}`;
}

export function resolveSlotStartMinutes(
  slot: Pick<BookingTimeSlotOption, "id" | "timeRange" | "title">
): number {
  const normalizedRange = (slot.timeRange || "").replace(/[–—]/g, "-");
  const timeTokens =
    normalizedRange.match(/\b\d{1,2}(?::\d{2})?\s*(?:AM|PM)\b|\b\d{1,2}:\d{2}\b/gi) || [];

  if (timeTokens.length >= 1) {
    const parsed = parseTimeTokenToMinutes(timeTokens[0] || "");
    if (parsed !== null) return parsed;
  }

  const lower = `${slot.id} ${slot.title} ${slot.timeRange}`.toLowerCase();
  if (slot.id === "slot-morning" || lower.includes("morning")) return 10 * 60;
  if (slot.id === "slot-afternoon" || lower.includes("afternoon")) return 14 * 60;
  if (slot.id === "slot-evening" || lower.includes("evening")) return 16 * 60 + 30;
  if (slot.id === "slot-async" || lower.includes("async")) return 9 * 60;
  return 9 * 60;
}

export function buildBookingTimeSlotLabel(
  slot: Pick<BookingTimeSlotOption, "title" | "timeRange">
): string {
  const range = (slot.timeRange || "").trim().slice(0, 60);
  const title = (slot.title || "Studio Slot").trim();
  if (!range) return title.slice(0, 120);
  const maxTitleLen = Math.max(10, 120 - range.length - 2);
  const safeTitle = title.length > maxTitleLen ? `${title.slice(0, maxTitleLen - 1)}…` : title;
  return `${safeTitle}: ${range}`.slice(0, 120);
}

export function serializeServiceTimeSlot(slot: CreatorTimeSlotConfig): string {
  const id = (slot.id || `slot-${Date.now()}`).trim().slice(0, 36);
  const title = (slot.title || "Studio Slot").trim().slice(0, 60);
  const timeRange = (slot.timeRange || "Flexible").trim().slice(0, 50);
  const formatTag = (slot.formatTag || "Custom Slot").trim().slice(0, 30);
  let description = (slot.description || "").trim().slice(0, 120);
  const visible = slot.visible !== false;

  const makePayload = (desc: string) =>
    JSON.stringify({
      id,
      t: title,
      r: timeRange,
      f: formatTag,
      ...(desc ? { d: desc } : {}),
      v: visible ? 1 : 0,
    });

  let encoded = makePayload(description);
  if (encoded.length > MAX_SERIALIZED_SLOT_LENGTH) {
    const excess = encoded.length - MAX_SERIALIZED_SLOT_LENGTH;
    description = description.slice(0, Math.max(0, description.length - excess - 3)).trim();
    encoded = makePayload(description);
  }
  return encoded.slice(0, MAX_SERIALIZED_SLOT_LENGTH);
}

export function serializeServiceTimeSlots(slots: CreatorTimeSlotConfig[]): string[] {
  return slots.slice(0, 30).map(serializeServiceTimeSlot);
}

export function parseServiceTimeSlots(
  rawSlots?: string[] | null
): CreatorTimeSlotConfig[] {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    return [];
  }

  const parsed: CreatorTimeSlotConfig[] = [];
  const seenIds = new Set<string>();

  for (let idx = 0; idx < rawSlots.length; idx++) {
    const raw = typeof rawSlots[idx] === "string" ? rawSlots[idx].trim() : "";
    if (!raw) continue;

    let item: CreatorTimeSlotConfig | null = null;

    if (raw.startsWith("{")) {
      try {
        const obj = JSON.parse(raw) as Record<string, unknown>;
        const title = String(obj.t ?? obj.title ?? "").trim();
        const timeRange = String(obj.r ?? obj.timeRange ?? "").trim();
        const formatTag = String(obj.f ?? obj.formatTag ?? "Studio Slot").trim();
        const description = String(obj.d ?? obj.description ?? "").trim();
        const rawId = String(obj.id ?? "").trim();
        const visible =
          obj.v !== undefined ? Boolean(obj.v) : obj.visible !== false;

        if (title && timeRange) {
          const id = rawId || `slot-custom-${idx + 1}`;
          const isPreset = PRESET_BOOKING_TIME_SLOTS.some((p) => p.id === id);
          item = {
            id,
            title,
            timeRange,
            formatTag: formatTag || "Studio Slot",
            description:
              description || "Creator-configured scheduling window for this service.",
            visible,
            isPreset,
          };
        }
      } catch {
        // fallback to legacy string parsing below
      }
    }

    if (!item) {
      const presetMatch = PRESET_BOOKING_TIME_SLOTS.find(
        (p) =>
          p.id.toLowerCase() === raw.toLowerCase() ||
          p.title.toLowerCase() === raw.toLowerCase() ||
          raw.toLowerCase().startsWith(`${p.title.toLowerCase()}:`)
      );
      if (presetMatch) {
        item = { ...presetMatch, visible: true, isPreset: true };
      } else {
        const colonIdx = raw.indexOf(":");
        const hasTimeSplit =
          colonIdx > 1 &&
          /\d{1,2}(?::\d{2})?\s*(?:AM|PM)|\d{1,2}:\d{2}|async/i.test(
            raw.slice(colonIdx + 1)
          );
        const title = hasTimeSplit ? raw.slice(0, colonIdx).trim() : raw;
        const timeRange = hasTimeSplit
          ? raw.slice(colonIdx + 1).trim()
          : "Flexible Window";
        item = {
          id: `slot-legacy-${idx + 1}`,
          title: title || "Studio Window",
          timeRange,
          formatTag: /async/i.test(raw) ? "Async Studio" : "Studio Slot",
          description: "Creator-configured scheduling window for this service.",
          visible: true,
          isPreset: false,
        };
      }
    }

    if (item && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      parsed.push(item);
    }
  }

  return parsed;
}

export function resolveVisibleBookingTimeSlots(
  rawSlots?: string[] | null
): BookingTimeSlotOption[] {
  const parsed = parseServiceTimeSlots(rawSlots);
  if (parsed.length === 0) {
    return PRESET_BOOKING_TIME_SLOTS;
  }
  const visible = parsed
    .filter((slot) => slot.visible !== false)
    .map(({ id, title, timeRange, description, formatTag }) => ({
      id,
      title,
      timeRange,
      description,
      formatTag,
    }));
  return visible.length > 0 ? visible : PRESET_BOOKING_TIME_SLOTS;
}

export interface ConfirmedSlotWindow {
  startsAt: string;
  endsAt: string;
  bufferMinutes?: number;
}

function clampSlotDurationMinutes(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 60;
  return Math.max(15, Math.min(1440, Math.round(raw)));
}

export function resolveSlotEndMinutes(
  slot: Pick<BookingTimeSlotOption, "id" | "timeRange" | "title">,
  durationMinutes = 60
): number {
  const normalizedRange = (slot.timeRange || "").replace(/[–—]/g, "-");
  const timeTokens =
    normalizedRange.match(/\b\d{1,2}(?::\d{2})?\s*(?:AM|PM)\b|\b\d{1,2}:\d{2}\b/gi) || [];

  const startMin = resolveSlotStartMinutes(slot);
  if (timeTokens.length >= 2) {
    const parsedEnd = parseTimeTokenToMinutes(timeTokens[1] || "");
    if (parsedEnd !== null && parsedEnd > startMin) {
      return parsedEnd;
    }
  }

  return startMin + clampSlotDurationMinutes(durationMinutes);
}

/**
 * Mirrors backend `resolveSlotWindow` UTC timestamp mapping so UI availability
 * checks stay 100% consistent with server conflict validation across all timezones.
 */
export function computeUtcSlotInterval(
  dateStr: string,
  slot: Pick<BookingTimeSlotOption, "id" | "timeRange" | "title">,
  durationMinutes = 60
): { startsAtMs: number; endsAtMs: number } | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }

  const startMin = resolveSlotStartMinutes(slot);
  const endMin = resolveSlotEndMinutes(slot, durationMinutes);
  const startsAtMs = Date.UTC(year, month, day, 0, startMin, 0, 0);
  const endsAtMs = Date.UTC(year, month, day, 0, endMin, 0, 0);

  return {
    startsAtMs,
    endsAtMs: endsAtMs > startsAtMs ? endsAtMs : startsAtMs + clampSlotDurationMinutes(durationMinutes) * 60 * 1000,
  };
}

export function doTimeIntervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number,
  bufferMinutes = 0
): boolean {
  const bufMs = Math.max(0, bufferMinutes) * 60 * 1000;
  return aStartMs - bufMs < bEndMs && bStartMs < aEndMs + bufMs;
}

export function isSlotConfirmedUnavailable(params: {
  dateStr: string;
  slot: Pick<BookingTimeSlotOption, "id" | "timeRange" | "title">;
  durationMinutes?: number;
  bufferMinutes?: number;
  confirmedSlots: ConfirmedSlotWindow[];
}): boolean {
  const { dateStr, slot, durationMinutes = 60, bufferMinutes = 0, confirmedSlots } = params;
  if (!dateStr || confirmedSlots.length === 0) return false;

  const interval = computeUtcSlotInterval(dateStr, slot, durationMinutes);
  if (!interval) return false;

  return confirmedSlots.some((confirmed) => {
    const cStart = new Date(confirmed.startsAt).getTime();
    const cEnd = new Date(confirmed.endsAt).getTime();
    if (!Number.isFinite(cStart) || !Number.isFinite(cEnd)) return false;
    return doTimeIntervalsOverlap(
      interval.startsAtMs,
      interval.endsAtMs,
      cStart,
      cEnd,
      Math.max(bufferMinutes, confirmed.bufferMinutes ?? 0)
    );
  });
}

export interface DateConfirmedAvailability {
  unavailableSlotIds: Set<string>;
  confirmedCount: number;
  totalSlots: number;
  isFullyBooked: boolean;
  isPartiallyBooked: boolean;
}

export function getDateConfirmedAvailability(params: {
  dateStr: string;
  slots: BookingTimeSlotOption[];
  durationMinutes?: number;
  bufferMinutes?: number;
  confirmedSlots: ConfirmedSlotWindow[];
}): DateConfirmedAvailability {
  const { dateStr, slots, durationMinutes = 60, bufferMinutes = 0, confirmedSlots } = params;
  const unavailableSlotIds = new Set<string>();

  if (dateStr && confirmedSlots.length > 0) {
    for (const slot of slots) {
      if (
        isSlotConfirmedUnavailable({
          dateStr,
          slot,
          durationMinutes,
          bufferMinutes,
          confirmedSlots,
        })
      ) {
        unavailableSlotIds.add(slot.id);
      }
    }
  }

  const totalSlots = slots.length;
  const confirmedCount = unavailableSlotIds.size;
  return {
    unavailableSlotIds,
    confirmedCount,
    totalSlots,
    isFullyBooked: totalSlots > 0 && confirmedCount >= totalSlots,
    isPartiallyBooked: confirmedCount > 0 && confirmedCount < totalSlots,
  };
}
