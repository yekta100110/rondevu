"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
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
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, LayoutGroup, m } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ServiceSheet, type ServiceSheetState } from "../components/service-sheet";
import { AddStaffSheet, EditStaffSheet, type TeamStaffWithRbacDto } from "../components/staff-sheets";
import { TeamEditSheet } from "../components/team-edit-sheet";
import { TeamSkeleton } from "../components/team-skeleton";
import {
  getInitials,
  getTeamPublicDisplayUrl,
  getTeamPublicPath,
  getTeamPublicUrl,
  getTeamPublicUrlPrefix,
  sanitizeTeamSlugDraft,
  translateTeamError,
} from "../components/team-utils";

function BookingOrderWireframe({ order, active }: { order: BookingOrder; active: boolean }) {
  const strokeMain = active ? "currentColor" : "currentColor";
  const stepCard = (x: number, kind: "staff" | "service" | "time", label: string) => (
    <g key={kind} transform={`translate(${x}, 4)`}>
      <rect
        x="0"
        y="0"
        width="56"
        height="34"
        rx="6"
        fill="none"
        stroke={strokeMain}
        strokeWidth={active ? 1.25 : 1}
        strokeOpacity={active ? 0.85 : 0.35}
      />
      {kind === "staff" && (
        <>
          <circle cx="13" cy="14" r="5" fill="none" stroke={strokeMain} strokeWidth="1.2" strokeOpacity={active ? 0.9 : 0.5} />
          <line x1="22" y1="12" x2="46" y2="12" stroke={strokeMain} strokeWidth="1.3" strokeLinecap="round" strokeOpacity={active ? 0.85 : 0.45} />
          <line x1="22" y1="17" x2="38" y2="17" stroke={strokeMain} strokeWidth="1.1" strokeLinecap="round" strokeOpacity={active ? 0.5 : 0.3} />
          <line x1="8" y1="26" x2="48" y2="26" stroke={strokeMain} strokeWidth="1" strokeLinecap="round" strokeOpacity={active ? 0.3 : 0.2} />
        </>
      )}
      {kind === "service" && (
        <>
          <rect x="7" y="8" width="42" height="5" rx="2" fill="currentColor" fillOpacity={active ? 0.22 : 0.12} />
          <rect x="7" y="16" width="32" height="4" rx="2" fill="currentColor" fillOpacity={active ? 0.16 : 0.09} />
          <rect x="7" y="23" width="38" height="4" rx="2" fill="currentColor" fillOpacity={active ? 0.14 : 0.08} />
        </>
      )}
      {kind === "time" && (
        <>
          <rect x="8" y="8" width="17" height="7" rx="2.5" fill="currentColor" fillOpacity={active ? 0.75 : 0.25} />
          <rect x="30" y="8" width="18" height="7" rx="2.5" fill="none" stroke={strokeMain} strokeWidth="1" strokeOpacity={active ? 0.5 : 0.3} />
          <rect x="8" y="19" width="17" height="7" rx="2.5" fill="none" stroke={strokeMain} strokeWidth="1" strokeOpacity={active ? 0.5 : 0.3} />
          <rect x="30" y="19" width="18" height="7" rx="2.5" fill="none" stroke={strokeMain} strokeWidth="1" strokeOpacity={active ? 0.5 : 0.3} />
        </>
      )}
      <text
        x="28"
        y="46"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight={active ? "600" : "500"}
        fill="currentColor"
        fillOpacity={active ? 0.9 : 0.55}>
        {label}
      </text>
    </g>
  );

  const steps: Array<{ kind: "staff" | "service" | "time"; label: string }> =
    order === "staff"
      ? [
          { kind: "staff", label: "Kişi" },
          { kind: "service", label: "Hizmet" },
          { kind: "time", label: "Saat" },
        ]
      : [
          { kind: "service", label: "Hizmet" },
          { kind: "staff", label: "Kişi" },
          { kind: "time", label: "Saat" },
        ];

  return (
    <svg
      viewBox="0 0 212 54"
      className="h-[54px] w-full max-w-[236px] text-foreground"
      aria-hidden="true">
      {stepCard(2, steps[0].kind, steps[0].label)}
      <path
        d="M62 21 H72 M69 18 L72 21 L69 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={active ? 0.75 : 0.35}
      />
      {stepCard(78, steps[1].kind, steps[1].label)}
      <path
        d="M138 21 H148 M145 18 L148 21 L145 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={active ? 0.75 : 0.35}
      />
      {stepCard(154, steps[2].kind, steps[2].label)}
    </svg>
  );
}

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
  const [slugBlurred, setSlugBlurred] = useState(false);
  const [bookingOrder, setBookingOrder] = useState<BookingOrder>("service");
  const [tried, setTried] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const createMutation = trpc.viewer.teams.create.useMutation({
    onSuccess: async (created) => {
      if (typeof document !== "undefined" && created?.id) {
        document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "team", teamId: created.id })}; path=/; max-age=31536000; samesite=lax`;
      }
      await Promise.all([
        utils.viewer.teams.get.invalidate(),
        utils.viewer.me.invalidate(),
        utils.viewer.dashboardHome.invalidate(),
      ]);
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
                {getTeamPublicUrlPrefix()}
              </span>
              <Input
                id="empty-team-slug"
                unstyled
                size={1}
                className="min-w-0 flex-1 font-mono text-sm"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeTeamSlugDraft(e.target.value));
                  setErrorMsg(null);
                }}
                onBlur={() => {
                  setSlugBlurred(true);
                  if (slug) setSlug(toTeamSlug(slug));
                }}
                placeholder="isletme-adi"
                aria-invalid={((tried || slugBlurred) && slugInvalid) || Boolean(errorMsg) || undefined}
              />
            </div>
            {(tried || slugBlurred) && slugInvalid ? (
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
  const [waveStaffId, setWaveStaffId] = useState<number | null>(null);
  const [resentStaffId, setResentStaffId] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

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
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("something_went_wrong")}
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  if (!overview) {
    if (me?.hasTeam && me.teamSummary) {
      const memberTeamUrl = me.teamSummary.slug ? getTeamPublicUrl(me.teamSummary.slug) : null;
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
        ? "/plan-bilgi?plan=monthly&reason=team-limit"
        : "/settings/my-account/billing?locked=1";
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
  const publicPath = team.slug ? getTeamPublicPath(team.slug) : team.publicPath;
  const publicUrl = team.slug ? getTeamPublicUrl(team.slug) : `${WEBAPP_URL}${team.publicPath}`;
  const previewHref = `${publicPath}?sira=${team.bookingOrder === "staff" ? "personel" : "hizmet"}`;

  const toggleMatrixCell = (person: TeamStaffDto, serviceId: number) => {
    const key = `${person.id}:${serviceId}`;
    if (busyCellKey === key) return;
    triggerHaptic("selection");
    setWaveStaffId(null);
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

  const toggleMatrixRow = (person: TeamStaffDto) => {
    const rowKey = `${person.id}:all`;
    if (busyCellKey === rowKey || services.length === 0) return;
    triggerHaptic("selection");
    setWaveStaffId(person.id);
    setBusyCellKey(rowKey);
    const allAssigned = services.every((svc) => person.serviceIds.includes(svc.id));
    const nextIds = allAssigned ? [] : services.map((svc) => svc.id);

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

  const serviceTitleById = new Map(services.map((s) => [s.id, s.title]));

  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-5">
      <PendingInvitesList invites={invites} />

      {/* 1. Business & Team Showcase Card */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-[inset_0_1px_0_var(--glass-specular)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <Avatar className="size-12 shrink-0 rounded-xl">
            {team.logoUrl && <AvatarImage src={team.logoUrl} alt={team.name} />}
            <AvatarFallback className="rounded-xl text-sm font-semibold">
              {getInitials(team.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="type-title-2 truncate text-foreground">{team.name}</h1>
              <span className="type-micro tnum rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-muted-foreground">
                {t("panel_team_staff_count", { count: staff.length })}
              </span>
              <span className="type-micro tnum rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-muted-foreground">
                {t("panel_team_services_count", { count: services.length })}
              </span>
            </div>
            {team.bio && <p className="type-footnote mt-0.5 truncate text-muted-foreground">{team.bio}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5">
            <span className="type-caption max-w-[180px] truncate font-mono text-muted-foreground">
              {getTeamPublicDisplayUrl(team.slug)}
            </span>
            <button
              type="button"
              aria-label={t("team_copy_link")}
              title={t("team_copy_link")}
              onClick={() => {
                navigator.clipboard.writeText(publicUrl);
                triggerHaptic("success");
                showToast(t("link_copied"), "success");
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 1600);
              }}
              className="tactile flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
              {copiedLink ? (
                <CheckIcon className="size-3.5 text-[var(--signal-ok)]" aria-hidden="true" />
              ) : (
                <CopyIcon className="size-3.5" aria-hidden="true" />
              )}
            </button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t("team_open_public_page")}
              title={t("team_open_public_page")}
              className="tactile flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
              <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
            </a>
          </div>
          <TeamEditSheet team={team} />
          <AddStaffSheet teamId={team.id} viewerRole={viewerRole} services={services} />
        </div>
      </div>

      {/* 2. Staff Cards (3-column spacious layout) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {staff.map((person, idx) => {
          const subtitle =
            person.title ||
            person.email ||
            (person.kind === "owner"
              ? t("team_badge_owner")
              : person.kind === "managed"
                ? t("team_managed_no_login_sub")
                : "");

          const assignedNames = person.serviceIds
            .map((id) => serviceTitleById.get(id))
            .filter((name): name is string => Boolean(name));
          const visibleServices = assignedNames.slice(0, 3);
          const overflowCount = Math.max(0, assignedNames.length - visibleServices.length);

          return (
            <m.div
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
                className="tactile flex h-full w-full cursor-pointer flex-col gap-3.5 rounded-xl border border-border bg-card p-4 text-left shadow-[inset_0_1px_0_var(--glass-specular)] transition-colors hover:border-foreground/30">
                <div className="flex w-full items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="size-10 shrink-0">
                      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                      <AvatarFallback className="text-xs font-medium">
                        {getInitials(person.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="type-callout truncate font-semibold text-foreground">{person.name}</p>
                      <p className="type-caption truncate text-muted-foreground">{subtitle}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {person.pending ? (
                      <span className="type-micro inline-flex items-center gap-1.5 rounded-full border border-[var(--signal-warn)]/35 bg-[var(--signal-warn)]/10 px-2 py-0.5 text-foreground">
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full border-[1.5px] border-[var(--signal-warn)]"
                        />
                        {t("team_badge_pending")}
                      </span>
                    ) : (
                      <Badge
                        variant={person.kind === "managed" ? "outline" : "secondary"}
                        className="type-micro font-normal">
                        {person.kind === "owner"
                          ? t("team_badge_owner")
                          : person.kind === "managed"
                            ? "Panelden yönetiliyor"
                            : person.staffRole === "ADMIN"
                              ? t("team_role_admin")
                              : person.staffRole === "ASSISTANT"
                                ? t("team_role_assistant")
                                : t("team_role_staff")}
                      </Badge>
                    )}
                    {person.permissionOverrides && Object.keys(person.permissionOverrides).length > 0 && (
                      <Badge variant="outline" size="sm" className="type-micro font-mono font-normal">
                        {t("team_permissions_custom_short")}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Operation Summary */}
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/50 bg-muted/35 p-2.5">
                  <div>
                    <span className="type-micro block text-muted-foreground">{t("dash_nav_home")}</span>
                    <span className="type-callout tnum font-semibold text-foreground">
                      {t("team_today_count", { count: person.todayCount })}
                    </span>
                  </div>
                  <div>
                    <span className="type-micro block text-muted-foreground">{t("shell_team_services")}</span>
                    <span className="type-callout tnum font-semibold text-foreground">
                      {t("panel_team_services_count", { count: assignedNames.length })}
                    </span>
                  </div>
                </div>

                {/* Assigned Services or Pending Invite Action */}
                {person.pending ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/25 px-2.5 py-2">
                    <span className="type-micro tnum text-muted-foreground">
                      Davet bekliyor · 7 gün geçerli
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        const inviteLink = `${WEBAPP_URL}/ekip`;
                        navigator.clipboard?.writeText(inviteLink).catch(() => {});
                        triggerHaptic("success");
                        setResentStaffId(person.id);
                        showToast("Davet bağlantısı kopyalandı — personele tekrar iletebilirsiniz", "success");
                        setTimeout(() => setResentStaffId((prev) => (prev === person.id ? null : prev)), 2000);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          const inviteLink = `${WEBAPP_URL}/ekip`;
                          navigator.clipboard?.writeText(inviteLink).catch(() => {});
                          triggerHaptic("success");
                          setResentStaffId(person.id);
                          showToast("Davet bağlantısı kopyalandı — personele tekrar iletebilirsiniz", "success");
                          setTimeout(() => setResentStaffId((prev) => (prev === person.id ? null : prev)), 2000);
                        }
                      }}
                      className="tactile type-micro inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 py-1 font-medium text-foreground transition-colors hover:border-foreground/40">
                      {resentStaffId === person.id ? (
                        <>
                          <CheckIcon className="size-3" aria-hidden="true" />
                          Kopyalandı
                        </>
                      ) : (
                        "Tekrar gönder"
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="flex min-h-[24px] flex-wrap items-center gap-1.5">
                    {visibleServices.length > 0 ? (
                      <>
                        {visibleServices.map((svcName) => (
                          <span
                            key={svcName}
                            className="type-micro max-w-[140px] truncate rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-muted-foreground">
                            {svcName}
                          </span>
                        ))}
                        {overflowCount > 0 && (
                          <span className="type-micro tnum rounded-md bg-muted/60 px-1.5 py-0.5 font-medium text-foreground">
                            +{overflowCount}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="type-caption text-muted-foreground/70">
                        {t("panel_team_no_assigned_services")}
                      </span>
                    )}
                  </div>
                )}
              </Card>
            </m.div>
          );
        })}
      </div>

      {/* 3. Service Matrix */}
      <Card className="rounded-xl border border-border bg-card shadow-[inset_0_1px_0_var(--glass-specular)]">
        <CardHeader>
          <CardTitle className="type-title-3">{t("team_matrix_title")}</CardTitle>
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
            <PanelEmptyState
              variant="first-use"
              sketch="team"
              compact
              title={t("team_services_empty_title")}
              description={t("team_services_empty_desc")}
              primaryAction={
                <Button size="sm" onClick={() => setServiceSheet({ open: true, mode: "create" })}>
                  <PlusIcon className="size-3.5" />
                  {t("team_add_first_service")}
                </Button>
              }
              className="border-0 bg-transparent shadow-none"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky left-0 z-10 min-w-[124px] max-w-[136px] bg-card shadow-[4px_0_8px_-4px_rgba(0,0,0,0.12)] sm:min-w-[180px] sm:max-w-none">
                      {t("team_step_staff")}
                    </TableHead>
                    {services.map((svc) => {
                      const assignedStaffCount = activeStaff.filter((p) => p.serviceIds.includes(svc.id)).length;
                      return (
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
                                className="inline-grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                                <PencilIcon className="size-3.5" />
                              </button>
                            </span>
                            <span className="tnum inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                              <span>
                                {svc.length} {t("minute_timeUnit")}
                              </span>
                              {svc.price !== null && (
                                <>
                                  <span>·</span>
                                  <PriceTag price={svc.price} className="text-[11px]" />
                                </>
                              )}
                              <span>·</span>
                              <span title="Atanmış personel">{assignedStaffCount}/{activeStaff.length}</span>
                            </span>
                          </div>
                        </TableHead>
                      );
                    })}
                    <TableHead className="w-[72px] py-2 text-right font-normal">
                      <span className="type-micro text-muted-foreground">Toplam</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence initial={false}>
                    {activeStaff.map((person) => {
                      const assignedServiceIds = new Set(person.serviceIds);
                      const assignedCount = services.filter((svc) => assignedServiceIds.has(svc.id)).length;
                      const allAssigned = services.length > 0 && assignedCount === services.length;
                      const rowBusy = busyCellKey === `${person.id}:all`;
                      return (
                        <m.tr
                          key={person.id}
                          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                          className="border-b transition-colors hover:bg-muted/30">
                          <TableCell className="sticky left-0 z-10 min-w-[124px] max-w-[136px] bg-card font-medium shadow-[4px_0_8px_-4px_rgba(0,0,0,0.12)] sm:min-w-[180px] sm:max-w-none">
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-7 shrink-0">
                                {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                <AvatarFallback className="text-[10px]">
                                  {getInitials(person.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate">{person.name}</span>
                            </div>
                          </TableCell>
                          {services.map((svc, svcIdx) => {
                            const on = assignedServiceIds.has(svc.id);
                            const cellBusy = rowBusy || busyCellKey === `${person.id}:${svc.id}`;
                            const waveDelay = waveStaffId === person.id && !reducedMotion ? svcIdx * 0.018 : 0;
                            return (
                              <TableCell key={svc.id} className="p-1 text-center">
                                <button
                                  type="button"
                                  aria-pressed={on}
                                  aria-label={`${person.name}: ${svc.title}`}
                                  disabled={cellBusy}
                                  onClick={() => toggleMatrixCell(person, svc.id)}
                                  className="group mx-auto flex size-11 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                                  <span
                                    className={cn(
                                      "tactile grid size-7 place-items-center rounded-full transition-colors",
                                      on
                                        ? "bg-foreground/10"
                                        : "bg-transparent group-hover:bg-foreground/[0.04]"
                                    )}>
                                    {on ? (
                                      <m.span
                                        key="dot"
                                        initial={reducedMotion ? false : { scale: 0.35, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={
                                          reducedMotion
                                            ? REDUCED_TRANSITION
                                            : { ...SPRINGS.snappy, delay: waveDelay }
                                        }
                                        className="size-3.5 rounded-full bg-foreground"
                                      />
                                    ) : (
                                      <m.span
                                        key="ring"
                                        initial={reducedMotion ? false : { scale: 0.7, opacity: 0.4 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={
                                          reducedMotion
                                            ? REDUCED_TRANSITION
                                            : { ...SPRINGS.snappy, delay: waveDelay }
                                        }
                                        className="size-3.5 rounded-full border-[1.5px] border-border transition-colors group-hover:border-foreground/50"
                                      />
                                    )}
                                  </span>
                                </button>
                              </TableCell>
                            );
                          })}
                          <TableCell className="p-2 text-right">
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => toggleMatrixRow(person)}
                              title={allAssigned ? "Tüm hizmetleri kaldır" : "Tüm hizmetleri ata"}
                              className="tactile tnum type-micro inline-flex items-center justify-center rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 font-medium text-foreground transition-colors hover:border-foreground/40 hover:bg-muted disabled:opacity-50">
                              {assignedCount}/{services.length}
                            </button>
                          </TableCell>
                        </m.tr>
                      );
                    })}
                  </AnimatePresence>
                </TableBody>
              </Table>
            </div>
          )}
        </CardPanel>
      </Card>

      {/* 4. Public Team Booking Flow (always visible, no hidden collapsible) */}
      <Card className="rounded-xl border border-border bg-card shadow-[inset_0_1px_0_var(--glass-specular)]">
        <CardHeader>
          <CardTitle className="type-title-3">{t("team_booking_page_settings_title")}</CardTitle>
          <CardDescription>{t("team_booking_page_settings_subtitle")}</CardDescription>
          <CardAction>
            <Button variant="outline" size="xs" render={<Link href={previewHref} target="_blank" />}>
              <ExternalLinkIcon className="size-3.5" />
              {t("team_preview")}
            </Button>
          </CardAction>
        </CardHeader>
        <CardPanel className="grid gap-5">
          <div className="grid gap-2.5">
            <div className="grid gap-0.5">
              <span className="type-callout font-medium text-foreground">{t("team_order_title")}</span>
              <span className="type-footnote text-muted-foreground">{t("team_order_desc")}</span>
            </div>

            <LayoutGroup id="panel-booking-order">
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("team_order_title")}>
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
                        "tactile relative grid gap-2.5 rounded-xl border p-4 text-left transition-colors disabled:opacity-60",
                        on
                          ? "border-foreground bg-muted/40"
                          : "border-border bg-muted/15 hover:border-foreground/30"
                      )}>
                      {on && (
                        <m.span
                          layoutId="team-order-ring"
                          className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-foreground"
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                        />
                      )}
                      <span className="grid gap-0.5">
                        <span className="type-callout font-semibold text-foreground">{opt.title}</span>
                        <span className="type-footnote text-muted-foreground">{opt.description}</span>
                      </span>
                      <div className="pt-1">
                        <BookingOrderWireframe order={opt.id} active={on} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>

          <div className="flex items-start justify-between gap-4 border-t border-border/60 pt-4">
            <div className="grid gap-0.5">
              <label htmlFor="team-allow-any-staff" className="type-callout font-medium text-foreground">
                {t("team_allow_any_staff_title")}
              </label>
              <p className="type-footnote text-muted-foreground">{t("team_allow_any_staff_desc")}</p>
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
        </CardPanel>
      </Card>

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
