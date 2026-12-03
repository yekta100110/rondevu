"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@coss/ui/components/avatar";
import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@coss/ui/components/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Switch } from "@coss/ui/components/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { CheckIcon, ChevronDownIcon, CopyIcon, ExternalLinkIcon, PencilIcon, PlusIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import { toTeamSlug } from "@rondevu/features/teams/lib/slug";
import type { BookingOrder } from "@rondevu/features/teams/lib/teamSettings";
import type { PendingInviteDto, TeamStaffDto } from "@rondevu/features/teams/services/TeamService";
import { WEBAPP_URL } from "@rondevu/lib/constants";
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
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { ServiceSheet, type ServiceSheetState } from "../components/service-sheet";
import { AddStaffSheet, EditStaffSheet, type TeamStaffWithRbacDto } from "../components/staff-sheets";
import { TeamEditSheet } from "../components/team-edit-sheet";
import { TeamSkeleton } from "../components/team-skeleton";
import { getInitials, translateTeamError } from "../components/team-utils";

function PendingInvitesList({ invites }: { invites: PendingInviteDto[] }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const acceptMutation = trpc.viewer.teams.acceptInvite.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.viewer.teams.pendingInvites.invalidate(),
        utils.viewer.teams.get.invalidate(),
        utils.viewer.me.invalidate(),
      ]);
      showToast(t("team_toast_invite_accepted"), "success");
    },
    onError: (err) => {
      showToast(translateTeamError(t, err), "error");
    },
  });

  if (invites.length === 0) return null;

  return (
    <div className="grid gap-2">
      {invites.map((invite) => (
        <Card key={invite.teamId} className="flex-row flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              {invite.logoUrl && <AvatarImage src={invite.logoUrl} alt={invite.name} />}
              <AvatarFallback>{getInitials(invite.name)}</AvatarFallback>
            </Avatar>
            <div className="grid gap-0.5">
              <p className="font-medium text-sm">{t("team_pending_invite_title")}</p>
              <p className="text-muted-foreground text-xs">
                {t("team_pending_invite_desc", { teamName: invite.name })}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            disabled={acceptMutation.isPending}
            onClick={() => acceptMutation.mutate({ teamId: invite.teamId })}>
            {acceptMutation.isPending ? t("loading") : t("team_accept_invite")}
          </Button>
        </Card>
      ))}
    </div>
  );
}

function CreateTeamEmptyState() {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [bookingOrder, setBookingOrder] = useState<BookingOrder>("service");
  const [tried, setTried] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const createMutation = trpc.viewer.teams.create.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.viewer.teams.get.invalidate(), utils.viewer.me.invalidate()]);
      showToast(t("team_toast_created"), "success");
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setErrorMsg(msg);
      showToast(msg, "error");
    },
  });

  const normalizedSlug = toTeamSlug(slug || name);
  const nameInvalid = name.trim().length < 2 || name.trim().length > 80;
  const slugInvalid = normalizedSlug.length < 2 || normalizedSlug.length > 48;

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    setErrorMsg(null);
    if (nameInvalid || slugInvalid) return;

    createMutation.mutate({
      name: name.trim(),
      slug: normalizedSlug,
      bookingOrder,
    });
  };

  return (
    <Card className="mx-auto min-w-0 w-full max-w-xl">
      <CardHeader>
        <CardTitle>{t("team_empty_title")}</CardTitle>
        <CardDescription>{t("team_empty_desc")}</CardDescription>
      </CardHeader>
      <CardPanel className="min-w-0">
        <form onSubmit={handleCreate} className="grid min-w-0 grid-cols-1 gap-4" noValidate>
          <Field className="min-w-0">
            <FieldLabel htmlFor="empty-team-name">{t("team_name_label")}</FieldLabel>
            <Input
              id="empty-team-name"
              value={name}
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                if (!slugTouched) setSlug(toTeamSlug(next));
              }}
              placeholder={t("team_name_placeholder")}
              aria-invalid={(tried && nameInvalid) || undefined}
            />
            {tried && nameInvalid && <FieldError>{t("team_error_name_required")}</FieldError>}
          </Field>

          <Field className="min-w-0">
            <FieldLabel htmlFor="empty-team-slug">{t("team_slug_label")}</FieldLabel>
            <div className="flex min-w-0 w-full items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="shrink-0 select-none border-e bg-muted/60 px-2.5 py-1.5 font-mono text-muted-foreground text-xs">
                rondevu.org/
              </span>
              <Input
                id="empty-team-slug"
                unstyled
                size={1}
                className="min-w-0 flex-1 font-mono text-sm"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]+/g, "-")
                      .slice(0, 48)
                  );
                  setErrorMsg(null);
                }}
                onBlur={() => {
                  if (slug) setSlug(toTeamSlug(slug));
                }}
                placeholder="isletme-adi"
                aria-invalid={(tried && slugInvalid) || Boolean(errorMsg) || undefined}
              />
            </div>
            {tried && slugInvalid ? (
              <FieldError>{t("team_error_slug_invalid")}</FieldError>
            ) : errorMsg ? (
              <FieldError>{errorMsg}</FieldError>
            ) : (
              <FieldDescription>{t("team_slug_hint")}</FieldDescription>
            )}
          </Field>

          <details className="rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-muted-foreground text-xs font-medium hover:text-foreground">
              <span>{t("team_advanced_settings_toggle")}</span>
              <ChevronDownIcon className="size-3.5" />
            </summary>
            <div className="mt-3 grid gap-2 border-t pt-3">
              <span className="font-medium text-foreground text-xs">{t("team_order_title")}</span>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("team_order_title")}>
                {(["staff", "service"] as const).map((ord) => {
                  const active = bookingOrder === ord;
                  return (
                    <button
                      key={ord}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBookingOrder(ord)}
                      className={cn(
                        "grid gap-1 rounded-lg border p-2.5 text-left transition-colors",
                        active ? "border-foreground bg-accent/30" : "hover:border-foreground/30"
                      )}>
                      <span className="font-medium text-xs">
                        {ord === "staff" ? t("team_order_staff_first") : t("team_order_service_first")}
                      </span>
                      <span className="text-muted-foreground text-[11px]">
                        {ord === "staff"
                          ? t("team_order_staff_first_desc")
                          : t("team_order_service_first_desc")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </details>

          <div className="flex justify-end pt-1">
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? t("loading") : t("team_create_btn")}
            </Button>
          </div>
        </form>
      </CardPanel>
    </Card>
  );
}

export function TeamView() {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();

  const rawTeamId = searchParams?.get("teamId");
  const parsedTeamId = rawTeamId ? Number(rawTeamId) : undefined;
  const selectedTeamId =
    parsedTeamId !== undefined && Number.isInteger(parsedTeamId) && parsedTeamId > 0
      ? parsedTeamId
      : undefined;

  const { data: me, isPending: isMePending } = trpc.viewer.me.get.useQuery();
  const { data: invites = [] } = trpc.viewer.teams.pendingInvites.useQuery();
  const matchedTeam = selectedTeamId ? me?.teams?.find((team) => team.id === selectedTeamId) : me?.teams?.[0];
  const canQueryOverview =
    !isMePending &&
    (!selectedTeamId || !matchedTeam || matchedTeam.role === "OWNER" || matchedTeam.role === "ADMIN");
  const {
    data: overview,
    isPending: isOverviewPending,
    isError,
  } = trpc.viewer.teams.get.useQuery(selectedTeamId ? { teamId: selectedTeamId } : undefined, {
    enabled: canQueryOverview,
  });
  const isPending = isMePending || (canQueryOverview && isOverviewPending);

  const [editingStaff, setEditingStaff] = useState<TeamStaffWithRbacDto | null>(null);
  const [serviceSheet, setServiceSheet] = useState<ServiceSheetState>({ open: false });
  const [busyCellKey, setBusyCellKey] = useState<string | null>(null);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);

  const setStaffServicesMutation = trpc.viewer.teams.setStaffServices.useMutation({
    onSettled: async () => {
      setBusyCellKey(null);
      await utils.viewer.teams.get.invalidate();
    },
    onError: (err) => {
      showToast(translateTeamError(t, err), "error");
    },
  });

  const updateOrderMutation = trpc.viewer.teams.update.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_order_updated"), "success");
    },
    onError: (err) => {
      showToast(translateTeamError(t, err), "error");
    },
  });

  const updateAllowAnyStaffMutation = trpc.viewer.teams.update.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_any_staff_updated"), "success");
    },
    onError: (err) => {
      showToast(translateTeamError(t, err), "error");
    },
  });

  if (isPending) return <TeamSkeleton />;
  if (isError) {
    return <p className="py-12 text-center text-muted-foreground text-sm">{t("something_went_wrong")}</p>;
  }

  if (!overview) {
    if (me?.hasTeam && me.teamSummary) {
      const memberTeamUrl = me.teamSummary.slug ? `${WEBAPP_URL}/${me.teamSummary.slug}` : null;
      return (
        <div className="mx-auto grid min-w-0 grid-cols-1 w-full max-w-6xl gap-4">
          <div className="min-w-0">
            <h1 className="type-title-2">{t("team")}</h1>
            <p className="text-muted-foreground text-sm">{t("team_meta_description")}</p>
          </div>
          <PendingInvitesList invites={invites} />
          <Card className="mx-auto min-w-0 w-full max-w-xl">
            <CardHeader>
              <CardTitle>{me.teamSummary.name}</CardTitle>
              <CardDescription>{t("team_member_overview_desc")}</CardDescription>
            </CardHeader>
            <CardPanel className="flex flex-wrap items-center gap-2">
              {memberTeamUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  render={<a href={memberTeamUrl} target="_blank" rel="noreferrer" />}>
                  <ExternalLinkIcon />
                  {t("team_open_public_page")}
                </Button>
              )}
              <Button variant="outline" size="sm" render={<Link href="/bookings/upcoming" />}>
                {t("bookings")}
              </Button>
              <Button variant="ghost" size="sm" render={<Link href="/availability" />}>
                {t("availability")}
              </Button>
            </CardPanel>
          </Card>
        </div>
      );
    }

    if (me?.canCreateTeam === false) {
      const isLimitReached = me.teamCreationReason === "pro_team_limit_reached";
      const upgradeHref = isLimitReached
        ? "/plan-bilgi?plan=pro-monthly&reason=team-limit"
        : "/plan-bilgi?plan=pro-monthly&upgrade=team";
      return (
        <div className="mx-auto grid min-w-0 grid-cols-1 w-full max-w-6xl gap-4">
          <div className="min-w-0">
            <h1 className="type-title-2">{t("team")}</h1>
            <p className="text-muted-foreground text-sm">{t("team_meta_description")}</p>
          </div>
          <PendingInvitesList invites={invites} />
          <Card className="mx-auto min-w-0 w-full max-w-xl" data-testid="team-paywall-card">
            <CardHeader>
              <CardTitle>
                {isLimitReached ? t("team_paywall_limit_title") : t("team_paywall_upgrade_title")}
              </CardTitle>
              <CardDescription>
                {isLimitReached ? t("team_paywall_limit_desc") : t("team_paywall_upgrade_desc")}
              </CardDescription>
            </CardHeader>
            <CardPanel className="flex flex-wrap items-center gap-2">
              <Button size="sm" render={<Link href={upgradeHref} />}>
                {isLimitReached ? t("team_paywall_contact_btn") : t("team_paywall_upgrade_btn")}
              </Button>
              <Button variant="outline" size="sm" render={<Link href="/bugun" />}>
                {t("dash_nav_home")}
              </Button>
            </CardPanel>
          </Card>
        </div>
      );
    }

    return (
      <div className="mx-auto grid min-w-0 grid-cols-1 w-full max-w-6xl gap-4">
        <div className="min-w-0">
          <h1 className="type-title-2">{t("team")}</h1>
          <p className="text-muted-foreground text-sm">{t("team_meta_description")}</p>
        </div>
        <PendingInvitesList invites={invites} />
        <CreateTeamEmptyState />
      </div>
    );
  }

  const { team, viewerRole, staff, services } = overview;
  const activeStaff = staff.filter((person) => !person.pending);
  const shortPublicPath = team.slug ? `/${team.slug}` : team.publicPath.replace(/^\/team\//, "/");
  const publicUrl = `${WEBAPP_URL}${shortPublicPath}`;
  const previewHref = `${shortPublicPath}?sira=${team.bookingOrder === "staff" ? "personel" : "hizmet"}`;

  const toggleMatrixCell = (person: TeamStaffDto, serviceId: number) => {
    const key = `${person.id}:${serviceId}`;
    if (busyCellKey === key) return;
    triggerHaptic("selection");
    setBusyCellKey(key);
    const hasService = person.serviceIds.includes(serviceId);
    const nextIds = hasService
      ? person.serviceIds.filter((id) => id !== serviceId)
      : [...person.serviceIds, serviceId];

    setStaffServicesMutation.mutate({
      teamId: team.id,
      staffId: person.id,
      eventTypeIds: nextIds,
    });
  };

  const orderOptions: {
    id: BookingOrder;
    title: string;
    description: string;
    flow: string[];
  }[] = [
    {
      id: "staff",
      title: t("team_order_staff_first"),
      description: t("team_order_staff_first_desc"),
      flow: [t("team_step_staff"), t("team_step_service"), t("team_step_time")],
    },
    {
      id: "service",
      title: t("team_order_service_first"),
      description: t("team_order_service_first_desc"),
      flow: [t("team_step_service"), t("team_step_staff"), t("team_step_time")],
    },
  ];

  return (
    <div className="mx-auto grid min-w-0 grid-cols-1 w-full max-w-6xl gap-4">
      <PendingInvitesList invites={invites} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="type-title-2">{t("team")}</h1>
          <p className="truncate text-muted-foreground text-sm">
            {team.name} · <span className="font-mono text-xs">rondevu.org/{team.slug}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              triggerHaptic("success");
              showToast(t("link_copied"), "success");
            }}>
            <CopyIcon />
            {t("team_copy_link")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<a href={publicUrl} target="_blank" rel="noreferrer" />}>
            <ExternalLinkIcon />
            {t("team_open_public_page")}
          </Button>
          <TeamEditSheet team={team} />
          <AddStaffSheet teamId={team.id} viewerRole={viewerRole} services={services} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {staff.map((person, idx) => {
          const subtitle =
            person.title ||
            person.email ||
            (person.kind === "owner"
              ? t("team_badge_owner")
              : person.kind === "managed"
                ? t("team_managed_no_login_sub")
                : "");

          return (
            <motion.div
              key={person.id}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: idx * 0.035 }}>
              <Card
                render={
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setEditingStaff(person);
                    }}
                  />
                }
                className="tactile h-full w-full cursor-pointer gap-3 p-4 text-left transition-colors hover:border-foreground/40">
                <div className="flex w-full items-center gap-3">
                  <Avatar className="size-9">
                    {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                    <AvatarFallback className="text-xs">{getInitials(person.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-sm">{person.name}</p>
                    <p className="truncate text-muted-foreground text-xs">{subtitle}</p>
                  </div>
                </div>

                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {person.pending ? (
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-dashed font-mono font-normal text-[11px]">
                        <span aria-hidden="true" className="size-1.5 rounded-full ring-1 ring-foreground" />
                        {t("team_badge_pending")}
                      </Badge>
                    ) : (
                      <Badge
                        variant={person.kind === "managed" ? "outline" : "secondary"}
                        className="font-normal">
                        {person.kind === "owner"
                          ? t("team_badge_owner")
                          : person.kind === "managed"
                            ? t("team_badge_managed")
                            : person.staffRole === "ADMIN"
                              ? t("team_role_admin")
                              : person.staffRole === "ASSISTANT"
                                ? t("team_role_assistant")
                                : t("team_role_staff")}
                      </Badge>
                    )}
                    {person.permissionOverrides && Object.keys(person.permissionOverrides).length > 0 && (
                      <Badge variant="outline" size="sm" className="font-mono font-normal text-[10px]">
                        {t("team_permissions_custom_short")}
                      </Badge>
                    )}
                  </div>
                  <span className="font-mono text-muted-foreground text-xs tabular-nums">
                    {t("team_today_count", { count: person.todayCount })}
                  </span>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-medium text-sm">{t("team_matrix_title")}</CardTitle>
          <CardDescription>{t("team_matrix_desc")}</CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setServiceSheet({ open: true, mode: "create" })}>
              <PlusIcon />
              {t("team_add_service")}
            </Button>
          </CardAction>
        </CardHeader>
        <CardPanel>
          {services.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center">
              <div className="grid max-w-sm gap-1">
                <p className="font-medium text-sm">{t("team_services_empty_title")}</p>
                <p className="text-muted-foreground text-xs">{t("team_services_empty_desc")}</p>
              </div>
              <Button size="sm" onClick={() => setServiceSheet({ open: true, mode: "create" })}>
                <PlusIcon />
                {t("team_add_first_service")}
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("team_step_staff")}</TableHead>
                  {services.map((svc) => (
                    <TableHead key={svc.id} className="py-2 text-center font-normal">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <span>{svc.title}</span>
                          {svc.hidden && (
                            <Badge variant="outline" size="sm" className="font-mono font-normal">
                              {t("team_hidden_badge")}
                            </Badge>
                          )}
                          <button
                            type="button"
                            aria-label={`${svc.title} — ${t("team_edit_service_title")}`}
                            onClick={() => setServiceSheet({ open: true, mode: "edit", service: svc })}
                            className="inline-grid size-5 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                            <PencilIcon className="size-3" />
                          </button>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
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
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeStaff.map((person) => {
                  const assignedServiceIds = new Set(person.serviceIds);
                  return (
                    <TableRow key={person.id}>
                      <TableCell className="font-medium">{person.name}</TableCell>
                      {services.map((svc) => {
                        const on = assignedServiceIds.has(svc.id);
                        const cellBusy = busyCellKey === `${person.id}:${svc.id}`;
                        return (
                          <TableCell key={svc.id} className="text-center">
                            <button
                              type="button"
                              aria-pressed={on}
                              aria-label={`${person.name}: ${svc.title}`}
                              disabled={cellBusy}
                              onClick={() => toggleMatrixCell(person, svc.id)}
                              className={cn(
                                "tactile mx-auto grid size-6 place-items-center rounded-md border transition-colors disabled:opacity-50",
                                on
                                  ? "border-foreground bg-foreground text-background"
                                  : "hover:border-foreground/40"
                              )}>
                              {on && (
                                <motion.span
                                  initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                                  <CheckIcon className="size-3.5" />
                                </motion.span>
                              )}
                            </button>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardPanel>
      </Card>

      <div className="rounded-xl border border-border/70 bg-card/50">
        <button
          type="button"
          aria-expanded={showAdvancedSettings}
          onClick={() => setShowAdvancedSettings((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/30">
          <div className="min-w-0">
            <p className="font-medium text-muted-foreground text-xs">
              {t("team_booking_page_settings_title")}
            </p>
            <p className="truncate text-muted-foreground/80 text-xs">
              {t("team_booking_page_settings_subtitle")}
            </p>
          </div>
          <ChevronDownIcon
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              showAdvancedSettings && "rotate-180"
            )}
          />
        </button>

        {showAdvancedSettings && (
          <div className="grid gap-5 border-t px-4 py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="grid gap-0.5">
                <label htmlFor="team-allow-any-staff" className="font-medium text-foreground text-sm">
                  {t("team_allow_any_staff_title")}
                </label>
                <p className="text-muted-foreground text-xs">{t("team_allow_any_staff_desc")}</p>
              </div>
              <Switch
                id="team-allow-any-staff"
                checked={team.allowAnyStaff !== false}
                disabled={updateAllowAnyStaffMutation.isPending}
                onCheckedChange={(checked) => {
                  triggerHaptic("selection");
                  updateAllowAnyStaffMutation.mutate({
                    teamId: team.id,
                    allowAnyStaff: checked,
                  });
                }}
              />
            </div>

            <div className="grid gap-2.5 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid gap-0.5">
                  <span className="font-medium text-foreground text-sm">{t("team_order_title")}</span>
                  <span className="text-muted-foreground text-xs">{t("team_order_desc")}</span>
                </div>
                <Button variant="ghost" size="xs" render={<Link href={previewHref} target="_blank" />}>
                  <ExternalLinkIcon />
                  {t("team_preview")}
                </Button>
              </div>

              <LayoutGroup id="panel-booking-order">
                <div
                  className="grid gap-2 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label={t("team_order_title")}>
                  {orderOptions.map((opt) => {
                    const on = opt.id === team.bookingOrder;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={updateOrderMutation.isPending}
                        onClick={() => {
                          if (on) return;
                          triggerHaptic("selection");
                          updateOrderMutation.mutate({ teamId: team.id, bookingOrder: opt.id });
                        }}
                        className={cn(
                          "tactile relative grid gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-60",
                          on ? "border-foreground bg-accent/25" : "hover:border-foreground/30"
                        )}>
                        {on && (
                          <motion.span
                            layoutId="team-order-ring"
                            className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-foreground"
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                          />
                        )}
                        <span className="grid gap-0.5">
                          <span className="font-medium text-xs">{opt.title}</span>
                          <span className="text-muted-foreground text-[11px]">{opt.description}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-1">
                          {opt.flow.map((f, i) => (
                            <Fragment key={f}>
                              <motion.span
                                layout
                                className={cn(
                                  "rounded px-1.5 py-0.5 font-mono text-[10px]",
                                  on ? "bg-foreground text-background" : "bg-muted text-foreground"
                                )}
                                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
                                {f}
                              </motion.span>
                              {i < opt.flow.length - 1 && <span className="h-px w-2 bg-border" />}
                            </Fragment>
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </div>
          </div>
        )}
      </div>

      <EditStaffSheet
        teamId={team.id}
        viewerRole={viewerRole}
        staff={editingStaff}
        onClose={() => setEditingStaff(null)}
      />

      <ServiceSheet
        teamId={team.id}
        activeStaff={activeStaff}
        state={serviceSheet}
        onClose={() => setServiceSheet({ open: false })}
      />
    </div>
  );
}

export default TeamView;
