import { WEBAPP_URL } from "@rondevu/lib/constants";
import { trpc } from "@rondevu/trpc/react";
import { useSession } from "next-auth/react";
import { useBottomNavItems } from "../useBottomNavItems";
import type { NavigationItemType } from "./NavigationItem";

export function useMobileMoreItems(): NavigationItemType[] {
  const { data: session, status } = useSession();
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, {
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
  const user = session?.user;
  const isTeamMode = me?.accountMode === "team" && Boolean(me?.teamSummary?.slug);
  const publicPageUrl = isTeamMode
    ? `${WEBAPP_URL}/team/${me?.teamSummary?.slug}`
    : `${WEBAPP_URL}/${user?.orgAwareUsername ?? user?.username}`;

  const bottomNavItems = useBottomNavItems({
    publicPageUrl,
  });

  const filteredBottomNavItems = bottomNavItems.filter(
    (item: NavigationItemType) => item.name !== "settings"
  );
  return filteredBottomNavItems;
}
