import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mockUpsert = vi.fn();
const mockFindUnique = vi.fn();

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
  cookies: vi.fn().mockResolvedValue({ getAll: () => [] }),
}));

vi.mock("@lib/buildLegacyCtx", () => ({
  buildLegacyRequest: vi.fn().mockReturnValue({}),
}));

vi.mock("@lib/server/isSameOriginRequest", () => ({
  isSameOriginRequest: vi.fn().mockReturnValue(true),
}));

vi.mock("@rondevu/features/auth/lib/getServerSession", () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { id: 42 } }),
}));

vi.mock("@rondevu/prisma", () => ({
  prisma: {
    whatsAppPreference: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      upsert: (...args: unknown[]) => mockUpsert(...args),
    },
  },
}));

describe("POST /api/whatsapp/preferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindUnique.mockResolvedValue(null);
    mockUpsert.mockResolvedValue({});
  });

  it("normalizes local Turkish 0555 format to E.164 before saving", async () => {
    const request = new Request("https://rondevu.org/api/whatsapp/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true, phoneNumber: "0555 111 22 33" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toEqual({ enabled: true, phoneNumber: "+905551112233" });
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 42 },
        create: expect.objectContaining({ phoneNumber: "+905551112233" }),
        update: expect.objectContaining({ phoneNumber: "+905551112233" }),
      })
    );
  });

  it("rejects invalid short phone numbers with 400", async () => {
    const request = new Request("https://rondevu.org/api/whatsapp/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true, phoneNumber: "123" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
