"use client";

import { ArrowLeftIcon, ArrowRightIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "@coss/ui/icons";
import { ENABLE_PROFILE_SWITCHER, IS_VISUAL_REGRESSION_TESTING, WEBAPP_URL } from "@rondevu/lib/constants";
import { getPlaceholderAvatar } from "@rondevu/lib/defaultAvatarImage";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import classNames from "@rondevu/ui/classNames";
import { Avatar } from "@rondevu/ui/components/avatar";
import { Credits } from "@rondevu/ui/components/credits";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { LayoutGroup, motion } from "framer-motion";
import Link from "next/link";
import type { User as UserAuth } from "next-auth";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
import { PublicPagePill } from "./components/PublicPagePill";
import { Wordmark } from "./components/Wordmark";
import { WorkspaceSwitcher } from "./components/WorkspaceSwitcher";
import { Navigation } from "./navigation/Navigation";
import type { NavigationItemType } from "./navigation/NavigationItem";
import { NavigationItem } from "./navigation/NavigationItem";
import { ProfileDropdown } from "./user-dropdown/ProfileDropdown";
import { UserDropdown } from "./user-dropdown/UserDropdown";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "rondevu-sidebar-collapsed";
const SIDEBAR_WIDTH_EXPANDED = 248;
const SIDEBAR_WIDTH_COLLAPSED = 64;

const SETTINGS_NAV_ITEM: NavigationItemType = {
  name: "settings",
  href: "/settings/my-account/profile",
  icon: "settings",
  isCurrent: ({ pathname }) => pathname?.startsWith("/settings") ?? false,
};

export type SideBarContainerProps = {
  bannersHeight: number;
};

export type SideBarProps = {
  bannersHeight: number;
  user?: UserAuth | null;
};

export function SideBarContainer({ bannersHeight }: SideBarContainerProps) {
  const { status, data } = useSession();
  const isStandalone = useIsStandalone();

  if (status !== "loading" && status !== "authenticated") return null;
  if (isStandalone) return null;
  return <SideBar bannersHeight={bannersHeight} user={data?.user} />;
}

export function SideBar({ bannersHeight, user }: SideBarProps) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const { data: me } = useMeQuery();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
      if (saved === "true") {
        setCollapsed(true);
      } else if (saved === null && window.innerWidth < 1024) {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access failures in restricted environments
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    triggerHaptic("selection");
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "b") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleCollapsed]);

  const isTeamMode = me?.accountMode === "team" && Boolean(me?.teamSummary?.slug);
  const publicPageUrl = isTeamMode
    ? `${WEBAPP_URL}/team/${me?.teamSummary?.slug}`
    : user?.orgAwareUsername
      ? `${WEBAPP_URL}/${user.orgAwareUsername}`
      : me?.username
        ? `${WEBAPP_URL}/${me.username}`
        : "";

  const sidebarStylingAttributes = {
    maxHeight: `calc(100vh - ${bannersHeight}px)`,
    top: `${bannersHeight}px`,
  };

  const toggleLabel = collapsed ? t("shell_expand_sidebar") : t("shell_collapse_sidebar");

  return (
    <div className="relative hidden md:block">
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED }}
        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
        style={sidebarStylingAttributes}
        data-collapsed={collapsed ? "true" : "false"}
        className={classNames(
          "material-thick sticky left-0 flex h-screen max-h-screen shrink-0 flex-col overflow-x-hidden text-sidebar-foreground"
        )}>
        <div
          className={classNames(
            "relative flex h-14 shrink-0 items-center todesktop:[-webkit-app-region:drag]",
            collapsed ? "justify-center px-2.5" : "justify-between px-3.5"
          )}>
          <Link
            href="/bugun"
            aria-label="rOndevu"
            onClick={() => triggerHaptic("selection")}
            className="tactile flex h-9 items-center justify-center rounded-[9px] px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar">
            {collapsed ? (
              <Wordmark variant="mark" className="h-5 w-auto" />
            ) : (
              <Wordmark className="h-[21px] w-auto" />
            )}
          </Link>

          {!collapsed && (
            <div className="flex items-center gap-1">
              <div className="hidden todesktop:flex">
                <button
                  type="button"
                  onClick={() => window.history.back()}
                  aria-label="Back"
                  className="rounded-md p-1 text-muted-foreground hover:text-foreground">
                  <ArrowLeftIcon className="size-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => window.history.forward()}
                  aria-label="Forward"
                  className="rounded-md p-1 text-muted-foreground hover:text-foreground">
                  <ArrowRightIcon className="size-4 shrink-0" />
                </button>
              </div>
              <Tooltip side="right" sideOffset={8} content={`${toggleLabel} (⌘B)`}>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  aria-label={toggleLabel}
                  data-testid="sidebar-collapse-toggle"
                  className="tactile flex size-7 items-center justify-center rounded-[8px] text-muted-foreground transition-colors touch-manipulation hover:bg-foreground/[0.05] hover:text-foreground active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar dark:hover:bg-white/[0.06]">
                  <PanelLeftCloseIcon className="size-4 shrink-0" aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 px-2.5">
          {collapsed && (
            <Tooltip side="right" sideOffset={10} content={`${toggleLabel} (⌘B)`}>
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={toggleLabel}
                data-testid="sidebar-expand-toggle"
                className="tactile mx-auto flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition-colors touch-manipulation hover:bg-foreground/[0.05] hover:text-foreground active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar dark:hover:bg-white/[0.06]">
                <PanelLeftOpenIcon className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </Tooltip>
          )}
          <WorkspaceSwitcher collapsed={collapsed} />
        </div>

        <LayoutGroup id="desktop-sidebar">
          <div className="scroll-edge-mask-y flex-1 overflow-y-auto overflow-x-hidden px-2.5 pt-3 pb-2">
            <Navigation collapsed={collapsed} />
          </div>

          <div className="flex shrink-0 flex-col gap-1.5 px-2.5 pt-2 pb-2.5">
            {publicPageUrl && <PublicPagePill url={publicPageUrl} collapsed={collapsed} />}

            <nav aria-label={t("settings")} className="flex flex-col">
              <NavigationItem item={SETTINGS_NAV_ITEM} collapsed={collapsed} />
            </nav>

            {!IS_VISUAL_REGRESSION_TESTING && !collapsed && <Credits />}

            {user?.org ? (
              !ENABLE_PROFILE_SWITCHER ? (
                <div className="flex items-center gap-1">
                  <Link
                    href="/settings/organizations/profile"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] p-2 text-sm hover:bg-foreground/[0.045] dark:hover:bg-white/[0.05]">
                    <Avatar
                      alt={`${user.org.name} logo`}
                      imageSrc={getPlaceholderAvatar(user.org.logoUrl, user.org.name)}
                      size="xsm"
                    />
                    {!collapsed && <span className="truncate font-medium">{user.org.name}</span>}
                  </Link>
                  {!collapsed && (
                    <div data-testid="user-dropdown-trigger" className="flex">
                      <UserDropdown small align="start" />
                    </div>
                  )}
                </div>
              ) : (
                <ProfileDropdown />
              )
            ) : (
              <div data-testid="user-dropdown-trigger" className="w-full">
                <UserDropdown small={collapsed} align="start" />
              </div>
            )}
          </div>
        </LayoutGroup>
      </motion.aside>
    </div>
  );
}
