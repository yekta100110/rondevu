"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@coss/ui/components/avatar";
import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Switch } from "@coss/ui/components/switch";
import {
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  MailIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from "@coss/ui/icons";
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
  FluidSegmentedControl,
  OriginMenuItem,
  OriginMenuSeparator,
  OriginPopover,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { LayoutGroup, m } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ServiceSheet, type ServiceSheetState } from "../components/service-sheet";
import {
  AddStaffSheet,
  EditStaffSheet,
  type EditStaffTab,
  type TeamStaffWithRbacDto,
} from "../components/staff-sheets";
import { TeamEditSheet } from "../components/team-edit-sheet";
import { TeamSkeleton } from "../components/team-skeleton";
import {
  formatWorkingHoursSummary,
  getInitials,
  getTeamPublicDisplayUrl,
  getTeamPublicPath,
  getTeamPublicUrl,
  getTeamPublicUrlPrefix,
  sanitizeTeamSlugDraft,
  translateTeamError,
} from "../components/team-utils";

type MainTab = "uyeler" | "hizmetler" | "randevu-sayfasi";
type StaffStatusFilter = "all" | "active" | "pending";

type EditStaffSheetRequest = {
  staff: TeamStaffWithRbacDto;
  initialTab: EditStaffTab;
  focusConvert?: boolean;
  focusRemove?: boolean;
};

function parseTab(raw: string | null | undefined): MainTab {
  if (raw === "hizmetler" || raw === "randevu-sayfasi") return raw;
  return "uyeler";
}

function getFirstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0] ?? trimmed;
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
        <div
          key={invite.teamId}
          className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-8 shrink-0">
              {invite.logoUrl && <AvatarImage src={invite.logoUrl} alt={invite.name} />}
              <AvatarFallback className="text-xs">{getInitials(invite.name)}</AvatarFallback>
            </Avatar>
            <p className="type-callout truncate text-foreground">
              {t("team_pending_invite_desc", { teamName: invite.name })}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={acceptMutation.isPending}
            onClick={() => acceptMutation.mutate({ teamId: invite.teamId })}>
            {acceptMutation.isPending ? t("loading") : t("team_accept_invite")}
          </Button>
        </div>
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
    <div className="surface-elevated mx-auto w-full min-w-0 max-w-lg rounded-xl border border-[var(--border)] p-5 sm:p-6">
      <div className="mb-5 grid gap-1">
        <h2 className="type-title-3 text-foreground">{t("team_empty_title")}</h2>
        <p className="type-footnote text-muted-foreground">{t("team_empty_desc")}</p>
      </div>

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
          <div className="flex min-w-0 w-full items-center overflow-hidden rounded-lg border border-[var(--border)] bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <span className="shrink-0 select-none border-e border-[var(--border)] bg-muted px-2.5 py-1.5 font-mono text-muted-foreground text-xs">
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

        <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-muted-foreground text-xs font-medium hover:text-foreground">
            <span>{t("team_advanced_settings_toggle")}</span>
            <ChevronDownIcon className="size-3.5" />
          </summary>
          <div className="mt-3 grid gap-2 border-t border-[var(--hairline)] pt-3">
            <span className="type-caption font-medium text-foreground">{t("team_order_title")}</span>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("team_order_title")}>
              {(["service", "staff"] as const).map((ord) => {
                const active = bookingOrder === ord;
                return (
                  <button
                    key={ord}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      triggerHaptic("selection");
                      setBookingOrder(ord);
                    }}
                    className={cn(
                      "surface-interactive grid gap-1 rounded-xl border p-3 text-left transition-colors",
                      active
                        ? "border-foreground bg-[var(--surface-elevated)]"
                        : "border-[var(--border)] hover:border-[var(--border-strong)]"
                    )}>
                    <span className="type-caption font-medium text-foreground">
                      {ord === "staff" ? t("team_order_staff_first") : t("team_order_service_first")}
                    </span>
                    <span className="type-micro text-muted-foreground">
                      {ord === "staff" ? t("team_order_staff_steps") : t("team_order_service_steps")}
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
    </div>
  );
}

export function TeamView() {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();

  const rawTeamId = searchParams?.get("teamId");
  const parsedTeamId = rawTeamId ? Number(rawTeamId) : undefined;
  const selectedTeamId =
    parsedTeamId !== undefined && Number.isInteger(parsedTeamId) && parsedTeamId > 0
      ? parsedTeamId
      : undefined;

  const activeTab = parseTab(searchParams?.get("sekme"));

  const handleTabChange = (nextTab: MainTab) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (nextTab === "uyeler") {
      params.delete("sekme");
    } else {
      params.set("sekme", nextTab);
    }
    const basePath = pathname ?? "/ekip";
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  };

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
    refetch,
  } = trpc.viewer.teams.get.useQuery(selectedTeamId ? { teamId: selectedTeamId } : undefined, {
    enabled: canQueryOverview,
  });
  const isPending = isMePending || (canQueryOverview && isOverviewPending);

  const [editStaffReq, setEditStaffReq] = useState<EditStaffSheetRequest | null>(null);
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [serviceSheet, setServiceSheet] = useState<ServiceSheetState>({ open: false });
  const [copiedLink, setCopiedLink] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilter>("all");
  const [optimisticServicesByStaff, setOptimisticServicesByStaff] = useState<Record<number, number[]>>({});
  const [waveStaffId, setWaveStaffId] = useState<number | null>(null);

  const setStaffServicesMutation = trpc.viewer.teams.setStaffServices.useMutation({
    onSuccess: async (_data, variables) => {
      await utils.viewer.teams.get.invalidate();
      setOptimisticServicesByStaff((prev) => {
        if (!(variables.staffId in prev)) return prev;
        const next = { ...prev };
        delete next[variables.staffId];
        return next;
      });
    },
    onError: (err, variables) => {
      setOptimisticServicesByStaff((prev) => {
        const next = { ...prev };
        delete next[variables.staffId];
        return next;
      });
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

  const staffList = overview?.staff ?? [];
  const serviceList = overview?.services ?? [];
  const hasPendingStaff = staffList.some((p) => p.pending);
  const showSearch = staffList.length >= 5;

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return staffList.filter((person) => {
      if (statusFilter === "active" && person.pending) return false;
      if (statusFilter === "pending" && !person.pending) return false;
      if (!q) return true;
      const haystack = `${person.name} ${person.title ?? ""} ${person.email ?? ""}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [staffList, searchQuery, statusFilter]);

  if (isPending) return <TeamSkeleton />;

  if (isError) {
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("team_error_load_title")}
        description={t("team_error_load_desc")}
        primaryAction={
          <Button type="button" size="sm" onClick={() => refetch()}>
            <RefreshCwIcon className="size-3.5" aria-hidden="true" />
            {t("team_retry")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  if (!overview) {
    if (me?.hasTeam && me.teamSummary) {
      const memberTeamUrl = me.teamSummary.slug ? getTeamPublicUrl(me.teamSummary.slug) : null;
      return (
        <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-5">
          <div className="min-w-0">
            <h1 className="type-title-2 text-foreground">{t("team")}</h1>
            <p className="type-footnote text-muted-foreground">{t("team_meta_description")}</p>
          </div>
          <PendingInvitesList invites={invites} />
          <div className="surface-card mx-auto w-full min-w-0 max-w-lg rounded-xl p-5 sm:p-6">
            <div className="grid gap-1">
              <h2 className="type-title-3 text-foreground">{me.teamSummary.name}</h2>
              <p className="type-footnote text-muted-foreground">{t("team_member_overview_desc")}</p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {memberTeamUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  render={<a href={memberTeamUrl} target="_blank" rel="noreferrer" />}>
                  <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                  {t("team_open_public_page")}
                </Button>
              )}
              <Button variant="outline" size="sm" render={<Link href="/bookings/upcoming" />}>
                {t("bookings")}
              </Button>
              <Button variant="ghost" size="sm" render={<Link href="/availability" />}>
                {t("availability")}
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (me?.canCreateTeam === false) {
      const isLimitReached = me.teamCreationReason === "pro_team_limit_reached";
      const upgradeHref = isLimitReached
        ? "/plan-bilgi?plan=monthly&reason=team-limit"
        : "/settings/my-account/billing?locked=1";
      return (
        <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-5">
          <div className="min-w-0">
            <h1 className="type-title-2 text-foreground">{t("team")}</h1>
            <p className="type-footnote text-muted-foreground">{t("team_meta_description")}</p>
          </div>
          <PendingInvitesList invites={invites} />
          <div
            className="surface-card mx-auto w-full min-w-0 max-w-lg rounded-xl p-5 sm:p-6"
            data-testid="team-paywall-card">
            <div className="grid gap-1">
              <h2 className="type-title-3 text-foreground">
                {isLimitReached ? t("team_paywall_limit_title") : t("team_paywall_upgrade_title")}
              </h2>
              <p className="type-footnote text-muted-foreground">
                {isLimitReached ? t("team_paywall_limit_desc") : t("team_paywall_upgrade_desc")}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="sm" render={<Link href={upgradeHref} />}>
                {isLimitReached ? t("team_paywall_contact_btn") : t("team_paywall_upgrade_btn")}
              </Button>
              <Button variant="outline" size="sm" render={<Link href="/bugun" />}>
                {t("dash_nav_home")}
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-5">
        <div className="min-w-0">
          <h1 className="type-title-2 text-foreground">{t("team")}</h1>
          <p className="type-footnote text-muted-foreground">{t("team_meta_description")}</p>
        </div>
        <PendingInvitesList invites={invites} />
        <CreateTeamEmptyState />
      </div>
    );
  }

  const { team, viewerRole } = overview;
  const activeStaff = staffList.filter((person) => !person.pending);
  const publicPath = team.slug ? getTeamPublicPath(team.slug) : team.publicPath;
  const publicUrl = team.slug ? getTeamPublicUrl(team.slug) : `${WEBAPP_URL}${team.publicPath}`;
  const previewHref = `${publicPath}?sira=${team.bookingOrder === "staff" ? "personel" : "hizmet"}`;

  const getEffectiveServiceIds = (person: TeamStaffDto): number[] =>
    optimisticServicesByStaff[person.id] ?? person.serviceIds;

  const copyPublicUrl = () => {
    navigator.clipboard?.writeText(publicUrl).catch(() => {});
    triggerHaptic("success");
    showToast(t("link_copied"), "success");
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1600);
  };

  const copyInviteLink = () => {
    const inviteLink = `${WEBAPP_URL}/ekip`;
    navigator.clipboard?.writeText(inviteLink).catch(() => {});
    triggerHaptic("success");
    showToast(t("team_toast_invite_link_copied"), "success");
  };

  const toggleMatrixCell = (person: TeamStaffDto, serviceId: number) => {
    triggerHaptic("selection");
    setWaveStaffId(null);
    const current = getEffectiveServiceIds(person);
    const hasService = current.includes(serviceId);
    const nextIds = hasService ? current.filter((id) => id !== serviceId) : [...current, serviceId];

    setOptimisticServicesByStaff((prev) => ({ ...prev, [person.id]: nextIds }));
    setStaffServicesMutation.mutate({
      teamId: team.id,
      staffId: person.id,
      eventTypeIds: nextIds,
    });
  };

  const toggleStaffAllServices = (person: TeamStaffDto) => {
    if (serviceList.length === 0) return;
    triggerHaptic("selection");
    setWaveStaffId(person.id);
    const current = getEffectiveServiceIds(person);
    const allAssigned = serviceList.every((svc) => current.includes(svc.id));
    const nextIds = allAssigned ? [] : serviceList.map((svc) => svc.id);

    setOptimisticServicesByStaff((prev) => ({ ...prev, [person.id]: nextIds }));
    setStaffServicesMutation.mutate({
      teamId: team.id,
      staffId: person.id,
      eventTypeIds: nextIds,
    });
  };

  const serviceTitleById = new Map(serviceList.map((s) => [s.id, s.title]));

  const getRoleLabel = (person: TeamStaffWithRbacDto) => {
    if (person.pending) return t("team_badge_pending");
    if (person.kind === "owner") return t("team_badge_owner");
    if (person.kind === "managed") return t("team_managed_label");
    if (person.staffRole === "ADMIN" || person.role === "ADMIN") return t("team_role_admin");
    if (person.staffRole === "ASSISTANT") return t("team_role_assistant");
    return t("team_role_staff");
  };

  const getHoursSummary = (person: TeamStaffWithRbacDto) => {
    if (person.pending) return t("team_invite_waiting_hours");
    if (person.kind === "managed") return formatWorkingHoursSummary(person.workingHours, t);
    return t("team_hours_own_calendar");
  };

  const orderOptions: {
    id: BookingOrder;
    title: string;
    steps: string;
    hint: string;
  }[] = [
    {
      id: "service",
      title: t("team_order_service_first"),
      steps: t("team_order_service_steps"),
      hint: t("team_order_service_hint"),
    },
    {
      id: "staff",
      title: t("team_order_staff_first"),
      steps: t("team_order_staff_steps"),
      hint: t("team_order_staff_hint"),
    },
  ];

  const renderStaffMenu = (person: TeamStaffWithRbacDto, isMobile: boolean) => {
    const canEditPermissions =
      person.kind === "invited" &&
      (viewerRole === "OWNER" || (viewerRole === "ADMIN" && person.role !== "ADMIN"));
    const canRemove =
      person.kind !== "owner" && (viewerRole === "OWNER" || person.role !== "ADMIN");

    return (
      <OriginPopover
        align="end"
        trigger={
          <button
            type="button"
            aria-label={t("team_staff_menu_aria", { name: person.name })}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "tactile inline-flex shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isMobile ? "-mr-2 min-h-11 min-w-11" : "size-9"
            )}>
            <EllipsisIcon className="size-4" aria-hidden="true" />
          </button>
        }>
        {(close) => (
          <>
            <OriginMenuItem
              onSelect={() => {
                close();
                setEditStaffReq({ staff: person, initialTab: "general" });
              }}>
              <PencilIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {t("team_action_edit")}
            </OriginMenuItem>

            {person.kind === "managed" && (
              <OriginMenuItem
                onSelect={() => {
                  close();
                  setEditStaffReq({ staff: person, initialTab: "hours" });
                }}>
                <ClockIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("team_action_hours")}
              </OriginMenuItem>
            )}

            {!person.pending && (
              <OriginMenuItem
                onSelect={() => {
                  close();
                  setEditStaffReq({ staff: person, initialTab: "services" });
                }}>
                <CheckIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("team_action_services")}
              </OriginMenuItem>
            )}

            {canEditPermissions && (
              <OriginMenuItem
                onSelect={() => {
                  close();
                  setEditStaffReq({ staff: person, initialTab: "permissions" });
                }}>
                <ShieldCheckIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("team_action_permissions")}
              </OriginMenuItem>
            )}

            {person.pending && (
              <OriginMenuItem
                onSelect={() => {
                  close();
                  copyInviteLink();
                }}>
                <CopyIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("team_action_copy_invite")}
              </OriginMenuItem>
            )}

            {person.kind === "managed" && (
              <OriginMenuItem
                onSelect={() => {
                  close();
                  setEditStaffReq({ staff: person, initialTab: "general", focusConvert: true });
                }}>
                <MailIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("team_action_convert")}
              </OriginMenuItem>
            )}

            {canRemove && (
              <>
                <OriginMenuSeparator />
                <OriginMenuItem
                  destructive
                  onSelect={() => {
                    close();
                    setEditStaffReq({ staff: person, initialTab: "general", focusRemove: true });
                  }}>
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                  {person.kind === "managed" ? t("team_delete_staff") : t("team_remove_member")}
                </OriginMenuItem>
              </>
            )}
          </>
        )}
      </OriginPopover>
    );
  };

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-5">
      {/* 1. Frameless Header Strip on Canvas */}
      <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]">
            {team.logoUrl && <AvatarImage src={team.logoUrl} alt={team.name} />}
            <AvatarFallback className="rounded-xl bg-[var(--surface-elevated)] text-xs font-semibold text-foreground">
              {getInitials(team.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="type-title-2 truncate text-foreground">{team.name}</h1>
            <div className="mt-0.5 flex flex-col gap-0.5 text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="type-caption tnum">
                  {t("panel_team_staff_count", { count: staffList.length })}
                </span>
                <span aria-hidden="true">·</span>
                <span className="type-caption tnum">
                  {t("panel_team_services_count", { count: serviceList.length })}
                </span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="inline-flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={copyPublicUrl}
                  title={t("team_copy_link")}
                  className="tactile inline-flex min-w-0 items-center gap-1 truncate font-mono text-xs text-muted-foreground transition-colors hover:text-foreground">
                  <span className="truncate">{getTeamPublicDisplayUrl(team.slug)}</span>
                  {copiedLink && (
                    <CheckIcon className="size-3.5 shrink-0 text-[var(--signal-ok)]" aria-hidden="true" />
                  )}
                </button>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("team_open_public_page")}
                  title={t("team_open_public_page")}
                  className="tactile inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground md:size-7">
                  <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                </a>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0 md:items-center">
          <TeamEditSheet team={team} triggerClassName="min-h-11 md:min-h-0" />
          <AddStaffSheet
            teamId={team.id}
            viewerRole={viewerRole}
            services={serviceList}
            open={addStaffOpen}
            onOpenChange={setAddStaffOpen}
            triggerClassName="min-h-11 md:min-h-0"
          />
        </div>
      </header>

      {/* 2. Pending Invites Banner */}
      <PendingInvitesList invites={invites} />

      {/* 3. Main Segmented Tab Bar */}
      <div>
        <FluidSegmentedControl
          id="team-main-tabs"
          value={activeTab}
          onChange={handleTabChange}
          ariaLabel={t("team")}
          className="grid w-full grid-cols-3 md:inline-flex md:w-fit"
          options={[
            { value: "uyeler", label: t("team_tab_members"), badge: staffList.length },
            { value: "hizmetler", label: t("team_tab_services"), badge: serviceList.length },
            { value: "randevu-sayfasi", label: t("team_tab_booking_page") },
          ]}
        />
      </div>

      {/* 4A. Tab 1: Üyeler (Structural Roster) */}
      {activeTab === "uyeler" && (
        <section className="grid gap-3" aria-label={t("team_tab_members")}>
          {(showSearch || hasPendingStaff) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {showSearch ? (
                <div className="relative w-full max-w-xs">
                  <SearchIcon
                    className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    size="sm"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t("team_search_staff_placeholder")}
                    className="pl-8"
                  />
                </div>
              ) : (
                <div />
              )}

              {hasPendingStaff && (
                <div className="flex items-center gap-1" role="group" aria-label={t("team_tab_members")}>
                  {(
                    [
                      { id: "all", label: t("team_filter_all") },
                      { id: "active", label: t("team_filter_active") },
                      { id: "pending", label: t("team_filter_pending") },
                    ] as const
                  ).map((item) => {
                    const selected = statusFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          triggerHaptic("selection");
                          setStatusFilter(item.id);
                        }}
                        className={cn(
                          "tactile type-caption rounded-lg px-2.5 py-1 transition-colors",
                          selected
                            ? "bg-[var(--surface-elevated)] font-medium text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="surface-card divide-y divide-[var(--hairline)] overflow-hidden rounded-xl">
            {filteredStaff.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="type-caption text-muted-foreground">{t("team_filter_no_results")}</p>
              </div>
            ) : (
              filteredStaff.map((person: TeamStaffWithRbacDto) => {
                const effectiveIds = getEffectiveServiceIds(person);
                const assignedNames = effectiveIds
                  .map((id) => serviceTitleById.get(id))
                  .filter((name): name is string => Boolean(name));
                const overrideCount = person.permissionOverrides
                  ? Object.keys(person.permissionOverrides).length
                  : 0;
                const roleLabel = getRoleLabel(person);
                const hoursSummary = getHoursSummary(person);
                const identityMeta = person.title || person.email || t("team_managed_label");
                const todayText =
                  person.todayCount > 0
                    ? t("team_today_count", { count: person.todayCount })
                    : t("team_today_empty");
                const servicesText =
                  assignedNames.length > 0
                    ? t("panel_team_services_count", { count: assignedNames.length })
                    : person.pending
                      ? ""
                      : t("team_services_unassigned");

                const openDefaultSheet = () => {
                  triggerHaptic("selection");
                  setEditStaffReq({ staff: person, initialTab: "general" });
                };

                return (
                  <div
                    key={person.id}
                    role="button"
                    tabIndex={0}
                    onClick={openDefaultSheet}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDefaultSheet();
                      }
                    }}
                    className="cursor-pointer px-4 py-3.5 transition-colors hover:bg-[var(--surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    {/* Desktop row */}
                    <div className="hidden md:grid md:grid-cols-[minmax(200px,1.4fr)_minmax(130px,0.8fr)_minmax(210px,1.2fr)_auto] md:items-center md:gap-4">
                      {/* Col 1: Identity */}
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative shrink-0">
                          <Avatar className="size-9">
                            {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                            <AvatarFallback className="text-xs font-medium">
                              {getInitials(person.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-card",
                              person.pending
                                ? "border-[1.5px] border-[var(--signal-warn)] bg-card"
                                : "bg-[var(--signal-ok)]"
                            )}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="type-callout truncate font-medium text-foreground">{person.name}</p>
                          <p className="type-caption truncate text-muted-foreground">{identityMeta}</p>
                        </div>
                      </div>

                      {/* Col 2: Role & Access */}
                      <div className="min-w-0">
                        <p className="type-caption truncate font-medium text-foreground">{roleLabel}</p>
                        {person.pending ? (
                          <p className="type-micro truncate text-muted-foreground">
                            {t("team_invite_valid_days")}
                          </p>
                        ) : overrideCount > 0 ? (
                          <p className="type-micro tnum truncate text-muted-foreground">
                            {t("team_permissions_custom_count", { count: overrideCount })}
                          </p>
                        ) : null}
                      </div>

                      {/* Col 3: Working hours & services */}
                      <div className="min-w-0">
                        <p className="type-caption tnum truncate text-foreground">{hoursSummary}</p>
                        {servicesText && (
                          <p
                            className="type-micro tnum truncate text-muted-foreground"
                            title={assignedNames.length > 0 ? assignedNames.join(", ") : undefined}>
                            {servicesText}
                          </p>
                        )}
                      </div>

                      {/* Col 4: Today & menu */}
                      <div className="flex items-center justify-end gap-2">
                        <span className="type-caption tnum whitespace-nowrap text-muted-foreground">
                          {todayText}
                        </span>
                        {renderStaffMenu(person, false)}
                      </div>
                    </div>

                    {/* Mobile row */}
                    <div className="grid gap-1 md:hidden">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="relative shrink-0">
                            <Avatar className="size-9">
                              {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                              <AvatarFallback className="text-xs font-medium">
                                {getInitials(person.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-card",
                                person.pending
                                  ? "border-[1.5px] border-[var(--signal-warn)] bg-card"
                                  : "bg-[var(--signal-ok)]"
                              )}
                            />
                          </div>
                          <p className="type-callout truncate font-medium text-foreground">{person.name}</p>
                        </div>
                        {renderStaffMenu(person, true)}
                      </div>

                      <p className="type-caption truncate text-muted-foreground">
                        {person.title ? `${person.title} · ${roleLabel}` : roleLabel}
                      </p>

                      <p className="type-micro tnum truncate text-muted-foreground">
                        {[hoursSummary, servicesText, todayText].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {staffList.length === 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3">
              <p className="type-caption text-muted-foreground">{t("team_solo_banner_text")}</p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAddStaffOpen(true)}>
                <PlusIcon className="size-3.5" aria-hidden="true" />
                {t("team_add_staff")}
              </Button>
            </div>
          )}
        </section>
      )}

      {/* 4B. Tab 2: Hizmetler (Catalog & Service-Row Assignment Matrix) */}
      {activeTab === "hizmetler" && (
        <section className="grid gap-4" aria-label={t("team_tab_services")}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="grid gap-0.5">
              <h2 className="type-title-3 text-foreground">{t("team_services_section_title")}</h2>
              <p className="type-footnote text-muted-foreground">{t("team_matrix_desc")}</p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setServiceSheet({ open: true, mode: "create" })}>
              <PlusIcon className="size-3.5" aria-hidden="true" />
              {t("team_add_service")}
            </Button>
          </div>

          {serviceList.length === 0 ? (
            <div className="surface-card rounded-xl p-2">
              <PanelEmptyState
                variant="first-use"
                sketch="team"
                compact
                title={t("team_services_empty_title")}
                description={t("team_services_empty_desc")}
                primaryAction={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setServiceSheet({ open: true, mode: "create" })}>
                    <PlusIcon className="size-3.5" aria-hidden="true" />
                    {t("team_add_first_service")}
                  </Button>
                }
                className="border-0 bg-transparent shadow-none"
              />
            </div>
          ) : (
            <>
              {/* Desktop Service-Row Matrix */}
              <div className="surface-card hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[var(--hairline)]">
                      <th className="sticky left-0 z-10 min-w-[220px] max-w-[280px] bg-card px-4 py-3 font-medium">
                        <span className="type-micro text-muted-foreground">{t("team_tab_services")}</span>
                      </th>
                      {activeStaff.map((person) => {
                        const effectiveIds = getEffectiveServiceIds(person);
                        const assignedCount = serviceList.filter((s) => effectiveIds.includes(s.id)).length;
                        return (
                          <th key={person.id} className="min-w-[104px] px-2 py-3 text-center font-normal">
                            <div className="inline-flex flex-col items-center gap-1">
                              <Avatar className="size-7">
                                {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                <AvatarFallback className="text-[10px]">
                                  {getInitials(person.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="type-caption max-w-[96px] truncate font-medium text-foreground">
                                {getFirstName(person.name)}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleStaffAllServices(person)}
                                title={t("team_matrix_toggle_all_title")}
                                className="tactile type-micro tnum rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-[var(--surface-elevated)] hover:text-foreground">
                                {assignedCount}/{serviceList.length}
                              </button>
                            </div>
                          </th>
                        );
                      })}
                      <th className="w-12 px-2 py-3" aria-label={t("team_action_edit")} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {serviceList.map((svc, svcIdx) => {
                      const assignedStaffCount = activeStaff.filter((p) =>
                        getEffectiveServiceIds(p).includes(svc.id)
                      ).length;

                      return (
                        <tr
                          key={svc.id}
                          className="group transition-colors hover:bg-[var(--surface-elevated)]">
                          <td className="sticky left-0 z-10 min-w-[220px] max-w-[280px] bg-card px-4 py-3 transition-colors group-hover:bg-[var(--surface-elevated)]">
                            <div className="grid gap-0.5">
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="type-callout truncate font-medium text-foreground">
                                  {svc.title}
                                </span>
                                {svc.hidden && (
                                  <span className="type-micro shrink-0 text-muted-foreground">
                                    · {t("team_hidden_badge")}
                                  </span>
                                )}
                              </div>
                              <div className="type-micro tnum flex flex-wrap items-center gap-1 text-muted-foreground">
                                <span>
                                  {svc.length} {t("minute_timeUnit")}
                                </span>
                                {svc.price !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <PriceTag price={svc.price} className="text-[11px]" />
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>
                                  {t("team_service_specialist_ratio", {
                                    assigned: assignedStaffCount,
                                    total: activeStaff.length,
                                  })}
                                </span>
                              </div>
                            </div>
                          </td>

                          {activeStaff.map((person) => {
                            const on = getEffectiveServiceIds(person).includes(svc.id);
                            const waveDelay =
                              waveStaffId === person.id && !reducedMotion ? svcIdx * 0.018 : 0;

                            return (
                              <td key={person.id} className="p-1 text-center">
                                <button
                                  type="button"
                                  aria-pressed={on}
                                  aria-label={`${person.name}: ${svc.title}`}
                                  onClick={() => toggleMatrixCell(person, svc.id)}
                                  className="group mx-auto flex size-11 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                  <span
                                    className={cn(
                                      "tactile grid size-7 place-items-center rounded-full transition-colors",
                                      on
                                        ? "bg-foreground/10"
                                        : "bg-transparent group-hover:bg-foreground/[0.05]"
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
                                        className="size-3.5 rounded-full border-[1.5px] border-[var(--border-strong)] transition-colors group-hover:border-foreground/60"
                                      />
                                    )}
                                  </span>
                                </button>
                              </td>
                            );
                          })}

                          <td className="w-12 px-2 text-right">
                            <button
                              type="button"
                              aria-label={t("team_service_edit_aria", { title: svc.title })}
                              onClick={() => setServiceSheet({ open: true, mode: "edit", service: svc })}
                              className="tactile inline-grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--surface-elevated)] hover:text-foreground">
                              <PencilIcon className="size-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Touch-Friendly Service List */}
              <div className="surface-card divide-y divide-[var(--hairline)] overflow-hidden rounded-xl md:hidden">
                {serviceList.map((svc) => (
                  <div key={svc.id} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="type-callout truncate font-medium text-foreground">{svc.title}</p>
                          {svc.hidden && (
                            <span className="type-micro shrink-0 text-muted-foreground">
                              · {t("team_hidden_badge")}
                            </span>
                          )}
                        </div>
                        <p className="type-micro tnum mt-0.5 flex items-center gap-1 text-muted-foreground">
                          <span>
                            {svc.length} {t("minute_timeUnit")}
                          </span>
                          {svc.price !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <PriceTag price={svc.price} className="text-[11px]" />
                            </>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={t("team_service_edit_aria", { title: svc.title })}
                        onClick={() => setServiceSheet({ open: true, mode: "edit", service: svc })}
                        className="tactile -mr-2 -mt-1 inline-grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--surface-elevated)] hover:text-foreground">
                        <PencilIcon className="size-4" aria-hidden="true" />
                      </button>
                    </div>

                    {activeStaff.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2.5">
                        {activeStaff.map((person) => {
                          const on = getEffectiveServiceIds(person).includes(svc.id);
                          return (
                            <button
                              key={person.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleMatrixCell(person, svc.id)}
                              className={cn(
                                "tactile inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                                on
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-[var(--border)] bg-transparent text-muted-foreground hover:border-[var(--border-strong)] hover:text-foreground"
                              )}>
                              {on ? (
                                <CheckIcon className="size-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="grid size-4 shrink-0 place-items-center rounded-full bg-muted text-[9px] font-semibold text-foreground">
                                  {getInitials(person.name).slice(0, 1)}
                                </span>
                              )}
                              <span>{getFirstName(person.name)}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* 4C. Tab 3: Randevu sayfası */}
      {activeTab === "randevu-sayfasi" && (
        <section
          className="surface-card max-w-3xl divide-y divide-[var(--hairline)] overflow-hidden rounded-xl"
          aria-label={t("team_tab_booking_page")}>
          {/* Section 1: Public URL & Preview */}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="grid min-w-0 gap-1">
              <h2 className="type-callout font-medium text-foreground">
                {t("team_public_page_heading")}
              </h2>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {getTeamPublicDisplayUrl(team.slug)}
              </p>
              {team.bio && (
                <p className="type-footnote mt-1 text-muted-foreground">{team.bio}</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={copyPublicUrl}>
                {copiedLink ? (
                  <CheckIcon className="size-3.5 text-[var(--signal-ok)]" aria-hidden="true" />
                ) : (
                  <CopyIcon className="size-3.5" aria-hidden="true" />
                )}
                {t("team_copy_link")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={<Link href={previewHref} target="_blank" />}>
                <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                {t("team_preview_page")}
              </Button>
            </div>
          </div>

          {/* Section 2: Booking Order */}
          <div className="grid gap-3.5 p-5">
            <div className="grid gap-0.5">
              <span className="type-callout font-medium text-foreground">{t("team_order_title")}</span>
              <span className="type-footnote text-muted-foreground">{t("team_order_desc")}</span>
            </div>

            <LayoutGroup id="panel-booking-order">
              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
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
                        "surface-interactive tactile relative grid gap-2 rounded-xl border p-4 text-left transition-colors disabled:opacity-60",
                        on
                          ? "border-foreground bg-[var(--surface-elevated)]"
                          : "border-[var(--border)] bg-transparent hover:border-[var(--border-strong)]"
                      )}>
                      {on && (
                        <m.span
                          layoutId="team-order-ring"
                          className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-foreground"
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                        />
                      )}
                      <span className="type-callout font-semibold text-foreground">{opt.title}</span>
                      <span className="type-caption font-mono text-foreground">{opt.steps}</span>
                      <span className="type-footnote text-muted-foreground">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>

          {/* Section 3: Allow Any Staff */}
          <div className="flex items-start justify-between gap-4 p-5">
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
        </section>
      )}

      {/* Sheets */}
      <EditStaffSheet
        teamId={team.id}
        viewerRole={viewerRole}
        staff={editStaffReq?.staff ?? null}
        services={serviceList}
        initialTab={editStaffReq?.initialTab}
        focusConvert={editStaffReq?.focusConvert}
        focusRemove={editStaffReq?.focusRemove}
        onClose={() => setEditStaffReq(null)}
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
