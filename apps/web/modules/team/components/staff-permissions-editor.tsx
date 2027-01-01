"use client";

import { Switch } from "@coss/ui/components/switch";
import { CheckIcon, ShieldCheckIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import {
  type AssignableStaffRole,
  DEFAULT_ROLE_PERMISSIONS,
  resolveTeamPermissions,
  type TeamPermissionKey,
  type TeamPermissionOverrides,
  type TeamPermissions,
} from "@rondevu/features/team-rbac/lib/permissions";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { triggerHaptic } from "@rondevu/ui/components/fluid";

const PERMISSION_ITEMS: {
  key: TeamPermissionKey;
  labelKey: string;
  descKey: string;
}[] = [
  {
    key: "canManageOwnAvailability",
    labelKey: "team_perm_manage_own_availability",
    descKey: "team_perm_manage_own_availability_desc",
  },
  {
    key: "canViewAllBookings",
    labelKey: "team_perm_view_all_bookings",
    descKey: "team_perm_view_all_bookings_desc",
  },
  {
    key: "canManageAllBookings",
    labelKey: "team_perm_manage_all_bookings",
    descKey: "team_perm_manage_all_bookings_desc",
  },
  {
    key: "canMarkNoShowOrDebt",
    labelKey: "team_perm_mark_no_show_debt",
    descKey: "team_perm_mark_no_show_debt_desc",
  },
  {
    key: "canViewTeamStats",
    labelKey: "team_perm_view_team_stats",
    descKey: "team_perm_view_team_stats_desc",
  },
  {
    key: "canViewFinance",
    labelKey: "team_perm_view_finance",
    descKey: "team_perm_view_finance_desc",
  },
  {
    key: "canManageFinance",
    labelKey: "team_perm_manage_finance",
    descKey: "team_perm_manage_finance_desc",
  },
  {
    key: "canManageTeam",
    labelKey: "team_perm_manage_team",
    descKey: "team_perm_manage_team_desc",
  },
];

export function computeOverridesFromPermissions(
  role: AssignableStaffRole,
  effective: TeamPermissions
): TeamPermissionOverrides {
  const defaults = DEFAULT_ROLE_PERMISSIONS[role];
  const overrides: TeamPermissionOverrides = {};
  for (const item of PERMISSION_ITEMS) {
    if (effective[item.key] !== defaults[item.key]) {
      overrides[item.key] = effective[item.key];
    }
  }
  return overrides;
}

export function StaffPermissionsEditor({
  staffRole,
  onStaffRoleChange,
  permissionOverrides,
  onPermissionOverridesChange,
  allowAdminRole,
  disabled,
}: {
  staffRole: AssignableStaffRole;
  onStaffRoleChange: (nextRole: AssignableStaffRole) => void;
  permissionOverrides: TeamPermissionOverrides;
  onPermissionOverridesChange: (nextOverrides: TeamPermissionOverrides) => void;
  allowAdminRole: boolean;
  disabled?: boolean;
}) {
  const { t } = useLocale();

  const availableRoles: AssignableStaffRole[] = allowAdminRole
    ? ["STAFF", "ASSISTANT", "ADMIN"]
    : ["STAFF", "ASSISTANT"];

  const resolved = resolveTeamPermissions({
    membershipRole: staffRole === "ADMIN" ? "ADMIN" : "MEMBER",
    staffRole,
    overrides: permissionOverrides,
  }).permissions;

  const overrideCount = Object.keys(computeOverridesFromPermissions(staffRole, resolved)).length;

  const handleRoleSelect = (nextRole: AssignableStaffRole) => {
    if (disabled) return;
    triggerHaptic("selection");
    onStaffRoleChange(nextRole);
    onPermissionOverridesChange({});
  };

  const handleTogglePermission = (key: TeamPermissionKey) => {
    if (disabled) return;
    triggerHaptic("selection");
    const nextValue = !resolved[key];
    const nextEffective: TeamPermissions = {
      ...resolved,
      [key]: nextValue,
    };

    if (key === "canManageFinance" && nextValue) {
      nextEffective.canViewFinance = true;
    }
    if (key === "canViewFinance" && !nextValue) {
      nextEffective.canManageFinance = false;
    }
    if (key === "canManageAllBookings" && nextValue) {
      nextEffective.canViewAllBookings = true;
    }
    if (key === "canViewAllBookings" && !nextValue) {
      nextEffective.canManageAllBookings = false;
    }

    onPermissionOverridesChange(computeOverridesFromPermissions(staffRole, nextEffective));
  };

  const roleMeta: Record<AssignableStaffRole, { title: string; desc: string }> = {
    STAFF: {
      title: t("team_role_staff"),
      desc: t("team_role_staff_desc"),
    },
    ASSISTANT: {
      title: t("team_role_assistant"),
      desc: t("team_role_assistant_desc"),
    },
    ADMIN: {
      title: t("team_role_admin"),
      desc: t("team_role_admin_desc"),
    },
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <span className="type-callout font-medium text-foreground">{t("team_role_label")}</span>
        <div
          className="grid gap-2"
          role="radiogroup"
          aria-label={t("team_role_label")}
          data-testid="staff-role-selector">
          {availableRoles.map((r) => {
            const active = staffRole === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                data-testid={`staff-role-option-${r.toLowerCase()}`}
                onClick={() => handleRoleSelect(r)}
                className={cn(
                  "surface-interactive tactile relative grid gap-0.5 rounded-xl border p-3 pr-9 text-left transition-colors disabled:opacity-50",
                  active
                    ? "border-foreground bg-[var(--surface-elevated)]"
                    : "border-[var(--border)] hover:border-[var(--border-strong)]"
                )}>
                <span className="type-caption font-medium text-foreground">{roleMeta[r].title}</span>
                <span className="type-micro text-muted-foreground leading-relaxed">{roleMeta[r].desc}</span>
                {active && (
                  <span className="absolute top-3 right-3 grid size-4 place-items-center rounded-full bg-foreground text-background">
                    <CheckIcon className="size-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="type-caption font-medium text-foreground">{t("team_permissions_title")}</span>
          </div>
          {overrideCount > 0 && (
            <span className="type-micro tnum text-muted-foreground">
              {t("team_permissions_custom_count", { count: overrideCount })}
            </span>
          )}
        </div>
        <p className="type-micro text-muted-foreground leading-relaxed">{t("team_permissions_desc")}</p>

        <div
          className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] pt-1"
          data-testid="staff-permissions-list">
          {PERMISSION_ITEMS.map((item) => {
            const checked = resolved[item.key];
            const label = t(item.labelKey);
            return (
              <div
                key={item.key}
                className="flex min-h-11 items-center justify-between gap-3 py-2.5">
                <div className="grid min-w-0 gap-0.5">
                  <span className="type-caption font-medium text-foreground">{label}</span>
                  <span className="type-micro text-muted-foreground leading-snug">{t(item.descKey)}</span>
                </div>
                <Switch
                  checked={checked}
                  disabled={disabled}
                  aria-label={label}
                  data-testid={`perm-toggle-${item.key}`}
                  onCheckedChange={() => handleTogglePermission(item.key)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
