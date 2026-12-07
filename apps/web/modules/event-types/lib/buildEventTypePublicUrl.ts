/**
 * Builds the public booking path/URL for an event type.
 * Team public bookings live at `/team/[slug]?service=[eventSlug]` (there is no `/team/[slug]/[type]` route).
 */
export function buildEventTypePublicPath({
  profileSlug,
  eventSlug,
  isTeam,
}: {
  profileSlug?: string | null;
  eventSlug?: string | null;
  isTeam: boolean;
}): string {
  const normalizedProfile = (profileSlug ?? "").replace(/^\/+/, "");
  if (isTeam) {
    const teamPath = normalizedProfile.startsWith("team/") ? normalizedProfile : `team/${normalizedProfile}`;
    const trimmedEventSlug = eventSlug?.trim();
    return trimmedEventSlug ? `${teamPath}?service=${encodeURIComponent(trimmedEventSlug)}` : teamPath;
  }

  return `${normalizedProfile}/${eventSlug ?? ""}`;
}

export function buildEventTypePublicUrl({
  bookerUrl,
  profileSlug,
  eventSlug,
  isTeam,
}: {
  bookerUrl: string;
  profileSlug?: string | null;
  eventSlug?: string | null;
  isTeam: boolean;
}): string {
  const publicPath = buildEventTypePublicPath({ profileSlug, eventSlug, isTeam });
  const normalizedBase = bookerUrl.replace(/\/+$/, "");
  return `${normalizedBase}/${publicPath}`;
}
