import { RONDEVU_URL } from "@rondevu/lib/constants";
import { getDefaultAvatarUrl } from "@rondevu/lib/defaultAvatars";
import type { User } from "@rondevu/prisma/client";
import { z } from "zod";

export const getAbsoluteAvatarUrl = (url: string): string => {
  const isAbsolute = z.string().url().safeParse(url).success;
  return isAbsolute ? url : RONDEVU_URL + url;
};

/**
 * Gives an organization aware avatar url for a user.
 * Falls back deterministically to one of the 6 architectural default SVG avatars.
 */
export const getUserAvatarUrl = (
  user: (Pick<User, "avatarUrl"> & Partial<Pick<User, "id" | "username" | "name">>) | undefined
): string => {
  if (user?.avatarUrl) {
    return getAbsoluteAvatarUrl(user.avatarUrl);
  }
  return RONDEVU_URL + getDefaultAvatarUrl(user?.id ?? user?.username ?? user?.name);
};
