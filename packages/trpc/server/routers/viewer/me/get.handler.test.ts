import { IdentityProvider } from "@rondevu/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcSessionUser } from "../../../types";

const {
  mockFindAllProfilesForUserIncludingMovedUser,
  mockEnrichUserWithTheProfile,
  mockFindUnique,
  mockFindMany,
  mockMembershipFindMany,
  mockGetTeamIdsWithPermission,
  MockUserRepository,
  MockPermissionCheckService,
} = vi.hoisted(() => {
  const mockFindAllProfilesForUserIncludingMovedUser = vi.fn();
  const mockEnrichUserWithTheProfile = vi.fn();
  const mockFindUnique = vi.fn();
  const mockFindMany = vi.fn();
  const mockMembershipFindMany = vi.fn();
  const mockGetTeamIdsWithPermission = vi.fn();

  class MockUserRepository {
    enrichUserWithTheProfile = (...args: unknown[]) => mockEnrichUserWithTheProfile(...args);
  }

  class MockPermissionCheckService {
    getTeamIdsWithPermission = (...args: unknown[]) => mockGetTeamIdsWithPermission(...args);
  }

  return {
    mockFindAllProfilesForUserIncludingMovedUser,
    mockEnrichUserWithTheProfile,
    mockFindUnique,
    mockFindMany,
    mockMembershipFindMany,
    mockGetTeamIdsWithPermission,
    MockUserRepository,
    MockPermissionCheckService,
  };
});

vi.mock("@rondevu/features/profile/repositories/ProfileRepository", () => ({
  ProfileRepository: {
    findAllProfilesForUserIncludingMovedUser: (...args: unknown[]) =>
      mockFindAllProfilesForUserIncludingMovedUser(...args),
    buildPersonalProfileFromUser: vi.fn(() => ({ upId: "usr_1" })),
  },
}));

vi.mock("@rondevu/features/users/repositories/UserRepository", () => ({
  UserRepository: MockUserRepository,
}));

vi.mock("@rondevu/features/pbac/services/permission-check.service", () => ({
  PermissionCheckService: MockPermissionCheckService,
}));

vi.mock("@rondevu/lib/getAvatarUrl", () => ({
  getUserAvatarUrl: vi.fn(() => "https://avatar.example.com/1"),
}));

vi.mock("@rondevu/prisma", () => {
  const mockPrisma = {
    secondaryEmail: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
    membership: {
      findMany: (...args: unknown[]) => mockMembershipFindMany(...args),
      count: vi.fn(async () => 0),
    },
    account: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
    user: {
      findUnique: vi.fn(async () => null),
    },
    billingManualAccess: {
      findUnique: vi.fn(async () => null),
    },
    billingSubscription: {
      findMany: vi.fn(async () => []),
    },
  };
  return {
    default: mockPrisma,
    prisma: mockPrisma,
    readonlyPrisma: mockPrisma,
  };
});

import { getHandler } from "./get.handler";

describe("getHandler - identity provider email lookup", () => {
  const baseUser = {
    id: 1,
    name: "Test User",
    email: "test@example.com",
    username: "testuser",
    emailVerified: new Date(),
    bufferTime: 0,
    locale: "en",
    timeFormat: 12,
    timeZone: "UTC",
    avatar: null,
    avatarUrl: null,
    createdDate: new Date(),
    trialEndsAt: null,
    defaultScheduleId: null,
    completedOnboarding: true,
    twoFactorEnabled: false,
    brandColor: "#000000",
    darkBrandColor: "#ffffff",
    bio: null,
    weekStart: "Monday",
    theme: null,
    appTheme: null,
    hideBranding: false,
    metadata: null,
    defaultBookerLayouts: null,
    allowDynamicBooking: true,
    allowSEOIndexing: true,
    receiveMonthlyDigestEmail: true,
    requiresBookerEmailVerification: false,
    role: "USER",
    organization: null,
    teams: [],
  };

  function createCtx(overrides: Partial<typeof baseUser> = {}) {
    return {
      user: { ...baseUser, ...overrides } as unknown as NonNullable<TrpcSessionUser>,
      session: { upId: "usr_1" } as any,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();

    mockFindAllProfilesForUserIncludingMovedUser.mockResolvedValue([]);
    mockEnrichUserWithTheProfile.mockImplementation(({ user }) => ({
      ...user,
      profile: null,
    }));
    mockFindMany.mockResolvedValue([]);
    mockMembershipFindMany.mockResolvedValue([]);
    mockGetTeamIdsWithPermission.mockResolvedValue([]);
    mockFindUnique.mockResolvedValue(null);
  });

  it("maps AZUREAD identity provider to 'azure-ad' in account lookup", async () => {
    const ctx = createCtx({
      identityProvider: IdentityProvider.AZUREAD,
      identityProviderId: "azure-provider-id-123",
    } as any);
    mockEnrichUserWithTheProfile.mockImplementation(({ user }) => ({
      ...user,
      identityProvider: IdentityProvider.AZUREAD,
      identityProviderId: "azure-provider-id-123",
      profile: null,
    }));
    mockFindUnique.mockResolvedValue({ providerEmail: "azure@example.com" });

    const result = await getHandler({ ctx, input: {} });

    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider_providerAccountId: {
            provider: "azure-ad",
            providerAccountId: "azure-provider-id-123",
          },
        },
      })
    );
    expect(result.identityProviderEmail).toBe("azure@example.com");
  });

  it("maps GOOGLE identity provider to 'google' in account lookup", async () => {
    const ctx = createCtx({
      identityProvider: IdentityProvider.GOOGLE,
      identityProviderId: "google-id-456",
    } as any);
    mockEnrichUserWithTheProfile.mockImplementation(({ user }) => ({
      ...user,
      identityProvider: IdentityProvider.GOOGLE,
      identityProviderId: "google-id-456",
      profile: null,
    }));
    mockFindUnique.mockResolvedValue({ providerEmail: "google@example.com" });

    const result = await getHandler({ ctx, input: {} });

    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId: "google-id-456",
          },
        },
      })
    );
    expect(result.identityProviderEmail).toBe("google@example.com");
  });

  it("maps CAL identity provider to 'cal' in account lookup", async () => {
    const ctx = createCtx({
      identityProvider: IdentityProvider.CAL,
      identityProviderId: "rondevu-id-789",
    } as any);
    mockEnrichUserWithTheProfile.mockImplementation(({ user }) => ({
      ...user,
      identityProvider: IdentityProvider.CAL,
      identityProviderId: "rondevu-id-789",
      profile: null,
    }));
    mockFindUnique.mockResolvedValue(null);

    const result = await getHandler({ ctx, input: {} });

    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider_providerAccountId: {
            provider: "cal",
            providerAccountId: "rondevu-id-789",
          },
        },
      })
    );
    expect(result.identityProviderEmail).toBe("");
  });

  it("returns empty string when no account found", async () => {
    const ctx = createCtx({
      identityProvider: IdentityProvider.AZUREAD,
      identityProviderId: "nonexistent-id",
    } as any);
    mockEnrichUserWithTheProfile.mockImplementation(({ user }) => ({
      ...user,
      identityProvider: IdentityProvider.AZUREAD,
      identityProviderId: "nonexistent-id",
      profile: null,
    }));
    mockFindUnique.mockResolvedValue(null);

    const result = await getHandler({ ctx, input: {} });

    expect(result.identityProviderEmail).toBe("");
  });

  it("returns personal accountMode when user has no team memberships", async () => {
    const ctx = createCtx();
    mockMembershipFindMany.mockResolvedValue([]);

    const result = await getHandler({ ctx, input: {} });

    expect(result.accountMode).toBe("personal");
    expect(result.hasTeam).toBe(false);
    expect(result.hasPendingTeamInvites).toBe(false);
    expect(result.teamSummary).toBeNull();
  });

  it("returns team accountMode and teamSummary when user has an accepted team membership", async () => {
    const ctx = createCtx();
    mockMembershipFindMany.mockResolvedValue([
      {
        accepted: true,
        role: "OWNER",
        team: {
          id: 42,
          name: "Klinik Ekibi",
          slug: "klinik-ekibi",
          logoUrl: null,
          _count: { members: 4 },
        },
      },
    ]);

    const result = await getHandler({ ctx, input: {} });

    expect(result.accountMode).toBe("team");
    expect(result.hasTeam).toBe(true);
    expect(result.hasPendingTeamInvites).toBe(false);
    expect(result.teamRole).toBe("OWNER");
    expect(result.teamSummary).toEqual({
      id: 42,
      name: "Klinik Ekibi",
      slug: "klinik-ekibi",
      logoUrl: null,
      memberCount: 4,
    });
    expect(result.teams).toEqual([
      expect.objectContaining({
        id: 42,
        name: "Klinik Ekibi",
        slug: "klinik-ekibi",
        logoUrl: null,
        memberCount: 4,
        role: "OWNER",
        staffRole: "OWNER",
        permissions: expect.objectContaining({
          canManageTeam: true,
          canViewFinance: true,
          canViewAllBookings: true,
        }),
      }),
    ]);
  });

  it("marks hasPendingTeamInvites when user has an unaccepted invite", async () => {
    const ctx = createCtx();
    mockMembershipFindMany.mockResolvedValue([
      {
        accepted: false,
        role: "MEMBER",
        team: { id: 99, name: "Salon Ekibi", slug: "salon-ekibi" },
      },
    ]);

    const result = await getHandler({ ctx, input: {} });

    expect(result.accountMode).toBe("personal");
    expect(result.hasTeam).toBe(false);
    expect(result.hasPendingTeamInvites).toBe(true);
  });

  it("switches accountMode to personal when rondevu_workspace cookie is personal", async () => {
    const ctx = {
      ...createCtx(),
      req: { cookies: { rondevu_workspace: "personal" } },
    };
    mockMembershipFindMany.mockResolvedValue([
      {
        accepted: true,
        role: "OWNER",
        team: {
          id: 42,
          name: "Klinik Ekibi",
          slug: "klinik-ekibi",
          logoUrl: null,
          _count: { members: 4 },
        },
      },
    ]);

    const result = await getHandler({ ctx, input: {} });

    expect(result.accountMode).toBe("personal");
    expect(result.hasTeam).toBe(true);
  });

  it("selects the requested team in teamSummary when rondevu_workspace cookie specifies a team", async () => {
    const ctx = {
      ...createCtx(),
      req: { cookies: { rondevu_workspace: "team:77" } },
    };
    mockMembershipFindMany.mockResolvedValue([
      {
        accepted: true,
        role: "OWNER",
        team: { id: 42, name: "Birinci", slug: "birinci", logoUrl: null, _count: { members: 2 } },
      },
      {
        accepted: true,
        role: "MEMBER",
        team: { id: 77, name: "İkinci", slug: "ikinci", logoUrl: null, _count: { members: 5 } },
      },
    ]);

    const result = await getHandler({ ctx, input: {} });

    expect(result.accountMode).toBe("team");
    expect(result.teamRole).toBe("MEMBER");
    expect(result.teamSummary).toEqual({
      id: 77,
      name: "İkinci",
      slug: "ikinci",
      logoUrl: null,
      memberCount: 5,
    });
  });
});
