"use client";

import { Button } from "@coss/ui/components/button";
import { Switch } from "@coss/ui/components/switch";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarDaysIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  Link2Icon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { getDefaultAvatarUrl } from "@rondevu/lib/defaultAvatars";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import slugify from "@rondevu/lib/slugify";
import { localStorage } from "@rondevu/lib/webstorage";
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AvatarPicker } from "@rondevu/web/components/avatar/AvatarPicker";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useMemo, useState } from "react";
import { Toaster } from "sonner";

type PageProps = {
  hasPendingInvites: boolean;
  user: RouterOutputs["viewer"]["me"]["get"];
};

type AccountTypeChoice = "personal" | "team";
type SchedulePresetId = "weekdays" | "mon_sat" | "custom";
type BookingOrderChoice = "service_first" | "staff_first";

const TOTAL_STEPS = 4;
const DURATION_OPTIONS = [15, 30, 45, 60] as const;

// Monday-first visual order mapped to JS Date day index (0 = Sun .. 6 = Sat)
const WEEKDAY_BUTTONS = [
  { dayIndex: 1, key: "onboarding_day_mon" },
  { dayIndex: 2, key: "onboarding_day_tue" },
  { dayIndex: 3, key: "onboarding_day_wed" },
  { dayIndex: 4, key: "onboarding_day_thu" },
  { dayIndex: 5, key: "onboarding_day_fri" },
  { dayIndex: 6, key: "onboarding_day_sat" },
  { dayIndex: 0, key: "onboarding_day_sun" },
] as const;

function timeStrToUtcDate(timeStr: string): Date {
  const [h, m] = timeStr.split(":").map((part) => Number(part) || 0);
  return new Date(Date.UTC(1970, 0, 1, h, m, 0));
}

function buildScheduleArray({
  activeDays,
  startTime,
  endTime,
  includeLunchBreak,
}: {
  activeDays: number[];
  startTime: string;
  endTime: string;
  includeLunchBreak: boolean;
}) {
  const activeSet = new Set(activeDays);
  const start = timeStrToUtcDate(startTime);
  const end = timeStrToUtcDate(endTime);
  const lunchStart = timeStrToUtcDate("12:00");
  const lunchEnd = timeStrToUtcDate("13:00");
  const canSplitLunch =
    includeLunchBreak && start.getTime() < lunchStart.getTime() && end.getTime() > lunchEnd.getTime();

  return Array.from({ length: 7 }, (_, dayIdx) => {
    if (!activeSet.has(dayIdx)) return [];
    if (canSplitLunch) {
      return [
        { start, end: lunchStart },
        { start: lunchEnd, end },
      ];
    }
    return [{ start, end }];
  });
}

function stripProtocol(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

const OnboardingPage = ({ user }: PageProps) => {
  const { t, i18n } = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const { reducedMotion } = useAccessibilityPrefs();

  const existingMeta = (user.metadata ?? {}) as Record<string, unknown>;
  const initialAccountType: AccountTypeChoice =
    user.accountMode === "team" || existingMeta.accountType === "team" ? "team" : "personal";

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Step 1: Account type, profile & avatar
  const [accountType, setAccountType] = useState<AccountTypeChoice>(initialAccountType);
  const [displayName, setDisplayName] = useState(user.name ?? "");
  const [slug, setSlug] = useState(user.username ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(user.username));
  const [avatarUrl, setAvatarUrl] = useState<string>(
    user.avatarUrl || getDefaultAvatarUrl(user.id ?? user.username ?? user.name)
  );

  // Step 2: Simple availability
  const [schedulePreset, setSchedulePreset] = useState<SchedulePresetId>("weekdays");
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [includeLunchBreak, setIncludeLunchBreak] = useState(false);

  // Step 3: First service
  const [serviceTitle, setServiceTitle] = useState("");
  const [serviceDuration, setServiceDuration] = useState<number>(30);
  const [servicePrice, setServicePrice] = useState<string>("");
  const [bookingOrder, setBookingOrder] = useState<BookingOrderChoice>("service_first");
  const [serviceCreated, setServiceCreated] = useState(false);

  // Step 4: Link copy feedback
  const [linkCopied, setLinkCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const updateProfile = trpc.viewer.me.updateProfile.useMutation();
  const updateSchedule = trpc.viewer.availability.schedule.update.useMutation();
  const createSchedule = trpc.viewer.availability.schedule.create.useMutation();
  const createEventType = trpc.viewer.eventTypesHeavy.create.useMutation();

  const baseHost = useMemo(() => stripProtocol(WEBAPP_URL), []);
  const cleanSlug = slugify(slug || displayName || "isletmem");
  const publicUrl = `${baseHost}/${accountType === "team" ? `team/${cleanSlug}` : cleanSlug}`;
  const fullPublicHref = `${WEBAPP_URL.replace(/\/$/, "")}/${accountType === "team" ? `team/${cleanSlug}` : cleanSlug}`;

  const parsedPrice = useMemo(() => {
    const cleaned = servicePrice.replace(/[^\d.,]/g, "").replace(",", ".");
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }, [servicePrice]);

  const applyPreset = (preset: SchedulePresetId) => {
    triggerHaptic("selection");
    setSchedulePreset(preset);
    if (preset === "weekdays") {
      setActiveDays([1, 2, 3, 4, 5]);
      setStartTime("09:00");
      setEndTime("18:00");
    } else if (preset === "mon_sat") {
      setActiveDays([1, 2, 3, 4, 5, 6]);
      setStartTime("10:00");
      setEndTime("19:00");
    }
  };

  const toggleDay = (dayIndex: number) => {
    triggerHaptic("selection");
    setSchedulePreset("custom");
    setActiveDays((prev) =>
      prev.includes(dayIndex) ? prev.filter((d) => d !== dayIndex) : [...prev, dayIndex]
    );
  };

  const goBack = () => {
    if (step === 0 || isSaving) return;
    triggerHaptic("selection");
    setDirection(-1);
    setStep((prev) => Math.max(0, prev - 1));
  };

  const advanceStep = (next: number) => {
    setDirection(1);
    setStep(next);
  };

  const handleStep1Next = async () => {
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      showToast(t("onboarding_v2_name_required"), "error");
      return;
    }
    setIsSaving(true);
    try {
      const nextUsername = slugify(slug || trimmedName);
      await updateProfile.mutateAsync({
        name: trimmedName,
        ...(nextUsername && nextUsername !== user.username ? { username: nextUsername } : {}),
        avatarUrl,
        metadata: {
          ...existingMeta,
          accountType,
        },
      });
      if (typeof document !== "undefined" && accountType === "personal") {
        document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "personal" })}; path=/; max-age=31536000; samesite=lax`;
      }
      triggerHaptic("selection");
      advanceStep(1);
    } catch (err) {
      const message = err instanceof Error ? err.message : t("problem_saving_user_profile");
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStep2Next = async () => {
    if (activeDays.length === 0) {
      showToast(t("onboarding_v2_select_day_required"), "error");
      return;
    }
    setIsSaving(true);
    try {
      const schedule = buildScheduleArray({
        activeDays,
        startTime,
        endTime,
        includeLunchBreak,
      });
      if (user.defaultScheduleId) {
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
      triggerHaptic("selection");
      advanceStep(2);
    } catch {
      showToast(t("something_went_wrong"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStep3Next = async (skipService = false) => {
    setIsSaving(true);
    try {
      const trimmedTitle = serviceTitle.trim();
      if (!skipService && trimmedTitle && !serviceCreated) {
        await createEventType.mutateAsync({
          title: trimmedTitle,
          slug: slugify(trimmedTitle) || `hizmet-${serviceDuration}`,
          length: serviceDuration,
          metadata: parsedPrice
            ? {
                displayPrice: {
                  amount: parsedPrice,
                  currency: "TRY",
                },
              }
            : undefined,
        });
        setServiceCreated(true);
      }
      if (accountType === "team") {
        localStorage.setItem("rondevuTeamBookingOrder", bookingOrder);
      }
      triggerHaptic("selection");
      advanceStep(3);
    } catch {
      showToast(t("something_went_wrong"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinish = async () => {
    setIsSaving(true);
    try {
      await updateProfile.mutateAsync({
        completedOnboarding: true,
        avatarUrl,
        metadata: {
          ...existingMeta,
          accountType,
        },
      });
      await utils.viewer.me.get.invalidate();
      triggerHaptic("success");
      const redirectUrl = localStorage.getItem("onBoardingRedirect");
      localStorage.removeItem("onBoardingRedirect");
      if (redirectUrl) {
        router.push(redirectUrl);
        return;
      }
      if (accountType === "team") {
        const hasTeam = (user.teams?.length ?? 0) > 0;
        router.push(hasTeam ? "/ekip" : "/onboarding/team");
        return;
      }
      router.push("/bugun");
    } catch {
      showToast(t("problem_saving_user_profile"), "error");
      setIsSaving(false);
    }
  };

  const copyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(fullPublicHref);
      setLinkCopied(true);
      triggerHaptic("selection");
      showToast(t("link_copied"), "success");
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  const previewServiceTitle = serviceTitle.trim() || t("onboarding_v2_preview_default_service");
  const previewName = displayName.trim() || t("onboarding_v2_preview_default_name");

  return (
    <div
      className="min-h-[100dvh] bg-background font-sans text-foreground antialiased"
      data-testid="onboarding">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-border/60 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[960px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-[18px] tracking-[-0.03em] text-foreground">rOndevu</span>
          </div>

          {/* 4-segment progress bar */}
          <div
            className="flex flex-1 max-w-[220px] items-center gap-1.5"
            role="progressbar"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-label={t("onboarding_v2_progress_label", { current: step + 1, total: TOTAL_STEPS })}>
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-300",
                  idx <= step ? "bg-foreground" : "bg-border"
                )}
              />
            ))}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="sign-out"
            onClick={() => signOut({ callbackUrl: "/auth/logout" })}
            className="text-muted-foreground hover:text-foreground">
            {t("sign_out")}
          </Button>
        </div>
      </header>

      {/* Mobile compact live preview strip */}
      <div className="border-border/60 border-b bg-card/50 px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-[540px] items-center gap-3">
          <img
            src={avatarUrl}
            alt={previewName}
            className="size-9 shrink-0 rounded-full bg-card object-cover ring-1 ring-border"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-[13px] text-foreground">{previewName}</p>
            <p className="truncate text-[12px] text-muted-foreground">{publicUrl}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500/90" aria-hidden="true" />
            {startTime}
          </span>
        </div>
      </div>

      {/* Main 2-column stage */}
      <main className="mx-auto grid min-h-[calc(100dvh-65px)] max-w-[960px] grid-cols-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-10">
        {/* Left column: Step Content */}
        <div className="w-full min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key={step}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * -24 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
              className="space-y-6">
              {/* STEP 1: Account type & Profile */}
              {step === 0 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 1, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="font-semibold text-[24px] text-foreground leading-[1.2] tracking-[-0.02em]">
                      {t("onboarding_v2_step1_title")}
                    </h1>
                    <p className="text-[14px] text-muted-foreground leading-[1.5]">
                      {t("onboarding_v2_step1_subtitle")}
                    </p>
                  </div>

                  {/* Account Type Cards */}
                  <div
                    role="radiogroup"
                    aria-label={t("onboarding_v2_step1_title")}
                    className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        {
                          id: "personal" as const,
                          icon: UserIcon,
                          title: t("account_type_personal_title"),
                          desc: t("onboarding_v2_personal_desc"),
                        },
                        {
                          id: "team" as const,
                          icon: UsersIcon,
                          title: t("account_type_team_title"),
                          desc: t("onboarding_v2_team_desc"),
                        },
                      ] as const
                    ).map((item) => {
                      const selected = accountType === item.id;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-testid={`onboarding-account-${item.id}`}
                          onClick={() => {
                            triggerHaptic("selection");
                            setAccountType(item.id);
                          }}
                          className={cn(
                            "tactile flex items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                            selected
                              ? "border-foreground/50 bg-card shadow-xs"
                              : "border-border bg-card/40 hover:border-foreground/25 hover:bg-card"
                          )}>
                          <span
                            className={cn(
                              "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                              selected ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                            )}>
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[14px] text-foreground">{item.title}</span>
                              {selected && (
                                <CheckIcon className="size-4 shrink-0 text-foreground" aria-hidden="true" />
                              )}
                            </span>
                            <span className="mt-0.5 block text-[12px] text-muted-foreground leading-[1.4]">
                              {item.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Business / Full Name + Live Slug */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_business_name_label")}
                      </span>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => {
                          const next = e.target.value;
                          setDisplayName(next);
                          if (!slugTouched) {
                            setSlug(slugify(next));
                          }
                        }}
                        placeholder={t("onboarding_v2_business_name_placeholder")}
                        data-testid="onboarding-name-input"
                        className="h-10 w-full rounded-xl border border-border bg-card px-3 text-[14px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground"
                      />
                    </label>

                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_slug_label")}
                      </span>
                      <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-card focus-within:border-foreground">
                        <span className="shrink-0 pl-3 text-[12px] text-muted-foreground select-none">
                          {baseHost}/
                        </span>
                        <input
                          type="text"
                          value={slug}
                          onChange={(e) => {
                            setSlugTouched(true);
                            setSlug(slugify(e.target.value));
                          }}
                          placeholder="salonunuz"
                          data-testid="onboarding-slug-input"
                          className="h-full min-w-0 flex-1 bg-transparent pr-3 text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                    </label>
                  </div>

                  {/* Optional Avatar Picker */}
                  <div className="rounded-2xl border border-border bg-card/60 p-4">
                    <AvatarPicker
                      value={avatarUrl}
                      onChange={setAvatarUrl}
                      seed={user.id}
                      label={t("onboarding_v2_avatar_label")}
                      hint={t("onboarding_v2_avatar_hint")}
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      size="lg"
                      disabled={isSaving}
                      data-testid="onboarding-step1-next"
                      onClick={() => void handleStep1Next()}>
                      {isSaving ? t("saving") : t("continue")}
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </>
              )}

              {/* STEP 2: Simple Working Hours */}
              {step === 1 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 2, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="font-semibold text-[24px] text-foreground leading-[1.2] tracking-[-0.02em]">
                      {t("onboarding_v2_step2_title")}
                    </h1>
                    <p className="text-[14px] text-muted-foreground leading-[1.5]">
                      {t("onboarding_v2_step2_subtitle")}
                    </p>
                  </div>

                  {/* 3 Quick Presets */}
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {(
                      [
                        {
                          id: "weekdays" as const,
                          title: t("onboarding_v2_preset_weekdays"),
                          sub: "09:00 – 18:00",
                        },
                        {
                          id: "mon_sat" as const,
                          title: t("onboarding_v2_preset_mon_sat"),
                          sub: "10:00 – 19:00",
                        },
                        {
                          id: "custom" as const,
                          title: t("onboarding_v2_preset_custom"),
                          sub: t("onboarding_v2_preset_custom_sub"),
                        },
                      ] as const
                    ).map((preset) => {
                      const active = schedulePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          className={cn(
                            "tactile rounded-xl border p-3 text-left transition-colors",
                            active
                              ? "border-foreground/50 bg-card shadow-xs"
                              : "border-border bg-card/40 hover:border-foreground/25"
                          )}>
                          <p className="font-medium text-[13px] text-foreground">{preset.title}</p>
                          <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums">
                            {preset.sub}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Day toggles + Start/End + Lunch Break */}
                  <div className="space-y-4 rounded-2xl border border-border bg-card/60 p-4">
                    <div className="space-y-2">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_open_days")}
                      </span>
                      <div className="grid grid-cols-7 gap-1.5">
                        {WEEKDAY_BUTTONS.map((day) => {
                          const isOn = activeDays.includes(day.dayIndex);
                          return (
                            <button
                              key={day.dayIndex}
                              type="button"
                              aria-pressed={isOn}
                              onClick={() => toggleDay(day.dayIndex)}
                              className={cn(
                                "tactile h-10 rounded-lg border font-medium text-[12px] transition-colors",
                                isOn
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                              )}>
                              {t(day.key)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                      <label className="grid gap-1">
                        <span className="text-[12px] text-muted-foreground">
                          {t("onboarding_v2_start_time")}
                        </span>
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => {
                            setSchedulePreset("custom");
                            setStartTime(e.target.value);
                          }}
                          className="h-10 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                        />
                      </label>
                      <span className="mt-5 text-muted-foreground" aria-hidden="true">
                        –
                      </span>
                      <label className="grid gap-1">
                        <span className="text-[12px] text-muted-foreground">
                          {t("onboarding_v2_end_time")}
                        </span>
                        <input
                          type="time"
                          value={endTime}
                          onChange={(e) => {
                            setSchedulePreset("custom");
                            setEndTime(e.target.value);
                          }}
                          className="h-10 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-border/60 border-t pt-3">
                      <div>
                        <p className="font-medium text-[13px] text-foreground">
                          {t("onboarding_v2_lunch_break_label")}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {t("onboarding_v2_lunch_break_hint")}
                        </p>
                      </div>
                      <Switch
                        checked={includeLunchBreak}
                        onCheckedChange={(checked) => {
                          triggerHaptic("selection");
                          setIncludeLunchBreak(Boolean(checked));
                        }}
                        aria-label={t("onboarding_v2_lunch_break_label")}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="ghost" onClick={goBack} disabled={isSaving}>
                      <ArrowLeftIcon className="size-4" aria-hidden="true" />
                      {t("back")}
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      disabled={isSaving}
                      data-testid="onboarding-step2-next"
                      onClick={() => void handleStep2Next()}>
                      {isSaving ? t("saving") : t("continue")}
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </>
              )}

              {/* STEP 3: First Service */}
              {step === 2 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 3, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="font-semibold text-[24px] text-foreground leading-[1.2] tracking-[-0.02em]">
                      {t("onboarding_v2_step3_title")}
                    </h1>
                    <p className="text-[14px] text-muted-foreground leading-[1.5]">
                      {t("onboarding_v2_step3_subtitle")}
                    </p>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-border bg-card/60 p-4">
                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_service_name_label")}
                      </span>
                      <input
                        type="text"
                        value={serviceTitle}
                        onChange={(e) => setServiceTitle(e.target.value)}
                        placeholder={t("onboarding_v2_service_name_placeholder")}
                        data-testid="onboarding-service-title"
                        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_service_duration_label")}
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {DURATION_OPTIONS.map((mins) => {
                          const active = serviceDuration === mins;
                          return (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                triggerHaptic("selection");
                                setServiceDuration(mins);
                              }}
                              className={cn(
                                "tactile h-10 rounded-xl border font-medium text-[13px] tabular-nums transition-colors",
                                active
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                              )}>
                              {mins} {t("minute_timeUnit")}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_v2_service_price_label")}
                      </span>
                      <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-background focus-within:border-foreground">
                        <span className="pl-3 font-medium text-[13px] text-muted-foreground">₺</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={servicePrice}
                          onChange={(e) => setServicePrice(e.target.value)}
                          placeholder={t("onboarding_v2_service_price_placeholder")}
                          className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] text-foreground tabular-nums outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                    </label>

                    {accountType === "team" && (
                      <div className="space-y-1.5 border-border/60 border-t pt-3">
                        <span className="font-medium text-[13px] text-foreground">
                          {t("onboarding_v2_booking_order_label")}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { id: "service_first" as const, label: t("onboarding_v2_order_service_first") },
                              { id: "staff_first" as const, label: t("onboarding_v2_order_staff_first") },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic("selection");
                                setBookingOrder(opt.id);
                              }}
                              className={cn(
                                "tactile h-10 rounded-xl border font-medium text-[13px] transition-colors",
                                bookingOrder === opt.id
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              )}>
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="ghost" onClick={goBack} disabled={isSaving}>
                      <ArrowLeftIcon className="size-4" aria-hidden="true" />
                      {t("back")}
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={isSaving}
                        onClick={() => void handleStep3Next(true)}>
                        {t("onboarding_v2_skip_for_now")}
                      </Button>
                      <Button
                        type="button"
                        size="lg"
                        disabled={isSaving}
                        data-testid="onboarding-step3-next"
                        onClick={() => void handleStep3Next(false)}>
                        {isSaving ? t("saving") : t("continue")}
                        <ArrowRightIcon className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {/* STEP 4: Mini Product Tour & Ready */}
              {step === 3 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 4, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="font-semibold text-[24px] text-foreground leading-[1.2] tracking-[-0.02em]">
                      {t("onboarding_v2_step4_title")}
                    </h1>
                    <p className="text-[14px] text-muted-foreground leading-[1.5]">
                      {t("onboarding_v2_step4_subtitle")}
                    </p>
                  </div>

                  <div className="grid gap-3">
                    {[
                      {
                        icon: Link2Icon,
                        title: t("onboarding_v2_tour_link_title"),
                        desc: t("onboarding_v2_tour_link_desc"),
                      },
                      {
                        icon: CalendarDaysIcon,
                        title: t("onboarding_v2_tour_today_title"),
                        desc: t("onboarding_v2_tour_today_desc"),
                      },
                      {
                        icon: BellIcon,
                        title: t("onboarding_v2_tour_reminders_title"),
                        desc: t("onboarding_v2_tour_reminders_desc"),
                      },
                    ].map((card) => {
                      const CardIcon = card.icon;
                      return (
                        <div
                          key={card.title}
                          className="flex items-start gap-3.5 rounded-2xl border border-border bg-card/70 p-4">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.07] text-foreground">
                            <CardIcon className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[14px] text-foreground">{card.title}</p>
                            <p className="mt-0.5 text-[13px] text-muted-foreground leading-[1.45]">
                              {card.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="ghost" onClick={goBack} disabled={isSaving}>
                      <ArrowLeftIcon className="size-4" aria-hidden="true" />
                      {t("back")}
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      disabled={isSaving}
                      data-testid="onboarding-finish-btn"
                      onClick={() => void handleFinish()}>
                      {isSaving ? t("loading") : t("onboarding_v2_open_dashboard")}
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </>
              )}
            </motion.section>
          </AnimatePresence>
        </div>

        {/* Right column: Live Booking Card Preview (Desktop) */}
        <aside className="hidden lg:block" aria-label={t("onboarding_v2_preview_heading")}>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {/* Preview top bar */}
            <div className="flex items-center justify-between border-border/60 border-b bg-muted/30 px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-muted-foreground">
                <SparklesIcon className="size-3.5" aria-hidden="true" />
                {t("onboarding_v2_preview_heading")}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500/90" aria-hidden="true" />
                {t("onboarding_v2_preview_live")}
              </span>
            </div>

            <div className="space-y-5 p-5">
              {/* Profile header */}
              <div className="flex items-center gap-3.5">
                <img
                  src={avatarUrl}
                  alt={previewName}
                  className="size-12 shrink-0 rounded-full bg-background object-cover ring-1 ring-border"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[16px] text-foreground leading-tight">
                    {previewName}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{publicUrl}</p>
                </div>
              </div>

              {/* First available slot */}
              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-[13px]">
                <span className="text-muted-foreground">{t("onboarding_v2_preview_first_slot")}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground tabular-nums">
                  <ClockIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {t("onboarding_v2_preview_tomorrow")} {startTime}
                </span>
              </div>

              {/* Service preview card */}
              <div className="rounded-xl border border-border bg-background/80 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[14px] text-foreground">
                      {previewServiceTitle}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted-foreground tabular-nums">
                      <span>
                        {serviceDuration} {t("minute_timeUnit")}
                      </span>
                      <span aria-hidden="true" className="text-muted-foreground/45">
                        ·
                      </span>
                      <span>
                        {accountType === "team"
                          ? t("account_type_team_title")
                          : t("account_type_personal_title")}
                      </span>
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-[14px] text-foreground tabular-nums">
                    {parsedPrice ? formatLira(parsedPrice, i18n.language) : t("free")}
                  </span>
                </div>
              </div>

              {/* Copy / Preview actions on step 4 */}
              {step === 3 && (
                <div className="flex items-center gap-2 border-border/60 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => void copyPublicLink()}>
                    {linkCopied ? (
                      <CheckIcon className="size-3.5 text-emerald-500" aria-hidden="true" />
                    ) : (
                      <CopyIcon className="size-3.5" aria-hidden="true" />
                    )}
                    {linkCopied ? t("copied") : t("copy_link")}
                  </Button>
                  <a
                    href={fullPublicHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border px-3 font-medium text-[12px] text-foreground transition-colors hover:bg-muted">
                    <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                    {t("preview")}
                  </a>
                </div>
              )}
            </div>
          </div>
        </aside>
      </main>
      <Toaster position="bottom-right" />
    </div>
  );
};

export default OnboardingPage;
