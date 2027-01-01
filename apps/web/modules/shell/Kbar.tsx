"use client";

import { Kbd } from "@coss/ui/components/kbd";
import {
  CalendarIcon,
  ClockIcon,
  CopyIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
} from "@coss/ui/icons";
import { appStoreMetadata } from "@rondevu/app-store/appStoreMetaData";
import dayjs from "@rondevu/dayjs";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { isMac } from "@rondevu/lib/isMac";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import type { CommandPaletteItem } from "@rondevu/ui/components/fluid";
import { CommandPalette, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

type KBarContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
};

const KBarContext = createContext<KBarContextValue | null>(null);

type ActionConfig = {
  id: string;
  name: string;
  groupKey: string;
  meta?: string;
  href: string;
};

const STATIC_ACTIONS: ActionConfig[] = [
  { id: "today", name: "today", groupKey: "shell_group_workspace", meta: "/bugun", href: "/bugun" },
  {
    id: "upcoming-bookings",
    name: "upcoming",
    groupKey: "bookings",
    meta: "U B",
    href: "/bookings/upcoming",
  },
  {
    id: "unconfirmed-bookings",
    name: "unconfirmed",
    groupKey: "bookings",
    href: "/bookings/unconfirmed",
  },
  { id: "past-bookings", name: "past", groupKey: "bookings", meta: "P B", href: "/bookings/past" },
  {
    id: "cancelled-bookings",
    name: "cancelled",
    groupKey: "bookings",
    meta: "C B",
    href: "/bookings/cancelled",
  },
  {
    id: "customers",
    name: "dash_nav_customers",
    groupKey: "shell_group_workspace",
    meta: "/musteriler",
    href: "/musteriler",
  },
  {
    id: "cash",
    name: "dash_nav_cash",
    groupKey: "shell_group_workspace",
    meta: "/kasa",
    href: "/kasa",
  },
  {
    id: "incentives-reviews",
    name: "dash_nav_incentives_reviews",
    groupKey: "shell_group_workspace",
    meta: "/indirim-yorum",
    href: "/indirim-yorum",
  },
  {
    id: "incentives-coupons",
    name: "incentives_tab_coupons",
    groupKey: "dash_nav_incentives_reviews",
    href: "/indirim-yorum?tab=kuponlar",
  },
  {
    id: "incentives-loyalty",
    name: "incentives_tab_loyalty",
    groupKey: "dash_nav_incentives_reviews",
    href: "/indirim-yorum?tab=sadakat",
  },
  {
    id: "incentives-reviews-tab",
    name: "incentives_tab_reviews",
    groupKey: "dash_nav_incentives_reviews",
    href: "/indirim-yorum?tab=yorumlar",
  },
  {
    id: "stats",
    name: "dash_nav_stats",
    groupKey: "shell_group_workspace",
    meta: "/istatistik",
    href: "/istatistik",
  },
  {
    id: "event-types",
    name: "event_types_page_title",
    groupKey: "dash_nav_group_setup",
    meta: "E T",
    href: "/event-types",
  },
  {
    id: "schedule",
    name: "availability",
    groupKey: "dash_nav_group_setup",
    meta: "S A",
    href: "/availability",
  },
  {
    id: "team",
    name: "team",
    groupKey: "dash_nav_group_setup",
    meta: "/ekip",
    href: "/ekip",
  },
  { id: "app-store", name: "app_store", groupKey: "apps", meta: "A S", href: "/apps" },
  { id: "profile", name: "profile", groupKey: "settings", meta: "P S", href: "/settings/my-account/profile" },
  { id: "general", name: "general", groupKey: "settings", meta: "C T", href: "/settings/my-account/general" },
  {
    id: "appearance",
    name: "appearance",
    groupKey: "settings",
    meta: "B C",
    href: "/settings/my-account/appearance",
  },
  {
    id: "out-of-office",
    name: "out_of_office",
    groupKey: "settings",
    href: "/settings/my-account/out-of-office",
  },
  {
    id: "calendars",
    name: "calendars",
    groupKey: "settings",
    href: "/settings/my-account/calendars",
  },
  {
    id: "conferencing",
    name: "conferencing",
    groupKey: "settings",
    href: "/settings/my-account/conferencing",
  },
  {
    id: "billing",
    name: "manage_billing",
    groupKey: "settings",
    meta: "M B",
    href: "/settings/my-account/billing",
  },
  {
    id: "password",
    name: "change_password",
    groupKey: "security",
    meta: "C P",
    href: "/settings/security/password",
  },
  {
    id: "two-factor",
    name: "two_factor_auth",
    groupKey: "security",
    href: "/settings/security/two-factor-auth",
  },
];

const APP_ITEMS = Object.values(appStoreMetadata).map(({ name, slug }) => ({
  id: slug,
  name,
  href: `/apps/${slug}`,
}));

const KBarRoot = ({ children }: { children: ReactNode }): JSX.Element => {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => {
    triggerHaptic("selection");
    setOpen((prev) => !prev);
  }, []);

  const value = useMemo(() => ({ open, setOpen, toggle }), [open, toggle]);

  return <KBarContext.Provider value={value}>{children}</KBarContext.Provider>;
};

const KBarContent = (): JSX.Element | null => {
  const ctx = useContext(KBarContext);
  const router = useRouter();
  const { t } = useLocale();
  const session = useSession();
  const userId = session.data?.user.id;
  const isOpen = ctx?.open ?? false;
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, {
    enabled: !!userId,
    staleTime: 60_000,
  });
  const isTeamMode = me?.accountMode === "team";
  const permissions = me?.teamPermissions ?? null;
  const isTeamAdmin = me?.teamRole === "OWNER" || me?.teamRole === "ADMIN";
  const canManageTeam = !isTeamMode || isTeamAdmin;
  const showTeam = Boolean(me?.hasPendingTeamInvites || ((isTeamMode || me?.hasTeam) && canManageTeam));
  const showFinance = !isTeamMode || !permissions || permissions.canViewFinance;

  const { data: eventTypesData } = trpc.viewer.eventTypes.getEventTypesFromGroup.useInfiniteQuery(
    {
      limit: 50,
      group: { teamId: null, parentId: null },
    },
    {
      enabled: isOpen,
      refetchOnWindowFocus: false,
      staleTime: 10 * 60 * 1000,
      getNextPageParam: (lastPage: { nextCursor?: number | null }) => lastPage.nextCursor,
    }
  );

  const { data: bookingsData } = trpc.viewer.bookings.get.useQuery(
    {
      filters: {
        status: "upcoming",
        afterStartDate: dayjs().startOf("day").toISOString(),
        userIds: userId ? [userId] : undefined,
      },
      limit: 30,
    },
    {
      enabled: isOpen && !!userId,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    }
  );

  const items = useMemo<CommandPaletteItem[]>(() => {
    const navigate = (href: string) => router.push(href);

    const publicBookingUrl =
      isTeamMode && me?.teamSummary?.slug
        ? `${WEBAPP_URL.replace(/\/$/, "")}/team/${me.teamSummary.slug}`
        : me?.username
          ? `${WEBAPP_URL.replace(/\/$/, "")}/${me.username}`
          : WEBAPP_URL;

    const quickActions: CommandPaletteItem[] = [
      {
        id: "quick-new-booking",
        group: "Hızlı işlem",
        label: "Yeni randevu",
        meta: "Manuel randevu oluştur",
        icon: <PlusIcon className="size-4" />,
        onSelect: () => navigate("/bugun?manual=1"),
      },
      {
        id: "quick-search-customer",
        group: "Hızlı işlem",
        label: "Müşteri ara",
        meta: "/musteriler",
        icon: <SearchIcon className="size-4" />,
        onSelect: () => navigate("/musteriler"),
      },
      {
        id: "quick-copy-booking-link",
        group: "Hızlı işlem",
        label: "Randevu linkini kopyala",
        meta: publicBookingUrl.replace(/^https?:\/\//, ""),
        icon: <CopyIcon className="size-4" />,
        onSelect: () => {
          if (typeof navigator !== "undefined" && navigator.clipboard) {
            void navigator.clipboard.writeText(publicBookingUrl);
          }
          triggerHaptic("success");
          showToast(t("link_copied"), "success");
        },
      },
      {
        id: "quick-add-ooo",
        group: "Hızlı işlem",
        label: "İzin günü ekle",
        meta: "Ofis Dışı / İzinlerim",
        icon: <ClockIcon className="size-4" />,
        onSelect: () => navigate("/settings/my-account/out-of-office"),
      },
    ];

    const staticItems: CommandPaletteItem[] = STATIC_ACTIONS.filter((action) => {
      if (action.id === "team") return showTeam;
      if (action.id === "cash") return showFinance;
      return true;
    }).map((action) => ({
      id: action.id,
      group: t(action.groupKey),
      label: t(action.name),
      meta: action.meta,
      icon:
        action.groupKey === "bookings" ? (
          <CalendarIcon className="size-4" />
        ) : action.groupKey === "settings" || action.groupKey === "security" ? (
          <SettingsIcon className="size-4" />
        ) : action.id === "team" ? (
          <UsersIcon className="size-4" />
        ) : action.id === "schedule" ? (
          <ClockIcon className="size-4" />
        ) : (
          <LayersIcon className="size-4" />
        ),
      onSelect: () => navigate(action.href),
    }));

    const bookingItems: CommandPaletteItem[] = (bookingsData?.bookings ?? []).map((booking) => {
      const startTime = dayjs(booking.startTime);
      const formatted = startTime.format("DD MMM HH:mm");
      const attendeeNames = (booking.attendees ?? [])
        .map((a) => ("name" in a && typeof a.name === "string" && a.name ? a.name : a.email))
        .filter(Boolean)
        .join(", ");
      return {
        id: `booking-${booking.uid}`,
        group: t("upcoming"),
        label: booking.title,
        meta: attendeeNames ? `${attendeeNames} · ${formatted}` : formatted,
        icon: <CalendarIcon className="size-4" />,
        onSelect: () => navigate(`/booking/${booking.uid}`),
      };
    });

    const eventTypeItems: CommandPaletteItem[] =
      eventTypesData?.pages?.flatMap((page) =>
        (page?.eventTypes ?? []).map((item) => ({
          id: `event-type-${item.id}`,
          group: t("event_types_page_title"),
          label: item.title,
          icon: <LayersIcon className="size-4" />,
          onSelect: () => navigate(`/event-types/${item.id}`),
        }))
      ) ?? [];

    const appItems: CommandPaletteItem[] = APP_ITEMS.map((app) => ({
      id: `app-${app.id}`,
      group: t("apps"),
      label: app.name,
      onSelect: () => navigate(app.href),
    }));

    return [...quickActions, ...bookingItems, ...staticItems, ...eventTypeItems, ...appItems];
  }, [
    bookingsData?.bookings,
    eventTypesData?.pages,
    isTeamMode,
    me?.teamSummary?.slug,
    me?.username,
    router,
    showFinance,
    showTeam,
    t,
  ]);

  if (!ctx) return null;

  return (
    <CommandPalette
      open={ctx.open}
      onOpenChange={ctx.setOpen}
      items={items}
      placeholder={t("shell_search_placeholder")}
      emptyMessage={(q) => `${t("kbar_no_results_found")} (“${q}”)`}
      ariaLabel={t("search")}
    />
  );
};

function getTooltipContent(): string {
  if (isMac) {
    return "⌘ + K";
  }
  return "CTRL + K";
}

const KBarTrigger = (): JSX.Element | null => {
  const ctx = useContext(KBarContext);
  const { t } = useLocale();

  if (!ctx) {
    return null;
  }

  return (
    <Tooltip side="bottom" content={getTooltipContent()}>
      <button
        type="button"
        aria-label={t("search")}
        onClick={ctx.toggle}
        className="tactile flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
        <SearchIcon className="size-4 shrink-0" />
      </button>
    </Tooltip>
  );
};

const KBarSearchField = ({ className }: { className?: string }): JSX.Element | null => {
  const ctx = useContext(KBarContext);
  const { t } = useLocale();

  if (!ctx) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={ctx.toggle}
      className={classNames(
        "tactile flex h-9 w-full max-w-sm items-center gap-2 rounded-xl border border-border/80 bg-card/65 px-3 type-footnote text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground",
        className
      )}>
      <SearchIcon className="size-4 shrink-0" />
      <span className="truncate">{t("shell_search_placeholder")}</span>
      <span className="ml-auto hidden items-center gap-1 sm:inline-flex">
        <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
};

export { KBarRoot, KBarContent, KBarTrigger, KBarSearchField };
