"use client";

import { CheckIcon, ChevronsUpDownIcon, LockIcon, PlusIcon } from "@coss/ui/icons";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  serializeWorkspaceCookie,
  WORKSPACE_COOKIE_NAME,
  type WorkspacePreference,
} from "@rondevu/lib/workspace";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import classNames from "@rondevu/ui/classNames";
import { Avatar } from "@rondevu/ui/components/avatar";
import {
  DRAWER_EASE,
  OriginMenuSeparator,
  OriginPopover,
  REDUCED_TRANSITION,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { AnimatePresence, motion } from "framer-motion";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

function writeWorkspaceCookie(pref: WorkspacePreference) {
  if (typeof document === "undefined") return;
  const value = serializeWorkspaceCookie(pref);
  document.cookie = `${WORKSPACE_COOKIE_NAME}=${value}; path=/; max-age=31536000; samesite=lax`;
}

function readWorkspaceCookieFromDocument(): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${WORKSPACE_COOKIE_NAME}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

function getInitials(label?: string | null) {
  if (!label) return "R";
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function stripProtocol(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function WorkspaceSwitcher({
  collapsed = false,
  variant = "popover",
  onNavigate,
}: {
  collapsed?: boolean;
  variant?: "popover" | "inline";
  onNavigate?: () => void;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();
  const { data: user, isPending } = useMeQuery();
  const { reducedMotion } = useAccessibilityPrefs();
  const [inlineExpanded, setInlineExpanded] = useState(false);
  const switchingWorkspaceRef = useRef(false);

  const teamIdParam = searchParams?.get("teamId");
  const selectedTeamIdParam = teamIdParam ? Number(teamIdParam) : null;
  const isTeamMode = user?.accountMode === "team" && Boolean(user?.teamSummary);
  const teams = user?.teams ?? [];
  const activeTeam =
    (selectedTeamIdParam && Number.isInteger(selectedTeamIdParam)
      ? teams.find((team) => team.id === selectedTeamIdParam)
      : null) ??
    user?.teamSummary ??
    null;
  const activeTeamId = activeTeam?.id ?? null;

  // Keep workspace cookie synchronized when landing on /ekip?teamId=<id> or entering team mode for the first time.
  // Never overwrite an in-flight explicit workspace switch.
  useEffect(() => {
    if (switchingWorkspaceRef.current || activeTeamId === null) return;
    const currentCookie = readWorkspaceCookieFromDocument();
    if (pathname === "/ekip" && selectedTeamIdParam && activeTeamId === selectedTeamIdParam) {
      const target = serializeWorkspaceCookie({ mode: "team", teamId: activeTeamId });
      if (currentCookie !== target) {
        writeWorkspaceCookie({ mode: "team", teamId: activeTeamId });
      }
      return;
    }
    if (!currentCookie && isTeamMode) {
      writeWorkspaceCookie({ mode: "team", teamId: activeTeamId });
    }
  }, [activeTeamId, isTeamMode, pathname, selectedTeamIdParam]);

  const personalLocked = user?.hasPersonalAccess === false;
  const createTeamBadge =
    user?.canCreateTeam === false
      ? user.teamCreationReason === "plus_plan_upgrade_required"
        ? "Pro"
        : user.teamCreationReason === "pro_team_limit_reached"
          ? `${user.ownedTeamCount ?? 1}/${user.maxOwnedTeams ?? 1}`
          : null
      : null;

  const switchToPersonal = useCallback(
    (close: () => void) => {
      triggerHaptic("selection");
      if (personalLocked) {
        close();
        onNavigate?.();
        router.push("/settings/my-account/billing?locked=1&reason=personal-workspace");
        return;
      }
      switchingWorkspaceRef.current = true;
      writeWorkspaceCookie({ mode: "personal" });
      close();
      onNavigate?.();
      if (typeof window !== "undefined") {
        window.location.assign("/bugun");
        return;
      }
      void utils.viewer.me.get.invalidate();
      router.push("/bugun");
    },
    [onNavigate, personalLocked, router, utils.viewer.me.get]
  );

  const switchToTeam = useCallback(
    (teamId: number, close: () => void) => {
      triggerHaptic("selection");
      switchingWorkspaceRef.current = true;
      writeWorkspaceCookie({ mode: "team", teamId });
      close();
      onNavigate?.();
      const targetTeam = user?.teams?.find((team) => team.id === teamId);
      const canManageSelectedTeam = targetTeam?.permissions?.canManageTeam ?? false;
      const targetPath = canManageSelectedTeam ? `/ekip?teamId=${teamId}` : "/bugun";
      if (typeof window !== "undefined") {
        window.location.assign(targetPath);
        return;
      }
      void utils.viewer.me.get.invalidate();
      router.push(targetPath);
    },
    [onNavigate, router, user?.teams, utils.viewer.me.get]
  );

  const navigateCreateTeam = useCallback(
    (close: () => void) => {
      triggerHaptic("selection");
      close();
      onNavigate?.();
      if (user?.canCreateTeam === false) {
        if (user.teamCreationReason === "plus_plan_upgrade_required") {
          router.push("/plan-bilgi?plan=pro-monthly&upgrade=team");
          return;
        }
        if (user.teamCreationReason === "pro_team_limit_reached") {
          router.push("/plan-bilgi?plan=pro-monthly&reason=team-limit");
          return;
        }
        router.push("/settings/my-account/billing?locked=1");
        return;
      }
      router.push(teams.length > 0 ? "/ekip" : "/onboarding/team");
    },
    [onNavigate, router, teams.length, user?.canCreateTeam, user?.teamCreationReason]
  );

  const displayName = isTeamMode
    ? (activeTeam?.name ?? user?.name ?? "rOndevu")
    : user?.name || user?.username || "rOndevu";

  const displaySub = isTeamMode
    ? activeTeam?.memberCount
      ? t("shell_account_team_members", { count: activeTeam.memberCount })
      : t("shell_account_team")
    : t("shell_account_personal");

  const baseHost = stripProtocol(WEBAPP_URL);
  const personalPath = user?.username ? `${baseHost}/${user.username}` : baseHost;

  const badge = isTeamMode ? (
    <span className="flex size-[26px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-foreground font-semibold text-[11px] text-background">
      {activeTeam?.logoUrl ? (
        <img src={activeTeam.logoUrl} alt={activeTeam.name} className="size-full object-cover" />
      ) : (
        getInitials(activeTeam?.name)
      )}
    </span>
  ) : (
    <span className="flex size-[26px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-foreground/[0.07] font-medium text-[11px] text-foreground">
      {user?.avatarUrl || user?.avatar ? (
        <Avatar
          size="sm"
          imageSrc={user?.avatarUrl ?? user?.avatar}
          alt={displayName}
          className="size-[26px] rounded-[7px]"
        />
      ) : (
        getInitials(displayName)
      )}
    </span>
  );

  const triggerButton = (
    <button
      type="button"
      disabled={isPending}
      aria-label={`${displayName} — ${displaySub}`}
      data-testid="workspace-switcher-trigger"
      className={classNames(
        "sidebar-workspace-card tactile group flex w-full cursor-pointer items-center text-left outline-none transition-colors touch-manipulation active:scale-[0.98]",
        "bg-foreground/[0.035] ring-1 ring-black/[0.06] hover:bg-foreground/[0.055]",
        "dark:bg-white/[0.035] dark:ring-white/[0.07] dark:hover:bg-white/[0.06]",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
        collapsed ? "mx-auto size-9 justify-center rounded-[10px] p-0" : "h-11 gap-2.5 rounded-[10px] px-2.5"
      )}>
      {badge}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="type-footnote block truncate font-medium leading-tight text-foreground">
              {displayName}
            </span>
            <span className="type-micro tnum block truncate leading-tight text-muted-foreground">
              {displaySub}
            </span>
          </span>
          <ChevronsUpDownIcon
            className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
            aria-hidden="true"
          />
        </>
      )}
    </button>
  );

  if (variant === "inline") {
    const closeInline = () => setInlineExpanded(false);
    return (
      <div className="mb-3 flex flex-col gap-2" data-testid="workspace-switcher-inline">
        <button
          type="button"
          disabled={isPending}
          aria-expanded={inlineExpanded}
          aria-haspopup="menu"
          aria-label={`${displayName} — ${displaySub}`}
          data-testid="workspace-switcher-trigger"
          onClick={() => {
            triggerHaptic("selection");
            setInlineExpanded((prev) => !prev);
          }}
          className={classNames(
            "tactile flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left outline-none transition-colors touch-manipulation",
            "bg-foreground/[0.04] ring-1 ring-black/[0.08] hover:bg-foreground/[0.06]",
            "dark:bg-white/[0.04] dark:ring-white/[0.08] dark:hover:bg-white/[0.07]",
            "focus-visible:ring-2 focus-visible:ring-ring"
          )}>
          {badge}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-sm leading-tight text-foreground">
              {displayName}
            </span>
            <span className="tnum block truncate text-[11px] leading-tight text-muted-foreground">
              {displaySub}
            </span>
          </span>
          <ChevronsUpDownIcon
            className={classNames(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              inlineExpanded && "rotate-180 text-foreground"
            )}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence initial={false}>
          {inlineExpanded && (
            <motion.div
              key="inline-accordion"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : { duration: 0.2, ease: DRAWER_EASE }}
              className="overflow-hidden">
              <div
                role="menu"
                aria-label={t("shell_workspaces_teams")}
                className="flex flex-col gap-0.5 rounded-xl border border-[var(--hairline)] bg-card p-1.5">
                <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-medium tracking-[0.015em] text-muted-foreground">
                  {t("shell_account_personal")}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => switchToPersonal(closeInline)}
                  className="tactile flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                  <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-foreground/[0.07] font-medium text-[11px] text-foreground">
                    {getInitials(user?.name || user?.username)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-sm leading-tight text-foreground">
                      {user?.name || user?.username || "rOndevu"}
                    </span>
                    <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                      {personalPath}
                    </span>
                  </span>
                  {personalLocked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      <LockIcon className="size-2.5" aria-hidden="true" />
                      Plus
                    </span>
                  ) : (
                    !isTeamMode && (
                      <CheckIcon className="size-4 shrink-0 text-foreground" aria-hidden="true" />
                    )
                  )}
                </button>

                {teams.length > 0 && (
                  <>
                    <div className="my-1 border-t border-[var(--hairline)]" />
                    <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-medium tracking-[0.015em] text-muted-foreground">
                      {t("shell_workspaces_teams")}
                    </div>
                    {teams.map((team) => {
                      const isSelected = isTeamMode && activeTeam?.id === team.id;
                      const teamPath = team.slug ? `${baseHost}/${team.slug}` : baseHost;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          role="menuitem"
                          onClick={() => switchToTeam(team.id, closeInline)}
                          className="tactile flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                          <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-foreground font-semibold text-[11px] text-background">
                            {team.logoUrl ? (
                              <img src={team.logoUrl} alt={team.name} className="size-full object-cover" />
                            ) : (
                              getInitials(team.name)
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-sm leading-tight text-foreground">
                              {team.name}
                            </span>
                            <span className="tnum block truncate text-[11px] leading-tight text-muted-foreground">
                              {teamPath}
                            </span>
                          </span>
                          <span className="tnum shrink-0 text-xs text-muted-foreground">
                            {team.memberCount}
                          </span>
                          {isSelected && (
                            <CheckIcon className="size-4 shrink-0 text-foreground" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </>
                )}

                <div className="my-1 border-t border-[var(--hairline)]" />
                <button
                  type="button"
                  role="menuitem"
                  data-testid="mobile-create-team-action"
                  onClick={() => navigateCreateTeam(closeInline)}
                  className="tactile flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left font-medium text-sm text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                  <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{t("shell_create_team")}</span>
                  {createTeamBadge && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      <LockIcon className="size-2.5" aria-hidden="true" />
                      {createTeamBadge}
                    </span>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {teams.length === 0 && !inlineExpanded && (
          <button
            type="button"
            data-testid="mobile-create-team-shortcut"
            onClick={() => navigateCreateTeam(closeInline)}
            className="tactile flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/15 font-medium text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground dark:border-white/[0.12]">
            <PlusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("shell_create_team")}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <OriginPopover
      align="start"
      sideOffset={6}
      className="w-[232px] p-1.5"
      trigger={
        collapsed ? (
          <Tooltip side="right" sideOffset={10} content={`${displayName} · ${displaySub}`}>
            {triggerButton}
          </Tooltip>
        ) : (
          triggerButton
        )
      }>
      {(close) => (
        <div className="flex flex-col gap-0.5">
          <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium tracking-[0.015em] text-muted-foreground">
            {t("shell_account_personal")}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => switchToPersonal(close)}
            className="tactile flex w-full items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
            <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-foreground/[0.07] font-medium text-[10px] text-foreground">
              {getInitials(user?.name || user?.username)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="type-footnote block truncate font-medium leading-tight text-foreground">
                {user?.name || user?.username || "rOndevu"}
              </span>
              <span className="type-micro block truncate leading-tight text-muted-foreground">
                {personalPath}
              </span>
            </span>
            {personalLocked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                <LockIcon className="size-2.5" aria-hidden="true" />
                Plus
              </span>
            ) : (
              !isTeamMode && <CheckIcon className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
            )}
          </button>

          {teams.length > 0 && (
            <>
              <OriginMenuSeparator className="my-1" />
              <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium tracking-[0.015em] text-muted-foreground">
                {t("shell_workspaces_teams")}
              </div>
              {teams.map((team) => {
                const isSelected = isTeamMode && activeTeam?.id === team.id;
                const teamPath = team.slug ? `${baseHost}/${team.slug}` : baseHost;
                return (
                  <button
                    key={team.id}
                    type="button"
                    role="menuitem"
                    onClick={() => switchToTeam(team.id, close)}
                    className="tactile flex w-full items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                    <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-foreground font-semibold text-[10px] text-background">
                      {team.logoUrl ? (
                        <img src={team.logoUrl} alt={team.name} className="size-full object-cover" />
                      ) : (
                        getInitials(team.name)
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="type-footnote block truncate font-medium leading-tight text-foreground">
                        {team.name}
                      </span>
                      <span className="type-micro tnum block truncate leading-tight text-muted-foreground">
                        {teamPath}
                      </span>
                    </span>
                    <span className="type-micro tnum shrink-0 text-muted-foreground">{team.memberCount}</span>
                    {isSelected && (
                      <CheckIcon className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </>
          )}

          <OriginMenuSeparator className="my-1" />
          <button
            type="button"
            role="menuitem"
            onClick={() => navigateCreateTeam(close)}
            className="tactile type-footnote flex w-full items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-left font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.07]">
            <PlusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t("shell_create_team")}</span>
            {createTeamBadge && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                <LockIcon className="size-2.5" aria-hidden="true" />
                {createTeamBadge}
              </span>
            )}
          </button>
        </div>
      )}
    </OriginPopover>
  );
}
