import { describe, expect, it } from "vitest";
import { DEFAULT_AVATARS, getDefaultAvatarUrl, isDefaultAvatarUrl } from "./defaultAvatars";

describe("defaultAvatars", () => {
  it("exposes 6 architectural default SVG avatars", () => {
    expect(DEFAULT_AVATARS).toHaveLength(6);
    for (const option of DEFAULT_AVATARS) {
      expect(option.url).toMatch(/^\/avatars\/defaults\/avatar-[1-6]\.svg$/);
    }
  });

  it("deterministically maps numeric and string seeds", () => {
    const first = getDefaultAvatarUrl(42);
    const second = getDefaultAvatarUrl(42);
    expect(first).toBe(second);
    expect(isDefaultAvatarUrl(first)).toBe(true);

    const byName = getDefaultAvatarUrl("Stüdyo Kuzey");
    expect(byName).toBe(getDefaultAvatarUrl("  stüdyo kuzey "));
    expect(isDefaultAvatarUrl(byName)).toBe(true);
  });

  it("falls back to avatar-1 when seed is empty", () => {
    expect(getDefaultAvatarUrl(null)).toBe("/avatars/defaults/avatar-1.svg");
    expect(getDefaultAvatarUrl("")).toBe("/avatars/defaults/avatar-1.svg");
  });

  it("identifies default vs custom avatar URLs", () => {
    expect(isDefaultAvatarUrl("/avatars/defaults/avatar-3.svg")).toBe(true);
    expect(isDefaultAvatarUrl("https://rondevu.org/avatars/defaults/avatar-5.svg")).toBe(true);
    expect(isDefaultAvatarUrl("https://example.com/custom.png")).toBe(false);
    expect(isDefaultAvatarUrl(null)).toBe(false);
  });
});
