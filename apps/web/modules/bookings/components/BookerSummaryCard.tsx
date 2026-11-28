import { getLocationByType, getTranslatedLocation } from "@rondevu/app-store/locations";
import { useBookerStoreContext } from "@rondevu/features/bookings/Booker/BookerStoreProvider";
import { useBookerTime } from "@rondevu/features/bookings/Booker/hooks/useBookerTime";
import { formatEventFromToTime } from "@rondevu/features/bookings/Booker/utils/dates";
import type { BookerEvent } from "@rondevu/features/bookings/types";
import { DiscountChip, PriceTag, usePriceText } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import { formatDateTime } from "@rondevu/lib/dateTimeFormatter";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { EventTypeAutoTranslatedField, SchedulingType } from "@rondevu/prisma/enums";
import type { TFunction } from "i18next";
import i18nConfiguration from "../../../../../i18n.json";
import { getDurationFormatted } from "./event-meta/Duration";

type SummaryEvent = Pick<
  BookerEvent,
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
  const names = event.subsetOfUsers
    .map((u) => u.name)
    .filter((name): name is string => Boolean(name));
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

export function BookerSummaryCard({
  event,
  selectedTimeslot,
  selectedDate,
  roundRobinHideOrgAndTeam,
  userLocale,
}: {
  event: SummaryEvent;
  selectedTimeslot: string | null;
  selectedDate: string | null;
  roundRobinHideOrgAndTeam?: boolean;
  userLocale?: string | null;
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
    <aside
      data-testid="booker-summary-card"
      className="hidden flex-col overflow-hidden rounded-xl border border-border bg-card lg:flex">
      <div className="grid gap-4 p-5">
        <p className="font-medium text-foreground text-sm">{t("book_summary")}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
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
              <span className="font-mono text-muted-foreground text-xs tabular-nums">{durationLabel}</span>
            )}
          </dd>
          <dt className="text-muted-foreground">{t("booker_step_time")}</dt>
          <dd className="text-foreground tabular-nums">{formattedWhen ?? "—"}</dd>
          {locationLabel && (
            <>
              <dt className="text-muted-foreground">{t("book_summary_location")}</dt>
              <dd className="truncate text-foreground">{locationLabel}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t("timezone")}</dt>
          <dd className="truncate font-mono text-muted-foreground text-xs">{timezone}</dd>
        </dl>
      </div>

      {displayPrice ? (
        <div
          data-testid="booker-summary-price"
          className="mt-auto grid gap-3 border-border border-t bg-[color-mix(in_oklab,var(--brand)_5%,transparent)] p-5">
          <div className="flex items-end justify-between gap-3">
            <span className="text-muted-foreground text-sm">{t("book_summary_fee")}</span>
            <span className="grid justify-items-end gap-1.5">
              <PriceTag price={displayPrice} className="text-base" />
              <DiscountChip price={displayPrice} brand />
            </span>
          </div>
          <p className="text-muted-foreground text-xs">{t("book_pay_at_venue")}</p>
        </div>
      ) : event.requiresConfirmation ? (
        <div className="mt-auto border-border border-t p-5">
          <p className="text-muted-foreground text-xs">{t("requires_confirmation")}</p>
        </div>
      ) : null}
    </aside>
  );
}

export function BookerMobileSummaryBar({
  event,
  selectedTimeslot,
  userLocale,
}: {
  event: SummaryEvent;
  selectedTimeslot: string | null;
  userLocale?: string | null;
}) {
  const { t, i18n } = useLocale();
  const { timeFormat, timezone } = useBookerTime();
  const selectedDuration = useBookerStoreContext((state) => state.selectedDuration);

  const locale = userLocale ?? (typeof navigator !== "undefined" ? navigator.language : i18n.language);
  const serviceTitle = getTranslatedTitle(event, locale);
  const displayPrice = event.metadata?.displayPrice;
  const priceText = usePriceText(displayPrice);
  const durationLabel = getDurationFormatted(selectedDuration || event.length, t);

  const slotTime = selectedTimeslot
    ? formatEventFromToTime({
        date: selectedTimeslot,
        duration: selectedDuration || event.length,
        timeFormat,
        timeZone: timezone,
        language: i18n.language,
      }).time
    : null;

  return (
    <div
      data-testid="booker-mobile-summary"
      className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-lg border border-border bg-background/90 px-4 py-3 text-sm backdrop-blur-xl lg:hidden">
      <span className="min-w-0 truncate">
        <span className="font-medium text-foreground">{serviceTitle}</span>
        {slotTime && (
          <span className="font-mono text-muted-foreground tabular-nums">{` · ${slotTime}`}</span>
        )}
      </span>
      <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
        {priceText ?? durationLabel}
      </span>
    </div>
  );
}
