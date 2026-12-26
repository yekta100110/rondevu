"use client";

import { ArrowUpRightIcon, CheckIcon, CopyIcon } from "@coss/ui/icons";
import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { Icon } from "@rondevu/ui/components/icon";
import { showToast } from "@rondevu/ui/components/toast";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PendingWaitlistOffersBadge, UnconfirmedCountBadge, UnreadReviewsCountBadge } from "./NavCountBadge";
import type { NavigationItemType } from "./NavigationItem";
import { MobileNavigationItem, NavigationItem } from "./NavigationItem";

export const MORE_SEPARATOR_NAME = "more";

const getNavigationItems = ({
  showTeam,
  showAvailability,
  showCash,
  isTeamMode,
  teamMemberCount,
}: {
  showTeam: boolean;
  showAvailability: boolean;
  showCash: boolean;
  isTeamMode: boolean;
  teamMemberCount?: number;
}): NavigationItemType[] => [
  {
    name: "today",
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
    name: "nav_waitlist",
    href: "/sira",
    icon: "bell",
    group: "workspace",
    moreOnMobile: true,
    badge: <PendingWaitlistOffersBadge />,
    isCurrent: ({ pathname }) =>
      (pathname?.startsWith("/sira") || pathname?.startsWith("/waitlist")) ?? false,
  },
  {
    name: "dash_nav_customers",
    href: "/musteriler",
    icon: "user-check",
    group: "workspace",
    isCurrent: ({ pathname }) => pathname === "/musteriler",
  },
  ...(showCash
    ? [
        {
          name: "dash_nav_cash",
          href: "/kasa",
          icon: "credit-card" as const,
          group: "workspace" as const,
          isCurrent: ({ pathname }: { pathname: string | null }) => pathname?.startsWith("/kasa") ?? false,
        },
      ]
    : []),
  {
    name: isTeamMode ? "shell_team_services" : "event_types_page_title",
    href: "/event-types",
    icon: "layers",
    group: "setup",
    moreOnMobile: true,
    isCurrent: ({ pathname }) => pathname?.startsWith("/event-types") ?? false,
  },
  ...(showAvailability
    ? [
        {
          name: "availability",
          href: "/availability",
          icon: "clock" as const,
          group: "setup" as const,
          moreOnMobile: true,
          isCurrent: ({ pathname }: { pathname: string | null }) =>
            pathname?.startsWith("/availability") ?? false,
        },
      ]
    : []),
  {
    name: "dash_nav_incentives_reviews",
    href: "/indirim-yorum",
    icon: "gift",
    group: "setup",
    moreOnMobile: true,
    badge: <UnreadReviewsCountBadge />,
    isCurrent: ({ pathname }) => pathname?.startsWith("/indirim-yorum") ?? false,
  },
  {
    name: "dash_nav_stats",
    href: "/istatistik",
    icon: "chart-bar",
    group: "setup",
    moreOnMobile: true,
    isCurrent: ({ pathname }) => pathname === "/istatistik",
  },
  ...(showTeam
    ? [
        {
          name: isTeamMode ? "shell_team_staff" : "team",
          href: "/ekip",
          icon: "users" as const,
          group: "setup" as const,
          moreOnMobile: true,
          isCurrent: ({ pathname }: { pathname: string | null }) => pathname?.startsWith("/ekip") ?? false,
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
    icon: "menu",
  },
];

const useNavigationItems = () => {
  const { status, data: session } = useSession();
  const { data: user } = trpc.viewer.me.get.useQuery(undefined, {
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
  const isTeamMode = user?.accountMode === "team";
  const permissions = user?.teamPermissions ?? null;
  const isTeamAdmin = user?.teamRole === "OWNER" || user?.teamRole === "ADMIN";
  const canManageTeam = !isTeamMode || !user?.hasTeam || isTeamAdmin;
  const showAvailability = !isTeamMode || !permissions || permissions.canManageOwnAvailability;
  const showCash = !isTeamMode || !permissions || permissions.canViewFinance;
  const showTeam = Boolean(user?.hasPendingTeamInvites || (isTeamMode && canManageTeam));
  const teamMemberCount = user?.teamSummary?.memberCount;

  const publicPageUrl =
    isTeamMode && user?.teamSummary?.slug
      ? `${WEBAPP_URL}/team/${user.teamSummary.slug}`
      : session?.user?.orgAwareUsername
        ? `${WEBAPP_URL}/${session.user.orgAwareUsername}`
        : user?.username
          ? `${WEBAPP_URL}/${user.username}`
          : "";

  return useMemo(() => {
    const items = getNavigationItems({
      showTeam,
      showAvailability,
      showCash,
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
      publicPageUrl,
      desktopNavigationItems,
      mobileNavigationBottomItems,
      mobileNavigationMoreItems,
    };
  }, [showTeam, showAvailability, showCash, isTeamMode, teamMemberCount, publicPageUrl]);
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
          "material-regular fixed bottom-0 left-0 z-30 flex w-full gap-0.5 border-t border-[var(--hairline)] px-1.5 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[inset_0_0.5px_0_var(--surface-rim)] md:hidden",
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
  const { t } = useLocale();
  const pathname = usePathname();
  const { desktopNavigationItems, mobileNavigationMoreItems, publicPageUrl } = useNavigationItems();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const settingsItem: NavigationItemType = {
    name: "settings",
    href: "/settings/my-account/profile",
    icon: "settings",
    isCurrent: ({ pathname: p }) => p?.startsWith("/settings") ?? false,
  };

  const gridItems = includePrimary
    ? [...desktopNavigationItems, settingsItem]
    : [...mobileNavigationMoreItems, settingsItem];

  const shortUrl = publicPageUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  const handleCopy = () => {
    if (!publicPageUrl) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicPageUrl);
    }
    triggerHaptic("success");
    showToast(t("link_copied"), "success");
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex flex-col gap-3 pb-2 pt-1">
      {publicPageUrl && (
        <div className="surface-card flex items-center gap-2 rounded-2xl p-3">
          <button
            type="button"
            onClick={handleCopy}
            className="tactile flex min-w-0 flex-1 items-center gap-2.5 text-left">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.06] text-foreground dark:bg-white/[0.08]">
              {copied ? (
                <CheckIcon className="size-4" aria-hidden="true" />
              ) : (
                <CopyIcon className="size-4" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="type-footnote block font-medium text-foreground">
                {copied ? t("link_copied") : t("copy_public_page_link")}
              </span>
              <span className="type-micro block truncate text-muted-foreground">{shortUrl}</span>
            </span>
          </button>
          <a
            href={publicPageUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => triggerHaptic("selection")}
            aria-label={t("view_public_page")}
            className="tactile flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--hairline)] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <ArrowUpRightIcon className="size-4" aria-hidden="true" />
          </a>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {gridItems.map((item) => {
          const isCurrent = item.isCurrent
            ? item.isCurrent({ item, pathname })
            : Boolean(item.href && pathname?.startsWith(item.href));
          return (
            <Link
              key={item.name}
              href={item.href}
              target={item.target}
              onClick={(e) => {
                triggerHaptic("selection");
                item.onClick?.(e);
                onNavigate?.();
              }}
              aria-current={isCurrent ? "page" : undefined}
              className={classNames(
                "tactile flex min-h-[68px] flex-col justify-between rounded-2xl border p-3 transition-colors",
                isCurrent
                  ? "border-foreground/20 bg-foreground/[0.06] text-foreground dark:bg-white/[0.09]"
                  : "border-[var(--hairline)] bg-card text-foreground hover:bg-accent/60"
              )}>
              <div className="flex items-center justify-between gap-2">
                {item.icon && (
                  <Icon
                    name={item.icon}
                    className={classNames(
                      "size-[18px] shrink-0",
                      isCurrent ? "text-foreground" : "text-muted-foreground"
                    )}
                    aria-hidden="true"
                  />
                )}
                {item.badge && <span className="shrink-0">{item.badge}</span>}
              </div>
              <span className="type-footnote mt-2 truncate font-medium">{t(item.name)}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
