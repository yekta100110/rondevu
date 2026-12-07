import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { checkOnboardingRedirect } from "@rondevu/features/auth/lib/onboardingUtils";
import { getTeamsFiltersFromQuery } from "@rondevu/features/filters/lib/getTeamsFiltersFromQuery";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { eventTypesRouter } from "@rondevu/trpc/server/routers/viewer/eventTypes/_router";
import { createRouterCaller, getTRPCContext } from "app/_trpc/context";
import type { PageProps, ReadonlyHeaders, ReadonlyRequestCookies } from "app/_types";
import { _generateMetadata } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactElement } from "react";
import { EventTypesWrapper } from "./EventTypesWrapper";

const getEventGroups = async (
  reqHeaders: ReadonlyHeaders,
  reqCookies: ReadonlyRequestCookies,
  filters?: {
    teamIds?: number[] | undefined;
    userIds?: number[] | undefined;
    upIds?: string[] | undefined;
  }
): Promise<RouterOutputs["viewer"]["eventTypes"]["getUserEventGroups"]> => {
  const eventTypesCaller = await createRouterCaller(
    eventTypesRouter,
    await getTRPCContext(reqHeaders, reqCookies)
  );
  return await eventTypesCaller.getUserEventGroups({ filters });
};

const Page = async ({ searchParams }: PageProps): Promise<ReactElement> => {
  await requirePaidAccess();
  const _searchParams = await searchParams;
  const _headers = await headers();
  const _cookies = await cookies();

  const session = await getServerSession({
    req: buildLegacyRequest(_headers, _cookies),
  });
  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  // Check if user needs onboarding and redirect before fetching event types data
  // Use organizationId from session profile if available to avoid extra query
  const organizationId = session.user.profile?.organizationId ?? null;
  const onboardingPath = await checkOnboardingRedirect(session.user.id, {
    checkEmailVerification: true,
    organizationId,
  });
  if (onboardingPath) {
    return redirect(onboardingPath);
  }

  const filters = getTeamsFiltersFromQuery(_searchParams);
  const userEventGroupsData = await getEventGroups(_headers, _cookies, filters);

  const workspacePref = parseWorkspaceCookie(_cookies.get(WORKSPACE_COOKIE_NAME)?.value);
  const groups = userEventGroupsData.eventTypeGroups ?? [];
  const rawTeamIdParam = typeof _searchParams?.teamId === "string" ? _searchParams.teamId.trim() : "";
  const parsedTeamId = rawTeamIdParam && /^\d+$/.test(rawTeamIdParam) ? Number(rawTeamIdParam) : null;
  const hasExplicitTeamId = parsedTeamId !== null;
  const isExplicitPersonalScope = _searchParams?.scope === "personal";

  const firstTeamGroup = groups.find((group) => group.teamId !== null) ?? null;
  const resolvedMode: "personal" | "team" =
    workspacePref?.mode === "personal"
      ? "personal"
      : workspacePref?.mode === "team"
        ? groups.some((g) => g.teamId === workspacePref.teamId) || firstTeamGroup
          ? "team"
          : "personal"
        : isExplicitPersonalScope
          ? "personal"
          : hasExplicitTeamId || firstTeamGroup
            ? "team"
            : "personal";

  const activeTeamIdForFilter =
    resolvedMode === "team"
      ? ((hasExplicitTeamId && groups.some((g) => g.teamId === parsedTeamId) ? parsedTeamId : null) ??
        (workspacePref?.mode === "team" && groups.some((g) => g.teamId === workspacePref.teamId)
          ? workspacePref.teamId
          : null) ??
        firstTeamGroup?.teamId ??
        null)
      : null;

  if (resolvedMode === "personal") {
    if (hasExplicitTeamId) {
      return redirect("/event-types");
    }
  } else if (
    activeTeamIdForFilter !== null &&
    (!hasExplicitTeamId || parsedTeamId !== activeTeamIdForFilter || isExplicitPersonalScope)
  ) {
    return redirect(`/event-types?teamId=${activeTeamIdForFilter}`);
  }

  const scopedEventGroupsData = {
    ...userEventGroupsData,
    eventTypeGroups:
      resolvedMode === "team" && activeTeamIdForFilter !== null
        ? groups.filter((group) => group.teamId === activeTeamIdForFilter)
        : groups.filter((group) => group.teamId === null),
    profiles:
      resolvedMode === "team" && activeTeamIdForFilter !== null
        ? (userEventGroupsData.profiles ?? []).filter((profile) => profile.teamId === activeTeamIdForFilter)
        : (userEventGroupsData.profiles ?? []).filter((profile) => profile.teamId === null),
  };

  return <EventTypesWrapper userEventGroupsData={scopedEventGroupsData} user={session.user} />;
};

export const generateMetadata = async (): Promise<ReturnType<typeof _generateMetadata>> =>
  await _generateMetadata(
    (t) => t("event_types_page_title"),
    (t) => t("event_types_page_subtitle"),
    undefined,
    undefined,
    "/event-types"
  );

export default Page;
