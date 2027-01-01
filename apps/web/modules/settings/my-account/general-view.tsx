"use client";

import TravelScheduleModal from "@components/settings/TravelScheduleModal";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import SectionBottomActions from "@rondevu/features/settings/SectionBottomActions";
import { formatLocalizedDateTime } from "@rondevu/lib/dayjs";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { localeOptions } from "@rondevu/lib/i18n";
import { nameOfDay } from "@rondevu/lib/weekday";
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import type { userMetadata } from "@rondevu/prisma/zod-utils";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { Form, Label, Select, SettingsToggle } from "@rondevu/ui/components/form";
import { Icon } from "@rondevu/ui/components/icon";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateTravelSchedules } from "@rondevu/web/app/cache/travelSchedule";
import { AccountSwitchWizard } from "@rondevu/web/modules/onboarding/components/AccountSwitchWizard";
import { TimezoneSelect } from "@rondevu/web/modules/timezone/components/TimezoneSelect";
import { revalidateSettingsGeneral } from "app/(use-page-wrapper)/settings/(settings-layout)/my-account/general/actions";
import { CheckIcon, UserRoundIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

export type FormValues = {
  locale: {
    value: string;
    label: string;
  };
  timeZone: string;
  timeFormat: {
    value: number;
    label: string | number;
  };
  weekStart: {
    value: string;
    label: string;
  };
  travelSchedules: {
    id?: number;
    startDate: Date;
    endDate?: Date;
    timeZone: string;
  }[];
};

interface GeneralViewProps {
  user: RouterOutputs["viewer"]["me"]["get"];
  travelSchedules: RouterOutputs["viewer"]["travelSchedules"]["get"];
}

const GeneralView = ({ user, travelSchedules }: GeneralViewProps) => {
  const localeProp = user.locale ?? "en";
  const router = useRouter();
  const utils = trpc.useContext();
  const { data: liveMe } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 30_000 });
  const activeAccountMode = liveMe?.accountMode ?? user.accountMode;
  const activeHasTeam = liveMe?.hasTeam ?? user.hasTeam;
  const activeTeamSummary = liveMe?.teamSummary ?? user.teamSummary;
  const {
    t,
    i18n: { language },
  } = useLocale();
  const { update } = useSession();
  const [isUpdateBtnLoading, setIsUpdateBtnLoading] = useState<boolean>(false);
  const [isTZScheduleOpen, setIsTZScheduleOpen] = useState<boolean>(false);
  const [pendingAccountMode, setPendingAccountMode] = useState<"personal" | "team" | null>(null);
  const [switchWizardTarget, setSwitchWizardTarget] = useState<"personal" | "team" | null>(null);

  const accountModeMutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: async (_res, variables) => {
      const nextType = (variables.metadata as { accountType?: "personal" | "team" } | undefined)?.accountType;
      await Promise.all([utils.viewer.me.invalidate(), utils.viewer.dashboardHome.invalidate()]);
      revalidateSettingsGeneral();
      router.refresh();
      showToast(
        nextType === "team" ? t("account_mode_switched_team") : t("account_mode_switched_personal"),
        "success"
      );
      if (typeof window !== "undefined") {
        window.location.assign(nextType === "team" ? "/ekip" : "/bugun");
        return;
      }
      if (nextType === "team") {
        router.push("/ekip");
      } else {
        router.push("/bugun");
      }
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
    onSettled: () => {
      setPendingAccountMode(null);
    },
  });

  const mutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: async (res) => {
      await utils.viewer.me.invalidate();
      revalidateSettingsGeneral();
      revalidateTravelSchedules();
      reset(getValues());
      showToast(t("settings_updated_successfully"), "success");
      await update(res);

      if (res.locale) {
        window.calNewLocale = res.locale;
        document.cookie = `calNewLocale=${res.locale}; path=/`;
      }
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
    onSettled: async () => {
      await utils.viewer.me.invalidate();
      revalidateSettingsGeneral();
      revalidateTravelSchedules();
      setIsUpdateBtnLoading(false);
    },
  });

  const timeFormatOptions = [
    { value: 12, label: t("12_hour") },
    { value: 24, label: t("24_hour") },
  ];

  const weekStartOptions = useMemo(
    () => [
      { value: "Sunday", label: nameOfDay(language || localeProp, 0) },
      { value: "Monday", label: nameOfDay(language || localeProp, 1) },
      { value: "Tuesday", label: nameOfDay(language || localeProp, 2) },
      { value: "Wednesday", label: nameOfDay(language || localeProp, 3) },
      { value: "Thursday", label: nameOfDay(language || localeProp, 4) },
      { value: "Friday", label: nameOfDay(language || localeProp, 5) },
      { value: "Saturday", label: nameOfDay(language || localeProp, 6) },
    ],
    [language, localeProp]
  );

  const formMethods = useForm<FormValues>({
    defaultValues: {
      locale: {
        value: localeProp || "",
        label: localeOptions.find((option) => option.value === localeProp)?.label || "",
      },
      timeZone: user.timeZone || "",
      timeFormat: {
        value: user.timeFormat || 12,
        label: timeFormatOptions.find((option) => option.value === user.timeFormat)?.label || 12,
      },
      weekStart: {
        value: user.weekStart,
        label: weekStartOptions.find((option) => option.value === user.weekStart)?.label || "",
      },
      travelSchedules:
        travelSchedules.map((schedule) => {
          return {
            id: schedule.id,
            startDate: schedule.startDate,
            endDate: schedule.endDate ?? undefined,
            timeZone: schedule.timeZone,
          };
        }) || [],
    },
  });
  const {
    formState: { isDirty, isSubmitting },
    reset,
    getValues,
  } = formMethods;
  const isDisabled = isSubmitting || !isDirty;

  const [isAllowSEOIndexingChecked, setIsAllowSEOIndexingChecked] = useState(
    user.organizationSettings?.allowSEOIndexing === false
      ? !!user.organizationSettings?.allowSEOIndexing
      : !!user.allowSEOIndexing
  );
  const [isReceiveMonthlyDigestEmailChecked, setIsReceiveMonthlyDigestEmailChecked] = useState(
    !!user.receiveMonthlyDigestEmail
  );
  const [isRequireBookerEmailVerificationChecked, setIsRequireBookerEmailVerificationChecked] = useState(
    !!user.requiresBookerEmailVerification
  );

  const watchedTzSchedules = formMethods.watch("travelSchedules");
  const watchedTimeFormat = formMethods.watch("timeFormat");
  const activeTimeFormatValue =
    typeof watchedTimeFormat === "object" ? watchedTimeFormat?.value : watchedTimeFormat;
  const liveTimePreview = activeTimeFormatValue === 12 ? "2:30 PM" : "14:30";

  return (
    <SettingsHeader title={t("general")} description={t("general_description")} borderInShellHeader={true}>
      <div>
        <Form
          form={formMethods}
          handleSubmit={async (values) => {
            setIsUpdateBtnLoading(true);
            mutation.mutate({
              ...values,
              locale: values.locale.value,
              timeFormat: values.timeFormat.value,
              weekStart: values.weekStart.value,
            });
          }}>
          <div className="rounded-b-xl border border-[var(--hairline)] border-t-0 bg-card px-4 pt-4 pb-6 sm:px-6">
            <Controller
              name="locale"
              render={({ field: { value, onChange } }) => (
                <>
                  <Label className="text-emphasis">
                    <>{t("language")}</>
                  </Label>
                  <Select<{ label: string; value: string }>
                    className="capitalize"
                    options={localeOptions}
                    value={value}
                    onChange={onChange}
                    data-testid="locale-select"
                  />
                </>
              )}
            />
            <Controller
              name="timeZone"
              control={formMethods.control}
              render={({ field: { value } }) => (
                <>
                  <Label className="text-emphasis mt-6">
                    <>{t("timezone")}</>
                  </Label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="w-full sm:w-1/2">
                      <TimezoneSelect
                        id="timezone"
                        value={value}
                        onChange={(event) => {
                          if (event)
                            formMethods.setValue("timeZone", event.value, {
                              shouldDirty: true,
                            });
                        }}
                      />
                    </div>
                    {!watchedTzSchedules.length && (
                      <Button
                        className="w-full sm:w-1/2"
                        color="secondary"
                        StartIcon="calendar"
                        onClick={() => setIsTZScheduleOpen(true)}>
                        {t("schedule_timezone_change")}
                      </Button>
                    )}
                  </div>
                </>
              )}
            />
            {watchedTzSchedules.length > 0 && (
              <div className="mt-3 rounded-lg border border-subtle bg-muted/40 p-4">
                <Label>{t("travel_schedule")}</Label>
                <div className="border-[var(--hairline)] bg-card mt-4 rounded-md border text-sm">
                  {watchedTzSchedules.map((schedule, index) => {
                    return (
                      <div
                        className={classNames(
                          "flex items-center p-4",
                          index !== 0 ? "border-subtle border-t" : ""
                        )}
                        key={index}>
                        <div>
                          <div className="font-medium font-mono text-foreground text-sm tabular-nums">{`${formatLocalizedDateTime(
                            schedule.startDate,
                            { day: "numeric", month: "long" },
                            language
                          )} ${
                            schedule.endDate
                              ? `- ${formatLocalizedDateTime(
                                  schedule.endDate,
                                  { day: "numeric", month: "long" },
                                  language
                                )}`
                              : ``
                          }`}</div>
                          <div className="text-muted-foreground text-xs">
                            {schedule.timeZone.replace(/_/g, " ")}
                          </div>
                        </div>
                        <Button
                          color="destructive"
                          className="ml-auto"
                          variant="icon"
                          StartIcon="trash-2"
                          onClick={() => {
                            const updatedSchedules = watchedTzSchedules.filter(
                              (s, filterIndex) => filterIndex !== index
                            );
                            formMethods.setValue("travelSchedules", updatedSchedules, { shouldDirty: true });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <Button
                  StartIcon="plus"
                  color="secondary"
                  className="mt-4"
                  onClick={() => setIsTZScheduleOpen(true)}>
                  {t("add")}
                </Button>
              </div>
            )}

            <Controller
              name="timeFormat"
              control={formMethods.control}
              render={({ field: { value } }) => (
                <>
                  <div className="mt-6 flex items-center justify-between gap-2">
                    <Label className="text-emphasis mb-0">
                      <>{t("time_format")}</>
                    </Label>
                    <span
                      data-testid="time-format-live-preview"
                      className="tnum hairline-rim inline-flex items-center rounded-md bg-muted/50 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                      {liveTimePreview}
                    </span>
                  </div>
                  <div className="mt-2">
                    <Select
                      value={
                        timeFormatOptions.find(
                          (option) => option.value === (typeof value === "object" ? value?.value : value)
                        ) || value
                      }
                      options={timeFormatOptions}
                      onChange={(event) => {
                        if (event) {
                          triggerHaptic("selection");
                          formMethods.setValue("timeFormat", { ...event }, { shouldDirty: true });
                        }
                      }}
                    />
                  </div>
                </>
              )}
            />
            <div className="text-subtle mt-2 flex items-center gap-1.5 text-xs">
              <Icon name="info" className="size-3.5 shrink-0" />
              <span>{t("timeformat_profile_hint")}</span>
            </div>
            <Controller
              name="weekStart"
              control={formMethods.control}
              render={({ field: { value } }) => (
                <>
                  <Label className="text-emphasis mt-6">
                    <>{t("start_of_week")}</>
                  </Label>
                  <Select
                    value={
                      weekStartOptions.find(
                        (option) => option.value === (typeof value === "object" ? value?.value : value)
                      ) || value
                    }
                    options={weekStartOptions}
                    onChange={(event) => {
                      if (event) formMethods.setValue("weekStart", { ...event }, { shouldDirty: true });
                    }}
                  />
                </>
              )}
            />
          </div>

          <SectionBottomActions align="end" onReset={() => reset()}>
            <Button
              loading={isUpdateBtnLoading}
              disabled={isDisabled}
              color="primary"
              type="submit"
              data-testid="general-submit-button">
              <>{t("update")}</>
            </Button>
          </SectionBottomActions>
        </Form>

        <SettingsToggle
          data-testid="my-seo-indexing-switch"
          toggleSwitchAtTheEnd={true}
          title={t("seo_indexing")}
          description={t("allow_seo_indexing")}
          disabled={mutation.isPending || user.organizationSettings?.allowSEOIndexing === false}
          checked={isAllowSEOIndexingChecked}
          onCheckedChange={(checked) => {
            setIsAllowSEOIndexingChecked(checked);
            mutation.mutate({ allowSEOIndexing: checked });
          }}
          switchContainerClassName="mt-3 rounded-xl border-[var(--hairline)] bg-card py-5"
          labelClassName="text-sm"
        />

        <SettingsToggle
          toggleSwitchAtTheEnd={true}
          title={t("monthly_digest_email")}
          description={t("monthly_digest_email_description")}
          disabled={mutation.isPending}
          checked={isReceiveMonthlyDigestEmailChecked}
          onCheckedChange={(checked) => {
            setIsReceiveMonthlyDigestEmailChecked(checked);
            mutation.mutate({ receiveMonthlyDigestEmail: checked });
          }}
          switchContainerClassName="mt-3 rounded-xl border-[var(--hairline)] bg-card py-5"
          labelClassName="text-sm"
        />

        <SettingsToggle
          toggleSwitchAtTheEnd={true}
          title={t("require_booker_email_verification")}
          description={t("require_booker_email_verification_description")}
          disabled={mutation.isPending}
          checked={isRequireBookerEmailVerificationChecked}
          onCheckedChange={(checked) => {
            setIsRequireBookerEmailVerificationChecked(checked);
            mutation.mutate({ requiresBookerEmailVerification: checked });
          }}
          switchContainerClassName="mt-3 rounded-xl border-[var(--hairline)] bg-card py-5"
          labelClassName="text-sm"
        />

        <div className="border-[var(--hairline)] mt-3 rounded-xl border bg-card px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-emphasis text-sm font-semibold">{t("account_mode_title")}</p>
                <span className="border-subtle text-default rounded-md border px-2 py-0.5 text-xs font-medium">
                  {activeAccountMode === "team"
                    ? t("account_mode_team_badge")
                    : t("account_mode_personal_badge")}
                </span>
              </div>
              <p className="text-subtle mt-1 text-sm">{t("account_mode_switch_description")}</p>
            </div>
            {activeAccountMode === "team" && (
              <Link href="/ekip">
                <Button color="secondary" type="button">
                  {activeHasTeam ? t("account_mode_manage_team") : t("account_mode_create_team")}
                </Button>
              </Link>
            )}
          </div>

          <div
            className="mt-4 grid gap-3 sm:grid-cols-2"
            role="radiogroup"
            aria-label={t("account_mode_title")}>
            {(
              [
                {
                  type: "personal" as const,
                  title: t("account_type_personal_title"),
                  description: t("account_type_personal_short_description"),
                  icon: UserRoundIcon,
                },
                {
                  type: "team" as const,
                  title: t("account_type_team_title"),
                  description: t("account_type_team_short_description"),
                  icon: UsersIcon,
                },
              ] as const
            ).map((opt) => {
              const selected = (pendingAccountMode ?? activeAccountMode) === opt.type;
              const OptIcon = opt.icon;
              return (
                <button
                  key={opt.type}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={accountModeMutation.isPending}
                  data-testid={`settings-account-type-${opt.type}`}
                  onClick={() => {
                    if (activeAccountMode === opt.type) {
                      if (opt.type === "team") {
                        router.push("/ekip");
                      }
                      return;
                    }
                    triggerHaptic("selection");
                    setSwitchWizardTarget(opt.type);
                  }}
                  className={classNames(
                    "tactile flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors disabled:opacity-60",
                    selected
                      ? "border-foreground/45 bg-foreground/[0.05]"
                      : "border-subtle hover:border-foreground/20 hover:bg-foreground/[0.02]"
                  )}>
                  <span
                    className={classNames(
                      "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                      selected ? "bg-foreground text-background" : "bg-foreground/[0.07] text-foreground"
                    )}>
                    <OptIcon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-emphasis text-sm font-medium">{opt.title}</span>
                      {selected && <CheckIcon className="size-4 text-foreground" aria-hidden="true" />}
                    </span>
                    <span className="text-subtle mt-0.5 block text-xs">{opt.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <AccountSwitchWizard
          open={switchWizardTarget !== null}
          onClose={() => setSwitchWizardTarget(null)}
          targetMode={switchWizardTarget ?? "team"}
          currentMeta={(liveMe?.metadata ?? user.metadata ?? {}) as Record<string, unknown>}
          username={liveMe?.username ?? user.username}
          activeTeam={
            activeTeamSummary
              ? {
                  id: activeTeamSummary.id,
                  name: activeTeamSummary.name,
                  slug: activeTeamSummary.slug ?? null,
                }
              : null
          }
          onCompleted={(nextMode, destination) => {
            setPendingAccountMode(nextMode);
            setSwitchWizardTarget(null);
            revalidateSettingsGeneral();
            if (typeof window !== "undefined") {
              window.location.assign(destination);
              return;
            }
            router.push(destination);
          }}
        />

        <TravelScheduleModal
          open={isTZScheduleOpen}
          onOpenChange={setIsTZScheduleOpen}
          setValue={formMethods.setValue}
          existingSchedules={formMethods.getValues("travelSchedules") ?? []}
        />
      </div>
    </SettingsHeader>
  );
};

export default GeneralView;
