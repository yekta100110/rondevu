export type DefaultAvatarOption = {
  id: string;
  url: string;
  labelKey: string;
};

export const DEFAULT_AVATARS: readonly DefaultAvatarOption[] = [
  { id: "avatar-1", url: "/avatars/defaults/avatar-1.svg", labelKey: "avatar_preset_1" },
  { id: "avatar-2", url: "/avatars/defaults/avatar-2.svg", labelKey: "avatar_preset_2" },
  { id: "avatar-3", url: "/avatars/defaults/avatar-3.svg", labelKey: "avatar_preset_3" },
  { id: "avatar-4", url: "/avatars/defaults/avatar-4.svg", labelKey: "avatar_preset_4" },
  { id: "avatar-5", url: "/avatars/defaults/avatar-5.svg", labelKey: "avatar_preset_5" },
  { id: "avatar-6", url: "/avatars/defaults/avatar-6.svg", labelKey: "avatar_preset_6" },
] as const;

const DEFAULT_AVATAR_URL_SET = new Set<string>(DEFAULT_AVATARS.map((item) => item.url));

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/** Deterministically maps a user id / username / name to one of the 6 default SVG avatars. */
export function getDefaultAvatarUrl(seed?: string | number | null): string {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    const index = Math.abs(Math.trunc(seed)) % DEFAULT_AVATARS.length;
    return DEFAULT_AVATARS[index].url;
  }
  if (typeof seed === "string" && seed.trim().length > 0) {
    const index = hashSeed(seed.trim().toLowerCase()) % DEFAULT_AVATARS.length;
    return DEFAULT_AVATARS[index].url;
  }
  return DEFAULT_AVATARS[0].url;
}

export function isDefaultAvatarUrl(url?: string | null): boolean {
  if (!url) return false;
  if (DEFAULT_AVATAR_URL_SET.has(url)) return true;
  for (const option of DEFAULT_AVATARS) {
    if (url.endsWith(option.url)) return true;
  }
  return false;
}
