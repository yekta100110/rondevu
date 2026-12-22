"use client";

import { ChevronUpIcon } from "@coss/ui/icons";
import { getLocationByType, getTranslatedLocation } from "@rondevu/app-store/locations";
import { useBookerStoreContext } from "@rondevu/features/bookings/Booker/BookerStoreProvider";
import { useBookerTime } from "@rondevu/features/bookings/Booker/hooks/useBookerTime";
import { formatEventFromToTime } from "@rondevu/features/bookings/Booker/utils/dates";
import type { BookerEvent } from "@rondevu/features/bookings/types";
import {
  DiscountChip,
  PriceTag,
  usePriceText,
} from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import { formatDateTime } from "@rondevu/lib/dateTimeFormatter";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { EventTypeAutoTranslatedField, SchedulingType } from "@rondevu/prisma/enums";
import type { AppliedCouponMetadata } from "@rondevu/prisma/zod-utils";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { ServicePhotoStrip } from "@rondevu/web/modules/gallery/ServicePhotoShowcase";
import type { TFunction } from "i18next";
import { useState } from "react";
import i18nConfiguration from "../../../../../i18n.json";
import { CouponCodeInput } from "./CouponCodeInput";
import { LoyaltyDiscountSummaryStrip, useCustomerNoShowStatus } from "./CustomerNoShowStatusBanner";
import { getDurationFormatted } from "./event-meta/Duration";

type SummaryEvent = Pick<
  BookerEvent,
  | "id"
  | "title"
  | "length"
  | "locations"
  | "enablePerHostLocations"
  | "metadata"
  | "profile"
  | "subsetOfUsers"
  | "schedulingType"
  | "requiresConfirmation"
  | "fieldTranslations"
>;

function getTranslatedTitle(event: SummaryEvent, userLocale: string) {
  const i18nLocales = i18nConfiguration.locale.targets.concat([i18nConfiguration.locale.source]);
  return (
    event.fieldTranslations?.find(
      (trans) =>
        trans.field === EventTypeAutoTranslatedField.TITLE &&
        i18nLocales.includes(trans.targetLocale) &&
        (userLocale === trans.targetLocale || userLocale.split("-")[0] === trans.targetLocale)
    )?.translatedText ?? event.title
  );
}

function resolveHostLabel(event: SummaryEvent, roundRobinHideOrgAndTeam?: boolean) {
  if (event.schedulingType === SchedulingType.ROUND_ROBIN && roundRobinHideOrgAndTeam) return null;
  if (event.schedulingType === SchedulingType.ROUND_ROBIN || !event.subsetOfUsers?.length) {
    return event.profile?.name || null;
  }
  const names = event.subsetOfUsers.map((u) => u.name).filter((name): name is string => Boolean(name));
  return names.length ? names.join(", ") : event.profile?.name || null;
}

function resolveLocationLabel(event: SummaryEvent, t: TFunction) {
  if (!event.locations?.length || event.enablePerHostLocations) return null;
  const resolved = event.locations
    .map((loc) => {
      const locationType = getLocationByType(loc.type);
      if (!locationType) return null;
      return loc.customLabel || getTranslatedLocation(loc, locationType, t);
    })
    .filter((val): val is string => Boolean(val));
  if (resolved.length === 0) return null;
  if (resolved.length === 1) return resolved[0];
  return t("location_options", { locationCount: resolved.length });
}

function SummaryDetailsContent({
  hostLabel,
  serviceTitle,
  durationLabel,
  formattedWhen,
  locationLabel,
  timezone,
  displayPrice,
  galleryPhotos,
  requiresConfirmation,
  t,
}: {
  hostLabel: string | null;
  serviceTitle: string;
  durationLabel: string | null;
  formattedWhen: string | null;
  locationLabel: string | null;
  timezone: string;
  displayPrice?: NonNullable<SummaryEvent["metadata"]>["displayPrice"];
  galleryPhotos?: NonNullable<SummaryEvent["metadata"]>["galleryPhotos"];
  requiresConfirmation: boolean | null | undefined;
  t: TFunction;
}) {
  return (
    <>
      <ServicePhotoStrip photos={galleryPhotos} serviceTitle={serviceTitle} className="mb-4" />
      <dl className="type-callout grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
        {hostLabel && (
          <>
            <dt className="text-muted-foreground">{t("book_summary_host")}</dt>
            <dd className="truncate text-foreground">{hostLabel}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{t("booker_step_service")}</dt>
        <dd className="min-w-0 text-foreground">
          <span className="block truncate font-medium">{serviceTitle}</span>
          {durationLabel && (
            <span className="type-caption tnum font-mono text-muted-foreground">{durationLabel}</span>
          )}
        </dd>
        <dt className="text-muted-foreground">{t("booker_step_time")}</dt>
        <dd className="tnum text-foreground">{formattedWhen ?? "—"}</dd>
        {locationLabel && (
          <>
            <dt className="text-muted-foreground">{t("book_summary_location")}</dt>
            <dd className="truncate text-foreground">{locationLabel}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{t("timezone")}</dt>
        <dd className="type-caption truncate font-mono text-muted-foreground">{timezone}</dd>
      </dl>

      {displayPrice ? (
        <div
          data-testid="booker-summary-price"
          className="mt-4 grid gap-3 rounded-xl border border-border bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] p-4">
          <div className="flex items-end justify-between gap-3">
            <span className="type-callout text-muted-foreground">{t("book_summary_fee")}</span>
            <span className="grid justify-items-end gap-1.5">
              <PriceTag price={displayPrice} className="text-base" />
              <DiscountChip price={displayPrice} brand />
            </span>
          </div>
          <p className="type-caption text-muted-foreground">{t("book_pay_at_venue")}</p>
        </div>
      ) : requiresConfirmation ? (
        <div className="mt-4 rounded-xl border border-border bg-muted/40 p-3.5">
          <p className="type-caption text-muted-foreground">{t("requires_confirmation")}</p>
        </div>
      ) : null}
    </>
  );
}

export function BookerSummaryCard({
  event,
  selectedTimeslot,
  selectedDate,
  roundRobinHideOrgAndTeam,
  userLocale,
  appliedCoupon,
  onApplyCoupon,
  attendeeEmail,
  attendeePhone,
}: {
  event: SummaryEvent;
  selectedTimeslot: string | null;
  selectedDate: string | null;
  roundRobinHideOrgAndTeam?: boolean;
  userLocale?: string | null;
  appliedCoupon?: AppliedCouponMetadata | null;
  onApplyCoupon?: (coupon: AppliedCouponMetadata | null) => void;
  attendeeEmail?: string | null;
  attendeePhone?: string | null;
}) {
  const { t, i18n } = useLocale();
  const { timeFormat, timezone } = useBookerTime();
  const selectedDuration = useBookerStoreContext((state) => state.selectedDuration);

  const locale = userLocale ?? (typeof navigator !== "undefined" ? navigator.language : i18n.language);
  const serviceTitle = getTranslatedTitle(event, locale);
  const durationLabel = getDurationFormatted(selectedDuration || event.length, t);
  const hostLabel = resolveHostLabel(event, roundRobinHideOrgAndTeam);
  const locationLabel = resolveLocationLabel(event, t);
  const displayPrice = event.metadata?.displayPrice;
  const galleryPhotos = event.metadata?.galleryPhotos;

  const formattedWhen = selectedTimeslot
    ? (() => {
        const formatted = formatEventFromToTime({
          date: selectedTimeslot,
          duration: selectedDuration || event.length,
          timeFormat,
          timeZone: timezone,
          language: i18n.language,
        });
        return `${formatted.date} · ${formatted.time}`;
      })()
    : selectedDate
      ? formatDateTime(new Date(`${selectedDate}T12:00:00`), {
          locale: i18n.language,
          dateStyle: "medium",
        })
      : null;

  const { status: noShowStatus } = useCustomerNoShowStatus({
    eventTypeId: event.id,
    attendeeEmail,
    attendeePhone,
  });

  return (
    <aside
      data-testid="booker-summary-card"
      className="hidden flex-col overflow-hidden rounded-2xl border border-border bg-card font-sans shadow-[var(--elev-sm)] antialiased lg:flex">
      <div className="grid gap-3 p-4">
        <p className="font-medium text-[13px] text-foreground">{t("book_summary")}</p>
        <ServicePhotoStrip photos={galleryPhotos} serviceTitle={serviceTitle} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[13px] leading-[1.42] tabular-nums">
          {hostLabel && (
            <>
              <dt className="text-muted-foreground">{t("book_summary_host")}</dt>
              <dd className="truncate font-medium text-foreground">{hostLabel}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t("booker_step_service")}</dt>
          <dd className="min-w-0 text-foreground">
            <span className="block truncate font-medium">{serviceTitle}</span>
            {durationLabel && (
              <span className="text-[12px] text-muted-foreground tabular-nums">{durationLabel}</span>
            )}
          </dd>
          <dt className="text-muted-foreground">{t("booker_step_time")}</dt>
          <dd className="font-medium text-foreground tabular-nums">{formattedWhen ?? "—"}</dd>
          {locationLabel && (
            <>
              <dt className="text-muted-foreground">{t("book_summary_location")}</dt>
              <dd className="truncate font-medium text-foreground">{locationLabel}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t("timezone")}</dt>
          <dd className="truncate text-[12px] text-muted-foreground">{timezone}</dd>
        </dl>
      </div>

      {displayPrice ? (
        <div
          data-testid="booker-summary-price"
          className="mt-auto grid gap-2.5 border-border border-t bg-[color-mix(in_oklab,var(--brand)_5%,transparent)] p-4">
          {onApplyCoupon && (
            <CouponCodeInput
              eventTypeId={event.id}
              hasPrice={Boolean(displayPrice)}
              attendeeEmail={attendeeEmail}
              attendeePhone={attendeePhone}
              appliedCoupon={appliedCoupon ?? null}
              onApply={onApplyCoupon}
            />
          )}
          <div className="flex items-end justify-between gap-3">
            <span className="text-[13px] text-muted-foreground">
              {appliedCoupon ? t("coupon_net_payable") : t("book_summary_fee")}
            </span>
            <span className="grid justify-items-end gap-1">
              {appliedCoupon ? (
                <span className="font-semibold text-[15px] text-foreground tabular-nums">
                  {formatLira(appliedCoupon.netAmount)}
                </span>
              ) : (
                <>
                  <PriceTag price={displayPrice} />
                  <DiscountChip price={displayPrice} brand />
                </>
              )}
            </span>
          </div>
          <LoyaltyDiscountSummaryStrip status={noShowStatus} hasCouponApplied={Boolean(appliedCoupon)} />
          <p className="text-[12px] text-muted-foreground">{t("book_pay_at_venue")}</p>
        </div>
      ) : event.requiresConfirmation ? (
        <div className="mt-auto border-border border-t p-4">
          <p className="text-[12px] text-muted-foreground">{t("requires_confirmation")}</p>
        </div>
      ) : null}
    </aside>
  );
}

/**
 * Translucent mobile summary bar backed by a 1:1 draggable, momentum-projected FluidSheet (§2, §6, §9, §12).
 */
export function BookerMobileSummaryBar({
  event,
  selectedTimeslot,
  selectedDate,
  roundRobinHideOrgAndTeam,
  userLocale,
  appliedCoupon,
  onApplyCoupon,
  attendeeEmail,
  attendeePhone,
}: {
  event: SummaryEvent;
  selectedTimeslot: string | null;
  selectedDate?: string | null;
  roundRobinHideOrgAndTeam?: boolean;
  userLocale?: string | null;
  appliedCoupon?: AppliedCouponMetadata | null;
  onApplyCoupon?: (coupon: AppliedCouponMetadata | null) => void;
  attendeeEmail?: string | null;
  attendeePhone?: string | null;
}) {
  const { t, i18n } = useLocale();
  const { timeFormat, timezone } = useBookerTime();
  const selectedDuration = useBookerStoreContext((state) => state.selectedDuration);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { status: noShowStatus } = useCustomerNoShowStatus({
    eventTypeId: event.id,
    attendeeEmail,
    attendeePhone,
  });

  const locale = userLocale ?? (typeof navigator !== "undefined" ? navigator.language : i18n.language);
  const serviceTitle = getTranslatedTitle(event, locale);
  const displayPrice = event.metadata?.displayPrice;
  const priceText = usePriceText(displayPrice);
  const durationLabel = getDurationFormatted(selectedDuration || event.length, t);
  const hostLabel = resolveHostLabel(event, roundRobinHideOrgAndTeam);
  const locationLabel = resolveLocationLabel(event, t);

  const slotTime = selectedTimeslot
    ? formatEventFromToTime({
        date: selectedTimeslot,
        duration: selectedDuration || event.length,
        timeFormat,
        timeZone: timezone,
        language: i18n.language,
      }).time
    : null;

  const formattedWhen = selectedTimeslot
    ? (() => {
        const formatted = formatEventFromToTime({
          date: selectedTimeslot,
          duration: selectedDuration || event.length,
          timeFormat,
          timeZone: timezone,
          language: i18n.language,
        });
        return `${formatted.date} · ${formatted.time}`;
      })()
    : selectedDate
      ? formatDateTime(new Date(`${selectedDate}T12:00:00`), {
          locale: i18n.language,
          dateStyle: "medium",
        })
      : null;

  return (
    <>
      <button
        type="button"
        data-testid="booker-mobile-summary"
        aria-expanded={sheetOpen}
        onClick={() => {
          triggerHaptic("light");
          setSheetOpen(true);
        }}
        className="tactile material-regular type-callout sticky bottom-3 z-20 flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left shadow-[var(--elev-md)] lg:hidden">
        <span className="min-w-0 truncate">
          <span className="vibrant-text font-medium text-foreground">{serviceTitle}</span>
          {slotTime && (
            <span className="vibrant-muted tnum font-mono text-muted-foreground">{` · ${slotTime}`}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 font-mono font-medium text-foreground tnum">
          <span>{appliedCoupon ? formatLira(appliedCoupon.netAmount) : (priceText ?? durationLabel)}</span>
          <ChevronUpIcon className="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </button>

      <FluidSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        side="bottom"
        title={t("book_summary")}
        description={serviceTitle}>
        <SummaryDetailsContent
          hostLabel={hostLabel}
          serviceTitle={serviceTitle}
          durationLabel={durationLabel}
          formattedWhen={formattedWhen}
          locationLabel={locationLabel}
          timezone={timezone}
          displayPrice={displayPrice}
          galleryPhotos={event.metadata?.galleryPhotos}
          requiresConfirmation={event.requiresConfirmation}
          t={t}
        />
        {displayPrice && (
          <div className="mt-4 grid gap-3 border-border border-t pt-4">
            {onApplyCoupon && (
              <CouponCodeInput
                eventTypeId={event.id}
                hasPrice={Boolean(displayPrice)}
                attendeeEmail={attendeeEmail}
                attendeePhone={attendeePhone}
                appliedCoupon={appliedCoupon ?? null}
                onApply={onApplyCoupon}
              />
            )}
            <LoyaltyDiscountSummaryStrip status={noShowStatus} hasCouponApplied={Boolean(appliedCoupon)} />
          </div>
        )}
      </FluidSheet>
    </>
  );
}
