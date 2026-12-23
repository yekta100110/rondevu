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
