import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import classNames from "@rondevu/ui/classNames";
import { useSession } from "next-auth/react";
import { useMemo } from "react";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { UnconfirmedCountBadge } from "./NavCountBadge";
import type { NavigationItemType } from "./NavigationItem";
import { MobileNavigationItem, MobileNavigationMoreItem, NavigationItem } from "./NavigationItem";
import { useMobileMoreItems } from "./useMobileMoreItems";

export const MORE_SEPARATOR_NAME = "more";

const getNavigationItems = (): NavigationItemType[] => [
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
  {
    name: "team",
    href: "/ekip",
    icon: "users",
    group: "setup",
    moreOnMobile: true,
  },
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
  return useMemo(() => {
    const items = getNavigationItems();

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
  }, []);
};

export const Navigation = () => {
  const { desktopNavigationItems } = useNavigationItems();
  const { t } = useLocale();

  return (
    <div className="flex flex-col gap-4">
      {NAVIGATION_GROUPS.map((group) => (
        <nav key={group.id} className="flex flex-col gap-0.5" aria-label={t(group.label)}>
          <p className="hidden h-8 items-center px-2 font-medium text-muted-foreground text-xs lg:flex">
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
  const { mobileNavigationBottomItems } = useNavigationItems();

  return (
    <>
      <nav
        className={classNames(
          "fixed bottom-0 left-0 z-30 pwa:-mx-2 flex w-full gap-1 border-subtle border-t bg-background/80 px-2 pwa:pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden",
          isEmbed && "hidden"
        )}>
        {mobileNavigationBottomItems.map((item) => (
          <MobileNavigationItem key={item.name} item={item} />
        ))}
      </nav>
      {/* add padding to content for mobile navigation*/}
      <div className="block pt-16 md:hidden" />
    </>
  );
};

export const MobileNavigationMoreItems = () => {
  const { mobileNavigationMoreItems } = useNavigationItems();
  const bottomItems = useMobileMoreItems();

  const allItems = [...mobileNavigationMoreItems, ...bottomItems];

  return (
    <ul className="mt-2 overflow-hidden rounded-xl border border-subtle bg-background">
      {allItems.map((item) => (
        <MobileNavigationMoreItem key={item.name} item={item} />
      ))}
    </ul>
  );
};
