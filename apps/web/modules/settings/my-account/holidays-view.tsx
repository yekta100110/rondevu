"use client";

import dayjs from "@rondevu/dayjs";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import { getHolidayEmoji } from "@rondevu/lib/holidays/getHolidayEmoji";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import { Alert } from "@rondevu/ui/components/alert";
import { Select, Switch } from "@rondevu/ui/components/form";
import { Icon } from "@rondevu/ui/components/icon";
import { SkeletonContainer, SkeletonText } from "@rondevu/ui/components/skeleton";
import { TriangleAlertIcon } from "@coss/ui/icons";
import { showToast } from "@rondevu/ui/components/toast";
import { memo, useCallback, useMemo } from "react";

type HolidayWithStatus = RouterOutputs["viewer"]["holidays"]["getUserSettings"]["holidays"][number];
type Country = { code: string; name: string };

const getFlagEmoji = (countryCode: string): string | null => {
  if (countryCode.length !== 2) return null;
  const codePoints = countryCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};

const CountrySelector = memo(function CountrySelector({
  countries,
  value,
  onChange,
  isLoading,
}: {
  countries: Country[];
  value: string;
  onChange: (value: string) => void;
  isLoading: boolean;
}) {
  const { t } = useLocale();

  const options = useMemo(
    () => [
      { value: "", label: t("select_country") },
      ...countries.map((country) => {
        const flag = getFlagEmoji(country.code);
        return {
          value: country.code,
          label: flag ? `${flag} ${country.name}` : country.name,
        };
      }),
    ],
    [countries, t]
  );

  const selectedOption = useMemo(() => {
    if (!value) return { value: "", label: t("select_country") };
    const country = countries.find((c) => c.code === value);
    if (!country) return { value, label: value };
    const flag = getFlagEmoji(country.code);
    return { value, label: flag ? `${flag} ${country.name}` : country.name };
  }, [value, countries, t]);

  if (isLoading) {
    return <SkeletonText className="h-9 w-36" />;
  }

  return (
    <Select
      className="w-auto min-w-[180px]"
      value={selectedOption}
      onChange={(option) => onChange(option?.value || "")}
      options={options}
    />
  );
});

const HolidayListItem = memo(function HolidayListItem({
  holiday,
  onToggle,
  isToggling,
}: {
  holiday: HolidayWithStatus;
  onToggle: (holidayId: string, enabled: boolean) => void;
  isToggling: boolean;
}) {
  const formattedDate = holiday.date ? dayjs(holiday.date).format("D MMM, YYYY") : null;
  const emoji = getHolidayEmoji(holiday.name);

  return (
    <div className="flex items-center justify-between gap-3 border-subtle border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/40">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-subtle bg-muted">
          <span className="text-base">{emoji}</span>
        </div>
        <div className="min-w-0">
          <p
            className={
              holiday.enabled
                ? "truncate font-medium text-foreground text-sm"
                : "truncate font-medium text-muted-foreground text-sm"
            }>
            {holiday.name}
          </p>
          {formattedDate && (
            <p className="font-mono text-muted-foreground text-xs tabular-nums">{formattedDate}</p>
          )}
        </div>
      </div>
      <Switch
        checked={holiday.enabled}
        onCheckedChange={(checked) => onToggle(holiday.id, checked)}
        disabled={isToggling}
      />
    </div>
  );
});

function ConflictWarning({
  conflicts,
}: {
  conflicts: RouterOutputs["viewer"]["holidays"]["checkConflicts"]["conflicts"];
}) {
  const { t } = useLocale();

  if (conflicts.length === 0) return null;

  const totalBookings = conflicts.reduce((sum, c) => sum + c.bookings.length, 0);

  return (
    <div className="bg-semantic-attention-subtle rounded-md px-3 py-2">
      <div className="flex items-center gap-2">
        <TriangleAlertIcon className="text-semantic-attention h-4 w-4 shrink-0" />
        <p className="text-emphasis text-sm font-medium">
          {t("holiday_booking_conflict_warning", { count: totalBookings })}:
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {conflicts.slice(0, 3).map((conflict, idx) => (
            <span key={conflict.holidayId} className="text-default text-sm">
              {conflict.holidayName} ({conflict.bookings.length})
              {idx < Math.min(conflicts.length, 3) - 1 && ","}
            </span>
          ))}
          {conflicts.length > 3 && (
            <span className="text-subtle text-sm">
              +{conflicts.length - 3} {t("more")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function HolidaysView() {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const {
    data: countries,
    isLoading: isLoadingCountries,
    error: countriesError,
  } = trpc.viewer.holidays.getSupportedCountries.useQuery();

  const {
    data: settings,
    isLoading: isLoadingSettings,
    error: settingsError,
  } = trpc.viewer.holidays.getUserSettings.useQuery({});

  const disabledIds = useMemo(
    () => settings?.holidays?.filter((h) => !h.enabled).map((h) => h.id) || [],
    [settings?.holidays]
  );

  const { data: conflictsData } = trpc.viewer.holidays.checkConflicts.useQuery(
    {
      countryCode: settings?.countryCode || "",
      disabledIds,
    },
    {
      enabled: !!settings?.countryCode && !isLoadingSettings,
    }
  );

  const updateSettingsMutation = trpc.viewer.holidays.updateSettings.useMutation({
    onSuccess: () => {
      utils.viewer.holidays.getUserSettings.invalidate();
      utils.viewer.holidays.checkConflicts.invalidate();
      showToast(t("holiday_settings_updated"), "success");
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
  });

  const toggleHolidayMutation = trpc.viewer.holidays.toggleHoliday.useMutation({
    onSuccess: () => {
      utils.viewer.holidays.getUserSettings.invalidate();
      utils.viewer.holidays.checkConflicts.invalidate();
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
  });

  const handleCountryChange = useCallback(
    (countryCode: string) => {
      updateSettingsMutation.mutate({
        countryCode: countryCode || null,
        resetDisabledHolidays: true,
      });
    },
    [updateSettingsMutation]
  );

  const handleToggleHoliday = useCallback(
    (holidayId: string, enabled: boolean) => {
      toggleHolidayMutation.mutate({ holidayId, enabled });
    },
    [toggleHolidayMutation]
  );

  const isLoading = isLoadingCountries || isLoadingSettings;
  const hasError = countriesError || settingsError;

  if (isLoading) {
    return (
      <SettingsHeader
        title={t("holidays")}
        description={t("holidays_description")}
        borderInShellHeader={true}>
        <div className="rounded-b-xl border border-subtle border-t-0 bg-default px-4 pt-4 pb-6 sm:px-6">
          <SkeletonContainer>
            <div className="space-y-4">
              <SkeletonText className="h-10 w-64" />
              <SkeletonText className="h-64 w-full" />
            </div>
          </SkeletonContainer>
        </div>
      </SettingsHeader>
    );
  }

  if (hasError) {
    return (
      <SettingsHeader
        title={t("holidays")}
        description={t("holidays_description")}
        borderInShellHeader={true}>
        <div className="rounded-b-xl border border-subtle border-t-0 bg-default px-4 pt-4 pb-6 sm:px-6">
          <Alert
            severity="error"
            title={t("something_went_wrong")}
            message={countriesError?.message || settingsError?.message}
          />
        </div>
      </SettingsHeader>
    );
  }

  return (
    <SettingsHeader
      title={t("holidays")}
      description={t("holidays_description")}
      borderInShellHeader={true}
      CTA={
        <CountrySelector
          countries={countries || []}
          value={settings?.countryCode || ""}
          onChange={handleCountryChange}
          isLoading={isLoadingCountries}
        />
      }>
      <div className="rounded-b-xl border border-subtle border-t-0 bg-default px-4 pt-4 pb-6 sm:px-6">
        <div className="space-y-6">
          {conflictsData?.conflicts && conflictsData.conflicts.length > 0 && (
            <ConflictWarning conflicts={conflictsData.conflicts} />
          )}

          <div>
            {/* Holidays list - inner container */}
            {settings?.countryCode ? (
              <div className="overflow-hidden rounded-lg border border-subtle">
                {settings.holidays && settings.holidays.length > 0 ? (
                  settings.holidays.map((holiday) => (
                    <HolidayListItem
                      key={holiday.id}
                      holiday={holiday}
                      onToggle={handleToggleHoliday}
                      isToggling={
                        toggleHolidayMutation.isPending &&
                        toggleHolidayMutation.variables?.holidayId === holiday.id
                      }
                    />
                  ))
                ) : (
                  <div className="py-8 text-center text-muted-foreground text-sm">
                    {t("no_holidays_found_for_country")}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-lg border border-subtle border-dashed py-12 text-center">
                <div className="mb-3 flex size-10 items-center justify-center rounded-md border border-subtle">
                  <Icon name="calendar" className="size-5 text-muted-foreground" />
                </div>
                <h4 className="mb-1 font-medium text-sm">{t("no_holidays_selected")}</h4>
                <p className="text-muted-foreground text-sm">{t("select_country_to_see_holidays")}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </SettingsHeader>
  );
}
