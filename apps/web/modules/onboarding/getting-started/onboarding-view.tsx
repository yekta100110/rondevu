"use client";

import { Button } from "@coss/ui/components/button";
import { Input } from "@coss/ui/components/input";
import { ArrowUpRightIcon, CalendarIcon, CheckIcon, CopyIcon, MessageCircleIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toTeamSlug } from "@rondevu/features/teams/lib/slug";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { OnboardingLayout } from "../components/OnboardingLayout";

type OnboardingViewProps = {
  userEmail: string;
  initialUser?: RouterOutputs["viewer"]["me"]["get"];
};

type AccountMode = "personal" | "team";

const DURATION_OPTIONS = [30, 45, 60] as const;

const DAY_DEFS_TR = [
  { day: 1, label: "Pzt" },
  { day: 2, label: "Sal" },
  { day: 3, label: "Çar" },
  { day: 4, label: "Per" },
  { day: 5, label: "Cum" },
  { day: 6, label: "Cmt" },
  { day: 0, label: "Paz" },
];

const DAY_DEFS_EN = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

function buildDayTimeDate(hhmm: string): Date {
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, Number.isFinite(h) ? h : 9, Number.isFinite(min) ? min : 0, 0));
}

function buildScheduleMatrix(activeDays: number[], startTime: string, endTime: string) {
  const start = buildDayTimeDate(startTime);
  const end = buildDayTimeDate(endTime);
  return Array.from({ length: 7 }, (_, dayIdx) => (activeDays.includes(dayIdx) ? [{ start, end }] : []));
}

export const OnboardingView = ({ userEmail, initialUser }: OnboardingViewProps) => {
  const router = useRouter();
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const isTr = i18n.language.startsWith("tr");
  const utils = trpc.useUtils();

  const { data: fetchedUser } = trpc.viewer.me.get.useQuery();
  const user = fetchedUser ?? initialUser;
  const updateProfile = trpc.viewer.me.updateProfile.useMutation();
  const createTeam = trpc.viewer.teams.create.useMutation();
  const updateTeam = trpc.viewer.teams.update.useMutation();
  const createEventType = trpc.viewer.eventTypesHeavy.create.useMutation();
  const updateSchedule = trpc.viewer.availability.schedule.update.useMutation();
  const createSchedule = trpc.viewer.availability.schedule.create.useMutation();

  const initialMeta = (initialUser?.metadata ?? {}) as Record<string, unknown>;
  const initialMode: AccountMode =
    initialUser?.accountMode === "team" || initialMeta.accountType === "team" ? "team" : "personal";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [businessName, setBusinessName] = useState(initialUser?.name ?? "");
  const [slug, setSlug] = useState(initialUser?.username ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialUser?.username));
  const [createdTeamId, setCreatedTeamId] = useState<number | null>(
    initialUser?.teamSummary?.id ?? initialUser?.teams?.[0]?.id ?? null
  );

  // Step 2: First service & working hours
  const [serviceTitle, setServiceTitle] = useState("");
  const [serviceDuration, setServiceDuration] = useState<number>(45);
  const [servicePrice, setServicePrice] = useState("");
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("19:00");

  // Step 3: Ready
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (user?.name && !businessName) {
      setBusinessName(user.name);
    }
    if (user?.username && !slugTouched && !slug) {
      setSlug(user.username);
    }
  }, [user?.name, user?.username, businessName, slug, slugTouched]);

  const cleanSlug = useMemo(() => toTeamSlug(slug || businessName) || "isletmem", [slug, businessName]);
  const hostDisplay = useMemo(() => WEBAPP_URL.replace(/^https?:\/\//, "").replace(/\/$/, ""), []);
  const publicPath = mode === "team" ? `/team/${cleanSlug}` : `/${cleanSlug}`;
  const fullPublicUrl = `${WEBAPP_URL.replace(/\/$/, "")}${publicPath}`;
  const displayPublicUrl = `${hostDisplay}${publicPath}`;

  const dayDefs = isTr ? DAY_DEFS_TR : DAY_DEFS_EN;

  const toggleDay = (day: number) => {
    triggerHaptic("selection");
    setActiveDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = businessName.trim();
    if (trimmedName.length < 2) {
      showToast(t("onboarding_v2_name_required"), "error");
      return;
    }

    setSaving(true);
    try {
      await updateProfile.mutateAsync({
        name: trimmedName,
        ...(mode === "personal" && cleanSlug !== user?.username ? { username: cleanSlug } : {}),
        metadata: {
          ...((user?.metadata as Record<string, unknown> | null) ?? {}),
          accountType: mode,
        },
      });

      if (mode === "team") {
        let teamId = createdTeamId ?? user?.teamSummary?.id ?? user?.teams?.[0]?.id ?? null;
        if (!teamId) {
          const created = await createTeam.mutateAsync({
            name: trimmedName,
            slug: cleanSlug,
            bookingOrder: "service",
          });
          teamId = created?.id ?? null;
          if (teamId) setCreatedTeamId(teamId);
        } else {
          await updateTeam.mutateAsync({
            teamId,
            name: trimmedName,
            slug: cleanSlug,
            bookingOrder: "service",
          });
        }
        if (typeof document !== "undefined" && teamId) {
          document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "team", teamId })}; path=/; max-age=31536000; samesite=lax`;
        }
      } else if (typeof document !== "undefined") {
        document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "personal" })}; path=/; max-age=31536000; samesite=lax`;
      }

      triggerHaptic("selection");
      setStep(2);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeDays.length === 0) {
      showToast(t("onboarding_v2_select_day_required"), "error");
      return;
    }

    setSaving(true);
    try {
      const schedule = buildScheduleMatrix(activeDays, startTime, endTime);
      if (user?.defaultScheduleId) {
        await updateSchedule.mutateAsync({
          scheduleId: user.defaultScheduleId,
          name: t("default_schedule_name"),
          schedule,
        });
      } else {
        await createSchedule.mutateAsync({
          name: t("default_schedule_name"),
          schedule,
        });
      }

      const trimmedTitle = serviceTitle.trim();
      if (trimmedTitle) {
        const parsedPrice = Number(servicePrice.replace(",", "."));
        const validPrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null;
        await createEventType.mutateAsync({
          title: trimmedTitle,
          slug: toTeamSlug(trimmedTitle) || `hizmet-${serviceDuration}`,
          length: serviceDuration,
          metadata: validPrice
            ? {
                displayPrice: {
                  amount: validPrice,
                  currency: "TRY",
                },
              }
            : undefined,
        });
      }

      await updateProfile.mutateAsync({ completedOnboarding: true });
      await utils.viewer.me.invalidate();
      triggerHaptic("success");
      setStep(3);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullPublicUrl);
      triggerHaptic("success");
      showToast(t("link_copied"), "success");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `${businessName.trim() || "rOndevu"} — ${fullPublicUrl}`
  )}`;

  return (
    <OnboardingLayout userEmail={userEmail} currentStep={step} totalSteps={3}>
      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <m.form
            key="step-1"
            onSubmit={handleStep1Submit}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
            className="flex flex-col gap-5">
            <div>
              <h1 className="type-title-2 text-foreground">{t("onboarding_fast_step1_title")}</h1>
              <p className="type-footnote mt-1 text-muted-foreground">{t("onboarding_fast_step1_desc")}</p>
            </div>

            <FluidSegmentedControl<AccountMode>
              id="onboarding-account-mode"
              value={mode}
              onChange={(next) => {
                triggerHaptic("selection");
                setMode(next);
              }}
              className="grid w-full grid-cols-2"
              options={[
                { value: "personal", label: t("onboarding_plan_personal_title") },
                { value: "team", label: t("onboarding_plan_team_title") },
              ]}
            />

            <div className="grid gap-1.5">
              <label htmlFor="onb-name" className="type-caption font-medium text-foreground">
                {t("onboarding_fast_business_name_label")}
              </label>
              <Input
                id="onb-name"
                value={businessName}
                onChange={(e) => {
                  const val = e.target.value;
                  setBusinessName(val);
                  if (!slugTouched) {
                    setSlug(toTeamSlug(val));
                  }
                }}
                placeholder={t("onboarding_fast_business_name_placeholder")}
                required
              />
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="onb-slug" className="type-caption font-medium text-foreground">
                {t("onboarding_fast_link_label")}
              </label>
              <div className="flex items-center overflow-hidden rounded-xl border border-border bg-background focus-within:ring-2 focus-within:ring-ring">
                <span className="shrink-0 select-none border-r border-[var(--hairline)] bg-muted/40 px-3 py-2 font-mono text-xs text-muted-foreground">
                  {hostDisplay}/{mode === "team" ? "team/" : ""}
                </span>
                <input
                  id="onb-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(toTeamSlug(e.target.value));
                  }}
                  placeholder="isletmen"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-xs text-foreground outline-none"
                />
              </div>
            </div>

            <Button type="submit" disabled={saving} className="mt-2 h-11 w-full rounded-xl">
              {saving ? t("loading") : t("continue")}
            </Button>
          </m.form>
        )}

        {step === 2 && (
          <m.form
            key="step-2"
            onSubmit={handleStep2Submit}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
            className="flex flex-col gap-5">
            <div>
              <h1 className="type-title-2 text-foreground">{t("onboarding_fast_step2_title")}</h1>
              <p className="type-footnote mt-1 text-muted-foreground">{t("onboarding_fast_step2_desc")}</p>
            </div>

            <div className="grid gap-3 rounded-xl border border-[var(--hairline)] bg-muted/20 p-4">
              <div className="grid gap-1.5">
                <label htmlFor="onb-service" className="type-caption font-medium text-foreground">
                  {t("onboarding_fast_service_name_label")}
                </label>
                <Input
                  id="onb-service"
                  value={serviceTitle}
                  onChange={(e) => setServiceTitle(e.target.value)}
                  placeholder={t("onboarding_fast_service_name_placeholder")}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <span className="type-caption font-medium text-foreground">{t("duration")}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DURATION_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          triggerHaptic("selection");
                          setServiceDuration(mins);
                        }}
                        className={cn(
                          "tactile tnum h-9 rounded-lg border text-xs font-medium transition-colors",
                          serviceDuration === mins
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}>
                        {mins} {t("minute_timeUnit")}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="onb-price" className="type-caption font-medium text-foreground">
                    {t("onboarding_fast_price_optional")}
                  </label>
                  <Input
                    id="onb-price"
                    inputMode="decimal"
                    value={servicePrice}
                    onChange={(e) => setServicePrice(e.target.value)}
                    placeholder="₺500"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-[var(--hairline)] bg-muted/20 p-4">
              <span className="type-caption font-medium text-foreground">{t("availability")}</span>
              <div className="grid grid-cols-7 gap-1">
                {dayDefs.map((d) => {
                  const active = activeDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => toggleDay(d.day)}
                      className={cn(
                        "tactile flex h-9 items-center justify-center rounded-lg border text-xs font-medium transition-colors",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}>
                      {d.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  aria-label={t("start_time")}
                  className="tnum h-9 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  aria-label={t("end_time")}
                  className="tnum h-9 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground"
                />
              </div>
            </div>

            <div className="mt-1 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setStep(1)}
                className="h-11 rounded-xl px-4">
                {t("back")}
              </Button>
              <Button type="submit" disabled={saving} className="h-11 flex-1 rounded-xl">
                {saving ? t("loading") : t("finish")}
              </Button>
            </div>
          </m.form>
        )}

        {step === 3 && (
          <m.div
            key="step-3"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
            className="flex flex-col gap-5">
            <div>
              <h1 className="type-title-2 text-foreground">{t("onboarding_fast_step3_title")}</h1>
              <p className="type-footnote mt-1 text-muted-foreground">{t("onboarding_fast_step3_desc")}</p>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-[var(--hairline)] bg-muted/25 p-4">
              <p className="truncate font-mono text-xs text-foreground">{displayPublicUrl}</p>
              <div className="grid grid-cols-3 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
                  {copied ? t("link_copied") : t("copy")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  render={<a href={fullPublicUrl} target="_blank" rel="noreferrer" />}>
                  <ArrowUpRightIcon className="size-3.5" />
                  {t("view_public_page")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  render={<a href={whatsappShareHref} target="_blank" rel="noreferrer" />}>
                  <MessageCircleIcon className="size-3.5" />
                  WhatsApp
                </Button>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => {
                triggerHaptic("success");
                router.push("/bugun");
              }}
              className="h-11 w-full rounded-xl">
              {t("onboarding_fast_go_to_panel")}
            </Button>

            <Link
              href="/settings/my-account/calendars"
              className="type-footnote mx-auto inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground">
              <CalendarIcon className="size-3.5" aria-hidden="true" />
              {t("onboarding_fast_connect_calendar_optional")}
            </Link>
          </m.div>
        )}
      </AnimatePresence>
    </OnboardingLayout>
  );
};
