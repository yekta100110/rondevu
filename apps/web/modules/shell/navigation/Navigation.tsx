"use client";

import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { useSession } from "next-auth/react";
import { useMemo, useState } from "react";
import { UnconfirmedCountBadge } from "./NavCountBadge";
import type { NavigationItemType } from "./NavigationItem";
import { MobileNavigationItem, MobileNavigationMoreItem, NavigationItem } from "./NavigationItem";
import { useMobileMoreItems } from "./useMobileMoreItems";

export const MORE_SEPARATOR_NAME = "more";

const getNavigationItems = ({ showTeam }: { showTeam: boolean }): NavigationItemType[] => [
  {
    name: "today",
    href: "/bugun",
    icon: "calendar-days",
    group: "workspace",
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
    name: "dash_nav_stats",
    href: "/istatistik",
    icon: "chart-bar",
    group: "workspace",
  },
  {
    name: "event_types_page_title",
    href: "/event-types",
    icon: "layers",
    group: "setup",
  },
  {
    name: "availability",
    href: "/availability",
    icon: "clock",
    group: "setup",
    moreOnMobile: true,
  },
  ...(showTeam
    ? [
        {
          name: "team",
          href: "/ekip",
          icon: "users" as const,
          group: "setup" as const,
          moreOnMobile: true,
        },
      ]
    : []),
  {
    name: MORE_SEPARATOR_NAME,
    href: "/more",
    icon: "ellipsis",
  },
];

const NAVIGATION_GROUPS = [
  { id: "workspace", label: "shell_group_workspace" },
  { id: "setup", label: "dash_nav_group_setup" },
] as const;

const useNavigationItems = () => {
  const { status } = useSession();
  const { data: user } = trpc.viewer.me.get.useQuery(undefined, {
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
  const showTeam = Boolean(user?.accountMode === "team" || user?.hasTeam || user?.hasPendingTeamInvites);

  return useMemo(() => {
    const items = getNavigationItems({ showTeam });

    const desktopNavigationItems = items.filter((item) => item.name !== MORE_SEPARATOR_NAME);
    const mobileNavigationBottomItems = items.filter(
      (item) => (!item.moreOnMobile && !item.onlyDesktop) || item.name === MORE_SEPARATOR_NAME
    );
    const mobileNavigationMoreItems = items.filter(
      (item) => item.moreOnMobile && !item.onlyDesktop && item.name !== MORE_SEPARATOR_NAME
    );

    return {
      desktopNavigationItems,
      mobileNavigationBottomItems,
      mobileNavigationMoreItems,
    };
  }, [showTeam]);
};

export const Navigation = () => {
  const { desktopNavigationItems } = useNavigationItems();
  const { t } = useLocale();

  return (
    <div className="flex flex-col gap-4">
      {NAVIGATION_GROUPS.map((group) => (
        <nav key={group.id} className="flex flex-col gap-0.5" aria-label={t(group.label)}>
          <p className="type-micro hidden h-8 items-center px-2 uppercase text-muted-foreground/85 lg:flex">
            {t(group.label)}
          </p>
          {desktopNavigationItems
            .filter((item) => item.group === group.id)
            .map((item) => (
              <NavigationItem key={item.name} item={item} />
            ))}
        </nav>
      ))}
    </div>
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
  const { t } = useLocale();
  const { mobileNavigationBottomItems } = useNavigationItems();
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  return (
    <>
      <nav
        aria-label={t("navigation")}
        className={classNames(
          "material-regular fixed bottom-0 left-0 z-30 pwa:-mx-2 flex w-full gap-1 border-t border-[var(--hairline)] px-2 pwa:pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden",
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
        <div onClick={() => setMoreSheetOpen(false)}>
          <MobileNavigationMoreItems />
        </div>
      </FluidSheet>
    </>
  );
};

export const MobileNavigationMoreItems = ({ includePrimary = false }: { includePrimary?: boolean }) => {
  const { desktopNavigationItems, mobileNavigationMoreItems } = useNavigationItems();
  const bottomItems = useMobileMoreItems();

  const allItems = includePrimary
    ? [...desktopNavigationItems, ...bottomItems]
    : [...mobileNavigationMoreItems, ...bottomItems];

  return (
    <ul className="mt-1 overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card">
      {allItems.map((item) => (
        <MobileNavigationMoreItem key={item.name} item={item} />
      ))}
    </ul>
  );
};
