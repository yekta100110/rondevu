"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { Switch } from "@coss/ui/components/switch";
import { InfoIcon, PhoneCallIcon, RefreshCwIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { VoiceConfirmScheduleMode } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { SectionCard } from "~/dashboard/components/primitives";
import { TrustedNumbersSection } from "./components/trusted-numbers-section";

const HOURS_BEFORE_OPTIONS = [1, 2, 3, 4, 6] as const;
const FIXED_TIME_OPTIONS = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "12:00"] as const;

interface DraftSettings {
  enabled: boolean;
  scheduleMode: VoiceConfirmScheduleMode;
  hoursBefore: number;
  fixedTimeHHMM: string;
  skipTrustedPhones: boolean;
  maxRetries: number;
}

export function VoiceConfirmationView() {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();

  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });
  const { data: permData } = trpc.viewer.teams.myPermissions.useQuery(undefined, { staleTime: 60_000 });
  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = trpc.viewer.voiceConfirmation.getSettings.useQuery();

  const [draft, setDraft] = useState<DraftSettings | null>(null);
  const [undoBanner, setUndoBanner] = useState<{ message: string; onUndo: () => void } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setDraft({
      enabled: settings.enabled,
      scheduleMode: settings.scheduleMode,
      hoursBefore: settings.hoursBefore,
      fixedTimeHHMM: settings.fixedTimeHHMM,
      skipTrustedPhones: settings.skipTrustedPhones,
      maxRetries: settings.maxRetries,
    });
  }, [settings]);

  useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => setUndoBanner(null), 6000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const updateMut = trpc.viewer.voiceConfirmation.updateSettings.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      showToast(t("voice_settings_saved"), "success");
      void utils.viewer.voiceConfirmation.getSettings.invalidate();
      void utils.viewer.voiceConfirmation.teamDailySchedule.invalidate();
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const isReadOnly = Boolean(
    permData?.active.mode === "team" &&
      permData.active.team?.staffRole !== "OWNER" &&
      permData.active.team?.staffRole !== "ADMIN"
  );

  if (isPending || !draft || !settings) {
    return (
      <div className="mx-auto grid max-w-3xl gap-6 pb-20">
        <div className="h-16 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-56 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-44 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-60 animate-pulse rounded-xl bg-muted/40" />
      </div>
    );
  }

  if (isError) {
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("something_went_wrong")}
        primaryAction={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCwIcon className="size-3.5" />
            {t("try_again")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  const isDirty =
    draft.enabled !== settings.enabled ||
    draft.scheduleMode !== settings.scheduleMode ||
    draft.hoursBefore !== settings.hoursBefore ||
    draft.fixedTimeHHMM !== settings.fixedTimeHHMM ||
    draft.skipTrustedPhones !== settings.skipTrustedPhones ||
    draft.maxRetries !== settings.maxRetries;

  const businessLabel =
    (permData?.active.mode === "team" ? me?.teamSummary?.name : null) ||
    me?.name ||
    me?.username ||
    "rOndevu";

  const handleSave = () => {
    if (isReadOnly) return;
    updateMut.mutate({
      enabled: draft.enabled,
      scheduleMode: draft.scheduleMode,
      hoursBefore: draft.hoursBefore,
      fixedTimeHHMM: draft.fixedTimeHHMM,
      skipTrustedPhones: draft.skipTrustedPhones,
      maxRetries: draft.maxRetries,
    });
  };

  const handleReset = () => {
    triggerHaptic("selection");
    setDraft({
      enabled: settings.enabled,
      scheduleMode: settings.scheduleMode,
      hoursBefore: settings.hoursBefore,
      fixedTimeHHMM: settings.fixedTimeHHMM,
      skipTrustedPhones: settings.skipTrustedPhones,
      maxRetries: settings.maxRetries,
    });
  };

  const retryChoices = [
    {
      value: 1,
      title: t("voice_no_answer_retry_title"),
      desc: t("voice_no_answer_retry_desc"),
    },
    {
      value: 2,
      title: t("voice_no_answer_retry_twice_title"),
      desc: t("voice_no_answer_retry_twice_desc"),
    },
    {
      value: 0,
      title: t("voice_no_answer_wait_title"),
      desc: t("voice_no_answer_wait_desc"),
    },
  ];

  return (
    <div className="mx-auto grid max-w-3xl gap-6 pb-24" data-testid="voice-confirmation-settings-view">
      {/* Page Header + Master Switch */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-[inset_0_1px_0_var(--glass-specular)] sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <PhoneCallIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <h1 className="type-title-2">{t("voice_settings_title")}</h1>
          </div>
          <p className="type-footnote mt-1 text-muted-foreground">{t("voice_settings_subtitle")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-xs text-foreground">
            <span
              className={cn(
                "size-1.5 rounded-full",
                draft.enabled ? "bg-emerald-500/90" : "bg-muted-foreground/40"
              )}
              aria-hidden="true"
            />
            {draft.enabled ? t("voice_status_active") : t("voice_status_inactive")}
          </span>
          <Switch
            checked={draft.enabled}
            disabled={isReadOnly}
            onCheckedChange={(checked) => {
              triggerHaptic("selection");
              setDraft((prev) => (prev ? { ...prev, enabled: Boolean(checked) } : prev));
            }}
            aria-label={t("voice_master_toggle")}
          />
        </div>
      </div>

      {/* Notices */}
      {isReadOnly && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-muted-foreground text-xs">
          <InfoIcon className="size-4 shrink-0" />
          <span>{t("voice_readonly_notice")}</span>
        </div>
      )}

      {!draft.enabled && (
        <div className="flex items-center gap-2 rounded-xl border border-border/80 bg-muted/25 px-4 py-3 text-muted-foreground text-xs">
          <InfoIcon className="size-4 shrink-0" />
          <span>{t("voice_disabled_notice")}</span>
        </div>
      )}

      {settings.simulationMode && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--signal-warn)]/35 bg-muted/25 px-4 py-2.5 text-muted-foreground text-xs">
          <span className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
          <span>{t("voice_simulation_notice")}</span>
        </div>
      )}

      {/* 6-second Undo Banner for Trusted List actions */}
      <AnimatePresence>
        {undoBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            className="material-regular flex items-center justify-between gap-3 rounded-xl border border-[var(--signal-warn)]/35 px-4 py-2.5 text-foreground text-xs">
            <span>{undoBanner.message}</span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                undoBanner.onUndo();
                setUndoBanner(null);
              }}>
              {t("dash_action_undo")}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card 1: Schedule & No-Answer Behavior */}
      <div className={cn(!draft.enabled && "pointer-events-none opacity-55 transition-opacity")}>
        <SectionCard title={t("voice_schedule_card_title")} bodyClassName="grid gap-5">
          <div className="grid gap-3">
            <FluidSegmentedControl
              id="voice-schedule-mode"
              size="sm"
              value={draft.scheduleMode}
              onChange={(next) => {
                if (isReadOnly) return;
                setDraft((prev) => (prev ? { ...prev, scheduleMode: next } : prev));
              }}
              options={[
                {
                  value: VoiceConfirmScheduleMode.HOURS_BEFORE,
                  label: t("voice_schedule_mode_before"),
                },
                {
                  value: VoiceConfirmScheduleMode.FIXED_TIME_ON_DAY,
                  label: t("voice_schedule_mode_fixed"),
                },
              ]}
            />

            {draft.scheduleMode === VoiceConfirmScheduleMode.HOURS_BEFORE ? (
              <div className="flex flex-wrap gap-2">
                {HOURS_BEFORE_OPTIONS.map((hours) => {
                  const active = draft.hoursBefore === hours;
                  return (
                    <button
                      key={hours}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => {
                        triggerHaptic("selection");
                        setDraft((prev) => (prev ? { ...prev, hoursBefore: hours } : prev));
                      }}
                      className={cn(
                        "tactile tnum h-9 rounded-lg border px-3 font-medium text-xs transition-colors",
                        active
                          ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                      )}>
                      {t("voice_schedule_hours_before", { hours })}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid gap-2">
                <div className="flex flex-wrap gap-2">
                  {FIXED_TIME_OPTIONS.map((hhmm) => {
                    const active = draft.fixedTimeHHMM === hhmm;
                    return (
                      <button
                        key={hhmm}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          triggerHaptic("selection");
                          setDraft((prev) => (prev ? { ...prev, fixedTimeHHMM: hhmm } : prev));
                        }}
                        className={cn(
                          "tactile tnum h-9 rounded-lg border px-3 font-mono font-medium text-xs transition-colors",
                          active
                            ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                            : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                        )}>
                        {hhmm}
                      </button>
                    );
                  })}
                </div>
                <p className="type-micro text-muted-foreground">{t("voice_schedule_fixed_hint")}</p>
              </div>
            )}

            <p className="type-micro text-muted-foreground">{t("voice_quiet_hours_note")}</p>
          </div>

          {/* No-answer behavior */}
          <div className="grid gap-2.5 border-border/60 border-t pt-4">
            <p className="font-medium text-foreground text-xs">{t("voice_no_answer_title")}</p>
            <div className="grid gap-2">
              {retryChoices.map((choice) => {
                const selected = draft.maxRetries === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => {
                      triggerHaptic("selection");
                      setDraft((prev) => (prev ? { ...prev, maxRetries: choice.value } : prev));
                    }}
                    className={cn(
                      "tactile flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                      selected
                        ? "border-foreground bg-muted/40"
                        : "border-border/80 bg-background/50 hover:border-foreground/30"
                    )}>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                        selected ? "border-foreground" : "border-muted-foreground/50"
                      )}>
                      {selected && <span className="size-2 rounded-full bg-foreground" />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-foreground text-xs">{choice.title}</p>
                      <p className="mt-0.5 text-muted-foreground text-xs leading-relaxed">{choice.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Card 2: IVR Preview */}
      <div className={cn(!draft.enabled && "pointer-events-none opacity-55 transition-opacity")}>
        <SectionCard title={t("voice_ivr_card_title")} bodyClassName="grid gap-4">
          <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
              <span className="font-medium text-foreground">{t("voice_ivr_preview_label")}</span>
              <span className="type-micro">{t("voice_ivr_preview_meta")}</span>
            </div>
            <p className="text-foreground text-sm leading-relaxed">
              &ldquo;
              {t("voice_ivr_preview_text", {
                business: businessLabel,
                time: "14:30",
              })}
              &rdquo;
            </p>
            <div className="grid grid-cols-1 gap-2 border-border/60 border-t pt-3 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-background/60 p-2.5">
                <span className="tnum inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono font-semibold text-xs">
                  1
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-foreground text-xs">{t("voice_ivr_key_1_title")}</p>
                  <p className="type-micro mt-0.5 text-muted-foreground">{t("voice_ivr_key_1_desc")}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-background/60 p-2.5">
                <span className="tnum inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono font-semibold text-xs">
                  2
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-foreground text-xs">{t("voice_ivr_key_2_title")}</p>
                  <p className="type-micro mt-0.5 text-muted-foreground">{t("voice_ivr_key_2_desc")}</p>
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Card 3: Trusted Numbers (Always active even when master switch is off) */}
      <TrustedNumbersSection
        skipTrustedPhones={draft.skipTrustedPhones}
        onSkipTrustedPhonesChange={(next) =>
          setDraft((prev) => (prev ? { ...prev, skipTrustedPhones: next } : prev))
        }
        readOnly={isReadOnly}
        onUndoBanner={setUndoBanner}
      />

      {/* Sticky SaveBar */}
      <AnimatePresence>
        {isDirty && !isReadOnly && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            className="material-regular fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 shadow-[var(--elev-lg)]">
            <span className="font-medium text-foreground text-xs">{t("avail_unsaved_changes")}</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleReset}
                disabled={updateMut.isPending}>
                {t("dash_action_undo")}
              </Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={updateMut.isPending}>
                {t("save")}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default VoiceConfirmationView;
