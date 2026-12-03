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
import { unstable_cache } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactElement } from "react";
import { EventTypesWrapper } from "./EventTypesWrapper";

const getCachedEventGroups: (
  headers: ReadonlyHeaders,
  cookies: ReadonlyRequestCookies,
  filters?: {
    teamIds?: number[] | undefined;
    userIds?: number[] | undefined;
    upIds?: string[] | undefined;
  }
) => Promise<RouterOutputs["viewer"]["eventTypes"]["getUserEventGroups"]> = unstable_cache(
  async (
    headers: ReadonlyHeaders,
    cookies: ReadonlyRequestCookies,
    filters?: {
      teamIds?: number[] | undefined;
      userIds?: number[] | undefined;
      upIds?: string[] | undefined;
    }
  ): Promise<RouterOutputs["viewer"]["eventTypes"]["getUserEventGroups"]> => {
    const eventTypesCaller = await createRouterCaller(
      eventTypesRouter,
      await getTRPCContext(headers, cookies)
    );
    return await eventTypesCaller.getUserEventGroups({ filters });
  },
  ["viewer.eventTypes.getUserEventGroups"],
  { revalidate: 3600 } // seconds
);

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
  const userEventGroupsData = await getCachedEventGroups(_headers, _cookies, filters);

  const hasExplicitTeamId =
    typeof _searchParams?.teamId === "string" && _searchParams.teamId.trim().length > 0;
  const isExplicitPersonalScope = _searchParams?.scope === "personal";

  if (!hasExplicitTeamId && !isExplicitPersonalScope) {
    const workspacePref = parseWorkspaceCookie(_cookies.get(WORKSPACE_COOKIE_NAME)?.value);
    const groups = userEventGroupsData.eventTypeGroups ?? [];

    if (workspacePref?.mode === "team") {
      const matchingTeamGroup = groups.find((group) => group.teamId === workspacePref.teamId);
      if (matchingTeamGroup?.teamId) {
        return redirect(`/event-types?teamId=${matchingTeamGroup.teamId}`);
      }
    } else if (!workspacePref) {
      const firstTeamGroup = groups.find((group) => group.teamId !== null);
      if (firstTeamGroup?.teamId) {
        return redirect(`/event-types?teamId=${firstTeamGroup.teamId}`);
      }
    }
  }

  return <EventTypesWrapper userEventGroupsData={userEventGroupsData} user={session.user} />;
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
