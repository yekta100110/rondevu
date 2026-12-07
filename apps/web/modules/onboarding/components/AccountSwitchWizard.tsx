"use client";

import { Button } from "@coss/ui/components/button";
import { Switch } from "@coss/ui/components/switch";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  InfoIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import slugify from "@rondevu/lib/slugify";
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

type TargetMode = "personal" | "team";

export type AccountSwitchWizardProps = {
  open: boolean;
  onClose: () => void;
  targetMode: TargetMode;
  currentMeta: Record<string, unknown>;
  username?: string | null;
  activeTeam?: { id: number; name: string; slug: string | null } | null;
  onCompleted: (nextMode: TargetMode, destination: string) => void;
};

function stripProtocol(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function AccountSwitchWizard({
  open,
  onClose,
  targetMode,
  currentMeta,
  username,
  activeTeam,
  onCompleted,
}: AccountSwitchWizardProps) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const { reducedMotion } = useAccessibilityPrefs();

  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [teamName, setTeamName] = useState(activeTeam?.name ?? "");
  const [teamSlug, setTeamSlug] = useState(activeTeam?.slug ?? "");
  const [transferCustomers, setTransferCustomers] = useState(true);
  const [transferServices, setTransferServices] = useState(true);
  const [transferSchedule, setTransferSchedule] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isToTeam = targetMode === "team";

  const { data: eventTypes } = trpc.viewer.eventTypes.list.useQuery(undefined, {
    enabled: open,
  });

  const updateProfile = trpc.viewer.me.updateProfile.useMutation();

  useEffect(() => {
    if (open) {
      setWizardStep(1);
      setTeamName(activeTeam?.name ?? "");
      setTeamSlug(activeTeam?.slug ?? "");
      setTransferCustomers(true);
      setTransferServices(true);
      setTransferSchedule(true);
    }
  }, [open, activeTeam?.name, activeTeam?.slug]);

  const serviceCount = eventTypes?.length ?? 0;
  const baseHost = useMemo(() => stripProtocol(WEBAPP_URL), []);
  const previewDestinationUrl = isToTeam
    ? `${baseHost}/team/${slugify(teamSlug || teamName || activeTeam?.slug || "ekip")}`
    : `${baseHost}/${username || "hesabim"}`;

  if (!open) return null;

  const handleConfirmSwitch = async () => {
    setIsSubmitting(true);
    try {
      const nextMeta: Record<string, unknown> = {
        ...currentMeta,
        accountType: targetMode,
        lastAccountSwitch: {
          to: targetMode,
          transferCustomers,
          transferServices,
          transferSchedule: isToTeam ? transferSchedule : false,
          switchedAt: new Date().toISOString(),
        },
      };

      if (typeof document !== "undefined") {
        if (targetMode === "personal") {
          document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "personal" })}; path=/; max-age=31536000; samesite=lax`;
        } else if (activeTeam?.id) {
          document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "team", teamId: activeTeam.id })}; path=/; max-age=31536000; samesite=lax`;
        } else {
          document.cookie = `${WORKSPACE_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
        }
      }

      await updateProfile.mutateAsync({
        metadata: nextMeta,
      });

      await utils.viewer.me.get.invalidate();
      triggerHaptic("success");
      showToast(t("account_switch_success"), "success");

      const destination = isToTeam
        ? activeTeam?.id
          ? `/ekip?teamId=${activeTeam.id}`
          : `/onboarding/team${teamName.trim() ? `?name=${encodeURIComponent(teamName.trim())}` : ""}`
        : "/bugun";
      onCompleted(targetMode, destination);
    } catch {
      showToast(t("error_updating_settings"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-switch-wizard-title"
      data-testid="account-switch-wizard">
      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
        className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl font-sans antialiased">
        {/* Header */}
        <div className="flex items-center justify-between border-border/60 border-b px-5 py-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {isToTeam ? (
                <UserIcon className="size-4" aria-hidden="true" />
              ) : (
                <UsersIcon className="size-4" aria-hidden="true" />
              )}
              {isToTeam ? t("account_type_personal_title") : t("account_type_team_title")}
            </span>
            <ArrowRightIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-foreground">
              {isToTeam ? (
                <UsersIcon className="size-4" aria-hidden="true" />
              ) : (
                <UserIcon className="size-4" aria-hidden="true" />
              )}
              {isToTeam ? t("account_type_team_title") : t("account_type_personal_title")}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label={t("close")}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          <AnimatePresence mode="wait" initial={false}>
            {wizardStep === 1 ? (
              <motion.div
                key="step-1"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="space-y-5">
                <div>
                  <h2
                    id="account-switch-wizard-title"
                    className="font-semibold text-[18px] text-foreground leading-snug">
                    {isToTeam ? t("account_switch_to_team_title") : t("account_switch_to_personal_title")}
                  </h2>
                  <p className="mt-1 text-[13px] text-muted-foreground leading-[1.45]">
                    {isToTeam
                      ? t("account_switch_to_team_subtitle")
                      : t("account_switch_to_personal_subtitle")}
                  </p>
                </div>

                {isToTeam && !activeTeam && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("account_switch_team_name")}
                      </span>
                      <input
                        type="text"
                        value={teamName}
                        onChange={(e) => {
                          setTeamName(e.target.value);
                          setTeamSlug(slugify(e.target.value));
                        }}
                        placeholder={t("account_switch_team_name_placeholder")}
                        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground outline-none focus:border-foreground"
                      />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("account_switch_team_slug")}
                      </span>
                      <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-background focus-within:border-foreground">
                        <span className="pl-2.5 text-[12px] text-muted-foreground">/team/</span>
                        <input
                          type="text"
                          value={teamSlug}
                          onChange={(e) => setTeamSlug(slugify(e.target.value))}
                          placeholder="ekibiniz"
                          className="h-full min-w-0 flex-1 bg-transparent pr-2.5 text-[13px] text-foreground outline-none"
                        />
                      </div>
                    </label>
                  </div>
                )}

                {!isToTeam && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[13px] text-foreground">
                    <InfoIcon className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
                    <p className="leading-[1.45]">{t("account_switch_to_personal_notice")}</p>
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="font-medium text-[13px] text-foreground">
                    {isToTeam
                      ? t("account_switch_transfer_heading_team")
                      : t("account_switch_transfer_heading_personal")}
                  </p>

                  <div className="divide-y divide-border/60 rounded-xl border border-border bg-background/60">
                    <label className="flex cursor-pointer items-start justify-between gap-3 p-3.5">
                      <span className="min-w-0">
                        <span className="block font-medium text-[13px] text-foreground">
                          {t("account_switch_transfer_customers")}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-muted-foreground">
                          {t("account_switch_transfer_customers_desc")}
                        </span>
                      </span>
                      <Switch
                        checked={transferCustomers}
                        onCheckedChange={(v) => {
                          triggerHaptic("selection");
                          setTransferCustomers(Boolean(v));
                        }}
                      />
                    </label>

                    <label className="flex cursor-pointer items-start justify-between gap-3 p-3.5">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-medium text-[13px] text-foreground">
                          <span>{t("account_switch_transfer_services")}</span>
                          {serviceCount > 0 && (
                            <span className="text-[12px] font-normal text-muted-foreground tabular-nums">
                              ({t("account_switch_service_count", { count: serviceCount })})
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-muted-foreground">
                          {t("account_switch_transfer_services_desc")}
                        </span>
                      </span>
                      <Switch
                        checked={transferServices}
                        onCheckedChange={(v) => {
                          triggerHaptic("selection");
                          setTransferServices(Boolean(v));
                        }}
                      />
                    </label>

                    {isToTeam && (
                      <label className="flex cursor-pointer items-start justify-between gap-3 p-3.5">
                        <span className="min-w-0">
                          <span className="block font-medium text-[13px] text-foreground">
                            {t("account_switch_transfer_schedule")}
                          </span>
                          <span className="mt-0.5 block text-[12px] text-muted-foreground">
                            {t("account_switch_transfer_schedule_desc")}
                          </span>
                        </span>
                        <Switch
                          checked={transferSchedule}
                          onCheckedChange={(v) => {
                            triggerHaptic("selection");
                            setTransferSchedule(Boolean(v));
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step-2"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="space-y-4">
                <div>
                  <h2
                    id="account-switch-wizard-title"
                    className="font-semibold text-[18px] text-foreground leading-snug">
                    {t("account_switch_summary_title")}
                  </h2>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {t("account_switch_summary_subtitle")}
                  </p>
                </div>

                <div className="space-y-2.5 rounded-xl border border-border bg-background/60 p-4 text-[13px]">
                  {[
                    {
                      enabled: transferCustomers,
                      label: t("account_switch_transfer_customers"),
                    },
                    {
                      enabled: transferServices,
                      label: t("account_switch_transfer_services"),
                    },
                    ...(isToTeam
                      ? [
                          {
                            enabled: transferSchedule,
                            label: t("account_switch_transfer_schedule"),
                          },
                        ]
                      : []),
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span className="text-foreground">{row.label}</span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 font-medium text-[12px]",
                          row.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                        )}>
                        {row.enabled && <CheckIcon className="size-3.5" aria-hidden="true" />}
                        {row.enabled ? t("account_switch_included") : t("account_switch_skipped")}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-[13px]">
                  <span className="text-muted-foreground">{t("account_switch_new_link_label")}</span>
                  <p className="mt-0.5 truncate font-medium text-foreground">{previewDestinationUrl}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-border/60 border-t bg-muted/20 px-5 py-3.5">
          {wizardStep === 1 ? (
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
              {t("cancel")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                triggerHaptic("selection");
                setWizardStep(1);
              }}
              disabled={isSubmitting}>
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              {t("back")}
            </Button>
          )}

          {wizardStep === 1 ? (
            <Button
              type="button"
              data-testid="account-switch-next"
              onClick={() => {
                triggerHaptic("selection");
                setWizardStep(2);
              }}>
              {t("continue")}
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={isSubmitting}
              data-testid="account-switch-confirm"
              onClick={() => void handleConfirmSwitch()}>
              {isSubmitting ? t("saving") : t("account_switch_complete_btn")}
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
