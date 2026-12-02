"use client";

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "@coss/ui/icons";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import classNames from "@rondevu/ui/classNames";
import { Avatar } from "@rondevu/ui/components/avatar";
import { OriginMenuSeparator, OriginPopover, triggerHaptic } from "@rondevu/ui/components/fluid";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { useRouter, useSearchParams } from "next/navigation";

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

export function WorkspaceSwitcher({ collapsed }: { collapsed: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: user, isPending } = useMeQuery();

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
            onClick={() => {
              triggerHaptic("selection");
              close();
              router.push("/bugun");
            }}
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
            {!isTeamMode && <CheckIcon className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />}
          </button>

          {teams.length > 0 && (
            <>
              <OriginMenuSeparator className="my-1" />
              <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium tracking-[0.015em] text-muted-foreground">
                {t("shell_workspaces_teams")}
              </div>
              {teams.map((team) => {
                const isSelected = isTeamMode && activeTeam?.id === team.id;
                const teamPath = team.slug ? `${baseHost}/team/${team.slug}` : baseHost;
                return (
                  <button
                    key={team.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      triggerHaptic("selection");
                      close();
                      router.push(`/ekip?teamId=${team.id}`);
                    }}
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
            onClick={() => {
              triggerHaptic("selection");
              close();
              router.push(teams.length > 0 ? "/ekip" : "/onboarding/team");
            }}
            className="tactile type-footnote flex w-full items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-left font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.07]">
            <PlusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("shell_create_team")}</span>
          </button>
        </div>
      )}
    </OriginPopover>
  );
}
