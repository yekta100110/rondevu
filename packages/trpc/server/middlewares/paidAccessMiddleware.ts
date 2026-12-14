import { parseWorkspaceCookie } from "@rondevu/lib/workspace";
import { TRPCError } from "@trpc/server";

type AccessChecker = {
  hasAccess(userId: number): Promise<boolean>;
  hasTeamAccess?: (userId: number, teamId: number) => Promise<boolean>;
  findFirstCoveredTeamId?: (userId: number) => Promise<number | null>;
};

const loadAccessChecker = async (): Promise<AccessChecker> => {
  const { getBillingService } = await import("@rondevu/features/billing-polar/di/BillingService.container");
  return getBillingService();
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
];

function isTeamCoveredMutationPath(path?: string): boolean {
  if (!path) return true;
  if (PERSONAL_ONLY_MUTATION_PATHS.has(path)) return false;
  return TEAM_COVERED_MUTATION_PREFIXES.some((prefix) => path.startsWith(prefix));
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
  input: { type: string; userId: number | undefined; workspaceCookie?: string | null; path?: string },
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
    if (await checker.hasTeamAccess(input.userId, workspace.teamId)) return;
  }

  throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
}
