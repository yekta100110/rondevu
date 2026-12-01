"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@coss/ui/components/avatar";
import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
  SheetTrigger,
} from "@coss/ui/components/sheet";
import { CheckIcon, MailIcon, PlusIcon, Trash2Icon, UserIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { WorkingHours } from "@rondevu/features/teams/lib/workingHours";
import { DEFAULT_WORKING_HOURS } from "@rondevu/features/teams/lib/workingHours";
import type { TeamServiceDto, TeamStaffDto } from "@rondevu/features/teams/services/TeamService";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { LayoutGroup, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { getInitials, translateTeamError } from "./team-utils";
import { validateWorkingHours, WorkingHoursEditor } from "./working-hours-editor";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddStaffSheet({
  teamId,
  viewerRole,
  services,
}: {
  teamId: number;
  viewerRole: "OWNER" | "ADMIN";
  services: TeamServiceDto[];
}) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"managed" | "invited">("managed");

  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [workingHours, setWorkingHours] = useState<WorkingHours>(DEFAULT_WORKING_HOURS);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);

  const [email, setEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");

  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode("managed");
      setName("");
      setTitle("");
      setWorkingHours(DEFAULT_WORKING_HOURS);
      setSelectedServiceIds(services.map((s) => s.id));
      setEmail("");
      setInviteName("");
      setRole("MEMBER");
      setTried(false);
      setFormError(null);
    }
  }, [open, services]);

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
    inviteMutation.mutate({
      teamId,
      email: email.trim(),
      ...(inviteName.trim() ? { name: inviteName.trim() } : {}),
      ...(viewerRole === "OWNER" ? { role } : {}),
    });
  };

  const modes = [
    {
      id: "managed" as const,
      Icon: UserIcon,
      title: t("team_mode_managed_title"),
      description: t("team_mode_managed_desc"),
    },
    {
      id: "invited" as const,
      Icon: MailIcon,
      title: t("team_mode_invited_title"),
      description: t("team_mode_invited_desc"),
    },
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button size="sm" />}>
        <PlusIcon />
        {t("team_add_staff")}
      </SheetTrigger>
      <SheetPopup side="right">
        <SheetHeader>
          <SheetTitle>{t("team_add_staff")}</SheetTitle>
          <SheetDescription>{t("team_add_staff_desc")}</SheetDescription>
        </SheetHeader>
        <SheetPanel>
          <form id="add-staff-form" onSubmit={handleSubmit} className="grid gap-5" noValidate>
            <LayoutGroup id="add-staff-mode-group">
              <div className="grid gap-2" role="radiogroup" aria-label={t("team_staff_type_label")}>
                {modes.map((m) => {
                  const active = m.id === mode;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        if (!active) triggerHaptic("selection");
                        setMode(m.id);
                        setTried(false);
                        setFormError(null);
                      }}
                      className={cn(
                        "tactile relative flex gap-3 rounded-lg border p-3 text-left transition-colors",
                        active ? "border-foreground bg-accent/30" : "hover:border-foreground/30"
                      )}>
                      <m.Icon className="mt-0.5 size-4 shrink-0" />
                      <span className="grid gap-0.5 pr-6">
                        <span className="font-medium text-sm">{m.title}</span>
                        <span className="text-muted-foreground text-xs">{m.description}</span>
                      </span>
                      {active && (
                        <motion.span
                          layoutId="add-staff-mode-check"
                          className="absolute top-3 right-3 grid size-4 place-items-center rounded-full bg-foreground text-background"
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                          <CheckIcon className="size-3" />
                        </motion.span>
                      )}
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>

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
                  <span className="font-medium text-foreground text-sm">{t("team_working_hours_label")}</span>
                  <WorkingHoursEditor value={workingHours} onChange={setWorkingHours} />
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
                  <span className="font-medium text-foreground text-sm">
                    {t("team_staff_services_label")}
                  </span>
                  {services.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {services.map((svc) => {
                        const selected = selectedServiceIds.includes(svc.id);
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleService(svc.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                              selected
                                ? "border-foreground bg-foreground text-background"
                                : "border-border bg-background text-foreground hover:border-foreground/40"
                            )}>
                            {selected && <CheckIcon className="size-3" />}
                            <span>{svc.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-xs">{t("team_staff_services_empty_hint")}</p>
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

                {viewerRole === "OWNER" && (
                  <div className="grid gap-2">
                    <span className="font-medium text-foreground text-sm">{t("team_role_label")}</span>
                    <div
                      className="grid grid-cols-2 gap-2"
                      role="radiogroup"
                      aria-label={t("team_role_label")}>
                      {(["MEMBER", "ADMIN"] as const).map((r) => {
                        const active = role === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setRole(r)}
                            className={cn(
                              "grid gap-0.5 rounded-lg border p-2.5 text-left transition-colors",
                              active ? "border-foreground bg-accent/30" : "hover:border-foreground/30"
                            )}>
                            <span className="font-medium text-xs">
                              {r === "ADMIN" ? t("team_role_admin") : t("team_role_member")}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {r === "ADMIN" ? t("team_role_admin_desc") : t("team_role_member_desc")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {formError && <p className="text-destructive-foreground text-xs">{formError}</p>}
          </form>
        </SheetPanel>
        <SheetFooter>
          <SheetClose render={<Button variant="outline" />} disabled={isPending}>
            {t("team_cancel")}
          </SheetClose>
          <Button type="submit" form="add-staff-form" disabled={isPending}>
            {isPending
              ? t("loading")
              : mode === "invited"
                ? t("team_send_invite_btn")
                : t("team_add_staff_btn")}
          </Button>
        </SheetFooter>
      </SheetPopup>
    </Sheet>
  );
}

export function EditStaffSheet({
  teamId,
  viewerRole,
  staff,
  onClose,
}: {
  teamId: number;
  viewerRole: "OWNER" | "ADMIN";
  staff: TeamStaffDto | null;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [workingHours, setWorkingHours] = useState<WorkingHours>(DEFAULT_WORKING_HOURS);
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");

  const [convertEmail, setConvertEmail] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  const [triedConvert, setTriedConvert] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (staff) {
      setName(staff.name);
      setTitle(staff.title);
      setWorkingHours(staff.workingHours?.length ? staff.workingHours : DEFAULT_WORKING_HOURS);
      setRole(staff.role === "ADMIN" ? "ADMIN" : "MEMBER");
      setConvertEmail("");
      setConfirmRemove(false);
      setTriedSave(false);
      setTriedConvert(false);
      setFormError(null);
    }
  }, [staff]);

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

  const isBusy = updateMutation.isPending || convertMutation.isPending || removeMutation.isPending;
  const hoursIssue = staff?.kind === "managed" ? validateWorkingHours(workingHours) : null;
  const nameInvalid = staff?.kind === "managed" && (name.trim().length < 2 || name.trim().length > 80);

  const canRemove =
    staff !== null && staff.kind !== "owner" && (viewerRole === "OWNER" || staff.role !== "ADMIN");

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!staff) return;
    setTriedSave(true);
    setFormError(null);

    if (nameInvalid || hoursIssue !== null) return;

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
      updateMutation.mutate({
        teamId,
        staffId: staff.id,
        title: title.trim() || null,
        ...(viewerRole === "OWNER" && role !== staff.role ? { role } : {}),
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

  return (
    <Sheet open={staff !== null} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SheetPopup side="right">
        {staff && (
          <>
            <SheetHeader>
              <div className="flex items-center gap-3 pr-6">
                <Avatar className="size-10">
                  {staff.avatarUrl && <AvatarImage src={staff.avatarUrl} alt={staff.name} />}
                  <AvatarFallback>{getInitials(staff.name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="truncate text-lg">{staff.name}</SheetTitle>
                  <SheetDescription className="truncate">
                    {staff.email ?? t("team_managed_no_login_sub")}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Badge variant={staff.kind === "managed" || staff.pending ? "outline" : "secondary"}>
                  {staff.pending
                    ? t("team_badge_pending")
                    : staff.kind === "owner"
                      ? t("team_badge_owner")
                      : staff.kind === "invited"
                        ? t("team_badge_invited")
                        : t("team_badge_managed")}
                </Badge>
              </div>
            </SheetHeader>

            <SheetPanel>
              <form id="edit-staff-form" onSubmit={handleSave} className="grid gap-5" noValidate>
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

                {staff.kind === "managed" && (
                  <div className="grid gap-2">
                    <span className="font-medium text-foreground text-sm">
                      {t("team_working_hours_label")}
                    </span>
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

                {staff.kind === "invited" && viewerRole === "OWNER" && (
                  <div className="grid gap-2">
                    <span className="font-medium text-foreground text-sm">{t("team_role_label")}</span>
                    <div
                      className="grid grid-cols-2 gap-2"
                      role="radiogroup"
                      aria-label={t("team_role_label")}>
                      {(["MEMBER", "ADMIN"] as const).map((r) => {
                        const active = role === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setRole(r)}
                            className={cn(
                              "grid gap-0.5 rounded-lg border p-2.5 text-left transition-colors",
                              active ? "border-foreground bg-accent/30" : "hover:border-foreground/30"
                            )}>
                            <span className="font-medium text-xs">
                              {r === "ADMIN" ? t("team_role_admin") : t("team_role_member")}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {r === "ADMIN" ? t("team_role_admin_desc") : t("team_role_member_desc")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {staff.kind === "managed" && (
                  <div className="grid gap-3 rounded-lg border bg-muted/40 p-3.5">
                    <div className="grid gap-0.5">
                      <span className="font-medium text-sm">{t("team_convert_title")}</span>
                      <span className="text-muted-foreground text-xs">{t("team_convert_desc")}</span>
                    </div>
                    <div className="flex gap-2">
                      <Input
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
                      <Button size="sm" variant="outline" disabled={isBusy} onClick={handleConvert}>
                        <MailIcon />
                        {t("team_send_invite_btn")}
                      </Button>
                    </div>
                    {triedConvert && !EMAIL_RE.test(convertEmail.trim()) && (
                      <p className="text-destructive-foreground text-xs">{t("team_error_email_invalid")}</p>
                    )}
                  </div>
                )}

                {canRemove && (
                  <div className="grid gap-2 border-t pt-4">
                    {!confirmRemove ? (
                      <Button
                        variant="destructive-outline"
                        size="sm"
                        className="justify-self-start"
                        disabled={isBusy}
                        onClick={() => setConfirmRemove(true)}>
                        <Trash2Icon />
                        {staff.kind === "managed" ? t("team_delete_staff") : t("team_remove_member")}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                        <span className="text-xs">{t("team_remove_staff_confirm")}</span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setConfirmRemove(false)}>
                            {t("team_cancel")}
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() => removeMutation.mutate({ teamId, staffId: staff.id })}>
                            {removeMutation.isPending ? t("loading") : t("team_confirm_delete")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {formError && <p className="text-destructive-foreground text-xs">{formError}</p>}
              </form>
            </SheetPanel>

            <SheetFooter>
              <SheetClose render={<Button variant="outline" />} disabled={isBusy}>
                {t("team_cancel")}
              </SheetClose>
              <Button type="submit" form="edit-staff-form" disabled={isBusy}>
                {updateMutation.isPending ? t("loading") : t("team_save")}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetPopup>
    </Sheet>
  );
}
