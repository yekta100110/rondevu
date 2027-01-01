import type { WorkingHours } from "@rondevu/features/teams/lib/workingHours";
import { WEBAPP_URL } from "@rondevu/lib/constants";

const DISPLAY_HOST = WEBAPP_URL.replace(/^https?:\/\//, "").replace(/\/$/, "");

export function getTeamPublicPath(slug: string): string {
  const cleanSlug = slug.replace(/^\/+/, "");
  return `/team/${cleanSlug}`;
}

export function getTeamPublicUrl(slug: string): string {
  return `${WEBAPP_URL.replace(/\/$/, "")}${getTeamPublicPath(slug)}`;
}

export function getTeamPublicUrlPrefix(): string {
  return `${DISPLAY_HOST}/team/`;
}

export function getTeamPublicDisplayUrl(slug: string): string {
  return `${getTeamPublicUrlPrefix()}${slug.replace(/^\/+/, "")}`;
}

export function sanitizeTeamSlugDraft(value: string): string {
  return value
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 48);
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "R";
  return cleaned
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toLocaleUpperCase("tr-TR");
}

const ORDERED_WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

const DAY_LABEL_KEYS: Record<number, string> = {
  1: "team_day_mon",
  2: "team_day_tue",
  3: "team_day_wed",
  4: "team_day_thu",
  5: "team_day_fri",
  6: "team_day_sat",
  0: "team_day_sun",
};

export function formatWorkingHoursSummary(
  hours: WorkingHours | null | undefined,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  if (!hours || hours.length === 0) {
    return t("team_hours_none");
  }

  const slotByDay = new Map<number, string>();
  for (const range of hours) {
    const slot = `${range.startTime}–${range.endTime}`;
    for (const day of range.days) {
      if (!slotByDay.has(day)) {
        slotByDay.set(day, slot);
      }
    }
  }

  const openOrdered = ORDERED_WEEK_DAYS.filter((d) => slotByDay.has(d));
  if (openOrdered.length === 0) {
    return t("team_hours_none");
  }

  const uniqueSlots = new Set(openOrdered.map((d) => slotByDay.get(d)!));
  if (uniqueSlots.size > 1) {
    return t("team_hours_variable", { count: openOrdered.length });
  }

  const sharedSlot = slotByDay.get(openOrdered[0])!;
  const indices = openOrdered.map((d) => ORDERED_WEEK_DAYS.indexOf(d));
  const groups: number[][] = [];

  for (const idx of indices) {
    const last = groups[groups.length - 1];
    if (last && last[last.length - 1] + 1 === idx) {
      last.push(idx);
    } else {
      groups.push([idx]);
    }
  }

  const dayText = groups
    .map((group) => {
      const firstLabel = t(DAY_LABEL_KEYS[ORDERED_WEEK_DAYS[group[0]]]);
      if (group.length === 1) return firstLabel;
      const lastLabel = t(DAY_LABEL_KEYS[ORDERED_WEEK_DAYS[group[group.length - 1]]]);
      return group.length === 2 ? `${firstLabel}, ${lastLabel}` : `${firstLabel}–${lastLabel}`;
    })
    .join(", ");

  return `${dayText} ${sharedSlot}`;
}

const KNOWN_ERROR_KEYS: Record<string, string> = {
  team_slug_taken: "team_error_slug_taken",
  team_slug_invalid: "team_error_slug_invalid",
  team_already_exists: "team_error_already_exists",
  team_forbidden: "team_error_forbidden",
  team_staff_not_found: "team_error_staff_not_found",
  team_email_invalid: "team_error_email_invalid",
  team_member_exists: "team_error_member_exists",
  team_email_pending_elsewhere: "team_error_email_pending_elsewhere",
  team_email_in_use: "team_error_email_in_use",
  team_cannot_remove_owner: "team_error_cannot_remove_owner",
  team_role_forbidden: "team_error_role_forbidden",
  team_staff_pending: "team_error_staff_pending",
  team_working_hours_order: "team_error_working_hours_order",
  team_service_slug_taken: "team_error_service_slug_taken",
};

export function translateTeamError(t: (key: string) => string, error: unknown): string {
  if (error instanceof Error) {
    const mapped = KNOWN_ERROR_KEYS[error.message];
    if (mapped) return t(mapped);
    for (const [code, i18nKey] of Object.entries(KNOWN_ERROR_KEYS)) {
      if (error.message.includes(code)) return t(i18nKey);
    }
  }
  return t("something_went_wrong");
}
