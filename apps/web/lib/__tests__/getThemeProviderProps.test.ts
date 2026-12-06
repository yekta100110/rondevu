import { EmbedTheme } from "@rondevu/features/embed/lib/constants";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { describe, expect, it } from "vitest";
import { getThemeProviderProps, getUniqueIdentifierForBookingPage } from "../getThemeProviderProps";

describe("getThemeProviderProps", () => {
  const fnArg = {
    props: {
      isBookingPage: false,
      isThemeSupported: true,
      nonce: "test-nonce",
    },
    isEmbedMode: false,
    embedNamespace: null,
    searchParams: new URLSearchParams() as unknown as ReadonlyURLSearchParams,
  };

  const forcedDarkProps = {
    key: "forcedDarkThemeKey",
    storageKey: "forcedDarkThemeKey",
    forcedTheme: "dark",
    defaultTheme: "dark",
    attribute: "class",
    nonce: "test-nonce",
    enableColorScheme: false,
    enableSystem: false,
  };

  describe("Single Dark Theme Support", () => {
    it.each([
      "/test",
      "/",
      "/en",
      "/pricing",
      "/en/pricing",
      "/plan-bilgi",
      "/event-types",
      "/settings/my-account/appearance",
      "/auth/login",
    ])("should force dark theme for %s", (pathname) => {
      const result = getThemeProviderProps({
        ...fnArg,
        pathname,
      });
      expect(result).toEqual(forcedDarkProps);
    });

    it("should force dark theme for booking pages outside embed mode", () => {
      const result = getThemeProviderProps({
        ...fnArg,
        pathname: "/free/30min",
        props: {
          ...fnArg.props,
          isBookingPage: true,
        },
      });
      expect(result).toEqual(forcedDarkProps);
    });
  });

  describe("Embed Mode Theme Support", () => {
    const embedProps = {
      ...fnArg,
      isEmbedMode: true,
    };

    const embedPageExpectedProps = {
      attribute: "class",
      nonce: "test-nonce",
      enableColorScheme: false,
      defaultTheme: "dark",
      enableSystem: false,
    };

    it("should handle embed mode with default dark theme", () => {
      const result = getThemeProviderProps({
        ...embedProps,
        embedNamespace: "ns",
        pathname: "/free",
      });
      const storageKey = "embed-theme-ns:free";
      expect(result).toEqual({
        ...embedPageExpectedProps,
        storageKey,
        key: storageKey,
      });
    });

    it("should handle embed mode with explicit theme", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("theme", EmbedTheme.dark);
      const result = getThemeProviderProps({
        ...embedProps,
        searchParams: searchParams as unknown as ReadonlyURLSearchParams,
        pathname: "/free",
        embedNamespace: "ns",
      });

      const expectedStorageKey = "embed-theme-ns:free:dark";
      expect(result).toEqual({
        ...embedPageExpectedProps,
        storageKey: expectedStorageKey,
        key: expectedStorageKey,
      });
    });

    it("should not append theme suffix for auto theme", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("theme", EmbedTheme.auto);

      const result = getThemeProviderProps({
        ...embedProps,
        searchParams: searchParams as unknown as ReadonlyURLSearchParams,
        pathname: "/free",
        embedNamespace: "ns",
      });

      expect(result).toEqual({
        ...embedPageExpectedProps,
        storageKey: "embed-theme-ns:free",
        key: "embed-theme-ns:free",
      });
    });
  });
});

describe("getUniqueIdentifierForBookingPage", () => {
  describe("User Pages", () => {
    it.each([
      { path: "/test", expected: "test" },
      { path: "/test/anything", expected: "test" },
    ])("should return $expected for $path", ({ path, expected }) => {
      const result = getUniqueIdentifierForBookingPage({ pathname: path });
      expect(result).toBe(expected);
    });

    it("should return / for root path", () => {
      const result = getUniqueIdentifierForBookingPage({ pathname: "/" });
      expect(result).toBe("/");
    });
  });

  describe("Team Pages", () => {
    it.each([
      { path: "/team/test", expected: "test" },
      { path: "/team/test/anything", expected: "test" },
    ])("should return $expected for $path", ({ path, expected }) => {
      const result = getUniqueIdentifierForBookingPage({ pathname: path });
      expect(result).toBe(expected);
    });
  });

  describe("Private Booking Pages", () => {
    it.each([
      { path: "/d/private", expected: "private" },
      { path: "/d/private/anything", expected: "private" },
    ])("should return $expected for $path", ({ path, expected }) => {
      const result = getUniqueIdentifierForBookingPage({ pathname: path });
      expect(result).toBe(expected);
    });
  });

  describe("Dynamic Booking Pages", () => {
    it.each([
      { path: "/john+jane", expected: "john+jane" },
      { path: "/john+jane/", expected: "john+jane" },
      { path: "/john+jane/anything", expected: "john+jane" },
      { path: "/john%2bjane/anything", expected: "john%2bjane" },
    ])("should return $expected for $path", ({ path, expected }) => {
      const result = getUniqueIdentifierForBookingPage({ pathname: path });
      expect(result).toBe(expected);
    });
  });
});
