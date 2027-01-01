"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@coss/ui/components/avatar";
import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Switch } from "@coss/ui/components/switch";
import { CheckIcon, ClockIcon, CopyIcon, MailIcon, PlusIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import type {
  AssignableStaffRole,
  TeamPermissionOverrides,
  TeamPermissions,
  TeamStaffRole,
} from "@rondevu/features/team-rbac/lib/permissions";
import type { WorkingHours } from "@rondevu/features/teams/lib/workingHours";
import { DEFAULT_WORKING_HOURS } from "@rondevu/features/teams/lib/workingHours";
import type { TeamServiceDto, TeamStaffDto } from "@rondevu/features/teams/services/TeamService";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSegmentedControl, FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useMemo, useRef, useState } from "react";
import { StaffPermissionsEditor } from "./staff-permissions-editor";
import { formatWorkingHoursSummary, getInitials, translateTeamError } from "./team-utils";
import { validateWorkingHours, WorkingHoursEditor } from "./working-hours-editor";

export type TeamStaffWithRbacDto = TeamStaffDto & {
  staffRole?: TeamStaffRole;
  permissions?: TeamPermissions | null;
  permissionOverrides?: TeamPermissionOverrides;
};

export type EditStaffTab = "general" | "hours" | "services" | "permissions";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddStaffSheet({
  teamId,
  viewerRole,
  services,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  triggerClassName,
  hideTrigger,
}: {
  teamId: number;
  viewerRole: "OWNER" | "ADMIN";
  services: TeamServiceDto[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerClassName?: string;
  hideTrigger?: boolean;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const [mode, setMode] = useState<"managed" | "invited">("managed");
  const [showHoursEditor, setShowHoursEditor] = useState(false);

  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [workingHours, setWorkingHours] = useState<WorkingHours>(DEFAULT_WORKING_HOURS);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);

  const [email, setEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [staffRole, setStaffRole] = useState<AssignableStaffRole>("STAFF");
  const [permissionOverrides, setPermissionOverrides] = useState<TeamPermissionOverrides>({});

  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const servicesRef = useRef(services);
  servicesRef.current = services;

  useEffect(() => {
    if (open) {
      setMode("managed");
      setShowHoursEditor(false);
      setName("");
      setTitle("");
      setWorkingHours(DEFAULT_WORKING_HOURS);
      setSelectedServiceIds(servicesRef.current.map((s) => s.id));
      setEmail("");
      setInviteName("");
      setStaffRole("STAFF");
      setPermissionOverrides({});
      setTried(false);
      setFormError(null);
    }
  }, [open]);

  const addManagedMutation = trpc.viewer.teams.addManagedStaff.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_staff_added"), "success");
      setOpen(false);
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const inviteMutation = trpc.viewer.teams.inviteMember.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_invite_sent"), "success");
      setOpen(false);
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const toggleService = (serviceId: number) => {
    triggerHaptic("selection");
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const hoursIssue = validateWorkingHours(workingHours);
  const managedNameInvalid = name.trim().length < 2 || name.trim().length > 80;
  const emailInvalid = !EMAIL_RE.test(email.trim());
  const isPending = addManagedMutation.isPending || inviteMutation.isPending;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    setFormError(null);

    if (mode === "managed") {
      if (hoursIssue !== null) setShowHoursEditor(true);
      if (managedNameInvalid || hoursIssue !== null) return;
      addManagedMutation.mutate({
        teamId,
        name: name.trim(),
        ...(title.trim() ? { title: title.trim() } : {}),
        workingHours,
        eventTypeIds: selectedServiceIds,
      });
      return;
    }

    if (emailInvalid) return;
    const effectiveStaffRole: AssignableStaffRole =
      viewerRole === "OWNER" ? staffRole : staffRole === "ADMIN" ? "STAFF" : staffRole;
    inviteMutation.mutate({
      teamId,
      email: email.trim(),
      ...(inviteName.trim() ? { name: inviteName.trim() } : {}),
      role: effectiveStaffRole === "ADMIN" ? "ADMIN" : "MEMBER",
      staffRole: effectiveStaffRole,
      ...(Object.keys(permissionOverrides).length > 0 ? { permissionOverrides } : {}),
    });
  };

  return (
    <>
      {!hideTrigger && (
        <Button type="button" size="sm" className={triggerClassName} onClick={() => setOpen(true)}>
          <PlusIcon className="size-3.5" aria-hidden="true" />
          {t("team_add_staff")}
        </Button>
      )}

      <FluidSheet
        open={open}
        onOpenChange={setOpen}
        side="responsive"
        title={t("team_add_staff")}
        description={mode === "managed" ? t("team_mode_managed_helper") : t("team_mode_invited_helper")}
        closeLabel={t("team_close")}
        className="md:max-w-[480px]"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" disabled={isPending} onClick={() => setOpen(false)}>
              {t("team_cancel")}
            </Button>
            <Button type="submit" form="add-staff-form" disabled={isPending}>
              {isPending
                ? t("loading")
                : mode === "invited"
                  ? t("team_send_invite_btn")
                  : t("team_add_staff_btn")}
            </Button>
          </div>
        }>
        <form id="add-staff-form" onSubmit={handleSubmit} className="grid gap-5" noValidate>
          <FluidSegmentedControl
            id="add-staff-mode-seg"
            value={mode}
            onChange={(next) => {
              setMode(next);
              setTried(false);
              setFormError(null);
            }}
            ariaLabel={t("team_staff_type_label")}
            className="grid w-full grid-cols-2"
            options={[
              { value: "managed", label: t("team_mode_managed_short") },
              { value: "invited", label: t("team_mode_invited_short") },
            ]}
          />

          {mode === "managed" ? (
            <div className="grid gap-4">
              <Field>
                <FieldLabel htmlFor="staff-managed-name">{t("team_staff_name_label")}</FieldLabel>
                <Input
                  id="staff-managed-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("team_staff_name_placeholder")}
                  aria-invalid={(tried && managedNameInvalid) || undefined}
                />
                {tried && managedNameInvalid && (
                  <FieldError>{t("team_error_staff_name_required")}</FieldError>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="staff-managed-title">
                  {t("team_staff_title_label")}
                  <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
                </FieldLabel>
                <Input
                  id="staff-managed-title"
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("team_staff_title_placeholder")}
                />
              </Field>

              <div className="grid gap-2">
                <span className="type-callout font-medium text-foreground">
                  {t("team_working_hours_label")}
                </span>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ClockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="type-caption tnum truncate text-foreground">
                      {formatWorkingHoursSummary(workingHours, t)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowHoursEditor((prev) => !prev)}>
                    {showHoursEditor ? t("team_hours_done_btn") : t("team_hours_edit_btn")}
                  </Button>
                </div>

                {showHoursEditor && (
                  <WorkingHoursEditor value={workingHours} onChange={setWorkingHours} />
                )}

                {tried && hoursIssue === "empty" && (
                  <p className="text-destructive-foreground text-xs">
                    {t("team_error_working_hours_empty")}
                  </p>
                )}
                {tried && hoursIssue === "order" && (
                  <p className="text-destructive-foreground text-xs">
                    {t("team_error_working_hours_order")}
                  </p>
                )}
              </div>

              <div className="grid gap-2">
                <span className="type-callout font-medium text-foreground">
                  {t("team_staff_services_label")}
                </span>
                {services.length > 0 ? (
                  <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
                    {services.map((svc) => {
                      const selected = selectedServiceIds.includes(svc.id);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleService(svc.id)}
                          className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-[var(--surface-elevated)]">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={cn(
                                "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                                selected
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-[var(--border-strong)] bg-transparent"
                              )}>
                              {selected && <CheckIcon className="size-3" />}
                            </span>
                            <span className="type-caption truncate font-medium text-foreground">
                              {svc.title}
                            </span>
                          </span>
                          <span className="type-micro tnum shrink-0 text-muted-foreground">
                            {svc.length} {t("minute_timeUnit")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="type-caption text-muted-foreground">{t("team_staff_services_empty_hint")}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <Field>
                <FieldLabel htmlFor="staff-invite-email">{t("team_staff_email_label")}</FieldLabel>
                <Input
                  id="staff-invite-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="ad@ornek.com"
                  aria-invalid={(tried && emailInvalid) || Boolean(formError) || undefined}
                />
                {tried && emailInvalid ? (
                  <FieldError>{t("team_error_email_invalid")}</FieldError>
                ) : (
                  <FieldDescription>{t("team_invite_ttl_hint")}</FieldDescription>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="staff-invite-name">
                  {t("team_staff_name_label")}
                  <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
                </FieldLabel>
                <Input
                  id="staff-invite-name"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder={t("team_staff_name_placeholder")}
                />
              </Field>

              <StaffPermissionsEditor
                staffRole={staffRole}
                onStaffRoleChange={setStaffRole}
                permissionOverrides={permissionOverrides}
                onPermissionOverridesChange={setPermissionOverrides}
                allowAdminRole={viewerRole === "OWNER"}
                disabled={isPending}
              />
            </div>
          )}

          {formError && <p className="text-destructive-foreground text-xs">{formError}</p>}
        </form>
      </FluidSheet>
    </>
  );
}

export function EditStaffSheet({
  teamId,
  viewerRole,
  staff,
  services,
  initialTab = "general",
  focusConvert = false,
  focusRemove = false,
  onClose,
}: {
  teamId: number;
  viewerRole: "OWNER" | "ADMIN";
  staff: TeamStaffWithRbacDto | null;
  services: TeamServiceDto[];
  initialTab?: EditStaffTab;
  focusConvert?: boolean;
  focusRemove?: boolean;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const convertInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<EditStaffTab>("general");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [workingHours, setWorkingHours] = useState<WorkingHours>(DEFAULT_WORKING_HOURS);
  const [staffRole, setStaffRole] = useState<AssignableStaffRole>("STAFF");
  const [permissionOverrides, setPermissionOverrides] = useState<TeamPermissionOverrides>({});
  const [assignedServiceIds, setAssignedServiceIds] = useState<number[]>([]);

  const [convertEmail, setConvertEmail] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  const [triedConvert, setTriedConvert] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const canEditPermissions =
    staff !== null &&
    staff.kind === "invited" &&
    (viewerRole === "OWNER" || (viewerRole === "ADMIN" && staff.role !== "ADMIN"));

  const canRemove =
    staff !== null && staff.kind !== "owner" && (viewerRole === "OWNER" || staff.role !== "ADMIN");

  const availableTabs = useMemo(() => {
    if (!staff) return [] as { value: EditStaffTab; label: string }[];
    const tabs: { value: EditStaffTab; label: string }[] = [
      { value: "general", label: t("team_sheet_tab_general") },
    ];
    if (staff.kind === "managed") {
      tabs.push({ value: "hours", label: t("team_sheet_tab_hours") });
    }
    if (!staff.pending) {
      tabs.push({ value: "services", label: t("team_sheet_tab_services") });
    }
    if (canEditPermissions) {
      tabs.push({ value: "permissions", label: t("team_sheet_tab_permissions") });
    }
    return tabs;
  }, [staff, canEditPermissions, t]);

  useEffect(() => {
    if (staff) {
      setName(staff.name);
      setTitle(staff.title);
      setWorkingHours(staff.workingHours?.length ? staff.workingHours : DEFAULT_WORKING_HOURS);
      const initialRole: AssignableStaffRole =
        staff.staffRole === "ADMIN"
          ? "ADMIN"
          : staff.staffRole === "ASSISTANT"
            ? "ASSISTANT"
            : staff.role === "ADMIN"
              ? "ADMIN"
              : "STAFF";
      setStaffRole(initialRole);
      setPermissionOverrides(staff.permissionOverrides ?? {});
      setAssignedServiceIds(staff.serviceIds);
      setConvertEmail("");
      setConfirmRemove(Boolean(focusRemove && canRemove));
      setTriedSave(false);
      setTriedConvert(false);
      setFormError(null);
      setCopiedInvite(false);

      const allowed = new Set<EditStaffTab>(["general"]);
      if (staff.kind === "managed") allowed.add("hours");
      if (!staff.pending) allowed.add("services");
      if (canEditPermissions) allowed.add("permissions");
      setActiveTab(allowed.has(initialTab) ? initialTab : "general");

      if (focusConvert && staff.kind === "managed") {
        setTimeout(() => convertInputRef.current?.focus(), 220);
      }
    }
  }, [staff, initialTab, focusConvert, focusRemove, canEditPermissions, canRemove]);

  const updateMutation = trpc.viewer.teams.updateStaff.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_staff_updated"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const convertMutation = trpc.viewer.teams.convertStaffToInvite.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_converted_invite"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const removeMutation = trpc.viewer.teams.removeStaff.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_staff_removed"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const setStaffServicesMutation = trpc.viewer.teams.setStaffServices.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
    },
    onError: (err) => {
      if (staff) setAssignedServiceIds(staff.serviceIds);
      showToast(translateTeamError(t, err), "error");
    },
  });

  const isBusy = updateMutation.isPending || convertMutation.isPending || removeMutation.isPending;
  const hoursIssue = staff?.kind === "managed" ? validateWorkingHours(workingHours) : null;
  const nameInvalid = staff?.kind === "managed" && (name.trim().length < 2 || name.trim().length > 80);

  const initialRoleForDirty: AssignableStaffRole =
    staff?.staffRole === "ADMIN"
      ? "ADMIN"
      : staff?.staffRole === "ASSISTANT"
        ? "ASSISTANT"
        : staff?.role === "ADMIN"
          ? "ADMIN"
          : "STAFF";

  const hasUnsavedChanges = useMemo(() => {
    if (!staff) return false;
    if (staff.kind === "managed" && name.trim() !== staff.name) return true;
    if (title.trim() !== (staff.title ?? "")) return true;
    if (
      staff.kind === "managed" &&
      JSON.stringify(workingHours) !==
        JSON.stringify(staff.workingHours?.length ? staff.workingHours : DEFAULT_WORKING_HOURS)
    ) {
      return true;
    }
    if (canEditPermissions) {
      if (staffRole !== initialRoleForDirty) return true;
      if (JSON.stringify(permissionOverrides) !== JSON.stringify(staff.permissionOverrides ?? {})) {
        return true;
      }
    }
    return false;
  }, [staff, name, title, workingHours, canEditPermissions, staffRole, initialRoleForDirty, permissionOverrides]);

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!staff) return;
    setTriedSave(true);
    setFormError(null);

    if (nameInvalid) {
      setActiveTab("general");
      return;
    }
    if (hoursIssue !== null) {
      setActiveTab("hours");
      return;
    }

    if (staff.kind === "managed") {
      updateMutation.mutate({
        teamId,
        staffId: staff.id,
        name: name.trim(),
        title: title.trim() || null,
        workingHours,
      });
      return;
    }

    if (staff.kind === "invited") {
      const effectiveRole: AssignableStaffRole =
        viewerRole === "OWNER" ? staffRole : staffRole === "ADMIN" ? "STAFF" : staffRole;
      updateMutation.mutate({
        teamId,
        staffId: staff.id,
        title: title.trim() || null,
        ...(canEditPermissions
          ? {
              staffRole: effectiveRole,
              permissionOverrides: Object.keys(permissionOverrides).length > 0 ? permissionOverrides : null,
            }
          : {}),
      });
      return;
    }

    updateMutation.mutate({
      teamId,
      staffId: staff.id,
      title: title.trim() || null,
    });
  };

  const handleConvert = () => {
    if (!staff) return;
    setTriedConvert(true);
    setFormError(null);
    if (!EMAIL_RE.test(convertEmail.trim())) return;
    convertMutation.mutate({
      teamId,
      staffId: staff.id,
      email: convertEmail.trim(),
    });
  };

  const handleToggleStaffService = (serviceId: number) => {
    if (!staff) return;
    triggerHaptic("selection");
    const nextIds = assignedServiceIds.includes(serviceId)
      ? assignedServiceIds.filter((id) => id !== serviceId)
      : [...assignedServiceIds, serviceId];
    setAssignedServiceIds(nextIds);
    setStaffServicesMutation.mutate({
      teamId,
      staffId: staff.id,
      eventTypeIds: nextIds,
    });
  };

  const handleToggleAllServices = () => {
    if (!staff || services.length === 0) return;
    triggerHaptic("selection");
    const allSelected = services.every((s) => assignedServiceIds.includes(s.id));
    const nextIds = allSelected ? [] : services.map((s) => s.id);
    setAssignedServiceIds(nextIds);
    setStaffServicesMutation.mutate({
      teamId,
      staffId: staff.id,
      eventTypeIds: nextIds,
    });
  };

  const roleSubtitle = staff
    ? staff.email
      ? staff.email
      : staff.kind === "owner"
        ? t("team_badge_owner")
        : t("team_managed_label")
    : "";

  const allServicesSelected =
    services.length > 0 && services.every((s) => assignedServiceIds.includes(s.id));

  return (
    <FluidSheet
      open={staff !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      side="responsive"
      closeLabel={t("team_close")}
      className="md:max-w-[500px]"
      title={
        staff ? (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-10 shrink-0">
              {staff.avatarUrl && <AvatarImage src={staff.avatarUrl} alt={staff.name} />}
              <AvatarFallback className="text-xs font-medium">{getInitials(staff.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="type-title-3 truncate text-foreground">{staff.name}</div>
              <div className="type-caption truncate font-normal text-muted-foreground">{roleSubtitle}</div>
            </div>
          </div>
        ) : undefined
      }
      footer={
        activeTab === "services" ? (
          <div className="flex items-center justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              {t("team_close")}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" disabled={isBusy} onClick={onClose}>
              {t("team_cancel")}
            </Button>
            <Button
              type="submit"
              form="edit-staff-form"
              disabled={isBusy || !hasUnsavedChanges}>
              {updateMutation.isPending ? t("loading") : t("team_save")}
            </Button>
          </div>
        )
      }>
      {staff && (
        <div className="grid gap-5">
          {availableTabs.length > 1 && (
            <FluidSegmentedControl
              id="edit-staff-tabs"
              size="sm"
              value={activeTab}
              onChange={setActiveTab}
              options={availableTabs}
              className="w-full"
            />
          )}

          <form id="edit-staff-form" onSubmit={handleSave} className="grid gap-5" noValidate>
            {activeTab === "general" && (
              <div className="grid gap-4">
                {staff.kind === "managed" && (
                  <Field>
                    <FieldLabel htmlFor="edit-staff-name">{t("team_staff_name_label")}</FieldLabel>
                    <Input
                      id="edit-staff-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      aria-invalid={(triedSave && nameInvalid) || undefined}
                    />
                    {triedSave && nameInvalid && (
                      <FieldError>{t("team_error_staff_name_required")}</FieldError>
                    )}
                  </Field>
                )}

                <Field>
                  <FieldLabel htmlFor="edit-staff-title">
                    {t("team_staff_title_label")}
                    <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
                  </FieldLabel>
                  <Input
                    id="edit-staff-title"
                    maxLength={80}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("team_staff_title_placeholder")}
                  />
                </Field>

                {staff.pending && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-muted p-3.5">
                    <span className="type-caption text-muted-foreground">
                      {t("team_invite_valid_days_long")}
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        const inviteLink = `${WEBAPP_URL}/ekip`;
                        navigator.clipboard?.writeText(inviteLink).catch(() => {});
                        triggerHaptic("success");
                        setCopiedInvite(true);
                        showToast(t("team_toast_invite_link_copied"), "success");
                        setTimeout(() => setCopiedInvite(false), 1800);
                      }}>
                      {copiedInvite ? (
                        <CheckIcon className="size-3.5 text-[var(--signal-ok)]" aria-hidden="true" />
                      ) : (
                        <CopyIcon className="size-3.5" aria-hidden="true" />
                      )}
                      {t("team_copy_link")}
                    </Button>
                  </div>
                )}

                {staff.kind === "managed" && (
                  <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-muted p-3.5">
                    <div className="grid gap-0.5">
                      <span className="type-callout font-medium text-foreground">
                        {t("team_convert_title")}
                      </span>
                      <span className="type-caption text-muted-foreground">{t("team_convert_desc")}</span>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        ref={convertInputRef}
                        type="email"
                        size="sm"
                        value={convertEmail}
                        onChange={(e) => {
                          setConvertEmail(e.target.value);
                          setTriedConvert(false);
                        }}
                        placeholder="ad@ornek.com"
                        aria-label={t("team_staff_email_label")}
                        aria-invalid={(triedConvert && !EMAIL_RE.test(convertEmail.trim())) || undefined}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={handleConvert}>
                        <MailIcon className="size-3.5" aria-hidden="true" />
                        {t("team_send_invite_btn")}
                      </Button>
                    </div>
                    {triedConvert && !EMAIL_RE.test(convertEmail.trim()) && (
                      <p className="text-destructive-foreground text-xs">{t("team_error_email_invalid")}</p>
                    )}
                  </div>
                )}

                {canRemove && (
                  <div className="grid gap-2 border-t border-[var(--hairline)] pt-4">
                    {!confirmRemove ? (
                      <Button
                        type="button"
                        variant="destructive-outline"
                        size="sm"
                        className="justify-self-start"
                        disabled={isBusy}
                        onClick={() => setConfirmRemove(true)}>
                        <Trash2Icon className="size-3.5" aria-hidden="true" />
                        {staff.kind === "managed" ? t("team_delete_staff") : t("team_remove_member")}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                        <span className="text-xs text-foreground">{t("team_remove_staff_confirm")}</span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setConfirmRemove(false)}>
                            {t("team_cancel")}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() => removeMutation.mutate({ teamId, staffId: staff.id })}>
                            {removeMutation.isPending ? t("loading") : t("team_confirm_remove_btn")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === "hours" && staff.kind === "managed" && (
              <div className="grid gap-2">
                <WorkingHoursEditor value={workingHours} onChange={setWorkingHours} />
                {triedSave && hoursIssue === "empty" && (
                  <p className="text-destructive-foreground text-xs">
                    {t("team_error_working_hours_empty")}
                  </p>
                )}
                {triedSave && hoursIssue === "order" && (
                  <p className="text-destructive-foreground text-xs">
                    {t("team_error_working_hours_order")}
                  </p>
                )}
              </div>
            )}

            {activeTab === "services" && !staff.pending && (
              <div className="grid gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption tnum text-muted-foreground">
                    {t("team_service_selected_ratio", {
                      assigned: services.filter((s) => assignedServiceIds.includes(s.id)).length,
                      total: services.length,
                    })}
                  </span>
                  {services.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={setStaffServicesMutation.isPending}
                      onClick={handleToggleAllServices}>
                      {allServicesSelected ? t("team_clear_all") : t("team_select_all")}
                    </Button>
                  )}
                </div>

                {services.length > 0 ? (
                  <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
                    {services.map((svc) => {
                      const assigned = assignedServiceIds.includes(svc.id);
                      return (
                        <div
                          key={svc.id}
                          className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2.5">
                          <div className="min-w-0 flex-1">
                            <span className="type-caption block truncate font-medium text-foreground">
                              {svc.title}
                            </span>
                            <span className="type-micro tnum inline-flex items-center gap-1 text-muted-foreground">
                              <span>
                                {svc.length} {t("minute_timeUnit")}
                              </span>
                              {svc.price !== null && (
                                <>
                                  <span>·</span>
                                  <PriceTag price={svc.price} className="text-[11px]" />
                                </>
                              )}
                            </span>
                          </div>
                          <Switch
                            checked={assigned}
                            aria-label={svc.title}
                            onCheckedChange={() => handleToggleStaffService(svc.id)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="type-caption text-muted-foreground">{t("team_services_empty_title")}</p>
                )}
              </div>
            )}

            {activeTab === "permissions" && canEditPermissions && (
              <StaffPermissionsEditor
                staffRole={staffRole}
                onStaffRoleChange={setStaffRole}
                permissionOverrides={permissionOverrides}
                onPermissionOverridesChange={setPermissionOverrides}
                allowAdminRole={viewerRole === "OWNER"}
                disabled={isBusy}
              />
            )}

            {formError && <p className="text-destructive-foreground text-xs">{formError}</p>}
          </form>
        </div>
      )}
    </FluidSheet>
  );
}
