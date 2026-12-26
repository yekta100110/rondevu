"use client";

import { Button } from "@coss/ui/components/button";
import { ArrowRightIcon, ClockIcon, MapPinIcon } from "@coss/ui/icons";
import { getHumanReadableLocationValue } from "@rondevu/app-store/locations";
import {
  sdkActionManager,
  useEmbedNonStylesConfig,
  useEmbedStyles,
  useIsEmbed,
} from "@rondevu/embed-core/embed-iframe";
import { useBrandColors } from "@rondevu/features/bookings/Booker/utils/use-brand-colors";
import { BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import { DiscountChip, PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import type { PublicLocation } from "@rondevu/features/eventtypes/lib/getEventTypesPublic";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useRouterQuery } from "@rondevu/lib/hooks/useRouterQuery";
import { trpc } from "@rondevu/trpc/react";
import { UserAvatar } from "@rondevu/ui/components/avatar";
import { Reveal, triggerHaptic } from "@rondevu/ui/components/fluid";
import { Icon } from "@rondevu/ui/components/icon";
import { UnpublishedEntity } from "@rondevu/ui/components/unpublished-entity";
import EmptyPage from "@rondevu/web/modules/event-types/components/EmptyPage";
import { BookingCoverBanner, getCoverAvatarClass } from "@rondevu/web/modules/gallery/BookingCoverBanner";
import { BusinessPhotoShowcase } from "@rondevu/web/modules/gallery/BusinessPhotoShowcase";
import { ServiceCoverThumbnail } from "@rondevu/web/modules/gallery/ServicePhotoShowcase";
import { ReviewsDrawer, ReviewsTriggerPill } from "@rondevu/web/modules/reviews/ReviewsDrawer";
import { OpenSlotAnnouncementCard } from "@rondevu/web/modules/waitlist/components/OpenSlotAnnouncementCard";
import { WaitlistJoinSheet } from "@rondevu/web/modules/waitlist/components/WaitlistJoinSheet";
import type { getServerSideProps } from "@server/lib/[user]/getServerSideProps";
import classNames from "classnames";
import type { InferGetServerSidePropsType } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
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
  const searchParams = useSearchParams();
  const urlReviewUid = searchParams?.get("review")?.trim() || "";
  const [reviewsOpen, setReviewsOpen] = useState(Boolean(urlReviewUid));

  useEffect(() => {
    if (urlReviewUid) {
      setReviewsOpen(true);
    }
  }, [urlReviewUid]);

  const publicReviewsQuery = trpc.viewer.public.getPublicReviews.useQuery(
    { username: profile.username ?? "" },
    { enabled: Boolean(profile.username) && !entity.considerUnpublished }
  );

  const firstEventTypeId = eventTypes[0]?.id ?? null;
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistInitialServiceId, setWaitlistInitialServiceId] = useState<number | null>(null);

  const waitlistConfigQuery = trpc.viewer.waitlist.getPublicConfig.useQuery(
    { eventTypeId: firstEventTypeId },
    { enabled: Boolean(firstEventTypeId) && !entity.considerUnpublished, staleTime: 60_000 }
  );
  const publicAnnouncementsQuery = trpc.viewer.waitlist.listPublicAnnouncements.useQuery(
    { eventTypeId: firstEventTypeId },
    {
      enabled:
        Boolean(firstEventTypeId) &&
        !entity.considerUnpublished &&
        Boolean(waitlistConfigQuery.data?.allowPublicAnnouncement),
      staleTime: 30_000,
    }
  );
  const publicAnnouncements = publicAnnouncementsQuery.data ?? [];
  const waitlistEnabled = Boolean(waitlistConfigQuery.data?.enabled);
  const waitlistServices = eventTypes.map((et) => ({
    id: et.id,
    title: et.title,
    length: et.length,
  }));

  if (entity.considerUnpublished) {
    return (
      <div className="flex h-full min-h-[calc(100dvh)] items-center justify-center">
        <UnpublishedEntity {...entity} />
      </div>
    );
  }

  const isEventListEmpty = eventTypes.length === 0;
  const isOrg = !!user?.profile?.organization;
  const resolvedBannerUrl =
    (isOrg ? user.profile.organization?.bannerUrl : null) ?? profile.bannerUrl ?? null;
  const hasBanner = Boolean(resolvedBannerUrl);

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
          <Reveal className="min-w-0">
            <header className="surface-elevated min-w-0 overflow-hidden rounded-2xl">
              <BookingCoverBanner bannerUrl={resolvedBannerUrl} alt={profile.name || "Banner"} />
              <div className="relative z-10 flex min-w-0 flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end sm:px-6">
                <UserAvatar
                  size="lg"
                  user={{
                    avatarUrl: user.avatarUrl,
                    profile: user.profile,
                    name: profile.name,
                    username: profile.username,
                  }}
                  className={getCoverAvatarClass(hasBanner)}
                />
                <div className="min-w-0 flex-1 sm:pb-1">
                  <h1 className="type-title-2 break-words text-foreground" data-testid="name-title">
                    {profile.name}
                    {(isOrg || user.verified) && (
                      <Icon
                        name="badge-check"
                        className="mx-1 -mt-1 inline h-5 w-5 text-[var(--brand-ink)]"
                      />
                    )}
                  </h1>
                  {profile.username && (
                    <p className="type-caption break-all font-mono text-muted-foreground">{`rondevu.org/${profile.username}`}</p>
                  )}
                </div>
                {publicReviewsQuery.data?.enabled && publicReviewsQuery.data.totalCount > 0 ? (
                  <div className="sm:ml-auto sm:self-end sm:pb-1">
                    <ReviewsTriggerPill
                      averageRating={publicReviewsQuery.data.averageRating}
                      totalCount={publicReviewsQuery.data.totalCount}
                      onClick={() => setReviewsOpen(true)}
                    />
                  </div>
                ) : null}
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
          </Reveal>

          {profile.galleryPhotos && profile.galleryPhotos.length > 0 && (
            <Reveal delay={0.03} className="min-w-0">
              <BusinessPhotoShowcase photos={profile.galleryPhotos} businessName={profile.name} />
            </Reveal>
          )}

          {publicAnnouncements.length > 0 && (
            <Reveal delay={0.04} className="min-w-0">
              <section className="grid min-w-0 gap-3" aria-label={t("waitlist_announcement_title")}>
                {publicAnnouncements.map((announcement) => (
                  <OpenSlotAnnouncementCard
                    key={announcement.publicToken}
                    announcement={announcement}
                    requirePhoneOtp={waitlistConfigQuery.data?.requirePhoneOtp ?? true}
                    onNotifySimilar={() => {
                      setWaitlistInitialServiceId(announcement.eventTypeId);
                      setWaitlistOpen(true);
                    }}
                  />
                ))}
              </section>
            </Reveal>
          )}

          {!isEventListEmpty && (
            <Reveal delay={0.06} className="min-w-0">
              <section
                className="surface-card grid min-w-0 gap-2.5 rounded-2xl p-4 sm:p-6"
                data-testid="event-types">
                <h2 className="type-callout pb-1 font-medium text-foreground">{t("book_pick_service")}</h2>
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
                        triggerHaptic("selection");
                        sdkActionManager?.fire("eventTypeSelected", {
                          eventType: type,
                        });
                      }}
                      className="tactile surface-interactive group relative flex w-full items-center gap-4 rounded-xl border border-border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] duration-200 hover:border-[var(--brand)] hover:bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] hover:shadow-[0_0_0_1px_var(--brand)]"
                      data-testid="event-type-link">
                      <ServiceCoverThumbnail
                        photos={type.metadata?.galleryPhotos}
                        serviceTitle={type.title}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="type-callout block font-medium text-foreground">{type.title}</span>
                        <span className="type-footnote flex flex-wrap gap-x-4 text-muted-foreground">
                          <span className="tnum inline-flex items-center gap-1">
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
                {waitlistEnabled && (
                  <div className="mt-2 flex flex-col items-start justify-between gap-2.5 border-t border-[var(--hairline)] pt-4 sm:flex-row sm:items-center">
                    <span className="type-footnote text-muted-foreground">
                      {t("waitlist_general_prompt")}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        triggerHaptic("selection");
                        setWaitlistInitialServiceId(firstEventTypeId);
                        setWaitlistOpen(true);
                      }}>
                      {t("waitlist_join_cta")}
                    </Button>
                  </div>
                )}
              </section>
            </Reveal>
          )}

          {isEventListEmpty && <EmptyPage name={profile.name || "User"} />}
          {!isEmbed && <p className="text-center text-muted-foreground text-xs">{t("book_built_with")}</p>}
        </main>
        {profile.username ? (
          <ReviewsDrawer
            open={reviewsOpen}
            onOpenChange={setReviewsOpen}
            username={profile.username}
            businessName={profile.name || profile.username}
          />
        ) : null}
        {waitlistEnabled && (
          <WaitlistJoinSheet
            open={waitlistOpen}
            onOpenChange={setWaitlistOpen}
            businessName={profile.name || profile.username || ""}
            services={waitlistServices}
            initialEventTypeId={waitlistInitialServiceId}
            offerTimeoutMinutes={waitlistConfigQuery.data?.offerTimeoutMinutes ?? 10}
            requirePhoneOtp={waitlistConfigQuery.data?.requirePhoneOtp ?? true}
          />
        )}
        <Toaster position="bottom-right" />
      </div>
    </>
  );
}

export default UserPage;
