"use client";

import type { EventTypeSetupProps, FormValues, Host } from "@rondevu/features/eventtypes/lib/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { SchedulingType } from "@rondevu/prisma/enums";
import classNames from "@rondevu/ui/classNames";
import { Alert } from "@rondevu/ui/components/alert";
import { Avatar } from "@rondevu/ui/components/avatar";
import { Badge } from "@rondevu/ui/components/badge";
import { Label, SettingsToggle, Switch } from "@rondevu/ui/components/form";
import { useMemo } from "react";
import { useFormContext } from "react-hook-form";

export type EventTeamAssignmentTabCustomClassNames = {
  container?: string;
  schedulingTypeContainer?: string;
  hostListContainer?: string;
};

export type EventTeamAssignmentTabProps = Pick<EventTypeSetupProps, "eventType" | "team" | "teamMembers"> & {
  orgId?: number | null;
  customClassNames?: EventTeamAssignmentTabCustomClassNames;
};

export const EventTeamAssignmentTab = ({
  team,
  teamMembers,
  customClassNames,
}: EventTeamAssignmentTabProps) => {
  const { t } = useLocale();
  const formMethods = useFormContext<FormValues>();

  const schedulingType = formMethods.watch("schedulingType");
  const assignAllTeamMembers = formMethods.watch("assignAllTeamMembers") ?? false;
  const hosts = formMethods.watch("hosts") ?? [];

  const hostByUserId = useMemo(() => {
    const map = new Map<number, Host>();
    for (const host of hosts) {
      map.set(host.userId, host);
    }
    return map;
  }, [hosts]);

  const handleSchedulingTypeChange = (nextType: SchedulingType) => {
    formMethods.setValue("schedulingType", nextType, { shouldDirty: true });
    if (nextType === SchedulingType.COLLECTIVE) {
      formMethods.setValue(
        "hosts",
        hosts.map((host) => ({ ...host, isFixed: true })),
        { shouldDirty: true }
      );
    } else if (nextType === SchedulingType.ROUND_ROBIN) {
      formMethods.setValue(
        "hosts",
        hosts.map((host) => ({ ...host, isFixed: false })),
        { shouldDirty: true }
      );
    }
  };

  const handleAssignAllChange = (checked: boolean) => {
    formMethods.setValue("assignAllTeamMembers", checked, { shouldDirty: true });
    if (checked) {
      const isCollective = schedulingType === SchedulingType.COLLECTIVE;
      const nextHosts: Host[] = teamMembers.map((member) => {
        const existing = hostByUserId.get(member.id);
        return (
          existing ?? {
            userId: member.id,
            isFixed: isCollective,
            priority: 2,
            weight: 100,
            scheduleId: member.defaultScheduleId ?? null,
            groupId: null,
          }
        );
      });
      formMethods.setValue("hosts", nextHosts, { shouldDirty: true });
    }
  };

  const toggleHost = (member: EventTypeSetupProps["teamMembers"][number], checked: boolean) => {
    if (checked) {
      if (hostByUserId.has(member.id)) return;
      const nextHost: Host = {
        userId: member.id,
        isFixed: schedulingType === SchedulingType.COLLECTIVE,
        priority: 2,
        weight: 100,
        scheduleId: member.defaultScheduleId ?? null,
        groupId: null,
      };
      formMethods.setValue("hosts", [...hosts, nextHost], { shouldDirty: true });
    } else {
      if (assignAllTeamMembers) {
        formMethods.setValue("assignAllTeamMembers", false, { shouldDirty: true });
      }
      formMethods.setValue(
        "hosts",
        hosts.filter((h) => h.userId !== member.id),
        { shouldDirty: true }
      );
    }
  };

  const toggleHostFixed = (userId: number, isFixed: boolean) => {
    formMethods.setValue(
      "hosts",
      hosts.map((host) => (host.userId === userId ? { ...host, isFixed } : host)),
      { shouldDirty: true }
    );
  };

  if (!team) {
    return null;
  }

  const isCollective = schedulingType === SchedulingType.COLLECTIVE;
  const isRoundRobin = !isCollective;

  return (
    <div className={classNames("flex flex-col space-y-6", customClassNames?.container)}>
      <div
        className={classNames(
          "border-subtle rounded-lg border p-6",
          customClassNames?.schedulingTypeContainer
        )}>
        <Label className="text-emphasis mb-1 text-sm font-semibold">{t("assignment")}</Label>
        <p className="text-subtle mb-4 text-sm">{t("assignment_tab_scheduling_description")}</p>

        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("assignment")}>
          <button
            type="button"
            role="radio"
            aria-checked={isRoundRobin}
            onClick={() => handleSchedulingTypeChange(SchedulingType.ROUND_ROBIN)}
            className={classNames(
              "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors",
              isRoundRobin ? "border-emphasis bg-subtle" : "border-subtle hover:border-emphasis/50 bg-default"
            )}>
            <span className="text-emphasis text-sm font-semibold">{t("round_robin")}</span>
            <span className="text-subtle text-xs">{t("assignment_tab_round_robin_desc")}</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={isCollective}
            onClick={() => handleSchedulingTypeChange(SchedulingType.COLLECTIVE)}
            className={classNames(
              "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors",
              isCollective ? "border-emphasis bg-subtle" : "border-subtle hover:border-emphasis/50 bg-default"
            )}>
            <span className="text-emphasis text-sm font-semibold">{t("collective")}</span>
            <span className="text-subtle text-xs">{t("assignment_tab_collective_desc")}</span>
          </button>
        </div>
      </div>

      <div className={classNames("border-subtle rounded-lg border p-6", customClassNames?.hostListContainer)}>
        <SettingsToggle
          toggleSwitchAtTheEnd
          title={t("assign_all_team_members")}
          description={t("assignment_tab_assign_all_desc")}
          checked={assignAllTeamMembers}
          onCheckedChange={handleAssignAllChange}
        />

        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <Label className="text-emphasis text-sm font-semibold">{t("assignment_tab_hosts_title")}</Label>
              <p className="text-subtle text-xs">{t("assignment_tab_hosts_desc")}</p>
            </div>
            <Badge variant="gray">
              {hosts.length} / {teamMembers.length}
            </Badge>
          </div>

          {!assignAllTeamMembers && hosts.length === 0 && (
            <Alert severity="warning" title={t("assignment_tab_no_hosts_warning")} className="mb-4" />
          )}

          {teamMembers.length === 0 ? (
            <p className="text-subtle rounded-md border border-subtle p-4 text-sm">
              {t("assignment_tab_no_members")}
            </p>
          ) : (
            <ul className="border-subtle divide-subtle divide-y rounded-md border">
              {teamMembers.map((member) => {
                const assignedHost = hostByUserId.get(member.id);
                const isAssigned = assignAllTeamMembers || Boolean(assignedHost);

                return (
                  <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar size="sm" imageSrc={member.avatar} alt={member.name || member.email} />
                      <div className="min-w-0">
                        <p className="text-emphasis truncate text-sm font-medium">
                          {member.name || member.email}
                        </p>
                        {member.name && member.email && !member.email.endsWith("@staff.rondevu.internal") && (
                          <p className="text-subtle truncate text-xs">{member.email}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {isRoundRobin && isAssigned && assignedHost && (
                        <button
                          type="button"
                          onClick={() => toggleHostFixed(member.id, !assignedHost.isFixed)}
                          className={classNames(
                            "rounded-md border px-2 py-1 text-xs font-medium transition-colors",
                            assignedHost.isFixed
                              ? "border-emphasis bg-subtle text-emphasis"
                              : "border-subtle text-subtle hover:text-emphasis"
                          )}>
                          {assignedHost.isFixed
                            ? t("assignment_tab_fixed_host")
                            : t("assignment_tab_rr_host")}
                        </button>
                      )}
                      <Switch
                        checked={isAssigned}
                        onCheckedChange={(checked) => toggleHost(member, checked)}
                        aria-label={member.name || member.email}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default EventTeamAssignmentTab;
