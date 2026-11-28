"use client";

import {
  sdkActionManager,
  useEmbedNonStylesConfig,
  useEmbedStyles,
  useIsEmbed,
} from "@rondevu/embed-core/embed-iframe";
import { getHumanReadableLocationValue } from "@rondevu/app-store/locations";
import { useBrandColors } from "@rondevu/features/bookings/Booker/utils/use-brand-colors";
import { BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import { DiscountChip, PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import type { PublicLocation } from "@rondevu/features/eventtypes/lib/getEventTypesPublic";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useRouterQuery } from "@rondevu/lib/hooks/useRouterQuery";
import { UserAvatar } from "@rondevu/ui/components/avatar";
import { Icon } from "@rondevu/ui/components/icon";
import { OrgBanner } from "@rondevu/ui/components/organization-banner";
import { UnpublishedEntity } from "@rondevu/ui/components/unpublished-entity";
import EmptyPage from "@rondevu/web/modules/event-types/components/EmptyPage";
import type { getServerSideProps } from "@server/lib/[user]/getServerSideProps";
import classNames from "classnames";
import type { InferGetServerSidePropsType } from "next";
import Link from "next/link";
import { ArrowRightIcon, ClockIcon, MapPinIcon } from "@coss/ui/icons";
import { Toaster } from "sonner";

export type PageProps = InferGetServerSidePropsType<typeof getServerSideProps>;
export function UserPage(props: PageProps) {
  const { users, profile, eventTypes, entity } = props;

  const [user] = users; //To be used when we only have a single user, not dynamic group
  const { t } = useLocale();
  useBrandColors({
    brandColor: profile.brandColor,
    darkBrandColor: profile.darkBrandColor,
    theme: profile.theme,
  });

  const isBioEmpty = !user.bio || !user.bio.replace("<p><br></p>", "").length;

  const isEmbed = useIsEmbed(props.isEmbed);
  const eventTypeListItemEmbedStyles = useEmbedStyles("eventTypeListItem");
  const shouldAlignCentrallyInEmbed = useEmbedNonStylesConfig("align") !== "left";
  const shouldAlignCentrally = !isEmbed || shouldAlignCentrallyInEmbed;
  const {
    // So it doesn't display in the Link (and make tests fail)
    user: _user,
    orgSlug: _orgSlug,
    redirect: _redirect,
    ...query
  } = useRouterQuery();

  if (entity.considerUnpublished) {
    return (
      <div className="flex h-full min-h-[calc(100dvh)] items-center justify-center">
        <UnpublishedEntity {...entity} />
      </div>
    );
  }

  const isEventListEmpty = eventTypes.length === 0;
  const isOrg = !!user?.profile?.organization;

  const hasBanner = isOrg && !!user.profile.organization?.bannerUrl;

  return (
    <>
      <div
        className={classNames(
          shouldAlignCentrally ? "mx-auto" : "",
          isEmbed ? "max-w-3xl" : "min-h-[calc(100dvh)] bg-background",
          BRAND_SCOPE_CLASS
        )}>
        <main
          className={classNames(
            shouldAlignCentrally ? "mx-auto" : "",
            isEmbed ? "border-booker border-booker-width rounded-md bg-background" : "",
            "grid max-w-3xl gap-6 px-4 py-10 sm:py-12"
          )}>
          <header className="overflow-hidden rounded-xl border bg-card">
            {hasBanner && user.profile.organization?.bannerUrl ? (
              <OrgBanner
                alt={user.profile.organization.name ?? "Organization banner"}
                imageSrc={user.profile.organization.bannerUrl}
                className="h-20 w-full object-cover sm:h-24"
              />
            ) : (
              <div className="relative h-20 bg-[var(--brand)] sm:h-24" aria-hidden>
                <div className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(var(--brand-fg)_1px,transparent_1px)] [background-size:14px_14px]" />
              </div>
            )}
            <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end sm:px-6">
              <UserAvatar
                size="lg"
                user={{
                  avatarUrl: user.avatarUrl,
                  profile: user.profile,
                  name: profile.name,
                  username: profile.username,
                }}
                className="-mt-8 size-16 shrink-0 ring-4 ring-card sm:-mt-10 sm:size-20"
              />
              <div className="min-w-0 flex-1 sm:pb-1">
                <h1 className="font-semibold text-2xl tracking-tight" data-testid="name-title">
                  {profile.name}
                  {(isOrg || user.verified) && (
                    <Icon name="badge-check" className="mx-1 -mt-1 inline h-5 w-5 text-[var(--brand-ink)]" />
                  )}
                </h1>
                {profile.username && (
                  <p className="font-mono text-muted-foreground text-xs">{`rondevu.org/${profile.username}`}</p>
                )}
              </div>
            </div>
            {!isBioEmpty && (
              <>
                {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Content is sanitized via safeBio */}
                <div
                  className="wrap-break-word border-t px-5 py-3 text-muted-foreground text-sm sm:px-6 [&_a]:underline [&_a]:hover:text-foreground"
                  dangerouslySetInnerHTML={{ __html: props.safeBio }}
                />
              </>
            )}
          </header>

          {!isEventListEmpty && (
            <section className="grid gap-2 rounded-xl border bg-card p-4 sm:p-6" data-testid="event-types">
              <h2 className="pb-1 font-medium text-sm">{t("book_pick_service")}</h2>
              {eventTypes.map((type) => {
                const displayPrice = type.metadata?.displayPrice;
                const location: PublicLocation | null =
                  "publicLocation" in type ? (type.publicLocation as PublicLocation | null) : null;
                const durations = type.metadata?.multipleDuration?.length
                  ? type.metadata.multipleDuration
                  : [type.length];
                return (
                  <Link
                    key={type.id}
                    style={{ display: "flex", ...eventTypeListItemEmbedStyles }}
                    prefetch={false}
                    href={{
                      pathname: `/${user.profile.username}/${type.slug}`,
                      query,
                    }}
                    passHref
                    onClick={async () => {
                      sdkActionManager?.fire("eventTypeSelected", {
                        eventType: type,
                      });
                    }}
                    className="group relative flex w-full items-center gap-4 rounded-lg border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] duration-200 hover:border-[var(--brand)] hover:bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] hover:shadow-[0_0_0_1px_var(--brand)]"
                    data-testid="event-type-link">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{type.title}</span>
                      <span className="flex flex-wrap gap-x-4 text-muted-foreground text-sm">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <ClockIcon className="size-3.5" />
                          {durations.join(" / ")} {t("minute_timeUnit")}
                        </span>
                        {location && (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <MapPinIcon className="size-3.5 shrink-0" />
                            <span className="truncate">
                              {location.address || getHumanReadableLocationValue(location.type, t)}
                            </span>
                          </span>
                        )}
                      </span>
                      <DiscountChip price={displayPrice} brand className="mt-2" />
                    </span>
                    <PriceTag price={displayPrice} />
                    <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                );
              })}
            </section>
          )}

          {isEventListEmpty && <EmptyPage name={profile.name || "User"} />}
          {!isEmbed && <p className="text-center text-muted-foreground text-xs">{t("book_built_with")}</p>}
        </main>
        <Toaster position="bottom-right" />
      </div>
    </>
  );
}

export default UserPage;
