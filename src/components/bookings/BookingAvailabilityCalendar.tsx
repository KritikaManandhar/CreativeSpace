"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import {
  getDateConfirmedAvailability,
  type BookingTimeSlotOption,
  type ConfirmedSlotWindow,
} from "@/lib/service-slots";

interface BookingAvailabilityCalendarProps {
  id?: string;
  value: string;
  onChange: (nextDate: string) => void;
  minDate?: string;
  maxDate?: string;
  slots: BookingTimeSlotOption[];
  durationMinutes?: number;
  bufferMinutes?: number;
  confirmedSlots: ConfirmedSlotWindow[];
  isLoading?: boolean;
  hasError?: boolean;
  compact?: boolean;
  onBlur?: () => void;
}

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function parseYmd(
  ymd?: string | null
): { year: number; monthIndex: number; day: number } | null {
  if (!ymd) return null;
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const monthIndex = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  return { year, monthIndex, day };
}

function formatYmd(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(
    2,
    "0"
  )}`;
}

function toMonthKey(year: number, monthIndex: number): number {
  return year * 12 + monthIndex;
}

function formatReadableDate(ymd: string): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return "Select a date";
  const d = new Date(parsed.year, parsed.monthIndex, parsed.day);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BookingAvailabilityCalendar({
  id,
  value,
  onChange,
  minDate,
  maxDate,
  slots,
  durationMinutes = 60,
  bufferMinutes = 0,
  confirmedSlots,
  isLoading = false,
  hasError = false,
  compact = false,
  onBlur,
}: BookingAvailabilityCalendarProps) {
  const initialMonth = useMemo(() => {
    const parsedValue = parseYmd(value);
    if (parsedValue) return { year: parsedValue.year, monthIndex: parsedValue.monthIndex };
    const parsedMin = parseYmd(minDate);
    if (parsedMin) return { year: parsedMin.year, monthIndex: parsedMin.monthIndex };
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }, [value, minDate]);

  const [viewYear, setViewYear] = useState<number>(initialMonth.year);
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(initialMonth.monthIndex);

  useEffect(() => {
    const parsed = parseYmd(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonthIndex(parsed.monthIndex);
    }
  }, [value]);

  const todayYmd = useMemo(() => {
    const now = new Date();
    return formatYmd(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const minMonthKey = useMemo(() => {
    const parsed = parseYmd(minDate);
    return parsed ? toMonthKey(parsed.year, parsed.monthIndex) : null;
  }, [minDate]);

  const maxMonthKey = useMemo(() => {
    const parsed = parseYmd(maxDate);
    return parsed ? toMonthKey(parsed.year, parsed.monthIndex) : null;
  }, [maxDate]);

  const currentMonthKey = toMonthKey(viewYear, viewMonthIndex);
  const canGoPrev = minMonthKey === null || currentMonthKey > minMonthKey;
  const canGoNext = maxMonthKey === null || currentMonthKey < maxMonthKey;

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  };

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonthIndex, 1).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }, [viewYear, viewMonthIndex]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonthIndex, 1).getDay();
    const totalDays = new Date(viewYear, viewMonthIndex + 1, 0).getDate();
    const cells: Array<{
      dateStr: string | null;
      day: number | null;
      isDisabled: boolean;
      isFullyBooked: boolean;
      isPartiallyBooked: boolean;
      confirmedCount: number;
      totalSlots: number;
    }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({
        dateStr: null,
        day: null,
        isDisabled: true,
        isFullyBooked: false,
        isPartiallyBooked: false,
        confirmedCount: 0,
        totalSlots: 0,
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      const dateStr = formatYmd(viewYear, viewMonthIndex, day);
      const isBeforeMin = Boolean(minDate && dateStr < minDate);
      const isAfterMax = Boolean(maxDate && dateStr > maxDate);
      const isDisabled = isBeforeMin || isAfterMax;

      const availability = getDateConfirmedAvailability({
        dateStr,
        slots,
        durationMinutes,
        bufferMinutes,
        confirmedSlots,
      });

      cells.push({
        dateStr,
        day,
        isDisabled,
        isFullyBooked: !isDisabled && availability.isFullyBooked,
        isPartiallyBooked: !isDisabled && availability.isPartiallyBooked,
        confirmedCount: availability.confirmedCount,
        totalSlots: availability.totalSlots,
      });
    }

    return cells;
  }, [
    viewYear,
    viewMonthIndex,
    minDate,
    maxDate,
    slots,
    durationMinutes,
    bufferMinutes,
    confirmedSlots,
  ]);

  const selectedDateAvailability = useMemo(
    () =>
      getDateConfirmedAvailability({
        dateStr: value,
        slots,
        durationMinutes,
        bufferMinutes,
        confirmedSlots,
      }),
    [value, slots, durationMinutes, bufferMinutes, confirmedSlots]
  );

  return (
    <div
      id={id}
      tabIndex={-1}
      onBlur={onBlur}
      className={`rounded-2xl border bg-[#F6F3EB]/85 transition-colors ${
        hasError ? "border-[#ae361c]/70" : "border-[#203B35]/20"
      } ${compact ? "p-3 space-y-2.5" : "p-3.5 sm:p-4 space-y-3"}`}
    >
      {/* Selected Date Readout & Month Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#203B35]/10">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="h-4 w-4 text-[#203B35] shrink-0" />
          <span
            className={`font-medium text-[#203B35] truncate ${
              compact ? "text-xs" : "text-[13.5px]"
            }`}
          >
            {formatReadableDate(value)}
          </span>
          {value && selectedDateAvailability.isFullyBooked && (
            <span className="inline-flex items-center rounded-full bg-[#ae361c]/15 border border-[#ae361c]/35 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#ae361c] font-semibold">
              All slots booked
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={!canGoPrev}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span
            className={`min-w-[118px] text-center font-serif text-[#203B35] ${
              compact ? "text-xs" : "text-sm"
            }`}
          >
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            disabled={!canGoNext}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Weekday Header Row */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="py-1 font-mono text-[10px] uppercase tracking-wider text-[#5D635F]"
          >
            {label}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div role="grid" aria-label={`Calendar for ${monthLabel}`} className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell, idx) => {
          if (!cell.dateStr || cell.day === null) {
            return <div key={`empty-${idx}`} aria-hidden="true" className={compact ? "h-8" : "h-9"} />;
          }

          const isSelected = value === cell.dateStr;
          const isToday = todayYmd === cell.dateStr;

          let cellClasses =
            "border-transparent bg-[#FAF8F3]/80 text-[#282B2A] hover:border-[#203B35]/30 hover:bg-[#EFECE2]";
          if (cell.isDisabled) {
            cellClasses =
              "border-transparent bg-transparent text-[#5D635F]/35 cursor-not-allowed";
          } else if (cell.isFullyBooked) {
            cellClasses = isSelected
              ? "border-[#ae361c] bg-[#ae361c] text-[#FAF8F3] font-semibold ring-2 ring-[#ae361c]/30"
              : "border-[#ae361c]/55 bg-[#ae361c]/15 text-[#ae361c] font-semibold hover:bg-[#ae361c]/25";
          } else if (isSelected) {
            cellClasses =
              "border-[#203B35] bg-[#203B35] text-[#FAF8F3] font-semibold shadow-sm";
          } else if (cell.isPartiallyBooked) {
            cellClasses =
              "border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] font-medium hover:border-[#203B35]/45 hover:bg-[#EFECE2]";
          }

          const titleText = cell.isDisabled
            ? "Unavailable date"
            : cell.isFullyBooked
            ? "All slots confirmed (fully booked)"
            : cell.isPartiallyBooked
            ? `${cell.confirmedCount} of ${cell.totalSlots} slots already confirmed`
            : "Available date";

          return (
            <button
              key={cell.dateStr}
              type="button"
              disabled={cell.isDisabled}
              onClick={() => cell.dateStr && onChange(cell.dateStr)}
              aria-label={`${cell.dateStr}: ${titleText}`}
              aria-pressed={isSelected}
              title={titleText}
              className={`relative flex flex-col items-center justify-center rounded-xl border transition-all tabular-nums ${
                compact ? "h-8 text-xs" : "h-9 text-[13px]"
              } ${cellClasses} ${
                isToday && !isSelected && !cell.isFullyBooked && !cell.isDisabled
                  ? "ring-1 ring-[#9DB5A5]"
                  : ""
              }`}
            >
              <span>{cell.day}</span>
              {!cell.isDisabled && cell.isFullyBooked && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${
                    isSelected ? "bg-[#FAF8F3]" : "bg-[#ae361c]"
                  }`}
                />
              )}
              {!cell.isDisabled && cell.isPartiallyBooked && !isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 h-1 w-1 rounded-full bg-[#C87D20]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Availability Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#203B35]/10 text-[10.5px] text-[#5D635F]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ae361c]/20 border border-[#ae361c]" />
            <span>All slots confirmed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C87D20]" />
            <span>Some slots confirmed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#203B35]" />
            <span>Selected</span>
          </span>
        </div>
        {isLoading && (
          <span className="font-mono text-[10px] text-[#5D635F]">
            Checking confirmed slots...
          </span>
        )}
      </div>
    </div>
  );
}
