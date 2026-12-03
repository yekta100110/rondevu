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

/**
 * Without paid access the panel is read-only: every mutation is refused unless the procedure is built
 * from `authedProcedureWithoutPaywall` (billing, password, profile). Queries stay open so the billing
 * page and the redirect can still load.
 *
 * When operating inside an active team workspace (or before an explicit personal switch), a team
 * member is covered by their team owner's active plan — except for strictly personal mutations
 * (e.g. creating a personal event type or creating a new team), which always require a personal plan.
 */
export async function assertPaidAccessForMutation(
  input: { type: string; userId: number | undefined; workspaceCookie?: string | null; path?: string },
  getChecker: () => Promise<AccessChecker> = loadAccessChecker
): Promise<void> {
  if (input.type !== "mutation") return;
  if (typeof input.userId !== "number") throw new TRPCError({ code: "UNAUTHORIZED" });

  const checker = await getChecker();
  if (await checker.hasAccess(input.userId)) return;

  if (input.path && PERSONAL_ONLY_MUTATION_PATHS.has(input.path)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
  }

  const workspace = parseWorkspaceCookie(input.workspaceCookie);
  if (workspace?.mode === "personal") {
    throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
  }

  if (workspace?.mode === "team" && checker.hasTeamAccess) {
    if (await checker.hasTeamAccess(input.userId, workspace.teamId)) return;
  } else if (!workspace && checker.findFirstCoveredTeamId) {
    if ((await checker.findFirstCoveredTeamId(input.userId)) !== null) return;
  }

  throw new TRPCError({ code: "FORBIDDEN", message: "billing_access_required" });
}
