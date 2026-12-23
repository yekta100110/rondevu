import { parseWorkspaceCookie } from "@rondevu/lib/workspace";
import { TRPCError } from "@trpc/server";

type AccessChecker = {
  hasAccess(userId: number): Promise<boolean>;
  hasTeamAccess?: (userId: number, teamId: number) => Promise<boolean>;
  findFirstCoveredTeamId?: (userId: number) => Promise<number | null>;
  isBookingInTeam?: (bookingRef: { id?: number; uid?: string }, teamId: number) => Promise<boolean>;
  isUserInTeam?: (userId: number, teamId: number) => Promise<boolean>;
};

const loadAccessChecker = async (): Promise<AccessChecker> => {
  const { getBillingService } = await import("@rondevu/features/billing-polar/di/BillingService.container");
  const { prisma } = await import("@rondevu/prisma");
  const billingService = getBillingService();
  return {
    hasAccess: (userId) => billingService.hasAccess(userId),
    hasTeamAccess: (userId, teamId) => billingService.hasTeamAccess(userId, teamId),
    findFirstCoveredTeamId: (userId) => billingService.findFirstCoveredTeamId(userId),
    isBookingInTeam: async (bookingRef, teamId) => {
      const booking = await prisma.booking.findFirst({
        where: bookingRef.uid ? { uid: bookingRef.uid } : { id: bookingRef.id },
        select: {
          eventType: {
            select: {
              teamId: true,
              parent: { select: { teamId: true } },
            },
          },
        },
      });
      if (!booking) return false;
      return booking.eventType?.teamId === teamId || booking.eventType?.parent?.teamId === teamId;
    },
    isUserInTeam: async (userId, teamId) => {
      const membership = await prisma.membership.findFirst({
        where: { userId, teamId, accepted: true },
        select: { id: true },
      });
      return Boolean(membership);
    },
  };
};

const PERSONAL_ONLY_MUTATION_PATHS = new Set<string>([
  "viewer.teams.create",
  "viewer.eventTypes.create",
  "viewer.eventTypes.duplicate",
  "viewer.eventTypes.heavy.create",
]);

const TEAM_COVERED_MUTATION_PREFIXES = [
  "viewer.teams.",
  "viewer.bookings.",
  "viewer.ooo.",
  "viewer.reviews.",
  "viewer.dashboard.",
  "viewer.noShowPolicy.",
];

function isTeamCoveredMutationPath(path?: string): boolean {
  if (!path) return true;
  if (PERSONAL_ONLY_MUTATION_PATHS.has(path)) return false;
  return TEAM_COVERED_MUTATION_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function assertTargetMatchesTeamScope(params: {
  path?: string;
  rawInput?: unknown;
  workspaceTeamId: number;
  checker: AccessChecker;
}): Promise<void> {
  const inputObj = asRecord(params.rawInput);
  if (!inputObj) return;

  // Reject explicit personal scope (teamId: null) or cross-team scope (teamId !== workspaceTeamId).
  if ("teamId" in inputObj && inputObj.teamId !== undefined) {
    if (inputObj.teamId !== params.workspaceTeamId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
    }
  }

  // Team router mutations must explicitly target the active covered team.
  if (params.path?.startsWith("viewer.teams.")) {
    const targetTeamId =
      typeof inputObj.teamId === "number"
        ? inputObj.teamId
        : typeof inputObj.id === "number"
          ? inputObj.id
          : undefined;
    if (targetTeamId === undefined || targetTeamId !== params.workspaceTeamId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
    }
  }

  // OOO mutations redirecting to another user must target a member of the active covered team.
  if (
    params.path?.startsWith("viewer.ooo.") &&
    typeof inputObj.toTeamUserId === "number" &&
    params.checker.isUserInTeam
  ) {
    const inTeam = await params.checker.isUserInTeam(inputObj.toTeamUserId, params.workspaceTeamId);
    if (!inTeam) {
      throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
    }
  }

  // Booking mutations targeting a specific booking must belong to the active covered team.
  if (params.path?.startsWith("viewer.bookings.") && params.checker.isBookingInTeam) {
    const bookingId =
      typeof inputObj.bookingId === "number"
        ? inputObj.bookingId
        : typeof inputObj.id === "number"
          ? inputObj.id
          : undefined;
    const bookingUid =
      typeof inputObj.bookingUid === "string"
        ? inputObj.bookingUid
        : typeof inputObj.uid === "string"
          ? inputObj.uid
          : undefined;
    if (bookingId !== undefined || bookingUid !== undefined) {
      const belongsToTeam = await params.checker.isBookingInTeam(
        { id: bookingId, uid: bookingUid },
        params.workspaceTeamId
      );
      if (!belongsToTeam) {
        throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
      }
    }
  }
}

/**
 * Without paid access the panel is read-only: every mutation is refused unless the procedure is built
 * from `authedProcedureWithoutPaywall` (billing, password, profile). Queries stay open so the billing
 * page and the redirect can still load.
 *
 * Team members without a personal plan may only execute team-scoped mutations while explicitly inside
 * a covered team workspace (`rondevu_workspace=team:<id>`). Missing or personal workspace cookies
 * strictly require personal paid access to prevent personal-resource paywall bypass.
 */
export async function assertPaidAccessForMutation(
  input: {
    type: string;
    userId: number | undefined;
    workspaceCookie?: string | null;
    path?: string;
    rawInput?: unknown;
  },
  getChecker: () => Promise<AccessChecker> = loadAccessChecker
): Promise<void> {
  if (input.type !== "mutation") return;
  if (typeof input.userId !== "number") throw new TRPCError({ code: "UNAUTHORIZED" });

  const checker = await getChecker();
  if (await checker.hasAccess(input.userId)) return;

  if (!isTeamCoveredMutationPath(input.path)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
  }

  const workspace = parseWorkspaceCookie(input.workspaceCookie);
  if (workspace?.mode === "team" && checker.hasTeamAccess) {
    if (await checker.hasTeamAccess(input.userId, workspace.teamId)) {
      await assertTargetMatchesTeamScope({
        path: input.path,
        rawInput: input.rawInput,
        workspaceTeamId: workspace.teamId,
        checker,
      });
      return;
    }
  }

  throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
}
