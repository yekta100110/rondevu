import { getDefaultAvatarUrl } from "@rondevu/lib/defaultAvatars";
import type { Team } from "@rondevu/prisma/client";

/**
 * Given an avatar URL and a name, return the avatar URL or a deterministic
 * architectural default SVG avatar instead of a remote letter-initials image.
 */
export function getPlaceholderAvatar(avatar: string | null | undefined, name: string | null | undefined) {
  return avatar || getDefaultAvatarUrl(name);
}

export function getOrgOrTeamAvatar(
  team: Pick<Team, "logoUrl" | "name"> & { parent?: Pick<Team, "logoUrl"> | null }
) {
  return getPlaceholderAvatar(team.logoUrl || team.parent?.logoUrl, team.name);
}
