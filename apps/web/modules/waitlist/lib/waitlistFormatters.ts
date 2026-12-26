import type { WaitlistTimeRange } from "@rondevu/features/waitlist/types";
import { WaitlistChannel } from "@rondevu/prisma/enums";

export type QuickDatePreset = "today" | "tomorrow" | "this_week" | "next_7_days" | "custom";

export interface TimePresetOption {
  id: "morning" | "noon" | "afternoon" | "evening";
  labelKey: string;
  startMinute: number;
  endMinute: number;
  rangeLabel: string;
}

export const TIME_PRESETS: TimePresetOption[] = [
  {
    id: "morning",
    labelKey: "waitlist_time_morning",
    startMinute: 9 * 60,
    endMinute: 12 * 60,
    rangeLabel: "09:00 – 12:00",
  },
  {
    id: "noon",
    labelKey: "waitlist_time_noon",
    startMinute: 12 * 60,
    endMinute: 15 * 60,
    rangeLabel: "12:00 – 15:00",
  },
  {
    id: "afternoon",
    labelKey: "waitlist_time_afternoon",
    startMinute: 15 * 60,
    endMinute: 18 * 60,
    rangeLabel: "15:00 – 18:00",
  },
  {
    id: "evening",
    labelKey: "waitlist_time_evening",
    startMinute: 18 * 60,
    endMinute: 21 * 60,
    rangeLabel: "18:00 – 21:00",
  },
];

export const WEEKDAY_ITEMS: Array<{ day: number; tr: string; en: string }> = [
  { day: 1, tr: "Pzt", en: "Mon" },
  { day: 2, tr: "Sal", en: "Tue" },
  { day: 3, tr: "Çar", en: "Wed" },
  { day: 4, tr: "Per", en: "Thu" },
  { day: 5, tr: "Cum", en: "Fri" },
  { day: 6, tr: "Cmt", en: "Sat" },
  { day: 0, tr: "Paz", en: "Sun" },
];

/** Formats Turkish mobile digits as `532 123 45 67` for clean input display. */
export function formatTrMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const trimmed =
    digits.startsWith("90") && digits.length > 10
      ? digits.slice(2)
      : digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  const limited = trimmed.slice(0, 10);
  const p1 = limited.slice(0, 3);
  const p2 = limited.slice(3, 6);
  const p3 = limited.slice(6, 8);
  const p4 = limited.slice(8, 10);
  return [p1, p2, p3, p4].filter(Boolean).join(" ");
}

/** Formats E.164 or national phone into `0532 123 45 67` for business panel display. */
export function formatDisplayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const national =
    digits.startsWith("90") && digits.length === 12
      ? digits.slice(2)
      : digits.startsWith("0") && digits.length === 11
        ? digits.slice(1)
        : digits;
  if (national.length === 10 && national.startsWith("5")) {
    return `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6, 8)} ${national.slice(8, 10)}`;
  }
  return raw;
}

/** Masks middle digits for OTP confirmation copy: `0532 ••• 45 67`. */
export function maskTrPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const national =
    digits.startsWith("90") && digits.length >= 12
      ? digits.slice(2, 12)
      : digits.startsWith("0") && digits.length >= 11
        ? digits.slice(1, 11)
        : digits.slice(0, 10);
  if (national.length === 10) {
    return `0${national.slice(0, 3)} ••• ${national.slice(6, 8)} ${national.slice(8, 10)}`;
  }
  return raw;
}

export function formatMinutesAsClock(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTimeRangesSummary(ranges: WaitlistTimeRange[], allDayLabel = "Tüm gün"): string {
  if (!ranges || ranges.length === 0) return allDayLabel;
  return ranges
    .map((r) => `${formatMinutesAsClock(r.startMinute)}–${formatMinutesAsClock(r.endMinute)}`)
    .join(", ");
}

export function formatWeekdaysSummary(daysOfWeek: number[], locale = "tr"): string {
  if (!daysOfWeek || daysOfWeek.length === 0 || daysOfWeek.length === 7) {
    return locale.startsWith("tr") ? "Her gün" : "Every day";
  }
  const map = new Map(WEEKDAY_ITEMS.map((item) => [item.day, locale.startsWith("tr") ? item.tr : item.en]));
  return WEEKDAY_ITEMS.filter((item) => daysOfWeek.includes(item.day))
    .map((item) => map.get(item.day) ?? "")
    .filter(Boolean)
    .join(", ");
}

export function formatCountdownMmSs(remainingMs: number): string {
  const safeSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function computeQuickDateRange(
  preset: QuickDatePreset,
  now = new Date(),
  preselectedDate?: string | null
): { dateFrom: Date; dateTo: Date } {
  const startOfDay = (d: Date) => {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy;
  };
  const endOfDay = (d: Date) => {
    const copy = new Date(d);
    copy.setHours(23, 59, 59, 999);
    return copy;
  };

  if (preset === "today") {
    const base = preselectedDate ? new Date(`${preselectedDate}T00:00:00`) : now;
    const validBase = Number.isNaN(base.getTime()) ? now : base;
    return { dateFrom: startOfDay(validBase), dateTo: endOfDay(validBase) };
  }
  if (preset === "tomorrow") {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return { dateFrom: startOfDay(d), dateTo: endOfDay(d) };
  }
  if (preset === "this_week") {
    const end = new Date(now);
    const day = end.getDay(); // 0 = Sun
    const daysUntilSunday = day === 0 ? 0 : 7 - day;
    end.setDate(end.getDate() + daysUntilSunday);
    return { dateFrom: startOfDay(now), dateTo: endOfDay(end) };
  }
  // next_7_days default
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  return { dateFrom: startOfDay(now), dateTo: endOfDay(end) };
}

export function formatSlotDateRangeLabel(
  startIso: string,
  endIso: string,
  timeZone = "Europe/Istanbul",
  locale = "tr"
): { dayLabel: string; timeLabel: string; fullLabel: string } {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const now = new Date();

  const ymd = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);

  const todayKey = ymd(now);
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const tomorrowKey = ymd(tomorrow);
  const startKey = ymd(start);

  let dayLabel: string;
  if (startKey === todayKey) {
    dayLabel = locale.startsWith("tr") ? "Bugün" : "Today";
  } else if (startKey === tomorrowKey) {
    dayLabel = locale.startsWith("tr") ? "Yarın" : "Tomorrow";
  } else {
    dayLabel = new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(start);
  }

  const timeFmt = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const timeLabel = `${timeFmt.format(start)} – ${timeFmt.format(end)}`;
  return {
    dayLabel,
    timeLabel,
    fullLabel: `${dayLabel} · ${timeLabel}`,
  };
}

export function buildPublicAnnouncementWhatsAppText(params: {
  startTime: string;
  endTime: string;
  timeZone: string;
  serviceTitle: string;
  staffName?: string | null;
  shareUrl: string;
  note?: string | null;
  locale?: string;
}): string {
  const locale = params.locale ?? "tr";
  const { dayLabel, timeLabel } = formatSlotDateRangeLabel(
    params.startTime,
    params.endTime,
    params.timeZone,
    locale
  );
  const staffPart = params.staffName ? ` (${params.staffName})` : "";
  const notePart = params.note?.trim() ? `\n${params.note.trim()}` : "";
  if (locale.startsWith("tr")) {
    return `${dayLabel} ${timeLabel} saatinde ${params.serviceTitle}${staffPart} için yer açıldı.${notePart}\nHemen almak için: ${params.shareUrl}`;
  }
  return `A slot just opened on ${dayLabel} at ${timeLabel} for ${params.serviceTitle}${staffPart}.${notePart}\nBook it now: ${params.shareUrl}`;
}

export function channelDisplayLabel(channel: WaitlistChannel, locale = "tr"): string {
  const isTr = locale.startsWith("tr");
  if (channel === WaitlistChannel.VOICE) return isTr ? "Telefon Araması" : "Phone Call";
  if (channel === WaitlistChannel.BOTH) return isTr ? "WhatsApp + Arama" : "WhatsApp + Call";
  return "WhatsApp";
}

export function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

export function buildHalfHourOptions(): Array<{ value: number; label: string }> {
  const options: Array<{ value: number; label: string }> = [];
  for (let m = 7 * 60; m <= 23 * 60; m += 30) {
    options.push({ value: m, label: formatMinutesAsClock(m) });
  }
  return options;
}
