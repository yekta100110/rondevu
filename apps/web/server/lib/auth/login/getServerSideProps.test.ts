import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import prisma from "@rondevu/prisma";
import type { GetServerSidePropsContext } from "next";
import { getCsrfToken } from "next-auth/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getServerSideProps } from "./getServerSideProps";

vi.mock("@rondevu/features/auth/lib/getServerSession", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@rondevu/prisma", () => {
  const mockPrisma = {
    user: {
      findFirst: vi.fn(),
    },
  };
  return {
    default: mockPrisma,
    prisma: mockPrisma,
  };
});

vi.mock("next-auth/react", () => ({
  getCsrfToken: vi.fn(),
}));

vi.mock("@server/lib/constants", () => ({
  IS_GOOGLE_LOGIN_ENABLED: false,
}));

const mockGetServerSession = vi.mocked(getServerSession);
const mockUserFindFirst = vi.mocked(prisma.user.findFirst);
const mockGetCsrfToken = vi.mocked(getCsrfToken);

function createContext(overrides?: Partial<GetServerSidePropsContext>): GetServerSidePropsContext {
  return {
    req: { headers: {}, cookies: {} } as unknown as GetServerSidePropsContext["req"],
    res: {} as unknown as GetServerSidePropsContext["res"],
    query: {},
    resolvedUrl: "/auth/login",
    ...overrides,
  };
}

describe("auth/login getServerSideProps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(null);
    mockUserFindFirst.mockResolvedValue({ id: 1 } as never);
    mockGetCsrfToken.mockResolvedValue("csrf-token-123");
  });

  it("returns login props when user exists and no session is active", async () => {
    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      props: {
        csrfToken: "csrf-token-123",
        isGoogleLoginEnabled: false,
        isOutlookLoginEnabled: false,
        totpEmail: null,
      },
    });
  });

  it("redirects to /auth/setup when database reports zero users", async () => {
    mockUserFindFirst.mockResolvedValue(null);

    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      redirect: {
        destination: "/auth/setup",
        permanent: false,
      },
    });
  });

  it("redirects authenticated users to /bugun", async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 1 } } as never);

    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      redirect: {
        destination: "/bugun",
        permanent: false,
      },
    });
  });

  it("does not throw 500 when database is unreachable (EHOSTUNREACH) during user existence check", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockUserFindFirst.mockRejectedValue(new Error("connect EHOSTUNREACH 10.0.1.3:5432"));

    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      props: {
        csrfToken: "csrf-token-123",
        isGoogleLoginEnabled: false,
        isOutlookLoginEnabled: false,
        totpEmail: null,
      },
    });
    expect(consoleSpy).toHaveBeenCalledWith(
      "[auth/login] Failed to check initial user existence:",
      expect.any(Error)
    );
    consoleSpy.mockRestore();
  });

  it("does not throw 500 when getServerSession fails on malformed/stale cookie", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockGetServerSession.mockRejectedValue(new Error("JWT decryption failed"));

    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      props: {
        csrfToken: "csrf-token-123",
        isGoogleLoginEnabled: false,
        isOutlookLoginEnabled: false,
        totpEmail: null,
      },
    });
    expect(consoleSpy).toHaveBeenCalledWith(
      "[auth/login] Failed to resolve server session:",
      expect.any(Error)
    );
    consoleSpy.mockRestore();
  });

  it("falls back to null csrfToken when getCsrfToken throws", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockGetCsrfToken.mockRejectedValue(new Error("CSRF fetch error"));

    const result = await getServerSideProps(createContext());

    expect(result).toEqual({
      props: {
        csrfToken: null,
        isGoogleLoginEnabled: false,
        isOutlookLoginEnabled: false,
        totpEmail: null,
      },
    });
    expect(consoleSpy).toHaveBeenCalledWith("[auth/login] Failed to get CSRF token:", expect.any(Error));
    consoleSpy.mockRestore();
  });
});
