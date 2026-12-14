import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import { FeaturesRepository } from "@rondevu/features/flags/features.repository";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { prisma } from "@rondevu/prisma";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export const BILLING_LOCKED_PATH = "/settings/my-account/billing?locked=1";
export const TEAM_LIMIT_PAYWALL_PATH = "/plan-bilgi?plan=monthly&reason=team-limit";

async function enforceEmailVerificationIfRequired(userId: number): Promise<void> {
  const featuresRepository = new FeaturesRepository(prisma);
  const emailVerificationEnabled =
    await featuresRepository.checkIfFeatureIsEnabledGlobally("email-verification");

  if (!emailVerificationEnabled) return;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      emailVerified: true,
      identityProvider: true,
    },
  });

  if (user && !user.emailVerified && user.identityProvider === "CAL") {
    redirect("/auth/verify-email");
  }
}

/**
 * Ensures page-level authentication and consistent `/auth/verify-email` enforcement on protected
 * panel and settings pages (including paywall-exempt pages like profile, password, 2FA, and billing).
 */
export async function requireAuthenticatedSession(options?: {
  callbackUrl?: string;
  skipEmailVerification?: boolean;
}) {
  const _headers = await headers();
  const _cookies = await cookies();
  const session = await getServerSession({ req: buildLegacyRequest(_headers, _cookies) });
  const userId = session?.user?.id;

  if (!userId) {
    const pathname = options?.callbackUrl ?? _headers.get("x-pathname") ?? "";
    const loginUrl = pathname
      ? `/auth/login?callbackUrl=${encodeURIComponent(pathname)}`
      : "/auth/login";
    redirect(loginUrl);
  }

  if (!options?.skipEmailVerification) {
    await enforceEmailVerificationIfRequired(userId);
  }

  return { session, userId, _headers, _cookies };
}

/**
 * Panel pages call this from page.tsx (layouts do not re-run on client navigation).
 * Enforces page-level session auth, consistent email verification, and paid/team access.
 *
 * Team members without a personal plan cannot use the personal workspace (paywall applies),
 * but are covered by their team owner's active plan while inside the team workspace.
 */
export async function requirePaidAccess(options?: {
  isTeamLanding?: boolean;
  redirectUnauthenticated?: boolean;
  skipEmailVerification?: boolean;
}): Promise<void> {
  const _headers = await headers();
  const _cookies = await cookies();
  const session = await getServerSession({ req: buildLegacyRequest(_headers, _cookies) });
  const userId = session?.user?.id;
  const pathname = _headers.get("x-pathname") ?? "";

  if (!userId) {
    if (options?.redirectUnauthenticated === false) return;
    const loginUrl = pathname
      ? `/auth/login?callbackUrl=${encodeURIComponent(pathname)}`
      : "/auth/login";
    redirect(loginUrl);
  }

  if (!options?.skipEmailVerification) {
    await enforceEmailVerificationIfRequired(userId);
  }

  const billing = getBillingService();
  const workspacePref = parseWorkspaceCookie(_cookies.get(WORKSPACE_COOKIE_NAME)?.value);
  const isTeamOnboarding = pathname === "/onboarding/team" || pathname.startsWith("/onboarding/team/");
  if (isTeamOnboarding) {
    const entitlement = await billing.getTeamCreationEntitlement(userId);
    if (!entitlement.canCreateTeam) {
      if (entitlement.reason === "pro_team_limit_reached") redirect(TEAM_LIMIT_PAYWALL_PATH);
      redirect(BILLING_LOCKED_PATH);
    }
    return;
  }

  const isTeamLanding =
    options?.isTeamLanding ??
    (pathname === "/ekip" ||
      pathname.startsWith("/ekip/") ||
      pathname === "/bugun" ||
      pathname.startsWith("/bugun/"));

  // Explicit personal workspace: strictly requires personal paid access.
  if (workspacePref?.mode === "personal") {
    if (!(await billing.hasAccess(userId))) redirect(BILLING_LOCKED_PATH);
    return;
  }

  // Personal paid access covers both personal and team workspaces.
  if (await billing.hasAccess(userId)) return;

  // Explicit team workspace: allowed if that team's owner has an active plan.
  if (workspacePref?.mode === "team") {
    if (await billing.hasTeamAccess(userId, workspacePref.teamId)) return;
    const fallbackTeamId = await billing.findFirstCoveredTeamId(userId);
    if (fallbackTeamId !== null) {
      if (!isTeamLanding) redirect("/bugun");
      return;
    }
    redirect(BILLING_LOCKED_PATH);
  }

  // Fresh login (no workspace cookie yet): send covered team members directly to their active team workspace.
  const coveredTeamId = await billing.findFirstCoveredTeamId(userId);
  if (coveredTeamId !== null) {
    if (!isTeamLanding) redirect("/bugun");
    return;
  }

  redirect(BILLING_LOCKED_PATH);
}
