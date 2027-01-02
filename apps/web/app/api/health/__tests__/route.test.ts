import prisma from "@rondevu/prisma";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

vi.mock("@rondevu/prisma", () => {
  const mockPrisma = {
    $queryRaw: vi.fn(),
  };
  return {
    default: mockPrisma,
    prisma: mockPrisma,
  };
});

const mockQueryRaw = vi.mocked(prisma.$queryRaw);

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 when database responds to SELECT 1", async () => {
    mockQueryRaw.mockResolvedValue([{ "?column?": 1 }] as never);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body).toEqual({ ok: true, db: "ok" });
  });

  it("returns 503 when database is unreachable (EHOSTUNREACH)", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockQueryRaw.mockRejectedValue(new Error("connect EHOSTUNREACH 10.0.1.3:5432"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body).toEqual({ ok: false, db: "unreachable" });
    expect(consoleSpy).toHaveBeenCalledWith("[health] Database check failed:", expect.any(Error));
    consoleSpy.mockRestore();
  });
});
