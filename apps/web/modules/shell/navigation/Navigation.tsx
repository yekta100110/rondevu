"use client";

import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useState } from "react";
import { UnconfirmedCountBadge, UnreadReviewsCountBadge } from "./NavCountBadge";
import type { NavigationItemType } from "./NavigationItem";
import { MobileNavigationItem, MobileNavigationMoreItem, NavigationItem } from "./NavigationItem";
import { useMobileMoreItems } from "./useMobileMoreItems";

export const MORE_SEPARATOR_NAME = "more";

const getNavigationItems = ({
  showTeam,
  showAvailability,
  isTeamMode,
  teamMemberCount,
}: {
  showTeam: boolean;
  showAvailability: boolean;
  isTeamMode: boolean;
  teamMemberCount?: number;
}): NavigationItemType[] => [
  {
    name: "dash_nav_home",
    href: "/bugun",
    icon: "layout-dashboard",
    group: "workspace",
    isCurrent: ({ pathname }) => pathname === "/bugun",
  },
  {
    name: "bookings",
    href: "/bookings/upcoming",
    icon: "calendar",
    group: "workspace",
    badge: <UnconfirmedCountBadge />,
    isCurrent: ({ pathname }) => pathname?.startsWith("/bookings") ?? false,
  },
  {
    name: "dash_nav_customers",
    href: "/musteriler",
    icon: "user-check",
    group: "workspace",
    moreOnMobile: true,
    isCurrent: ({ pathname }) => pathname === "/musteriler",
  },
  {
    name: "dash_nav_incentives_reviews",
    href: "/indirim-yorum",
    icon: "gift",
    group: "workspace",
    moreOnMobile: true,
    badge: <UnreadReviewsCountBadge />,
    isCurrent: ({ pathname }) => pathname?.startsWith("/indirim-yorum") ?? false,
  },
  {
    name: "dash_nav_stats",
    href: "/istatistik",
    icon: "chart-bar",
    group: "workspace",
    moreOnMobile: true,
    isCurrent: ({ pathname }) => pathname === "/istatistik",
  },
  {
    name: isTeamMode ? "shell_team_services" : "event_types_page_title",
    href: "/event-types",
    icon: "layers",
    group: "setup",
  },
  ...(showAvailability
    ? [
        {
          name: "availability",
          href: "/availability",
          icon: "clock" as const,
          group: "setup" as const,
          moreOnMobile: true,
        },
      ]
    : []),
  ...(showTeam
    ? [
        {
          name: isTeamMode ? "shell_team_staff" : "team",
          href: "/ekip",
          icon: "users" as const,
          group: "setup" as const,
          moreOnMobile: true,
          badge:
            isTeamMode && typeof teamMemberCount === "number" && teamMemberCount > 0 ? (
              <span className="tnum text-[11px] font-medium text-muted-foreground">{teamMemberCount}</span>
            ) : undefined,
        },
      ]
    : []),
  {
    name: MORE_SEPARATOR_NAME,
    href: "/more",
    icon: "ellipsis",
  },
];

const useNavigationItems = () => {
  const { status } = useSession();
  const { data: user } = trpc.viewer.me.get.useQuery(undefined, {
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
  const isTeamMode = user?.accountMode === "team";
  const permissions = user?.teamPermissions ?? null;
  const isTeamAdmin = user?.teamRole === "OWNER" || user?.teamRole === "ADMIN";
  const canManageTeam = !isTeamMode || !user?.hasTeam || isTeamAdmin;
  const showAvailability = !isTeamMode || !permissions || permissions.canManageOwnAvailability;
  const showTeam = Boolean(user?.hasPendingTeamInvites || (isTeamMode && canManageTeam));
  const teamMemberCount = user?.teamSummary?.memberCount;

  return useMemo(() => {
    const items = getNavigationItems({
      showTeam,
      showAvailability,
      isTeamMode,
      teamMemberCount,
    });

    const desktopNavigationItems = items.filter((item) => item.name !== MORE_SEPARATOR_NAME);
    const mobileNavigationBottomItems = items.filter(
      (item) => (!item.moreOnMobile && !item.onlyDesktop) || item.name === MORE_SEPARATOR_NAME
    );
    const mobileNavigationMoreItems = items.filter(
      (item) => item.moreOnMobile && !item.onlyDesktop && item.name !== MORE_SEPARATOR_NAME
    );

    return {
      isTeamMode,
      desktopNavigationItems,
      mobileNavigationBottomItems,
      mobileNavigationMoreItems,
    };
  }, [showTeam, showAvailability, isTeamMode, teamMemberCount]);
};

export const Navigation = ({ collapsed = false }: { collapsed?: boolean }) => {
  const { desktopNavigationItems } = useNavigationItems();
  const { t } = useLocale();
  const workspaceItems = desktopNavigationItems.filter((item) => item.group !== "setup");
  const setupItems = desktopNavigationItems.filter((item) => item.group === "setup");

  return (
    <nav
      className={classNames("flex flex-col", collapsed ? "gap-1" : "gap-0.5")}
      aria-label={t("navigation")}>
      {workspaceItems.map((item) => (
        <NavigationItem key={item.name} item={item} collapsed={collapsed} />
      ))}
      {setupItems.length > 0 && (
        <div
          aria-hidden="true"
          className={classNames("my-2 h-px bg-border/50", collapsed ? "mx-1.5" : "mx-2")}
        />
      )}
      {setupItems.map((item) => (
        <NavigationItem key={item.name} item={item} collapsed={collapsed} />
      ))}
    </nav>
  );
};

export function MobileNavigationContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  if (status !== "authenticated" || isStandalone) return null;
  return <MobileNavigation />;
}

const MobileNavigation = () => {
  const isEmbed = useIsEmbed();
  const pathname = usePathname();
  const { t } = useLocale();
  const { mobileNavigationBottomItems } = useNavigationItems();
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  useEffect(() => {
    setMoreSheetOpen(false);
  }, [pathname]);

  return (
    <>
      <nav
        aria-label={t("navigation")}
        className={classNames(
          "material-regular fixed bottom-0 left-0 z-30 flex w-full gap-1 border-t border-[var(--hairline)] px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[inset_0_0.5px_0_var(--surface-rim)] md:hidden",
          isEmbed && "hidden"
        )}>
        {mobileNavigationBottomItems.map((item) =>
          item.name === MORE_SEPARATOR_NAME ? (
            <MobileNavigationItem
              key={item.name}
              item={{
                ...item,
                onClick: (e) => {
                  e.preventDefault();
                  triggerHaptic("light");
                  setMoreSheetOpen(true);
                },
              }}
            />
          ) : (
            <MobileNavigationItem key={item.name} item={item} />
          )
        )}
      </nav>
      {/* add padding to content for mobile navigation*/}
      <div className="block pt-16 md:hidden" />

      <FluidSheet
        open={moreSheetOpen}
        onOpenChange={setMoreSheetOpen}
        side="bottom"
        title={t("more")}
        closeLabel={t("close")}>
        <MobileNavigationMoreItems onNavigate={() => setMoreSheetOpen(false)} />
      </FluidSheet>
    </>
  );
};

export const MobileNavigationMoreItems = ({
  includePrimary = false,
  onNavigate,
}: {
  includePrimary?: boolean;
  onNavigate?: () => void;
}) => {
  const { desktopNavigationItems, mobileNavigationMoreItems } = useNavigationItems();
  const bottomItems = useMobileMoreItems();

  const allItems = includePrimary
    ? [...desktopNavigationItems, ...bottomItems]
    : [...mobileNavigationMoreItems, ...bottomItems];

  return (
    <ul className="surface-card mt-1 overflow-hidden rounded-2xl">
      {allItems.map((item) => (
        <MobileNavigationMoreItem
          key={item.name}
          item={
            onNavigate
              ? {
                  ...item,
                  onClick: (e) => {
                    item.onClick?.(e);
                    onNavigate();
                  },
                }
              : item
          }
        />
      ))}
    </ul>
  );
};
