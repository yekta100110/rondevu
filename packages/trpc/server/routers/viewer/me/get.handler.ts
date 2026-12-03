import { ProfileRepository } from "@rondevu/features/profile/repositories/ProfileRepository";
import { UserRepository } from "@rondevu/features/users/repositories/UserRepository";
import { getUserAvatarUrl } from "@rondevu/lib/getAvatarUrl";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import prisma from "@rondevu/prisma";
import { IdentityProvider, MembershipRole } from "@rondevu/prisma/enums";
import { userMetadata } from "@rondevu/prisma/zod-utils";
import type { TrpcSessionUser } from "@rondevu/trpc/server/types";
import type { Session } from "next-auth";
import type { TGetInputSchema } from "./get.schema";

class PermissionCheckService {
  constructor(_prisma?: unknown) {}
  async checkPermission(..._args: unknown[]) {
    return true;
  }
  async hasPermission(..._args: unknown[]) {
    return true;
  }
  async getTeamIdsWithPermission(..._args: unknown[]): Promise<number[]> {
    return [];
  }
}

type MeOptions = {
  ctx: {
    user: NonNullable<TrpcSessionUser>;
    session: Session;
    req?: { cookies?: Partial<Record<string, string>> };
  };
  input: TGetInputSchema;
};

export const getHandler = async ({ ctx, input }: MeOptions) => {
  const crypto = await import("node:crypto");

  const { user: sessionUser, session } = ctx;

  const allUserEnrichedProfiles =
    await ProfileRepository.findAllProfilesForUserIncludingMovedUser(sessionUser);

  const user = await new UserRepository(prisma).enrichUserWithTheProfile({
    user: sessionUser,
    upId: session.upId,
  });

  const secondaryEmails = await prisma.secondaryEmail.findMany({
    where: {
      userId: user.id,
    },
    select: {
      id: true,
      email: true,
      emailVerified: true,
    },
  });

  let passwordAdded = false;
  if (user.identityProvider !== IdentityProvider.CAL && input?.includePasswordAdded) {
    const userWithPassword = await prisma.user.findUnique({
      where: {
        id: user.id,
      },
      select: {
        password: true,
      },
    });
    if (userWithPassword?.password?.hash) {
      passwordAdded = true;
    }
  }

  let identityProviderEmail = "";
  if (user.identityProviderId) {
    const account = await prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider:
            user.identityProvider === IdentityProvider.AZUREAD
              ? "azure-ad"
              : user.identityProvider.toLowerCase(),
          providerAccountId: user.identityProviderId,
        },
      },
      select: { providerEmail: true },
    });
    identityProviderEmail = account?.providerEmail || "";
  }

  const userMetadataPrased = userMetadata.parse(user.metadata);

  // Destructuring here only makes it more illegible
  // pick only the part we want to expose in the API

  const profileData = user.organization?.isPlatform
    ? {
        organizationId: null,
        organization: { id: -1, isPlatform: true, slug: "", isOrgAdmin: false },
        username: user.username ?? null,
        profile: ProfileRepository.buildPersonalProfileFromUser({ user }),
        profiles: [],
      }
    : {
        organizationId: user.profile?.organizationId ?? null,
        organization: user.organization,
        username: user.profile?.username ?? user.username ?? null,
        profile: user.profile ?? null,
        profiles: allUserEnrichedProfiles,
        organizationSettings: user?.profile?.organization?.organizationSettings,
      };

  const permissionCheckService = new PermissionCheckService();
  const [teamsWithWritePermission, teamMemberships] = await Promise.all([
    permissionCheckService.getTeamIdsWithPermission({
      userId: user.id,
      permission: "team.update",
      fallbackRoles: [MembershipRole.ADMIN, MembershipRole.OWNER],
    }),
    prisma.membership.findMany({
      where: {
        userId: user.id,
        team: { isOrganization: false },
      },
      select: {
        accepted: true,
        role: true,
        team: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            _count: {
              select: {
                members: {
                  where: { accepted: true },
                },
              },
            },
          },
        },
      },
      orderBy: { id: "asc" },
    }),
  ]);
  const canUpdateTeams = teamsWithWritePermission.length > 0;
  const acceptedTeamMemberships = teamMemberships.filter((m) => m.accepted);
  const acceptedTeamMembership = acceptedTeamMemberships[0] ?? null;
  const hasTeam = acceptedTeamMembership !== null;
  const hasPendingTeamInvites = teamMemberships.some((m) => !m.accepted);
  const teams = acceptedTeamMemberships.map((m) => ({
    id: m.team.id,
    name: m.team.name,
    slug: m.team.slug,
    logoUrl: m.team.logoUrl ?? null,
    memberCount: m.team._count?.members ?? 1,
    role: m.role,
  }));

  const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
  const preferredTeam =
    workspacePref?.mode === "team" ? (teams.find((t) => t.id === workspacePref.teamId) ?? null) : null;

  let accountMode: "team" | "personal";
  if (workspacePref?.mode === "personal") {
    accountMode = "personal";
  } else if (preferredTeam) {
    accountMode = "team";
  } else {
    accountMode = hasTeam || userMetadataPrased?.accountType === "team" ? "team" : "personal";
  }

  const activeTeam = preferredTeam ?? teams[0] ?? null;
  const teamRole = activeTeam?.role ?? null;
  const teamSummary = activeTeam
    ? {
        id: activeTeam.id,
        name: activeTeam.name,
        slug: activeTeam.slug,
        logoUrl: activeTeam.logoUrl,
        memberCount: activeTeam.memberCount,
      }
    : null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailMd5: crypto.createHash("md5").update(user.email).digest("hex"),
    emailVerified: user.emailVerified,
    bufferTime: user.bufferTime,
    locale: user.locale,
    timeFormat: user.timeFormat,
    timeZone: user.timeZone,
    avatar: getUserAvatarUrl(user),
    avatarUrl: user.avatarUrl,
    createdDate: user.createdDate,
    trialEndsAt: user.trialEndsAt,
    defaultScheduleId: user.defaultScheduleId,
    completedOnboarding: user.completedOnboarding,
    twoFactorEnabled: user.twoFactorEnabled,
    identityProvider: user.identityProvider,
    identityProviderEmail,
    brandColor: user.brandColor,
    darkBrandColor: user.darkBrandColor,
    bio: user.bio,
    weekStart: user.weekStart,
    theme: user.theme,
    appTheme: user.appTheme,
    hideBranding: user.hideBranding,
    metadata: user.metadata,
    defaultBookerLayouts: user.defaultBookerLayouts,
    allowDynamicBooking: user.allowDynamicBooking,
    allowSEOIndexing: user.allowSEOIndexing,
    receiveMonthlyDigestEmail: user.receiveMonthlyDigestEmail,
    requiresBookerEmailVerification: user.requiresBookerEmailVerification,
    ...profileData,
    secondaryEmails,
    isPremium: userMetadataPrased?.isPremium,
    ...(passwordAdded ? { passwordAdded } : {}),
    canUpdateTeams,
    hasTeam,
    hasPendingTeamInvites,
    accountMode,
    teamRole,
    teamSummary,
    teams,
  };
};
