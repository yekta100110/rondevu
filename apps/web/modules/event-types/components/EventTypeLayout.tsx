import { LoaderIcon } from "@coss/ui/icons";
import type { EventTypeSetupProps, FormValues } from "@rondevu/features/eventtypes/lib/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { SchedulingType } from "@rondevu/prisma/enums";
import classNames from "@rondevu/ui/classNames";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import {
  Dropdown,
  DropdownItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@rondevu/ui/components/dropdown";
import { Label, Switch } from "@rondevu/ui/components/form";
import type { VerticalTabItemProps } from "@rondevu/ui/components/navigation";
import { HorizontalTabs } from "@rondevu/ui/components/navigation";
import { Skeleton } from "@rondevu/ui/components/skeleton";
import { showToast } from "@rondevu/ui/components/toast";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import {
  EventTypeEmbedButton,
  EventTypeEmbedDialog,
} from "@rondevu/web/modules/embed/components/EventTypeEmbed";
import WebShell from "@rondevu/web/modules/shell/Shell";
import { Suspense, useMemo, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Shell as PlatformShell } from "../../../../../packages/platform/atoms/src/components/ui/shell";
import { buildEventTypePublicPath, buildEventTypePublicUrl } from "../lib/buildEventTypePublicUrl";
import { DeleteDialog } from "./dialogs/DeleteDialog";

type Props = {
  children: React.ReactNode;
  eventType: EventTypeSetupProps["eventType"];
  currentUserMembership: EventTypeSetupProps["currentUserMembership"];
  team: EventTypeSetupProps["team"];
  disableBorder?: boolean;
  formMethods: UseFormReturn<FormValues>;
  isUpdateMutationLoading?: boolean;
  isUserOrganizationAdmin: boolean;
  bookerUrl: string;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
  isPlatform?: boolean;
  tabsNavigation: VerticalTabItemProps[];
  allowDelete?: boolean;
  saveButtonRef?: React.RefObject<HTMLButtonElement>;
};

function EventTypeSingleLayout({
  children,
  eventType,
  currentUserMembership,
  team,
  disableBorder,
  isUpdateMutationLoading,
  formMethods,
  isUserOrganizationAdmin,
  bookerUrl,
  onDelete,
  isDeleting,
  isPlatform,
  tabsNavigation,
  allowDelete = true,
  saveButtonRef,
}: Props) {
  const { t } = useLocale();
  const eventTypesLockedByOrg = eventType.team?.parent?.organizationSettings?.lockEventTypeCreationForUsers;

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const hasPermsToDelete =
    currentUserMembership?.role !== "MEMBER" ||
    !currentUserMembership ||
    formMethods.getValues("schedulingType") === SchedulingType.MANAGED ||
    isUserOrganizationAdmin;

  const isManagedEventType = false;
  const isChildrenManagedEventType = false;
  const EventTypeTabs = tabsNavigation;
  const profileSlug = team ? team.slug : (formMethods.getValues("users")?.[0]?.username ?? "");
  const permalink = buildEventTypePublicUrl({
    bookerUrl,
    profileSlug,
    eventSlug: eventType.slug,
    isTeam: Boolean(team && !team.parentId),
  });

  const embedLink = buildEventTypePublicPath({
    profileSlug,
    eventSlug: formMethods.getValues("slug"),
    isTeam: Boolean(team),
  });
  const isManagedEvent = formMethods.getValues("schedulingType") === SchedulingType.MANAGED ? "_managed" : "";

  const [Shell] = useMemo(() => {
    return isPlatform ? [PlatformShell] : [WebShell];
  }, [isPlatform]);
  const teamId = eventType.team?.id;

  const permalinkLabel = permalink.replace(/^https?:\/\//, "");
  const isHidden = formMethods.watch("hidden");

  return (
    <Shell
      backPath={teamId ? `/event-types?teamId=${teamId}` : "/event-types"}
      title={`${eventType.title} | ${t("event_type")}`}
      heading={
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-semibold tracking-tight">{eventType.title}</span>
          {eventType.team && (
            <Badge className="text-xs" variant="gray" startIcon="users">
              {eventType.team.name}
            </Badge>
          )}
        </div>
      }
      subtitle={<span className="font-mono text-xs">{permalinkLabel}</span>}
      CTA={
        <div className="flex items-center justify-end gap-2">
          {!formMethods.getValues("metadata")?.managedEventConfig && (
            <Tooltip
              sideOffset={4}
              content={isHidden ? t("show_eventtype_on_profile") : t("hide_from_profile")}
              side="bottom">
              <div className="hidden items-center gap-2 lg:flex">
                {isHidden && (
                  <Label htmlFor="hiddenSwitch" className="mb-0 cursor-pointer text-muted-foreground text-sm">
                    {t("hidden")}
                  </Label>
                )}
                <Switch
                  id="hiddenSwitch"
                  disabled={eventTypesLockedByOrg}
                  checked={!isHidden}
                  onCheckedChange={(e) => {
                    formMethods.setValue("hidden", !e, { shouldDirty: true });
                  }}
                />
              </div>
            </Tooltip>
          )}

          {!isManagedEventType && !isPlatform && (
            <Button
              color="secondary"
              data-testid="preview-button"
              target="_blank"
              href={permalink}
              rel="noreferrer"
              className="hidden lg:inline-flex">
              {t("preview")}
            </Button>
          )}

          <Dropdown>
            <DropdownMenuTrigger asChild>
              <Button
                StartIcon="ellipsis"
                variant="icon"
                color="minimal"
                aria-label={t("book_event_type_actions", { title: eventType.title })}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" style={{ minWidth: "200px" }}>
              <DropdownMenuItem className="focus:ring-muted lg:hidden">
                <DropdownItem
                  target="_blank"
                  type="button"
                  StartIcon="external-link"
                  href={permalink}
                  rel="noreferrer">
                  {t("preview")}
                </DropdownItem>
              </DropdownMenuItem>
              <DropdownMenuItem className="focus:ring-muted">
                <DropdownItem
                  type="button"
                  StartIcon="link"
                  onClick={() => {
                    navigator.clipboard.writeText(permalink);
                    showToast(t("link_copied"), "success");
                  }}>
                  {t("copy_link")}
                </DropdownItem>
              </DropdownMenuItem>
              {!isPlatform && !isManagedEventType && (
                <DropdownMenuItem className="focus:ring-muted">
                  <EventTypeEmbedButton
                    as={DropdownItem}
                    type="button"
                    StartIcon="code"
                    className="w-full rounded-none"
                    embedUrl={encodeURIComponent(embedLink)}
                    namespace={eventType.slug}
                    eventId={formMethods.getValues("id")}>
                    {t("embed")}
                  </EventTypeEmbedButton>
                </DropdownMenuItem>
              )}
              <div className="flex h-9 cursor-pointer flex-row items-center justify-between px-4 py-2 transition hover:bg-subtle lg:hidden">
                <Skeleton
                  as={Label}
                  htmlFor="hiddenSwitchMobile"
                  className="mt-2 inline cursor-pointer self-center pr-2">
                  {isHidden ? t("show_eventtype_on_profile") : t("hide_from_profile")}
                </Skeleton>
                <Switch
                  id="hiddenSwitchMobile"
                  checked={!isHidden}
                  onCheckedChange={(e) => {
                    formMethods.setValue("hidden", !e, { shouldDirty: true });
                  }}
                />
              </div>
              {!isChildrenManagedEventType && allowDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="focus:ring-muted">
                    <DropdownItem
                      type="button"
                      color="destructive"
                      StartIcon="trash"
                      disabled={!hasPermsToDelete}
                      onClick={() => setDeleteDialogOpen(true)}>
                      {t("delete")}
                    </DropdownItem>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </Dropdown>
          <Button
            ref={saveButtonRef}
            type="submit"
            loading={isUpdateMutationLoading}
            disabled={!formMethods.formState.isDirty}
            data-testid="update-eventtype"
            form="event-type-form">
            {t("save")}
          </Button>
        </div>
      }>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center">
            <LoaderIcon className="h-5 w-5 animate-spin" />
          </div>
        }>
        <div className="grid gap-6">
          <div className="-mx-1 overflow-x-auto px-1">
            <HorizontalTabs tabs={EventTypeTabs} linkShallow />
          </div>
          <div
            className={classNames(
              "w-full rounded-xl bg-background",
              disableBorder ? "border-0" : "border p-4 md:p-6"
            )}>
            {children}
          </div>
        </div>
      </Suspense>
      <DeleteDialog
        eventTypeId={eventType.id}
        isManagedEvent={isManagedEvent}
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onDelete={onDelete}
        isDeleting={isDeleting}
      />

      {!isPlatform && <EventTypeEmbedDialog />}
    </Shell>
  );
}

export { EventTypeSingleLayout };
