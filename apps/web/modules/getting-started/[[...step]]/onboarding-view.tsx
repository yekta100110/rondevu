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
  MessageCircleIcon,
  PlusIcon,
  Trash2Icon,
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
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  ScrollEdgeBar,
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
type BookingOrderChoice = "service" | "staff";
type ServiceLocationMode = "in_person" | "online";

interface ServiceDraft {
  id: string;
  title: string;
  duration: number;
  price: string;
  locationMode: ServiceLocationMode;
}

interface AddedStaffItem {
  label: string;
  mode: "managed" | "invite";
}

const TOTAL_STEPS = 5;
const DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;
const BRAND_COLOR_PRESETS = ["#18181B", "#0F766E", "#1D4ED8", "#7C3AED", "#B45309", "#BE123C"] as const;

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
  saturdayCustom,
  satStartTime,
  satEndTime,
  includeLunchBreak,
  lunchStartTime,
  lunchEndTime,
}: {
  activeDays: number[];
  startTime: string;
  endTime: string;
  saturdayCustom: boolean;
  satStartTime: string;
  satEndTime: string;
  includeLunchBreak: boolean;
  lunchStartTime: string;
  lunchEndTime: string;
}) {
  const activeSet = new Set(activeDays);
  const lunchStart = timeStrToUtcDate(lunchStartTime);
  const lunchEnd = timeStrToUtcDate(lunchEndTime);

  return Array.from({ length: 7 }, (_, dayIdx) => {
    if (!activeSet.has(dayIdx)) return [];
    const useSat = saturdayCustom && dayIdx === 6;
    const start = timeStrToUtcDate(useSat ? satStartTime : startTime);
    const end = timeStrToUtcDate(useSat ? satEndTime : endTime);
    const canSplitLunch =
      includeLunchBreak &&
      start.getTime() < lunchStart.getTime() &&
      lunchStart.getTime() < lunchEnd.getTime() &&
      end.getTime() > lunchEnd.getTime();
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

function parsePriceAmount(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, "").replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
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

  // Step 1: Identity, contact & brand
  const [accountType, setAccountType] = useState<AccountTypeChoice>(initialAccountType);
  const [displayName, setDisplayName] = useState(user.name ?? "");
  const [slug, setSlug] = useState(user.username ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(user.username));
  const [contactPhone, setContactPhone] = useState(
    typeof existingMeta.contactPhone === "string" ? existingMeta.contactPhone : ""
  );
  const [bio, setBio] = useState(user.bio ?? "");
  const [brandColor, setBrandColor] = useState(user.brandColor || "#18181B");
  const [avatarUrl, setAvatarUrl] = useState<string>(
    user.avatarUrl || getDefaultAvatarUrl(user.id ?? user.username ?? user.name)
  );
  const [createdTeamId, setCreatedTeamId] = useState<number | null>(
    user.teamSummary?.id ?? user.teams?.[0]?.id ?? null
  );

  // Step 2: Working hours
  const [schedulePreset, setSchedulePreset] = useState<SchedulePresetId>("weekdays");
  const [activeDays, setActiveDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [saturdayCustom, setSaturdayCustom] = useState(false);
  const [satStartTime, setSatStartTime] = useState("10:00");
  const [satEndTime, setSatEndTime] = useState("15:00");
  const [includeLunchBreak, setIncludeLunchBreak] = useState(false);
  const [lunchStartTime, setLunchStartTime] = useState("12:00");
  const [lunchEndTime, setLunchEndTime] = useState("13:00");

  // Step 3: Multiple services + team booking order
  const [services, setServices] = useState<ServiceDraft[]>([
    { id: "svc-1", title: "", duration: 30, price: "", locationMode: "in_person" },
  ]);
  const [bookingOrder, setBookingOrder] = useState<BookingOrderChoice>("service");
  const [servicesSaved, setServicesSaved] = useState(false);

  // Step 4: Staff (team) & Calendar / Reminders
  const [staffAddMode, setStaffAddMode] = useState<"managed" | "invite">("managed");
  const [staffNameInput, setStaffNameInput] = useState("");
  const [staffEmailInput, setStaffEmailInput] = useState("");
  const [addedStaff, setAddedStaff] = useState<AddedStaffItem[]>([]);

  // Step 5: Share & Ready
  const [linkCopied, setLinkCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const updateProfile = trpc.viewer.me.updateProfile.useMutation();
  const updateSchedule = trpc.viewer.availability.schedule.update.useMutation();
  const createSchedule = trpc.viewer.availability.schedule.create.useMutation();
  const createEventType = trpc.viewer.eventTypesHeavy.create.useMutation();
  const createTeam = trpc.viewer.teams.create.useMutation();
  const updateTeam = trpc.viewer.teams.update.useMutation();
  const addManagedStaff = trpc.viewer.teams.addManagedStaff.useMutation();
  const inviteMember = trpc.viewer.teams.inviteMember.useMutation();

  const baseHost = useMemo(() => stripProtocol(WEBAPP_URL), []);
  const cleanSlug = slugify(slug || displayName || "isletmem");
  const publicUrl = `${baseHost}/${accountType === "team" ? `team/${cleanSlug}` : cleanSlug}`;
  const fullPublicHref = `${WEBAPP_URL.replace(/\/$/, "")}/${accountType === "team" ? `team/${cleanSlug}` : cleanSlug}`;

  const phoneDigits = contactPhone.replace(/\D/g, "");
  const phoneHasError = contactPhone.trim().length > 0 && phoneDigits.length < 10;

  const applyPreset = (preset: SchedulePresetId) => {
    triggerHaptic("selection");
    setSchedulePreset(preset);
    if (preset === "weekdays") {
      setActiveDays([1, 2, 3, 4, 5]);
      setStartTime("09:00");
      setEndTime("18:00");
      setSaturdayCustom(false);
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
    if (phoneHasError) {
      showToast(t("onboarding_phone_invalid"), "error");
      return;
    }
    setIsSaving(true);
    try {
      const nextSlug = slugify(slug || trimmedName) || "isletmem";
      await updateProfile.mutateAsync({
        name: trimmedName,
        ...(accountType === "personal" && nextSlug !== user.username ? { username: nextSlug } : {}),
        bio: bio.trim() || undefined,
        brandColor,
        avatarUrl,
        metadata: {
          ...existingMeta,
          accountType,
          ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        },
      });

      if (accountType === "team") {
        let teamId = createdTeamId;
        if (!teamId) {
          const created = await createTeam.mutateAsync({
            name: trimmedName,
            slug: nextSlug,
            bookingOrder,
          });
          teamId = created.id ?? null;
          if (teamId) setCreatedTeamId(teamId);
        } else {
          await updateTeam.mutateAsync({
            teamId,
            name: trimmedName,
            slug: nextSlug,
            bookingOrder,
          });
        }
        if (typeof document !== "undefined" && teamId) {
          document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "team", teamId })}; path=/; max-age=31536000; samesite=lax`;
        }
      } else if (typeof document !== "undefined") {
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
        saturdayCustom,
        satStartTime,
        satEndTime,
        includeLunchBreak,
        lunchStartTime,
        lunchEndTime,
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

  const handleStep3Next = async (skipServices = false) => {
    setIsSaving(true);
    try {
      if (!skipServices && !servicesSaved) {
        const validServices = services.filter((s) => s.title.trim().length > 0);
        for (let idx = 0; idx < validServices.length; idx++) {
          const svc = validServices[idx];
          const amount = parsePriceAmount(svc.price);
          const baseSlug = slugify(svc.title) || `hizmet-${svc.duration}`;
          await createEventType.mutateAsync({
            title: svc.title.trim(),
            slug: idx === 0 ? baseSlug : `${baseSlug}-${idx + 1}`,
            length: svc.duration,
            locations:
              svc.locationMode === "online"
                ? [{ type: "integrations:daily" }]
                : bio.trim()
                  ? [{ type: "inPerson", address: bio.trim(), displayLocationPublicly: true }]
                  : undefined,
            metadata: amount
              ? {
                  displayPrice: {
                    amount,
                    currency: "TRY",
                  },
                }
              : undefined,
          });
        }
        if (validServices.length > 0) setServicesSaved(true);
      }
      if (accountType === "team" && createdTeamId) {
        await updateTeam.mutateAsync({
          teamId: createdTeamId,
          bookingOrder,
        });
      }
      triggerHaptic("selection");
      advanceStep(3);
    } catch {
      showToast(t("something_went_wrong"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddStaff = async () => {
    if (!createdTeamId) return;
    if (staffAddMode === "managed") {
      const name = staffNameInput.trim();
      if (name.length < 2) {
        showToast(t("onboarding_staff_name_required"), "error");
        return;
      }
      setIsSaving(true);
      try {
        await addManagedStaff.mutateAsync({
          teamId: createdTeamId,
          name,
        });
        setAddedStaff((prev) => [...prev, { label: name, mode: "managed" }]);
        setStaffNameInput("");
        triggerHaptic("success");
        showToast(t("team_toast_staff_added"), "success");
      } catch (err) {
        showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
      } finally {
        setIsSaving(false);
      }
    } else {
      const email = staffEmailInput.trim();
      if (!email.includes("@")) {
        showToast(t("onboarding_staff_email_invalid"), "error");
        return;
      }
      setIsSaving(true);
      try {
        await inviteMember.mutateAsync({
          teamId: createdTeamId,
          email,
        });
        setAddedStaff((prev) => [...prev, { label: email, mode: "invite" }]);
        setStaffEmailInput("");
        triggerHaptic("success");
        showToast(t("team_toast_invite_sent"), "success");
      } catch (err) {
        showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleFinish = async () => {
    setIsSaving(true);
    try {
      await updateProfile.mutateAsync({
        completedOnboarding: true,
        avatarUrl,
        brandColor,
        metadata: {
          ...existingMeta,
          accountType,
          ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        },
      });
      await Promise.all([utils.viewer.me.get.invalidate(), utils.viewer.teams.get.invalidate()]);
      triggerHaptic("success");
      const redirectUrl = localStorage.getItem("onBoardingRedirect");
      localStorage.removeItem("onBoardingRedirect");
      if (redirectUrl) {
        router.push(redirectUrl);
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

  const firstService = services[0];
  const previewServiceTitle = firstService?.title.trim() || t("onboarding_v2_preview_default_service");
  const previewPrice = firstService ? parsePriceAmount(firstService.price) : null;
  const previewName = displayName.trim() || t("onboarding_v2_preview_default_name");
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    t("onboarding_whatsapp_share_text", { name: previewName, url: fullPublicHref })
  )}`;

  return (
    <div
      className="min-h-[100dvh] bg-background font-sans text-foreground antialiased"
      data-testid="onboarding">
      {/* Top Bar using ScrollEdgeBar (§12.2) */}
      <div className="sticky top-0 z-20">
        <ScrollEdgeBar as="header" className="w-full">
          <div className="mx-auto flex h-[64px] max-w-[960px] items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-[18px] tracking-[-0.03em] text-foreground">rOndevu</span>
            </div>

            {/* 5-segment progress bar */}
            <div
              className="flex max-w-[240px] flex-1 items-center gap-1.5"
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
        </ScrollEdgeBar>
      </div>

      {/* Mobile compact live preview strip */}
      <div className="border-b border-border/60 bg-card/50 px-4 py-3 lg:hidden">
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
          <span
            className="size-2.5 shrink-0 rounded-full ring-1 ring-border"
            style={{ backgroundColor: brandColor }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Main 2-column stage */}
      <main className="mx-auto grid min-h-[calc(100dvh-65px)] max-w-[960px] grid-cols-1 items-start gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-10">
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
              {/* STEP 1: Identity, Contact & Brand */}
              {step === 0 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 1, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="type-title-2 text-foreground">{t("onboarding_v2_step1_title")}</h1>
                    <p className="type-callout text-muted-foreground">{t("onboarding_v2_step1_subtitle")}</p>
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

                  {/* Name & Slug */}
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
                          if (!slugTouched) setSlug(slugify(next));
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
                          {baseHost}/{accountType === "team" ? "team/" : ""}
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

                  {/* Phone & Short Bio / Address */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_phone_label")}
                      </span>
                      <input
                        type="tel"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+90 532 123 45 67"
                        data-testid="onboarding-phone-input"
                        className={cn(
                          "tnum h-10 w-full rounded-xl border bg-card px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground",
                          phoneHasError ? "border-destructive" : "border-border focus:border-foreground"
                        )}
                      />
                      {phoneHasError && (
                        <span className="type-micro text-destructive">{t("onboarding_phone_invalid")}</span>
                      )}
                    </label>

                    <label className="grid gap-1.5">
                      <span className="font-medium text-[13px] text-foreground">
                        {t("onboarding_bio_address_label")}
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder={t("onboarding_bio_address_placeholder")}
                        className="h-10 w-full rounded-xl border border-border bg-card px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground"
                      />
                    </label>
                  </div>

                  {/* Brand Color + Avatar */}
                  <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[13px] text-foreground">
                          {t("onboarding_brand_color_label")}
                        </p>
                        <p className="type-micro text-muted-foreground">{t("onboarding_brand_color_hint")}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {BRAND_COLOR_PRESETS.map((hex) => {
                          const active = brandColor.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-label={hex}
                              onClick={() => {
                                triggerHaptic("selection");
                                setBrandColor(hex);
                              }}
                              className={cn(
                                "tactile size-7 rounded-full border transition-transform",
                                active
                                  ? "scale-110 border-foreground ring-2 ring-foreground/30"
                                  : "border-border"
                              )}
                              style={{ backgroundColor: hex }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value)}
                          aria-label={t("onboarding_brand_color_custom")}
                          className="size-7 cursor-pointer rounded-full border border-border bg-transparent p-0"
                        />
                      </div>
                    </div>

                    <div className="border-t border-border/60 pt-4">
                      <AvatarPicker
                        value={avatarUrl}
                        onChange={setAvatarUrl}
                        seed={user.id}
                        label={t("onboarding_v2_avatar_label")}
                        hint={t("onboarding_v2_avatar_hint")}
                      />
                    </div>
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

              {/* STEP 2: Working Hours */}
              {step === 1 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 2, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="type-title-2 text-foreground">{t("onboarding_v2_step2_title")}</h1>
                    <p className="type-callout text-muted-foreground">{t("onboarding_v2_step2_subtitle")}</p>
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

                  {/* Day toggles + Start/End + Saturday Custom + Editable Lunch Break */}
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

                    {/* Optional Saturday different hours */}
                    {activeDays.includes(6) && (
                      <div className="space-y-3 border-t border-border/60 pt-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium text-[13px] text-foreground">
                              {t("onboarding_saturday_custom_label")}
                            </p>
                            <p className="text-[12px] text-muted-foreground">
                              {t("onboarding_saturday_custom_hint")}
                            </p>
                          </div>
                          <Switch
                            checked={saturdayCustom}
                            onCheckedChange={(checked) => {
                              triggerHaptic("selection");
                              setSaturdayCustom(Boolean(checked));
                            }}
                            aria-label={t("onboarding_saturday_custom_label")}
                          />
                        </div>
                        {saturdayCustom && (
                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                            <input
                              type="time"
                              value={satStartTime}
                              onChange={(e) => setSatStartTime(e.target.value)}
                              className="h-9 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                            />
                            <span className="text-muted-foreground" aria-hidden="true">
                              –
                            </span>
                            <input
                              type="time"
                              value={satEndTime}
                              onChange={(e) => setSatEndTime(e.target.value)}
                              className="h-9 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Customizable lunch break */}
                    <div className="space-y-3 border-t border-border/60 pt-3">
                      <div className="flex items-center justify-between gap-3">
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
                      {includeLunchBreak && (
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                          <input
                            type="time"
                            value={lunchStartTime}
                            onChange={(e) => setLunchStartTime(e.target.value)}
                            className="h-9 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                          />
                          <span className="text-muted-foreground" aria-hidden="true">
                            –
                          </span>
                          <input
                            type="time"
                            value={lunchEndTime}
                            onChange={(e) => setLunchEndTime(e.target.value)}
                            className="h-9 w-full rounded-xl border border-border bg-background px-3 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                          />
                        </div>
                      )}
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

              {/* STEP 3: Multiple Services + Team Booking Order */}
              {step === 2 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 3, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="type-title-2 text-foreground">{t("onboarding_v2_step3_title")}</h1>
                    <p className="type-callout text-muted-foreground">{t("onboarding_v2_step3_subtitle")}</p>
                  </div>

                  <div className="grid gap-3">
                    {services.map((svc, idx) => (
                      <div key={svc.id} className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="type-caption font-medium text-muted-foreground tnum">
                            {t("onboarding_service_index", { index: idx + 1 })}
                          </span>
                          {services.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("light");
                                setServices((prev) => prev.filter((item) => item.id !== svc.id));
                              }}
                              className="tactile inline-flex items-center gap-1 rounded-md px-2 py-1 type-micro text-muted-foreground hover:bg-muted hover:text-foreground">
                              <Trash2Icon className="size-3.5" />
                              {t("delete")}
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={svc.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setServices((prev) =>
                              prev.map((item) => (item.id === svc.id ? { ...item, title: val } : item))
                            );
                          }}
                          placeholder={t("onboarding_v2_service_name_placeholder")}
                          data-testid={idx === 0 ? "onboarding-service-title" : undefined}
                          className="h-10 w-full rounded-xl border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground"
                        />

                        <div className="grid grid-cols-5 gap-1.5">
                          {DURATION_OPTIONS.map((mins) => {
                            const active = svc.duration === mins;
                            return (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => {
                                  triggerHaptic("selection");
                                  setServices((prev) =>
                                    prev.map((item) =>
                                      item.id === svc.id ? { ...item, duration: mins } : item
                                    )
                                  );
                                }}
                                className={cn(
                                  "tactile h-9 rounded-lg border font-medium text-[12px] tabular-nums transition-colors",
                                  active
                                    ? "border-foreground bg-foreground text-background"
                                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                                )}>
                                {mins} {t("minute_timeUnit")}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-background focus-within:border-foreground">
                            <span className="pl-3 font-medium text-[13px] text-muted-foreground">₺</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={svc.price}
                              onChange={(e) => {
                                const val = e.target.value;
                                setServices((prev) =>
                                  prev.map((item) => (item.id === svc.id ? { ...item, price: val } : item))
                                );
                              }}
                              placeholder={t("onboarding_v2_service_price_placeholder")}
                              className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] text-foreground tabular-nums outline-none placeholder:text-muted-foreground"
                            />
                          </div>

                          <FluidSegmentedControl<ServiceLocationMode>
                            size="sm"
                            ariaLabel={t("location")}
                            value={svc.locationMode}
                            onChange={(val) =>
                              setServices((prev) =>
                                prev.map((item) =>
                                  item.id === svc.id ? { ...item, locationMode: val } : item
                                )
                              )
                            }
                            options={[
                              { value: "in_person", label: t("onboarding_location_in_person") },
                              { value: "online", label: t("onboarding_location_online") },
                            ]}
                          />
                        </div>
                      </div>
                    ))}

                    {services.length < 5 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-fit"
                        onClick={() => {
                          triggerHaptic("light");
                          setServices((prev) => [
                            ...prev,
                            {
                              id: `svc-${Date.now()}`,
                              title: "",
                              duration: 30,
                              price: "",
                              locationMode: "in_person",
                            },
                          ]);
                        }}>
                        <PlusIcon className="size-3.5" />
                        {t("onboarding_add_another_service")}
                      </Button>
                    )}

                    {accountType === "team" && (
                      <div className="space-y-2 rounded-2xl border border-border bg-card/60 p-4">
                        <span className="font-medium text-[13px] text-foreground">
                          {t("onboarding_v2_booking_order_label")}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              {
                                id: "service" as const,
                                label: t("onboarding_v2_order_service_first"),
                                flow: t("onboarding_order_flow_service_first"),
                              },
                              {
                                id: "staff" as const,
                                label: t("onboarding_v2_order_staff_first"),
                                flow: t("onboarding_order_flow_staff_first"),
                              },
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
                                "tactile rounded-xl border p-3 text-left transition-colors",
                                bookingOrder === opt.id
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              )}>
                              <p className="font-medium text-[13px]">{opt.label}</p>
                              <p className="mt-0.5 text-[11px] opacity-80">{opt.flow}</p>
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

              {/* STEP 4: Team Staff & Calendar / Reminders (Skippable) */}
              {step === 3 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 4, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="type-title-2 text-foreground">
                      {accountType === "team"
                        ? t("onboarding_step4_team_title")
                        : t("onboarding_step4_personal_title")}
                    </h1>
                    <p className="type-callout text-muted-foreground">
                      {accountType === "team"
                        ? t("onboarding_step4_team_subtitle")
                        : t("onboarding_step4_personal_subtitle")}
                    </p>
                  </div>

                  {accountType === "team" && createdTeamId && (
                    <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-[13px] text-foreground">
                          {t("onboarding_add_staff_heading")}
                        </p>
                        <FluidSegmentedControl<"managed" | "invite">
                          size="sm"
                          ariaLabel={t("onboarding_add_staff_heading")}
                          value={staffAddMode}
                          onChange={setStaffAddMode}
                          options={[
                            { value: "managed", label: t("onboarding_staff_managed") },
                            { value: "invite", label: t("onboarding_staff_invite") },
                          ]}
                        />
                      </div>

                      <div className="flex gap-2">
                        {staffAddMode === "managed" ? (
                          <input
                            type="text"
                            value={staffNameInput}
                            onChange={(e) => setStaffNameInput(e.target.value)}
                            placeholder={t("onboarding_staff_name_placeholder")}
                            className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground"
                          />
                        ) : (
                          <input
                            type="email"
                            value={staffEmailInput}
                            onChange={(e) => setStaffEmailInput(e.target.value)}
                            placeholder={t("onboarding_staff_email_placeholder")}
                            className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground"
                          />
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isSaving}
                          onClick={() => void handleAddStaff()}>
                          <PlusIcon className="size-3.5" />
                          {t("add")}
                        </Button>
                      </div>

                      {addedStaff.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {addedStaff.map((s, i) => (
                            <span
                              key={`${s.label}-${i}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 type-caption text-foreground">
                              <CheckIcon className="size-3 text-foreground" />
                              {s.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Calendar Sync & Auto Reminders Cards */}
                  <div className="grid gap-3">
                    <div className="flex items-start justify-between gap-3.5 rounded-2xl border border-border bg-card/70 p-4">
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.07] text-foreground">
                          <CalendarDaysIcon className="size-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="font-semibold text-[14px] text-foreground">
                            {t("onboarding_calendar_sync_title")}
                          </p>
                          <p className="mt-0.5 text-[13px] text-muted-foreground leading-[1.45]">
                            {t("onboarding_calendar_sync_desc")}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        render={<a href="/settings/my-account/calendars" target="_blank" rel="noreferrer" />}>
                        {t("connect")}
                      </Button>
                    </div>

                    <div className="flex items-start gap-3.5 rounded-2xl border border-border bg-card/70 p-4">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.07] text-foreground">
                        <BellIcon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[14px] text-foreground">
                          {t("onboarding_v2_tour_reminders_title")}
                        </p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground leading-[1.45]">
                          {t("onboarding_reminders_auto_summary")}
                        </p>
                      </div>
                    </div>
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
                        onClick={() => advanceStep(4)}>
                        {accountType === "team"
                          ? t("onboarding_only_me_for_now")
                          : t("onboarding_v2_skip_for_now")}
                      </Button>
                      <Button
                        type="button"
                        size="lg"
                        disabled={isSaving}
                        data-testid="onboarding-step4-next"
                        onClick={() => advanceStep(4)}>
                        {t("continue")}
                        <ArrowRightIcon className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {/* STEP 5: Ready & Share */}
              {step === 4 && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[12px] text-muted-foreground tabular-nums">
                      {t("onboarding_v2_step_counter", { current: 5, total: TOTAL_STEPS })}
                    </p>
                    <h1 className="type-title-2 text-foreground">{t("onboarding_step5_ready_title")}</h1>
                    <p className="type-callout text-muted-foreground">
                      {t("onboarding_step5_ready_subtitle")}
                    </p>
                  </div>

                  {/* 3 Concrete First Actions */}
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="justify-center"
                      onClick={() => void copyPublicLink()}>
                      {linkCopied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
                      {linkCopied ? t("copied") : t("copy_link")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-center"
                      render={<a href={whatsappShareHref} target="_blank" rel="noreferrer noopener" />}>
                      <MessageCircleIcon className="size-3.5" />
                      {t("onboarding_share_whatsapp")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-center"
                      render={<a href={fullPublicHref} target="_blank" rel="noreferrer noopener" />}>
                      <ExternalLinkIcon className="size-3.5" />
                      {t("onboarding_preview_page")}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between pt-4">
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
        <aside
          className="hidden lg:sticky lg:top-24 lg:block"
          aria-label={t("onboarding_v2_preview_heading")}>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {/* Brand cover strip */}
            <div className="h-2 w-full transition-colors" style={{ backgroundColor: brandColor }} />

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

              {bio.trim() && <p className="type-caption text-muted-foreground">{bio.trim()}</p>}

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
                        {firstService?.duration ?? 30} {t("minute_timeUnit")}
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
                    {previewPrice ? formatLira(previewPrice, i18n.language) : t("free")}
                  </span>
                </div>
                {services.length > 1 && (
                  <p className="type-micro mt-2 text-muted-foreground">
                    {t("onboarding_more_services_count", { count: services.length - 1 })}
                  </p>
                )}
              </div>
            </div>
          </div>
        </aside>
      </main>
      <Toaster position="bottom-right" />
    </div>
  );
};

export default OnboardingPage;
