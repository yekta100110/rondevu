import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleDto,
  TeamDailyScheduleStaffDto,
} from "@rondevu/features/voice-confirmation/types";
import type { ConfirmationActionHandlers } from "../confirmation-actions";
import type { ConfirmationDisplayStatus } from "../confirmation-badge";

export type ConfirmationFilter = "all" | ConfirmationDisplayStatus;

export type CalendarDensity = "compact" | "comfortable" | "spacious";

export const DENSITY_STORAGE_KEY = "rondevu:staff-cal-density";

export const DENSITY_HOUR_HEIGHT: Record<CalendarDensity, number> = {
  compact: 56,
  comfortable: 76,
  spacious: 104,
};

export interface TeamBookingWithStaff {
  booking: TeamDailyScheduleBookingDto;
  staff: TeamDailyScheduleStaffDto;
  status: ConfirmationDisplayStatus;
}

export interface EmptySlotSelection {
  staffUserId: number;
  staffName: string;
  startMinute: number;
  startTimeHHMM: string;
  suggestedDurationMinutes?: number;
}

export interface StaffFocusState {
  focusedStaffUserId: number | null;
  hiddenStaffUserIds: number[];
}

export interface TeamDayScheduleProps {
  schedule: TeamDailyScheduleDto;
  mode: "schedule" | "list";
  onModeChange: (next: "schedule" | "list") => void;
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff | null) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  handlers: ConfirmationActionHandlers;
  nowMinute: number;
  isToday: boolean;
  dateKey: string;
  todayDateKey: string;
  onDateChange: (nextDateKey: string) => void;
  windowRange: { start: number; end: number };
  onOpenManualBooking: () => void;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export function formatCalledTime(
  calledAt: string | null | undefined,
  timeZone: string,
  language: string
): string | null {
  if (!calledAt) return null;
  const date = new Date(calledAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

export function formatShortDateLabel(dateKey: string, language: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, "0");
  const d = String(base.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatFreeHoursShort(freeMinutes: number, isTr: boolean): string {
  const safe = Math.max(0, freeMinutes);
  const hours = safe / 60;
  if (hours === 0) return isTr ? "0 sa" : "0 h";
  const rounded = Math.round(hours * 2) / 2;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(".", isTr ? "," : ".");
  return isTr ? `${formatted} sa` : `${formatted} h`;
}

/** Finds the next 15-minute aligned open slot for a staff member within [startHour, endHour]. */
export function findNextOpenMinute(
  bookings: TeamDailyScheduleBookingDto[],
  startHour: number,
  endHour: number,
  isToday: boolean,
  nowMinute: number
): number {
  const windowStart = startHour * 60;
  const windowEnd = endHour * 60;
  const candidateStart = isToday ? Math.max(windowStart, Math.ceil(nowMinute / 15) * 15) : windowStart;

  const active = bookings
    .filter((b) => b.bookingStatus !== "CANCELLED" && b.bookingStatus !== "REJECTED")
    .map((b) => ({ start: b.startMinute, end: b.startMinute + Math.max(15, b.durationMinutes) }))
    .sort((a, b) => a.start - b.start);

  for (let m = candidateStart; m + 30 <= windowEnd; m += 15) {
    const overlaps = active.some((b) => m < b.end && m + 30 > b.start);
    if (!overlaps) return m;
  }
  return Math.min(Math.max(windowStart, candidateStart), Math.max(windowStart, windowEnd - 30));
}

export const MIN_BOOKING_BLOCK_HEIGHT_PX = 28;
export const BOOKING_BLOCK_GAP_PX = 2;

export function computeBlockHeightPx(durationMinutes: number, hourHeightPx: number): number {
  const rawHeightPx = (Math.max(15, durationMinutes) / 60) * hourHeightPx;
  return Math.max(MIN_BOOKING_BLOCK_HEIGHT_PX, rawHeightPx - BOOKING_BLOCK_GAP_PX);
}

/**
 * Computes the visual end minute used by lane assignment so short bookings clamped to
 * MIN_BOOKING_BLOCK_HEIGHT_PX never overlap consecutive bookings in the same lane.
 */
export function computeVisualEndMinute(
  startMinute: number,
  durationMinutes: number,
  hourHeightPx: number
): number {
  const safeDuration = Math.max(15, durationMinutes);
  const actualEnd = startMinute + safeDuration;
  const rawHeightPx = (safeDuration / 60) * hourHeightPx;
  if (rawHeightPx - BOOKING_BLOCK_GAP_PX >= MIN_BOOKING_BLOCK_HEIGHT_PX) {
    return actualEnd;
  }
  const visualMinutes = Math.ceil(((MIN_BOOKING_BLOCK_HEIGHT_PX + BOOKING_BLOCK_GAP_PX) / hourHeightPx) * 60);
  return Math.max(actualEnd, startMinute + visualMinutes);
}
