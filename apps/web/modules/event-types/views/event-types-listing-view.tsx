"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { ClockIcon, MapPinIcon, RepeatIcon, SearchIcon, UserCheckIcon, UsersIcon } from "@coss/ui/icons";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { getHumanReadableLocationValue } from "@rondevu/app-store/locations";
import { Dialog } from "@rondevu/features/components/controlled-dialog";
import { DiscountChip, PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import { APP_NAME } from "@rondevu/lib/constants";
import { extractHostTimezone, filterActiveLinks } from "@rondevu/lib/hashedLinksUtils";
import { useCopy } from "@rondevu/lib/hooks/useCopy";
import { useInViewObserver } from "@rondevu/lib/hooks/useInViewObserver";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useTypedQuery } from "@rondevu/lib/hooks/useTypedQuery";
import { HttpError } from "@rondevu/lib/http-error";
import { parseRecurringEvent } from "@rondevu/lib/isRecurringEvent";
import { localStorage } from "@rondevu/lib/webstorage";
import { MembershipRole, SchedulingType } from "@rondevu/prisma/enums";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { UserAvatarGroup } from "@rondevu/ui/components/avatar";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import { ConfirmationDialogContent } from "@rondevu/ui/components/dialog";
import {
  Dropdown,
  DropdownItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@rondevu/ui/components/dropdown";
import { Label, Switch, TextField } from "@rondevu/ui/components/form";
import { HorizontalTabs } from "@rondevu/ui/components/navigation";
import { Skeleton } from "@rondevu/ui/components/skeleton";
import { showToast } from "@rondevu/ui/components/toast";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import {
  EventTypeEmbedButton,
  EventTypeEmbedDialog,
} from "@rondevu/web/modules/embed/components/EventTypeEmbed";
import {
  CreateEventTypeDialog,
  type ProfileOption,
} from "@rondevu/web/modules/event-types/components/CreateEventTypeDialog";
import { DuplicateDialog } from "@rondevu/web/modules/event-types/components/DuplicateDialog";
import { InfiniteSkeletonLoader } from "@rondevu/web/modules/event-types/components/SkeletonLoader";
import { ServiceCoverThumbnail } from "@rondevu/web/modules/gallery/ServicePhotoShowcase";
import { TRPCClientError } from "@trpc/client";
import type { TFunction } from "i18next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type React from "react";
import type { FC } from "react";
import { createContext, memo, useContext, useEffect, useState } from "react";
import { z } from "zod";
import { buildEventTypePublicPath } from "../lib/buildEventTypePublicUrl";

type GetUserEventGroupsResponse = RouterOutputs["viewer"]["eventTypes"]["getUserEventGroups"];
type GetEventTypesFromGroupsResponse = RouterOutputs["viewer"]["eventTypes"]["getEventTypesFromGroup"];

type InfiniteEventTypeGroup = GetUserEventGroupsResponse["eventTypeGroups"][number];
type InfiniteEventType = GetEventTypesFromGroupsResponse["eventTypes"][number];

type EventTypeGroups = RouterOutputs["viewer"]["eventTypes"]["getByViewer"]["eventTypeGroups"];

type EventTypeGroup = EventTypeGroups[number];
type EventType = EventTypeGroup["eventTypes"][number];

const LIMIT = 10;

interface SearchContextType {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  debouncedSearchTerm: string;
}

const SearchContextInternal: React.Context<SearchContextType | undefined> = createContext<
  SearchContextType | undefined
>(undefined);

const useSearchContext = (): SearchContextType => {
  const context = useContext(SearchContextInternal);
  if (!context) {
    throw new Error("useSearchContext must be used within SearchProvider");
  }
  return context;
};

interface InfiniteEventTypeListProps {
  group: InfiniteEventTypeGroup;
  readOnly: boolean;
  bookerUrl: string | null;
  pages:
    | {
        nextCursor: number | null | undefined;
        eventTypes: InfiniteEventType[];
      }[]
    | undefined;
  lockedByOrg?: boolean;
  isPending?: boolean;
  debouncedSearchTerm?: string;
}

interface InfiniteTeamsTabProps {
  activeEventTypeGroup: InfiniteEventTypeGroup;
}

const querySchema = z.object({
  teamId: z.nullable(z.coerce.number()).optional().default(null),
});

const InfiniteTeamsTab: FC<InfiniteTeamsTabProps> = (props: InfiniteTeamsTabProps) => {
  const { activeEventTypeGroup } = props;
  const { debouncedSearchTerm } = useSearchContext();
  const { t } = useLocale();

  const query = trpc.viewer.eventTypes.getEventTypesFromGroup.useInfiniteQuery(
    {
      limit: LIMIT,
      searchQuery: debouncedSearchTerm,
      group: {
        teamId: activeEventTypeGroup?.teamId,
        parentId: activeEventTypeGroup?.parentId,
      },
    },
    {
      refetchOnWindowFocus: true,
      refetchOnMount: true,
      staleTime: 0,
      getNextPageParam: (lastPage: { nextCursor: number | null | undefined }) => lastPage.nextCursor,
    }
  );

  const buttonInView = useInViewObserver(() => {
    if (!query.isFetching && query.hasNextPage && query.status === "success") {
      query.fetchNextPage();
    }
  }, null);

  return (
    <div>
      {!!activeEventTypeGroup && (
        <InfiniteEventTypeList
          pages={query?.data?.pages}
          group={activeEventTypeGroup}
          bookerUrl={activeEventTypeGroup.bookerUrl}
          readOnly={activeEventTypeGroup.metadata.readOnly}
          isPending={query.isPending}
          debouncedSearchTerm={debouncedSearchTerm}
        />
      )}
      {(query.data?.pages?.[0]?.eventTypes?.length ?? 0) > 0 && query.hasNextPage && (
        <div className="p-4 text-center text-muted-foreground text-sm" ref={buttonInView.ref}>
          <Button
            color="minimal"
            loading={query.isFetchingNextPage}
            onClick={(): void => {
              query.fetchNextPage();
            }}>
            {t("load_more_results")}
          </Button>
        </div>
      )}
    </div>
  );
};

function firstLocationLabel(locations: unknown, t: TFunction): string | null {
  if (!Array.isArray(locations) || locations.length === 0) return null;
  const first: unknown = locations[0];
  if (typeof first !== "object" || first === null) return null;
  const address = "address" in first && typeof first.address === "string" ? first.address : "";
  const type = "type" in first && typeof first.type === "string" ? first.type : "";
  const label = address || (type ? getHumanReadableLocationValue(type, t) : "");
  if (!label) return null;
  return locations.length > 1 ? `${label} +${locations.length - 1}` : label;
}

const Item = ({
  type,
  group,
  readOnly,
}: {
  type: EventType | InfiniteEventType;
  group: EventTypeGroup | InfiniteEventTypeGroup;
  readOnly: boolean;
}): JSX.Element => {
  const { t } = useLocale();
  const isManagedEventType = type.schedulingType === SchedulingType.MANAGED;
  const isRoundRobinOrCollective =
    type.schedulingType === SchedulingType.ROUND_ROBIN || type.schedulingType === SchedulingType.COLLECTIVE;
  const isCurrentUserHost = "isCurrentUserHost" in type && type.isCurrentUserHost;
  const showAssignedBadge = isRoundRobinOrCollective && isCurrentUserHost;
  const isVisible = isManagedEventType || !type.hidden;
  const displayPrice = type.metadata?.displayPrice;
  const galleryPhotos = type.metadata?.galleryPhotos;
  const durations = type.metadata?.multipleDuration?.length ? type.metadata.multipleDuration : [type.length];
  const locationText = "locations" in type ? firstLocationLabel(type.locations, t) : null;
  const recurring = parseRecurringEvent(type.recurringEvent);

  const body = (
    <>
      <span className="flex flex-wrap items-center gap-2 font-medium text-foreground">
        <span className="break-words" data-testid={`event-type-title-${type.id}`}>
          {type.title}
        </span>
        <DiscountChip price={displayPrice} withIcon />
        {!isManagedEventType && type.hidden && (
          <span className="font-normal text-muted-foreground text-sm sm:hidden">{t("hidden")}</span>
        )}
        {readOnly && (
          <Badge variant="gray" data-testid="readonly-badge">
            {t("readonly")}
          </Badge>
        )}
        {showAssignedBadge && (
          <Tooltip content={t("you_are_assigned_to_this_event")}>
            <Badge variant="gray" data-testid="assigned-badge">
              {t("assigned")}
            </Badge>
          </Tooltip>
        )}
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-sm">
        {group.profile.slug && !isManagedEventType ? (
          <span className="font-mono text-xs" data-testid={`event-type-slug-${type.id}`}>
            {`/${buildEventTypePublicPath({
              profileSlug: group.profile.slug,
              eventSlug: type.slug,
              isTeam: Boolean(group.teamId || group.profile.slug.startsWith("team/")),
            })}`}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 tabular-nums">
          <ClockIcon className="size-3.5" />
          {durations.join(" / ")} {t("minute_timeUnit")}
        </span>
        {locationText && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPinIcon className="size-3.5 shrink-0" />
            <span className="truncate">{locationText}</span>
          </span>
        )}
        {recurring?.count ? (
          <span className="inline-flex items-center gap-1">
            <RepeatIcon className="size-3.5" />
            {t("recurring")}
          </span>
        ) : null}
        {type.requiresConfirmation && (
          <span className="inline-flex items-center gap-1">
            <UserCheckIcon className="size-3.5" />
            {t("requires_confirmation")}
          </span>
        )}
        {isRoundRobinOrCollective && (
          <span className="inline-flex items-center gap-1">
            <UsersIcon className="size-3.5" />
            {type.schedulingType === SchedulingType.ROUND_ROBIN ? t("round_robin") : t("collective")}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className="flex min-w-0 flex-1 items-center gap-4 pr-4 text-sm">
      <span
        aria-hidden
        className={classNames(
          "h-9 w-1 shrink-0 rounded-full transition-colors duration-300",
          isVisible ? "bg-foreground" : "bg-border"
        )}
      />
      {galleryPhotos && galleryPhotos.length > 0 && (
        <ServiceCoverThumbnail
          photos={galleryPhotos}
          serviceTitle={type.title}
          className="!h-12 !w-16 sm:!h-14 sm:!w-[72px]"
        />
      )}
      {readOnly ? (
        <div className="min-w-0 flex-1">{body}</div>
      ) : (
        <Link href={`/event-types/${type.id}?tabName=setup`} title={type.title} className="min-w-0 flex-1">
          {body}
        </Link>
      )}
      <PriceTag price={displayPrice} className="hidden sm:flex" />
    </div>
  );
};

const MemoizedItem = memo(Item);

export const InfiniteEventTypeList = ({
  group,
  readOnly,
  pages,
  bookerUrl,
  lockedByOrg,
  isPending,
  debouncedSearchTerm,
}: InfiniteEventTypeListProps): JSX.Element => {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { copyToClipboard } = useCopy();
  const [parent] = useAutoAnimate<HTMLUListElement>();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteDialogTypeId, setDeleteDialogTypeId] = useState(0);
  const [deleteDialogTypeSchedulingType, setDeleteDialogSchedulingType] = useState<SchedulingType | null>(
    null
  );
  const [privateLinkCopyIndices, setPrivateLinkCopyIndices] = useState<Record<string, number>>({});

  const utils = trpc.useUtils();
  const mutation = trpc.viewer.loggedInViewerRouter.eventTypeOrder.useMutation({
    onError: async (err) => {
      console.error(err.message);
      showToast(err.message || t("something_went_wrong"), "error");
      await utils.viewer.eventTypes.getEventTypesFromGroup.invalidate();
    },
  });

  const setHiddenMutation = trpc.viewer.eventTypesHeavy.update.useMutation({
    onMutate: async (data: { id: number; hidden?: boolean }) => {
      await utils.viewer.eventTypes.getEventTypesFromGroup.cancel();
      const previousValue = utils.viewer.eventTypes.getEventTypesFromGroup.getInfiniteData({
        limit: LIMIT,
        searchQuery: debouncedSearchTerm,
        group: { teamId: group?.teamId, parentId: group?.parentId },
      });

      if (previousValue) {
        await utils.viewer.eventTypes.getEventTypesFromGroup.setInfiniteData(
          {
            limit: LIMIT,
            searchQuery: debouncedSearchTerm,
            group: { teamId: group?.teamId, parentId: group?.parentId },
          },
          (oldData) => {
            if (!oldData) {
              return {
                pages: [],
                pageParams: [],
              };
            }
            return {
              ...oldData,
              pages: oldData.pages.map((page) => ({
                ...page,
                eventTypes: page.eventTypes.map((eventType) =>
                  eventType.id === data.id ? { ...eventType, hidden: !eventType.hidden } : eventType
                ),
              })),
            };
          }
        );
      }

      return { previousValue };
    },
    onError: async (err, _, context) => {
      if (context?.previousValue) {
        utils.viewer.eventTypes.getEventTypesFromGroup.setInfiniteData(
          {
            limit: LIMIT,
            searchQuery: debouncedSearchTerm,
            group: { teamId: group?.teamId, parentId: group?.parentId },
          },
          () => context.previousValue
        );
      }
      console.error(err.message);
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  async function moveEventType(index: number, increment: 1 | -1): Promise<void> {
    if (!pages) return;
    const newOrder = pages;
    const pageNo = Math.floor(index / LIMIT);

    const currentPositionEventType = newOrder[pageNo].eventTypes[index % LIMIT];

    const newPageNo =
      increment === -1
        ? pageNo > 0 && index % LIMIT === 0
          ? pageNo - 1
          : pageNo
        : index % LIMIT === LIMIT - 1
          ? pageNo + 1
          : pageNo;

    const newIdx = (index + increment) % LIMIT;
    const newPositionEventType = newOrder[newPageNo].eventTypes[newIdx];

    newOrder[pageNo].eventTypes[index % LIMIT] = newPositionEventType;
    newOrder[newPageNo].eventTypes[newIdx] = currentPositionEventType;

    await utils.viewer.eventTypes.getEventTypesFromGroup.cancel();
    const previousValue = utils.viewer.eventTypes.getEventTypesFromGroup.getInfiniteData({
      limit: LIMIT,
      searchQuery: debouncedSearchTerm,
      group: { teamId: group?.teamId, parentId: group?.parentId },
    });

    if (previousValue) {
      utils.viewer.eventTypes.getEventTypesFromGroup.setInfiniteData(
        {
          limit: LIMIT,
          searchQuery: debouncedSearchTerm,
          group: { teamId: group?.teamId, parentId: group?.parentId },
        },
        (data) => {
          if (!data) return { pages: [], pageParams: [] };

          return {
            ...data,
            pages: newOrder.map((page) => ({
              ...page,
              nextCursor: page.nextCursor ?? undefined,
            })),
          };
        }
      );
    }

    mutation.mutate({
      ids: newOrder.flatMap((page) => page.eventTypes.map((type) => type.id)),
    });
  }

  async function deleteEventTypeHandler(id: number): Promise<void> {
    const payload = { id };
    deleteMutation.mutate(payload);
  }

  // inject selection data into url for correct router history
  const openDuplicateModal = (eventType: InfiniteEventType, group: InfiniteEventTypeGroup): void => {
    const newSearchParams = new URLSearchParams(searchParams?.toString() ?? undefined);
    function setParamsIfDefined(key: string, value: string | number | boolean | null | undefined) {
      if (value) newSearchParams.set(key, value.toString());
      if (value === null) newSearchParams.delete(key);
    }
    setParamsIfDefined("dialog", "duplicate");
    setParamsIfDefined("title", eventType.title);
    setParamsIfDefined("description", eventType.description);
    setParamsIfDefined("slug", eventType.slug);
    setParamsIfDefined("id", eventType.id);
    setParamsIfDefined("length", eventType.length);
    setParamsIfDefined("pageSlug", group.profile.slug);
    router.push(`${pathname}?${newSearchParams.toString()}`);
  };

  const deleteMutation = trpc.viewer.eventTypes.delete.useMutation({
    onSuccess: () => {
      showToast(t("event_type_deleted_successfully"), "success");
      setDeleteDialogOpen(false);
    },
    onMutate: async ({ id }) => {
      await utils.viewer.eventTypes.getEventTypesFromGroup.cancel();
      const previousValue = utils.viewer.eventTypes.getEventTypesFromGroup.getInfiniteData({
        limit: LIMIT,
        searchQuery: debouncedSearchTerm,
        group: { teamId: group?.teamId, parentId: group?.parentId },
      });

      if (previousValue) {
        await utils.viewer.eventTypes.getEventTypesFromGroup.setInfiniteData(
          {
            limit: LIMIT,
            searchQuery: debouncedSearchTerm,
            group: { teamId: group?.teamId, parentId: group?.parentId },
          },
          (data) => {
            if (!data) {
              return {
                pages: [],
                pageParams: [],
              };
            }
            return {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                eventTypes: page.eventTypes.filter((type) => type.id !== id),
              })),
            };
          }
        );
      }

      return { previousValue };
    },
    onError: (err, _, context) => {
      if (context?.previousValue) {
        utils.viewer.eventTypes.getEventTypesFromGroup.setInfiniteData(
          {
            limit: LIMIT,
            searchQuery: debouncedSearchTerm,
            group: { teamId: group?.teamId, parentId: group?.parentId },
          },
          context.previousValue
        );
      }
      if (err instanceof HttpError) {
        const message = `${err.statusCode}: ${err.message}`;
        showToast(message, "error");
        setDeleteDialogOpen(false);
      } else if (err instanceof TRPCClientError) {
        showToast(err.message, "error");
      }
    },
  });

  const [isNativeShare, setNativeShare] = useState(true);

  useEffect(() => {
    if (!navigator.share) {
      setNativeShare(false);
    }
  }, []);

  if (!pages?.[0]?.eventTypes?.length) {
    if (isPending) return <InfiniteSkeletonLoader />;

    return group.teamId ? (
      <EmptyEventTypeList group={group} searchTerm={debouncedSearchTerm} />
    ) : !group.profile.eventTypesLockedByOrg ? (
      <CreateFirstEventTypeView slug={group.profile.slug ?? ""} searchTerm={debouncedSearchTerm} />
    ) : (
      <></>
    );
  }

  const firstItem = pages?.[0]?.eventTypes[0];
  const lastItem = pages?.[pages.length - 1]?.eventTypes[pages?.[pages.length - 1].eventTypes.length - 1];
  const isManagedEventPrefix = () => {
    return deleteDialogTypeSchedulingType === SchedulingType.MANAGED ? "_managed" : "";
  };

  const userTimezone = extractHostTimezone({
    userId: firstItem.userId,
    teamId: firstItem?.teamId,
    hosts: firstItem?.hosts,
    owner: firstItem?.owner,
    team: firstItem?.team,
  });

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card">
      <ul ref={parent} className="static! w-full divide-y divide-[var(--hairline)]" data-testid="event-types">
        {pages.map((page, pageIdx) => {
          return page?.eventTypes?.map((type, index) => {
            const isTeamGroup = Boolean(group.teamId || group.profile.slug?.startsWith("team/"));
            const embedLink = buildEventTypePublicPath({
              profileSlug: group.profile.slug ?? "",
              eventSlug: type.slug,
              isTeam: isTeamGroup,
            });
            const rondevuLink = `${bookerUrl}/${embedLink}`;

            const activeHashedLinks = type.hashedLink ? filterActiveLinks(type.hashedLink, userTimezone) : [];

            // Ensure index is within bounds for active links
            const currentIndex = privateLinkCopyIndices[type.slug] ?? 0;
            const safeIndex = activeHashedLinks.length > 0 ? currentIndex % activeHashedLinks.length : 0;

            const isPrivateURLEnabled =
              activeHashedLinks.length > 0 ? activeHashedLinks[safeIndex]?.link : "";
            const placeholderHashedLink = `${bookerUrl}/d/${isPrivateURLEnabled}/${type.slug}`;

            const isManagedEventType = type.schedulingType === SchedulingType.MANAGED;
            const isChildrenManagedEventType =
              type.metadata?.managedEventConfig !== undefined &&
              type.schedulingType !== SchedulingType.MANAGED;
            return (
              <li key={type.id}>
                <div className="flex w-full items-center justify-between transition-colors duration-150 hover:bg-accent">
                  <div className="group flex w-full max-w-full items-center justify-between overflow-hidden px-4 py-4 sm:px-6">
                    <MemoizedItem type={type} group={group} readOnly={readOnly} />
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      {!!type.teamId && !isManagedEventType && (
                        <UserAvatarGroup
                          size="sm"
                          truncateAfter={4}
                          hideTruncatedAvatarsCount={true}
                          users={type?.users ?? []}
                        />
                      )}
                      {isManagedEventType && type?.children && type.children?.length > 0 && (
                        <UserAvatarGroup
                          size="sm"
                          truncateAfter={4}
                          hideTruncatedAvatarsCount={true}
                          users={type?.children.flatMap((ch) => ch.users) ?? []}
                        />
                      )}
                      {!isManagedEventType && (
                        <Tooltip
                          content={type.hidden ? t("show_eventtype_on_profile") : t("hide_from_profile")}>
                          <div className="self-center p-2">
                            <Switch
                              name="Hidden"
                              aria-label={
                                type.hidden ? t("show_eventtype_on_profile") : t("hide_from_profile")
                              }
                              disabled={lockedByOrg}
                              checked={!type.hidden}
                              onCheckedChange={() => {
                                setHiddenMutation.mutate({
                                  id: type.id,
                                  hidden: !type.hidden,
                                });
                              }}
                            />
                          </div>
                        </Tooltip>
                      )}
                      {!isManagedEventType && (
                        <Tooltip content={t("copy_link")}>
                          <Button
                            type="button"
                            variant="icon"
                            color="minimal"
                            StartIcon="link"
                            aria-label={t("copy_link")}
                            onClick={() => {
                              showToast(t("link_copied"), "success");
                              copyToClipboard(rondevuLink);
                            }}
                          />
                        </Tooltip>
                      )}
                      <Dropdown modal={false}>
                        <DropdownMenuTrigger asChild data-testid={`event-type-options-${type.id}`}>
                          <Button
                            type="button"
                            variant="icon"
                            color="minimal"
                            StartIcon="ellipsis"
                            aria-label={t("book_event_type_actions", { title: type.title })}
                          />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {!readOnly && (
                            <DropdownMenuItem>
                              <DropdownItem
                                type="button"
                                data-testid={`event-type-edit-${type.id}`}
                                StartIcon="pencil"
                                onClick={() => router.push(`/event-types/${type.id}`)}>
                                {t("edit")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {!(firstItem && firstItem.id === type.id) && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                type="button"
                                StartIcon="arrow-up"
                                onClick={() => moveEventType(LIMIT * pageIdx + index, -1)}>
                                {t("move_up")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {!(lastItem && lastItem.id === type.id) && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                type="button"
                                StartIcon="arrow-down"
                                onClick={() => moveEventType(LIMIT * pageIdx + index, 1)}>
                                {t("move_down")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {!isManagedEventType && (
                            <>
                              <DropdownMenuItem className="outline-none">
                                <DropdownItem
                                  data-testid="preview-link-button"
                                  href={rondevuLink}
                                  target="_blank"
                                  StartIcon="external-link"
                                  className="w-full rounded-none">
                                  {t("preview")}
                                </DropdownItem>
                              </DropdownMenuItem>
                              <DropdownMenuItem className="outline-none">
                                <DropdownItem
                                  type="button"
                                  StartIcon="link"
                                  onClick={() => {
                                    showToast(t("link_copied"), "success");
                                    copyToClipboard(rondevuLink);
                                  }}>
                                  {t("copy_link")}
                                </DropdownItem>
                              </DropdownMenuItem>
                              {isPrivateURLEnabled && (
                                <DropdownMenuItem className="outline-none">
                                  <DropdownItem
                                    type="button"
                                    StartIcon="venetian-mask"
                                    onClick={() => {
                                      showToast(t("private_link_copied"), "success");
                                      copyToClipboard(placeholderHashedLink);
                                      setPrivateLinkCopyIndices((prev) => {
                                        const prevIndex = prev[type.slug] ?? 0;
                                        const nextIndex = (prevIndex + 1) % activeHashedLinks.length;
                                        return {
                                          ...prev,
                                          [type.slug]: nextIndex,
                                        };
                                      });
                                    }}>
                                    {t("copy_private_link_to_event")}
                                  </DropdownItem>
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                          {/* readonly is only set when we are on a team - if we are on a user event type null will be the value. */}
                          {!readOnly && !isManagedEventType && !isChildrenManagedEventType && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                type="button"
                                data-testid={`event-type-duplicate-${type.id}`}
                                StartIcon="copy"
                                onClick={() => openDuplicateModal(type, group)}>
                                {t("duplicate")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {!isManagedEventType && (
                            <DropdownMenuItem className="outline-none">
                              <EventTypeEmbedButton
                                namespace={type.slug}
                                as={DropdownItem}
                                type="button"
                                StartIcon="code"
                                className="w-full rounded-none"
                                embedUrl={encodeURIComponent(embedLink)}
                                eventId={type.id}>
                                {t("embed")}
                              </EventTypeEmbedButton>
                            </DropdownMenuItem>
                          )}
                          {!readOnly && !isChildrenManagedEventType && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem>
                                <DropdownItem
                                  color="destructive"
                                  onClick={() => {
                                    setDeleteDialogOpen(true);
                                    setDeleteDialogTypeId(type.id);
                                    setDeleteDialogSchedulingType(type.schedulingType);
                                  }}
                                  StartIcon="trash"
                                  className="w-full rounded-t-none">
                                  {t("delete")}
                                </DropdownItem>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </Dropdown>
                    </div>
                  </div>
                  <div className="mx-5 flex min-w-9 sm:hidden">
                    <Dropdown>
                      <DropdownMenuTrigger asChild data-testid={`event-type-options-${type.id}`}>
                        <Button type="button" variant="icon" color="minimal" StartIcon="ellipsis" />
                      </DropdownMenuTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuContent>
                          {!isManagedEventType && (
                            <>
                              <DropdownMenuItem className="outline-none">
                                <DropdownItem
                                  href={rondevuLink}
                                  target="_blank"
                                  StartIcon="external-link"
                                  className="w-full rounded-none">
                                  {t("preview")}
                                </DropdownItem>
                              </DropdownMenuItem>
                              <DropdownMenuItem className="outline-none">
                                <DropdownItem
                                  data-testid={`event-type-duplicate-${type.id}`}
                                  onClick={() => {
                                    navigator.clipboard.writeText(rondevuLink);
                                    showToast(t("link_copied"), "success");
                                  }}
                                  StartIcon="clipboard"
                                  className="w-full rounded-none text-left">
                                  {t("copy_link")}
                                </DropdownItem>
                              </DropdownMenuItem>
                            </>
                          )}
                          {isNativeShare ? (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                data-testid={`event-type-duplicate-${type.id}`}
                                onClick={() => {
                                  navigator
                                    .share({
                                      title: t("share"),
                                      text: t("share_event", {
                                        appName: APP_NAME,
                                      }),
                                      url: rondevuLink,
                                    })
                                    .then(() => showToast(t("link_shared"), "success"))
                                    .catch(() => showToast(t("failed"), "error"));
                                }}
                                StartIcon="upload"
                                className="w-full rounded-none">
                                {t("share")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          ) : null}
                          {!readOnly && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                onClick={() => router.push(`/event-types/${type.id}`)}
                                StartIcon="pencil"
                                className="w-full rounded-none">
                                {t("edit")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {!readOnly && !isManagedEventType && !isChildrenManagedEventType && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                onClick={() => openDuplicateModal(type, group)}
                                StartIcon="copy"
                                data-testid={`event-type-duplicate-${type.id}`}>
                                {t("duplicate")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          {/* readonly is only set when we are on a team - if we are on a user event type null will be the value. */}
                          {!readOnly && !isChildrenManagedEventType && (
                            <DropdownMenuItem className="outline-none">
                              <DropdownItem
                                color="destructive"
                                onClick={() => {
                                  setDeleteDialogOpen(true);
                                  setDeleteDialogTypeId(type.id);
                                  setDeleteDialogSchedulingType(type.schedulingType);
                                }}
                                StartIcon="trash"
                                className="w-full rounded-t-none">
                                {t("delete")}
                              </DropdownItem>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          {!isManagedEventType && (
                            <div className="flex h-9 cursor-pointer flex-row items-center justify-between rounded-b-lg px-4 py-2 transition-colors hover:bg-accent">
                              <Skeleton
                                as={Label}
                                htmlFor="hiddenSwitch"
                                className="mt-2 inline cursor-pointer self-center pr-2">
                                {type.hidden ? t("show_eventtype_on_profile") : t("hide_from_profile")}
                              </Skeleton>
                              <Switch
                                id="hiddenSwitch"
                                name="Hidden"
                                checked={!type.hidden}
                                onCheckedChange={() => {
                                  setHiddenMutation.mutate({
                                    id: type.id,
                                    hidden: !type.hidden,
                                  });
                                }}
                              />
                            </div>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenuPortal>
                    </Dropdown>
                  </div>
                </div>
              </li>
            );
          });
        })}
      </ul>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <ConfirmationDialogContent
          variety="danger"
          title={t(`delete${isManagedEventPrefix()}_event_type`)}
          confirmBtnText={t(`confirm_delete_event_type`)}
          loadingText={t(`confirm_delete_event_type`)}
          isPending={deleteMutation.isPending}
          onConfirm={(e) => {
            e.preventDefault();
            deleteEventTypeHandler(deleteDialogTypeId);
          }}>
          <p className="mt-5">
            {deleteDialogTypeSchedulingType === SchedulingType.MANAGED ? (
              <ul className="ml-4 list-disc">
                <li>{t("delete_managed_event_type_description_1")}</li>
                <li>{t("delete_managed_event_type_description_2")}</li>
              </ul>
            ) : (
              t("delete_event_type_description")
            )}
          </p>
        </ConfirmationDialogContent>
      </Dialog>
    </div>
  );
};

const CreateFirstEventTypeView = ({ slug, searchTerm }: { slug: string; searchTerm?: string }) => {
  const { t } = useLocale();

  return (
    <PanelEmptyState
      variant={searchTerm ? "no-results" : "first-use"}
      sketch={searchTerm ? "search" : "services"}
      title={searchTerm ? t("no_result_found_for", { searchTerm }) : t("panel_empty_services_title")}
      description={t("panel_empty_services_desc")}
      className="mb-16"
      primaryAction={
        <Button href={`?dialog=new&eventPage=${slug}`} variant="button">
          {t("panel_empty_services_cta")}
        </Button>
      }
    />
  );
};

const CTA = ({ profileOptions }: { profileOptions: ProfileOption[] }) => {
  const { t } = useLocale();
  const { searchTerm, setSearchTerm } = useSearchContext();
  const searchParams = useSearchParams();

  if (!profileOptions.length) return null;

  const teamIdParam = searchParams?.get("teamId");
  const activeTeamId = teamIdParam ? Number(teamIdParam) : null;
  const activeProfile =
    (activeTeamId && Number.isInteger(activeTeamId)
      ? profileOptions.find((profile) => profile.teamId === activeTeamId)
      : profileOptions.find((profile) => !profile.teamId)) ?? profileOptions[0];
  const newHref = activeProfile?.teamId
    ? `?dialog=new&eventPage=${activeProfile.slug ?? ""}&teamId=${activeProfile.teamId}`
    : `?dialog=new&eventPage=${activeProfile?.slug ?? ""}`;

  return (
    <div className="flex items-center gap-4">
      <TextField
        className="max-w-64"
        addOnLeading={<SearchIcon className="size-4 text-muted-foreground" />}
        containerClassName="max-w-64 focus:ring-offset-0! *:mb-0"
        type="search"
        value={searchTerm}
        autoComplete="false"
        onChange={(e) => {
          setSearchTerm(e.target.value);
        }}
        placeholder={t("search")}
      />
      <Button data-testid="new-event-type" href={newHref}>
        {t("new")}
      </Button>
      <CreateEventTypeDialog profileOptions={profileOptions} />
    </div>
  );
};

const EmptyEventTypeList = ({
  group,
  searchTerm,
}: {
  group: EventTypeGroup | InfiniteEventTypeGroup;
  searchTerm?: string;
}) => {
  const { t } = useLocale();
  return (
    <PanelEmptyState
      variant={searchTerm ? "no-results" : "first-use"}
      sketch={searchTerm ? "search" : "services"}
      title={searchTerm ? t("no_result_found_for", { searchTerm }) : t("team_no_event_types")}
      description={t("new_team_event_type_description")}
      className="mb-16"
      primaryAction={
        <Button href={`?dialog=new&eventPage=${group.profile.slug}&teamId=${group.teamId}`} variant="button">
          {t("panel_empty_services_cta")}
        </Button>
      }
    />
  );
};

const InfiniteScrollMain = ({
  eventTypeGroups,
  profiles,
}: {
  eventTypeGroups: GetUserEventGroupsResponse["eventTypeGroups"];
  profiles: GetUserEventGroupsResponse["profiles"];
}) => {
  const searchParams = useSearchParams();
  const { data } = useTypedQuery(querySchema);
  const activeEventTypeGroup =
    eventTypeGroups.find((item) => item.teamId === data.teamId) ?? eventTypeGroups[0];

  const scopedGroups =
    activeEventTypeGroup?.teamId != null
      ? eventTypeGroups.filter((item) => item.teamId !== null)
      : eventTypeGroups.filter((item) => item.teamId === null);

  const tabs = scopedGroups.map((item) => ({
    name: item.profile.name ?? "",
    href: item.teamId ? `/event-types?teamId=${item.teamId}` : "/event-types?scope=personal",
    avatar: item.profile.image,
    "data-testid": item.profile.name ?? "",
    matchFullPath: true,
    isActive: item.teamId === activeEventTypeGroup?.teamId,
  }));

  return (
    <>
      {scopedGroups.length > 1 && <HorizontalTabs tabs={tabs} />}
      {scopedGroups.length >= 1 && activeEventTypeGroup && (
        <InfiniteTeamsTab activeEventTypeGroup={activeEventTypeGroup} />
      )}
      {scopedGroups.length === 0 && <CreateFirstEventTypeView slug={profiles[0]?.slug ?? ""} />}
      <EventTypeEmbedDialog />
      {searchParams?.get("dialog") === "duplicate" && <DuplicateDialog />}
    </>
  );
};

type Props = {
  userEventGroupsData: GetUserEventGroupsResponse;
  user: {
    id: number;
    completedOnboarding?: boolean;
  } | null;
};

export const EventTypesCTA = ({ userEventGroupsData }: Omit<Props, "user">) => {
  const profileOptions =
    userEventGroupsData.profiles
      ?.filter((profile) => !profile.readOnly)
      ?.filter((profile) => !profile.eventTypesLockedByOrg)
      ?.filter((profile) => {
        // For personal profiles (teamId is null), always allow creation
        if (!profile.teamId) {
          return true;
        }

        // For team profiles, check if user has eventType.create permission
        // This will be populated by the server-side PBAC check
        // Fallback to role-based check (admin/owner) if canCreateEventTypes is not set
        if (profile.canCreateEventTypes !== undefined) {
          return profile.canCreateEventTypes;
        }

        // Fallback: allow admin and owner roles
        return (
          profile.membershipRole === MembershipRole.ADMIN || profile.membershipRole === MembershipRole.OWNER
        );
      })
      ?.map((profile) => {
        const permissions = profile.teamId
          ? userEventGroupsData.teamPermissions[profile.teamId]
          : {
              // always can create eventType on personal level
              canCreateEventType: true,
            };

        return {
          teamId: profile.teamId,
          label: profile.name || profile.slug,
          image: profile.image,
          membershipRole: profile.membershipRole,
          slug: profile.slug,
          permissions,
        };
      }) ?? [];

  return <CTA profileOptions={profileOptions} />;
};

const EventTypesPage = ({ userEventGroupsData, user }: Props) => {
  const router = useRouter();

  useEffect(() => {
    /**
     * During signup, if the account already exists, we redirect the user to /event-types instead of onboarding.
     * Adding this redirection logic here as well to ensure the user is redirected to the correct redirectUrl.
     */
    const redirectUrl = localStorage.getItem("onBoardingRedirect");
    localStorage.removeItem("onBoardingRedirect");
    if (redirectUrl) {
      router.push(redirectUrl);
    }
  }, [router]);

  return (
    <InfiniteScrollMain
      profiles={userEventGroupsData.profiles}
      eventTypeGroups={userEventGroupsData.eventTypeGroups}
    />
  );
};

export const SearchContext: React.Context<SearchContextType | undefined> = SearchContextInternal;

export default EventTypesPage;
