"use client";

import { useEventTypeForm } from "@rondevu/atoms/event-types/hooks/useEventTypeForm";
import { useHandleRouteChange } from "@rondevu/atoms/event-types/hooks/useHandleRouteChange";
import { useTabsNavigations } from "@rondevu/atoms/event-types/hooks/useTabsNavigations";
import type { ChildrenEventType } from "@rondevu/features/eventtypes/components/ChildrenEventTypeSelect";
import type { EventTypeSetupProps } from "@rondevu/features/eventtypes/lib/types";
import { WEBSITE_URL } from "@rondevu/lib/constants";
import { finalAmount, formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useTypedQuery } from "@rondevu/lib/hooks/useTypedQuery";
import { HttpError } from "@rondevu/lib/http-error";
import { SchedulingType } from "@rondevu/prisma/enums";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateEventTypeEditPage } from "@rondevu/web/app/(use-page-wrapper)/event-types/[type]/actions";
import { TRPCClientError } from "@trpc/react-query";
import dynamic from "next/dynamic";
import { useRouter as useAppRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { buildEventTypePublicUrl } from "../lib/buildEventTypePublicUrl";
import { EventType as EventTypeComponent } from "./EventType";

type EventPermissions = {
  eventTypes: {
    canRead: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  };
};

const ManagedEventTypeDialog = dynamic(
  () => import("@rondevu/features/eventtypes/components/dialogs/ManagedEventDialog")
);

const AssignmentWarningDialog = dynamic(() => import("./dialogs/AssignmentWarningDialog"));

const EventSetupTab = dynamic(() => import("./tabs/setup/EventSetupTabWebWrapper").then((mod) => mod), {
  loading: () => null,
});

const EventAvailabilityTab = dynamic(() =>
  import("./tabs/availability/EventAvailabilityTabWebWrapper").then((mod) => mod)
);

const EventTeamAssignmentTab = dynamic(() =>
  import("./tabs/assignment/EventTeamAssignmentTab").then((mod) => mod.EventTeamAssignmentTab)
);

const EventLimitsTab = dynamic(() => import("./tabs/limits/EventLimitsTabWebWrapper").then((mod) => mod));

const EventAdvancedTab = dynamic(() => import("./tabs/advanced/EventAdvancedWebWrapper").then((mod) => mod));

const EventRecurringTab = dynamic(() =>
  import("./tabs/recurring/EventRecurringWebWrapper").then((mod) => mod)
);

const EventPriceTab = dynamic(() => import("./tabs/price/EventPriceTab").then((mod) => mod.EventPriceTab));

const EventAppsTab = dynamic(() => import("./tabs/apps/EventAppsTab").then((mod) => mod.EventAppsTab));

const EventWebhooksTab = dynamic(() =>
  import("./tabs/webhooks/EventWebhooksTab").then((mod) => mod.EventWebhooksTab)
);

export type EventTypeWebWrapperProps = {
  id: number;
  data: RouterOutputs["viewer"]["eventTypes"]["get"];
  permissions?: EventPermissions;
};

export const EventTypeWebWrapper = ({
  id,
  data: serverFetchedData,
  permissions = {
    eventTypes: {
      canRead: false,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
    },
  },
}: EventTypeWebWrapperProps) => {
  const { data: eventTypeQueryData } = trpc.viewer.eventTypes.get.useQuery(
    { id },
    { enabled: !serverFetchedData }
  );

  if (serverFetchedData) {
    return (
      <>
        <EventTypeWeb {...serverFetchedData} id={id} />
      </>
    );
  }

  if (!eventTypeQueryData) return null;

  return (
    <>
      <EventTypeWeb {...eventTypeQueryData} id={id} />
    </>
  );
};

const EventTypeWeb = ({
  id,
  ...rest
}: EventTypeSetupProps & {
  id: number;
}) => {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const pathname = usePathname();
  const appRouter = useAppRouter();
  const { data: user, isPending: isLoggedInUserPending } = useMeQuery();
  const isTeamEventTypeDeleted = useRef(false);
  const leaveWithoutAssigningHosts = useRef(false);
  const [isOpenAssignmentWarnDialog, setIsOpenAssignmentWarnDialog] = useState<boolean>(false);
  const [pendingRoute, setPendingRoute] = useState("");
  const { eventType, locationOptions, team, teamMembers, destinationCalendar } = rest;
  const [slugExistsChildrenDialogOpen, setSlugExistsChildrenDialogOpen] = useState<ChildrenEventType[]>([]);
  const { data: eventTypeApps, isPending: isPendingApps } = trpc.viewer.apps.integrations.useQuery({
    extendsFeature: "EventType",
    teamId: eventType.team?.id || eventType.parent?.teamId,
  });

  const updateMutation = trpc.viewer.eventTypesHeavy.update.useMutation({
    onSuccess: async () => {
      const currentValues = form.getValues();

      currentValues.children = currentValues.children.map((child) => ({
        ...child,
        created: true,
      }));
      currentValues.assignAllTeamMembers = currentValues.assignAllTeamMembers || false;

      // Reset the form with these values as new default values to ensure the correct comparison for dirtyFields eval
      form.reset(currentValues);
      revalidateEventTypeEditPage(eventType.id);
      if (eventType.team?.slug) {
        // When an event-type is updated,
        // guests could still hit a stale cache and see the old page.
      }
      showToast(t("event_type_updated_successfully", { eventTypeTitle: eventType.title }), "success");
    },
    async onSettled() {
      await utils.viewer.eventTypes.get.invalidate();
      await utils.viewer.eventTypes.getByViewer.invalidate();
    },
    onError: (err) => {
      let message = "";
      if (err instanceof HttpError) {
        message = `${err.statusCode}: ${err.message}`;
      } else if (err.data?.code === "UNAUTHORIZED" || err.data?.code === "FORBIDDEN") {
        message = t("error_event_type_unauthorized_update");
      } else if (err.data?.code === "PARSE_ERROR" || err.data?.code === "BAD_REQUEST") {
        message = t(err.message);
      } else if (err.data?.code === "INTERNAL_SERVER_ERROR") {
        message = t("unexpected_error_try_again");
      }

      showToast(message || err.message || t("something_went_wrong"), "error");
    },
  });

  const { form, handleSubmit } = useEventTypeForm({ eventType, onSubmit: updateMutation.mutate });
  const slug = form.watch("slug") ?? eventType.slug;

  const orgBranding = null as { id: number; [key: string]: unknown } | null;

  const bookerUrl = orgBranding ? "" : WEBSITE_URL;
  const permalink = buildEventTypePublicUrl({
    bookerUrl,
    profileSlug: team ? team.slug : (eventType.users[0]?.username ?? ""),
    eventSlug: eventType.slug,
    isTeam: Boolean(team),
  });

  const tabMap = {
    setup: (
      <EventSetupTab
        eventType={eventType}
        locationOptions={locationOptions}
        team={team}
        teamMembers={teamMembers}
        destinationCalendar={destinationCalendar}
      />
    ),
    availability: (
      <EventAvailabilityTab
        eventType={eventType}
        isTeamEvent={!!team}
        user={user}
        teamMembers={teamMembers}
      />
    ),
    team: (
      <EventTeamAssignmentTab
        orgId={orgBranding?.id ?? null}
        teamMembers={teamMembers}
        team={team}
        eventType={eventType}
      />
    ),
    price: <EventPriceTab />,
    limits: <EventLimitsTab eventType={eventType} />,
    advanced: (
      <EventAdvancedTab
        eventType={eventType}
        team={team}
        user={user}
        isUserLoading={isLoggedInUserPending}
        showToast={showToast}
        orgId={orgBranding?.id ?? null}
      />
    ),
    recurring: <EventRecurringTab eventType={eventType} />,
    apps: (
      <EventAppsTab
        eventType={{ ...eventType, URL: permalink }}
        eventTypeApps={eventTypeApps}
        isPendingApps={isPendingApps}
      />
    ),
    webhooks: <EventWebhooksTab eventType={eventType} />,
  } as const;

  useHandleRouteChange({
    watchTrigger: pathname,
    isTeamEventTypeDeleted: isTeamEventTypeDeleted.current,
    isleavingWithoutAssigningHosts: leaveWithoutAssigningHosts.current,
    isTeamEventType: !!team,
    assignedUsers: eventType.children,
    hosts: eventType.hosts,
    assignAllTeamMembers: eventType.assignAllTeamMembers,
    isManagedEventType: eventType.schedulingType === SchedulingType.MANAGED,
    onError: (url) => {
      setIsOpenAssignmentWarnDialog(true);
      setPendingRoute(url);
      throw new Error(`Aborted route change to ${url} because none was assigned to team event`);
    },
    onStart: (handleRouteChange) => {
      handleRouteChange(pathname || "");
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => {
      const Components = [
        EventSetupTab,
        EventPriceTab,
        EventAvailabilityTab,
        EventTeamAssignmentTab,
        EventLimitsTab,
        EventAdvancedTab,
        EventRecurringTab,
        EventAppsTab,
        EventWebhooksTab,
      ];

      Components.forEach((C) => {
        // how to preload with app dir?
        // @ts-expect-error Property 'render' does not exist on type 'ComponentClass
        C.render?.preload();
      });
    }, 300);

    return () => {
      clearTimeout(timeout);
    };
  }, []);

  const onConflict = (conflicts: ChildrenEventType[]) => {
    setSlugExistsChildrenDialogOpen(conflicts);
  };

  const querySchema = z.object({
    tabName: z
      .enum(["setup", "price", "availability", "team", "limits", "advanced", "recurring", "apps", "webhooks"])
      .optional()
      .default("setup"),
  });

  const {
    data: { tabName },
  } = useTypedQuery(querySchema);

  const deleteMutation = trpc.viewer.eventTypes.delete.useMutation({
    onSuccess: async () => {
      await utils.viewer.eventTypes.invalidate();
      if (team?.slug) {
        // When a team event-type is deleted,
        // guests could still hit a stale cache and see the old page.
      }
      showToast(t("event_type_deleted_successfully"), "success");
      isTeamEventTypeDeleted.current = true;
      appRouter.push("/event-types");
      setSlugExistsChildrenDialogOpen([]);
      setIsOpenAssignmentWarnDialog(false);
    },
    onError: (err) => {
      if (err instanceof HttpError) {
        const message = `${err.statusCode}: ${err.message}`;
        showToast(message, "error");
        setSlugExistsChildrenDialogOpen([]);
      } else if (err instanceof TRPCClientError) {
        showToast(err.message, "error");
      }
    },
  });

  const { tabsNavigation: baseTabsNavigation } = useTabsNavigations({
    formMethods: form,
    eventType,
    team,
    eventTypeApps,
  });
  const watchedDisplayPrice = form.watch("metadata")?.displayPrice;
  const tabsNavigation = useMemo(() => {
    const priceTab = {
      name: t("price"),
      href: `/event-types/${eventType.id}?tabName=price`,
      icon: "tags" as const,
      info: watchedDisplayPrice
        ? watchedDisplayPrice.amount === 0
          ? t("free")
          : formatLira(finalAmount(watchedDisplayPrice))
        : t("book_price_tab_hidden"),
      "data-testid": "price",
    };
    return [...baseTabsNavigation.slice(0, 1), priceTab, ...baseTabsNavigation.slice(1)];
  }, [baseTabsNavigation, watchedDisplayPrice, eventType.id, t]);

  return (
    <EventTypeComponent
      {...rest}
      tabMap={tabMap}
      onDelete={(id) => {
        deleteMutation.mutate({ id });
      }}
      isDeleting={deleteMutation.isPending}
      onConflict={onConflict}
      handleSubmit={handleSubmit}
      eventTypeApps={eventTypeApps}
      formMethods={form}
      isUpdating={updateMutation.isPending}
      isPlatform={false}
      tabName={tabName}
      tabsNavigation={tabsNavigation}>
      {slugExistsChildrenDialogOpen.length ? (
        <ManagedEventTypeDialog
          slugExistsChildrenDialogOpen={slugExistsChildrenDialogOpen}
          isPending={form.formState.isSubmitting}
          onOpenChange={() => {
            setSlugExistsChildrenDialogOpen([]);
          }}
          slug={slug}
          onConfirm={(e: { preventDefault: () => void }) => {
            e.preventDefault();
            handleSubmit(form.getValues());
            // telemetry.event(telemetryEventTypes.slugReplacementAction);
            setSlugExistsChildrenDialogOpen([]);
          }}
        />
      ) : null}
      <AssignmentWarningDialog
        isOpenAssignmentWarnDialog={isOpenAssignmentWarnDialog}
        setIsOpenAssignmentWarnDialog={setIsOpenAssignmentWarnDialog}
        pendingRoute={pendingRoute}
        leaveWithoutAssigningHosts={leaveWithoutAssigningHosts}
        id={eventType.id}
      />
    </EventTypeComponent>
  );
};
