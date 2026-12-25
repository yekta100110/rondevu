"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@coss/ui/components/avatar";
import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Textarea } from "@coss/ui/components/textarea";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  ChevronUpIcon,
  ClockIcon,
  MailIcon,
  MapPinIcon,
  ShuffleIcon,
  SmartphoneIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { Dayjs } from "@rondevu/dayjs";
import dayjs from "@rondevu/dayjs";
import { BookerStoreProvider } from "@rondevu/features/bookings/Booker/BookerStoreProvider";
import { useBrandColors } from "@rondevu/features/bookings/Booker/utils/use-brand-colors";
import {
  BRAND_BUTTON_CLASS,
  BRAND_CHOICE_ON_CLASS,
  BRAND_SCOPE_CLASS,
} from "@rondevu/features/bookings/components/brandScope";
import { createBooking } from "@rondevu/features/bookings/lib/create-booking";
import type { BookingCreateBody, Slots } from "@rondevu/features/bookings/types";
import { DatePicker } from "@rondevu/features/calendars/components/DatePicker";
import {
  DiscountChip,
  PriceTag,
  usePriceText,
} from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import type { BookingOrder } from "@rondevu/features/teams/lib/teamSettings";
import type {
  PublicTeamDto,
  PublicTeamServiceDto,
  PublicTeamStaffDto,
} from "@rondevu/features/teams/services/TeamService";
import { DEFAULT_DARK_BRAND_COLOR, DEFAULT_LIGHT_BRAND_COLOR } from "@rondevu/lib/constants";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import type { AppliedCouponMetadata, GalleryPhoto } from "@rondevu/prisma/zod-utils";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { CouponCodeInput } from "@rondevu/web/modules/bookings/components/CouponCodeInput";
import {
  CustomerRestrictionCard,
  LoyaltyDiscountSummaryStrip,
  useCustomerNoShowStatus,
} from "@rondevu/web/modules/bookings/components/CustomerNoShowStatusBanner";
import { BookingCoverBanner, getCoverAvatarClass } from "@rondevu/web/modules/gallery/BookingCoverBanner";
import { BusinessPhotoShowcase } from "@rondevu/web/modules/gallery/BusinessPhotoShowcase";
import { ServiceCoverThumbnail, ServicePhotoStrip } from "@rondevu/web/modules/gallery/ServicePhotoShowcase";
import {
  ReviewsDrawer,
  ReviewsTriggerPill,
  StaffRatingBadge,
} from "@rondevu/web/modules/reviews/ReviewsDrawer";
import { AnimatePresence, domMax, LayoutGroup, LazyMotion, m } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "sonner";
import { resolveOtpErrorMessage } from "../../bookings/lib/resolveOtpErrorMessage";
import { InputOTP } from "../components/input-otp";
import { getInitials } from "../components/team-utils";

type StepKey = "staff" | "service" | "time" | "details";
type StaffSelection = "any" | PublicTeamStaffDto;

type LocationItemLike = {
  type?: string;
  address?: string;
  link?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildPaneMotion(direction: 1 | -1, reducedMotion: boolean) {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: REDUCED_TRANSITION,
    };
  }
  return {
    initial: { opacity: 0, x: direction * 18, filter: "blur(5px)" },
    animate: { opacity: 1, x: 0, filter: "blur(0px)" },
    exit: { opacity: 0, x: -direction * 18, filter: "blur(5px)" },
    transition: SPRINGS.default,
  };
}

function extractLocations(locations: unknown): LocationItemLike[] {
  if (!Array.isArray(locations)) return [];
  return locations.filter((item): item is LocationItemLike => typeof item === "object" && item !== null);
}

function resolveLocationValue(
  locations: unknown,
  normalizedPhone: string
): { value: string; optionValue: string } {
  const first = extractLocations(locations)[0];
  if (!first?.type) {
    return { value: "inPerson", optionValue: "" };
  }
  if (first.type === "inPerson") {
    return { value: "inPerson", optionValue: first.address ?? "" };
  }
  if (first.type === "link") {
    return { value: "link", optionValue: first.link ?? "" };
  }
  if (first.type === "phone" || first.type === "attendeeInPerson") {
    return { value: first.type, optionValue: normalizedPhone };
  }
  return { value: first.type, optionValue: "" };
}

function getReadableAddress(locations: unknown): string | null {
  const first = extractLocations(locations)[0];
  if (first?.address && first.address.trim().length > 0) {
    return first.address.trim();
  }
  return null;
}

function formatNationalTrPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length >= 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length >= 11) {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  if (digits.length <= 8) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
}

function formatSlotTime(iso: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(iso));
}

function formatSlotRange(iso: string, durationMin: number, locale: string, timeZone: string): string {
  const startMs = new Date(iso).getTime();
  const endIso = new Date(startMs + durationMin * 60_000).toISOString();
  return `${formatSlotTime(iso, locale, timeZone)} – ${formatSlotTime(endIso, locale, timeZone)}`;
}

function BrandButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button {...props} className={cn("border-transparent", BRAND_BUTTON_CLASS, className)} />;
}

function BrandRadioDot({ active, layoutId }: { active: boolean; layoutId: string }) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <span
      className={cn(
        "relative grid size-4 shrink-0 place-items-center rounded-full border transition-colors",
        active ? "border-[var(--brand)]" : "border-foreground/40"
      )}>
      {active && (
        <m.span
          layoutId={layoutId}
          className="size-2 rounded-full bg-[var(--brand)]"
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
        />
      )}
    </span>
  );
}

function Stepper({
  steps,
  activeIndex,
  labels,
  ariaLabel,
}: {
  steps: StepKey[];
  activeIndex: number;
  labels: Record<StepKey, string>;
  ariaLabel: string;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label={ariaLabel}>
      {steps.map((step, idx) => {
        const isCurrent = idx === activeIndex;
        const isDone = idx < activeIndex;
        return (
          <li key={step} className="flex items-center gap-2" aria-current={isCurrent ? "step" : undefined}>
            <span
              className={cn(
                "relative grid size-6 place-items-center rounded-full border font-mono text-[11px] transition-colors duration-200",
                idx <= activeIndex ? "border-[var(--brand)]" : "text-muted-foreground",
                isCurrent && "text-[var(--brand-fg)]",
                isDone && "text-[var(--brand-ink)]"
              )}>
              {isCurrent && (
                <m.span
                  layoutId="team-book-step-pill"
                  className="absolute inset-0 rounded-full bg-[var(--brand)]"
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                />
              )}
              <span className="relative">{isDone ? <CheckIcon className="size-3" /> : idx + 1}</span>
            </span>
            <span
              className={cn(
                "hidden sm:inline",
                isCurrent ? "font-medium text-foreground" : "text-muted-foreground"
              )}>
              {labels[step]}
            </span>
            {idx < steps.length - 1 && (
              <span className="relative h-px w-5 overflow-hidden bg-border sm:w-8">
                <m.span
                  className="absolute inset-0 origin-left bg-[var(--brand)]"
                  animate={{ scaleX: isDone ? 1 : 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepNav({
  stepIndex,
  canNext,
  backLabel,
  nextLabel,
  onBack,
  onNext,
}: {
  stepIndex: number;
  canNext: boolean;
  backLabel: string;
  nextLabel: string;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <div className={cn("flex pt-3", stepIndex === 0 ? "justify-end" : "justify-between")}>
      {stepIndex > 0 && (
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeftIcon />
          {backLabel}
        </Button>
      )}
      <BrandButton disabled={!canNext} className="group" onClick={onNext}>
        {nextLabel}
        <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
      </BrandButton>
    </div>
  );
}

function TeamPublicBookingInner({ team }: { team: PublicTeamDto }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const locale = i18n.language || "tr";

  useBrandColors({
    brandColor: team.brandColor ?? DEFAULT_LIGHT_BRAND_COLOR,
    darkBrandColor: team.darkBrandColor ?? DEFAULT_DARK_BRAND_COLOR,
    theme: team.theme,
  });

  const { data: bookingConfig } = trpc.viewer.teams.publicBookingConfig.useQuery(
    { teamId: team.id },
    { staleTime: 60_000 }
  );
  const allowAnyStaff = bookingConfig?.allowAnyStaff ?? true;

  const siraParam = searchParams?.get("sira");
  const rescheduleUidParam = searchParams?.get("rescheduleUid")?.trim() || null;
  const rescheduledByParam = searchParams?.get("rescheduledBy")?.trim() || undefined;
  const serviceSlugParam = searchParams?.get("service")?.trim() || null;
  const staffIdParamRaw = searchParams?.get("staffId");
  const staffIdParam = staffIdParamRaw ? Number(staffIdParamRaw) : null;
  const order: BookingOrder =
    siraParam === "personel" ? "staff" : siraParam === "hizmet" ? "service" : team.bookingOrder;

  const steps: StepKey[] = useMemo(
    () =>
      order === "staff" ? ["staff", "service", "time", "details"] : ["service", "staff", "time", "details"],
    [order]
  );

  const bookableServices = useMemo(
    () => team.services.filter((svc) => team.staff.some((person) => person.serviceIds.includes(svc.id))),
    [team.services, team.staff]
  );

  const initialMatchedService = useMemo(
    () => (serviceSlugParam ? (bookableServices.find((svc) => svc.slug === serviceSlugParam) ?? null) : null),
    [bookableServices, serviceSlugParam]
  );
  const initialMatchedStaff = useMemo(() => {
    if (!staffIdParam || Number.isNaN(staffIdParam)) return null;
    return team.staff.find((person) => person.id === staffIdParam) ?? null;
  }, [staffIdParam, team.staff]);

  const shouldStartAtTimeStep = Boolean(initialMatchedService && (rescheduleUidParam || initialMatchedStaff));

  const [stepIndex, setStepIndex] = useState(() => (shouldStartAtTimeStep ? steps.indexOf("time") : 0));
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const paneMotion = useMemo(
    () => buildPaneMotion(stepDirection, reducedMotion),
    [stepDirection, reducedMotion]
  );
  const [selectedStaff, setSelectedStaff] = useState<StaffSelection | null>(() => {
    if (initialMatchedStaff) return initialMatchedStaff;
    if (rescheduleUidParam && initialMatchedService) return "any";
    return order === "staff" ? "any" : null;
  });
  const [selectedService, setSelectedService] = useState<PublicTeamServiceDto | null>(() => {
    if (initialMatchedService) return initialMatchedService;
    return order === "service" ? (bookableServices[0] ?? null) : null;
  });

  const [timeZone, setTimeZone] = useState("Europe/Istanbul");
  const [browsingMonth, setBrowsingMonth] = useState<Dayjs>(() => dayjs().startOf("month"));
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(() => dayjs().format("YYYY-MM-DD"));
  const [selectedSlotIso, setSelectedSlotIso] = useState<string | null>(null);

  const [name, setName] = useState(() => searchParams?.get("name")?.trim() ?? "");
  const [phoneInput, setPhoneInput] = useState("");
  const [emailInput, setEmailInput] = useState(() => searchParams?.get("email")?.trim() ?? "");
  const [notes, setNotes] = useState("");
  const [triedDetails, setTriedDetails] = useState(false);

  const [codeSent, setCodeSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState<"whatsapp" | "sms" | "email" | null>(null);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isCreatingBooking, setIsCreatingBooking] = useState(false);

  useEffect(() => {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) setTimeZone(resolved);
  }, []);

  useEffect(() => {
    if (shouldStartAtTimeStep && initialMatchedService) {
      setSelectedService(initialMatchedService);
      setSelectedStaff(initialMatchedStaff ?? (allowAnyStaff ? "any" : (team.staff[0] ?? null)));
      setStepIndex(steps.indexOf("time"));
      setSelectedSlotIso(null);
      return;
    }
    setStepIndex(0);
    setSelectedSlotIso(null);
    if (order === "staff") {
      setSelectedStaff(allowAnyStaff ? "any" : (team.staff[0] ?? null));
      setSelectedService(null);
    } else {
      setSelectedService(bookableServices[0] ?? null);
      setSelectedStaff(null);
    }
  }, [
    order,
    bookableServices,
    team.staff,
    allowAnyStaff,
    shouldStartAtTimeStep,
    initialMatchedService,
    initialMatchedStaff,
    steps,
  ]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const [teamGalleryPhotos, setTeamGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [servicePhotosById, setServicePhotosById] = useState<Record<number, GalleryPhoto[]>>({});
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponMetadata | null>(null);
  const { status: customerNoShowStatus } = useCustomerNoShowStatus({
    eventTypeId: selectedService?.id ?? null,
    attendeeEmail: emailInput,
    attendeePhone: phoneInput,
  });
  const isCustomerRestricted = Boolean(customerNoShowStatus?.restricted);
  const [teamBannerUrl, setTeamBannerUrl] = useState<string | null>(null);
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [reviewsStaffId, setReviewsStaffId] = useState<number | null>(null);

  const publicReviewsQuery = trpc.viewer.public.getPublicReviews.useQuery(
    { teamSlug: team.slug },
    { enabled: Boolean(team.slug) }
  );

  const staffRatingByUserId = useMemo(() => {
    const map = new Map<number, { averageRating: number; count: number }>();
    for (const s of publicReviewsQuery.data?.staffSummaries ?? []) {
      map.set(s.staffUserId, { averageRating: s.averageRating, count: s.count });
    }
    return map;
  }, [publicReviewsQuery.data?.staffSummaries]);

  useEffect(() => {
    setAppliedCoupon(null);
  }, [selectedService?.id]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/gallery?teamId=${team.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            bannerUrl?: string | null;
            galleryPhotos?: GalleryPhoto[];
            servicePhotosById?: Record<number, GalleryPhoto[]>;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (typeof data.bannerUrl === "string" || data.bannerUrl === null) {
            setTeamBannerUrl(data.bannerUrl);
          }
          if (Array.isArray(data.galleryPhotos)) setTeamGalleryPhotos(data.galleryPhotos);
          if (data.servicePhotosById && typeof data.servicePhotosById === "object") {
            setServicePhotosById(data.servicePhotosById);
          }
        }
      )
      .catch(() => {
        // Gallery is optional; ignore transient fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [team.id]);

  const currentStep = steps[stepIndex] ?? steps[0];

  const availableServices = useMemo(() => {
    if (order === "staff" && selectedStaff && selectedStaff !== "any") {
      return bookableServices.filter((svc) => selectedStaff.serviceIds.includes(svc.id));
    }
    return bookableServices;
  }, [order, selectedStaff, bookableServices]);

  const availableStaff = useMemo(() => {
    if (order === "service" && selectedService) {
      return team.staff.filter((person) => person.serviceIds.includes(selectedService.id));
    }
    return team.staff;
  }, [order, selectedService, team.staff]);

  useEffect(() => {
    if (!allowAnyStaff && selectedStaff === "any") {
      setSelectedStaff(availableStaff[0] ?? null);
      return;
    }
    if (currentStep === "staff" && selectedStaff === null) {
      setSelectedStaff(allowAnyStaff ? "any" : (availableStaff[0] ?? null));
    }
  }, [allowAnyStaff, availableStaff, currentStep, selectedStaff]);

  useEffect(() => {
    setCodeSent(false);
    setCode("");
    setOtpError(null);
    setTriedDetails(false);
  }, [selectedService?.id]);

  const routedTeamMemberIds = useMemo(
    () => (selectedStaff && selectedStaff !== "any" ? [selectedStaff.id] : null),
    [selectedStaff]
  );
  const rrHostSubsetIds = useMemo(
    () => (selectedStaff && selectedStaff !== "any" ? [selectedStaff.id] : undefined),
    [selectedStaff]
  );

  const scheduleStartTime = useMemo(
    () => browsingMonth.startOf("month").utc().toISOString(),
    [browsingMonth]
  );
  const scheduleEndTime = useMemo(() => browsingMonth.endOf("month").utc().toISOString(), [browsingMonth]);

  const scheduleQuery = trpc.viewer.slots.getSchedule.useQuery(
    {
      isTeamEvent: true,
      eventTypeId: selectedService?.id ?? 0,
      eventTypeSlug: selectedService?.slug ?? "",
      usernameList: [team.slug],
      startTime: scheduleStartTime,
      endTime: scheduleEndTime,
      timeZone,
      routedTeamMemberIds,
      rrHostSubsetIds,
    },
    {
      enabled: Boolean(selectedService),
      refetchOnWindowFocus: true,
    }
  );

  const slots: Slots = (scheduleQuery.data?.slots ?? {}) as Slots;

  const includedDates = useMemo(
    () => Object.keys(slots).filter((dateKey) => (slots[dateKey] ?? []).some((slot) => !slot.away)),
    [slots]
  );

  useEffect(() => {
    if (includedDates.length === 0) return;
    if (!selectedDateStr || !includedDates.includes(selectedDateStr)) {
      setSelectedDateStr(includedDates[0] ?? null);
      setSelectedSlotIso(null);
    }
  }, [includedDates, selectedDateStr]);

  const [showMobileCalendar, setShowMobileCalendar] = useState(false);

  const daySlots = useMemo(() => {
    if (!selectedDateStr) return [];
    return (slots[selectedDateStr] ?? []).filter((slot) => !slot.away);
  }, [slots, selectedDateStr]);

  const groupedDaySlots = useMemo(() => {
    const groups: { key: "morning" | "afternoon" | "evening"; label: string; items: typeof daySlots }[] = [
      { key: "morning", label: t("book_slot_group_morning"), items: [] },
      { key: "afternoon", label: t("book_slot_group_afternoon"), items: [] },
      { key: "evening", label: t("book_slot_group_evening"), items: [] },
    ];
    const hourFmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone,
    });
    for (const slot of daySlots) {
      const hour = Number.parseInt(hourFmt.format(new Date(slot.time)), 10);
      if (hour < 12) groups[0].items.push(slot);
      else if (hour < 17) groups[1].items.push(slot);
      else groups[2].items.push(slot);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [daySlots, timeZone, t]);

  const selectedDayjs = useMemo(() => (selectedDateStr ? dayjs(selectedDateStr) : null), [selectedDateStr]);
  const todayMinDate = useMemo(() => dayjs().startOf("day").toDate(), []);

  const selectedDateHeading = useMemo(() => {
    if (!selectedDateStr) return t("team_pick_day");
    return new Date(`${selectedDateStr}T12:00:00`).toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      weekday: "long",
    });
  }, [selectedDateStr, locale, t]);

  const summaryTimeText = useMemo(() => {
    if (!selectedSlotIso || !selectedService) return null;
    const datePart = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      weekday: "long",
      timeZone,
    }).format(new Date(selectedSlotIso));
    return `${datePart} · ${formatSlotRange(selectedSlotIso, selectedService.length, locale, timeZone)}`;
  }, [selectedSlotIso, selectedService, locale, timeZone]);

  const mobilePriceText = usePriceText(selectedService?.price);

  const sendCodeMutation = trpc.viewer.auth.sendVerifyEmailCode.useMutation();
  const verifyCodeMutation = trpc.viewer.auth.verifyCodeUnAuthenticated.useMutation();

  const selectedServiceConfig = selectedService ? bookingConfig?.services?.[selectedService.id] : undefined;
  const confirmationChannel = selectedServiceConfig?.confirmationChannel ?? "email";
  const isPhoneConfirmation = confirmationChannel === "phone";
  const requiresVerification =
    !rescheduleUidParam && (selectedServiceConfig?.requiresVerification ?? isPhoneConfirmation);

  const phoneDigits = phoneInput.replace(/\D/g, "");
  const hasPhoneInput = phoneDigits.length > 0;
  const phoneFormatInvalid = !/^5\d{9}$/.test(phoneDigits);
  const phoneInvalid = isPhoneConfirmation ? phoneFormatInvalid : hasPhoneInput && phoneFormatInvalid;
  const nameInvalid = name.trim().length < 2;
  const trimmedEmail = emailInput.trim();
  const emailInvalid = isPhoneConfirmation
    ? trimmedEmail.length > 0 && !EMAIL_RE.test(trimmedEmail)
    : !EMAIL_RE.test(trimmedEmail);

  const normalizedPhone = !phoneFormatInvalid ? normalizePhoneNumber(phoneDigits, "twilio") : "";
  const smsVerificationEmail = normalizedPhone ? contructEmailFromPhoneNumber(normalizedPhone) : "";
  const verificationTarget = isPhoneConfirmation ? smsVerificationEmail : trimmedEmail;
  const effectiveEmail = isPhoneConfirmation ? trimmedEmail || smsVerificationEmail : trimmedEmail;

  const stepLabels: Record<StepKey, string> = {
    staff: t("team_step_staff"),
    service: t("team_step_service"),
    time: t("team_step_time"),
    details: t("team_step_details"),
  };

  const canAdvance =
    currentStep === "staff"
      ? selectedStaff !== null
      : currentStep === "service"
        ? selectedService !== null
        : currentStep === "time"
          ? selectedSlotIso !== null
          : true;

  const goNext = () => {
    triggerHaptic("selection");
    setStepDirection(1);
    setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
  };
  const goBack = () => {
    triggerHaptic("selection");
    if (currentStep === "details" && codeSent) {
      setCodeSent(false);
      setCode("");
      setOtpError(null);
      return;
    }
    setStepDirection(-1);
    setStepIndex((prev) => Math.max(prev - 1, 0));
  };

  const dispatchOtpCode = async () => {
    if (!selectedService || !verificationTarget) return;
    setOtpError(null);
    try {
      const result = await sendCodeMutation.mutateAsync({
        email: verificationTarget,
        username: name.trim(),
        language: locale,
        eventTypeId: selectedService.id,
      });
      if (result && typeof result === "object" && "ok" in result && result.ok === false) {
        toast.error(t("team_otp_send_failed"));
        return;
      }
      const channel =
        result &&
        typeof result === "object" &&
        "channel" in result &&
        (result.channel === "whatsapp" || result.channel === "sms" || result.channel === "email")
          ? result.channel
          : null;
      setOtpChannel(channel);
      setCodeSent(true);
      setCode("");
      setCooldown(60);
    } catch (err) {
      const resolvedMessage = resolveOtpErrorMessage(err, t, "team_otp_send_failed");
      setOtpError(resolvedMessage);
      toast.error(resolvedMessage);
    }
  };

  const handleDetailsSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTriedDetails(true);
    setOtpError(null);

    if (!selectedService || !selectedSlotIso) return;
    if (nameInvalid || phoneInvalid || emailInvalid) return;

    if (requiresVerification) {
      if (!codeSent) {
        await dispatchOtpCode();
        return;
      }

      if (code.length < 6) return;

      try {
        await verifyCodeMutation.mutateAsync({
          email: verificationTarget,
          code,
        });
      } catch (err) {
        setOtpError(resolveOtpErrorMessage(err, t, "code_provided_invalid"));
        return;
      }
    }

    setIsCreatingBooking(true);
    try {
      const resolvedLocation = resolveLocationValue(selectedService.locations, normalizedPhone);
      const trimmedNotes = notes.trim();

      const payload: BookingCreateBody & {
        responses: {
          name: string;
          email: string;
          attendeePhoneNumber?: string;
          notes?: string;
          location: { value: string; optionValue: string };
        };
      } = {
        eventTypeId: selectedService.id,
        eventTypeSlug: selectedService.slug,
        user: team.slug,
        start: dayjs(selectedSlotIso).format(),
        end: dayjs(selectedSlotIso).add(selectedService.length, "minute").format(),
        timeZone,
        language: locale,
        metadata: appliedCoupon ? { couponCode: appliedCoupon.code } : {},
        routedTeamMemberIds,
        rrHostSubsetIds,
        ...(rescheduleUidParam ? { rescheduleUid: rescheduleUidParam } : {}),
        ...(rescheduledByParam ? { rescheduledBy: rescheduledByParam } : {}),
        ...(requiresVerification ? { verificationCode: code } : {}),
        responses: {
          name: name.trim(),
          email: effectiveEmail,
          ...(normalizedPhone ? { attendeePhoneNumber: normalizedPhone } : {}),
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          location: resolvedLocation,
        },
      };

      const booking = await createBooking(payload);
      if (booking.uid) {
        router.push(`/booking/${booking.uid}`);
        return;
      }
      toast.error(t("something_went_wrong"));
      setIsCreatingBooking(false);
    } catch (err) {
      setIsCreatingBooking(false);
      const rawMessage = err instanceof Error && err.message ? err.message.trim() : "";
      if (rawMessage.includes("verification")) {
        setOtpError(t("code_provided_invalid"));
        return;
      }
      const translated = rawMessage ? t(rawMessage) : "";
      const hasTranslation = Boolean(translated && translated !== rawMessage);
      toast.error(hasTranslation ? translated : t("team_booking_failed"));
    }
  };

  const isSubmittingDetails = sendCodeMutation.isPending || verifyCodeMutation.isPending || isCreatingBooking;

  const staffSummaryLabel =
    selectedStaff === null ? "—" : selectedStaff === "any" ? t("team_any_staff") : selectedStaff.name;

  const serviceSummaryLabel = selectedService
    ? `${selectedService.title} · ${selectedService.length} ${t("minute_timeUnit")}`
    : "—";

  const isEmptyCatalog = bookableServices.length === 0 || team.staff.length === 0;

  return (
    <div className={cn("min-h-[calc(100dvh)] bg-background font-sans antialiased", BRAND_SCOPE_CLASS)}>
      <main className="mx-auto grid w-full max-w-[960px] grid-cols-1 gap-3.5 px-4 py-4 lg:py-5">
        <m.header
          className="surface-elevated min-w-0 overflow-hidden rounded-2xl"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
          <BookingCoverBanner bannerUrl={teamBannerUrl} alt={team.name} />
          <div
            className={cn(
              "relative z-10 flex flex-col gap-3 px-4 pb-3.5 sm:flex-row sm:items-end sm:px-5",
              !teamBannerUrl && "pt-3.5"
            )}>
            <Avatar className={getCoverAvatarClass(Boolean(teamBannerUrl))}>
              {team.logoUrl && <AvatarImage src={team.logoUrl} alt={team.name} />}
              <AvatarFallback className="bg-foreground font-medium text-background text-lg">
                {getInitials(team.name)}
              </AvatarFallback>
            </Avatar>
            <div className={cn("min-w-0 flex-1 sm:pb-0.5", teamBannerUrl && "sm:pt-2.5")}>
              <h1 className="type-title-2 truncate text-foreground">{team.name}</h1>
              <p className="type-caption tnum text-muted-foreground">
                {t("team_public_subtitle", { count: team.staff.length })} ·{" "}
                <span className="font-mono">rondevu.org/{team.slug}</span>
              </p>
            </div>
            {publicReviewsQuery.data?.enabled && publicReviewsQuery.data.totalCount > 0 ? (
              <div className="sm:ml-auto">
                <ReviewsTriggerPill
                  averageRating={publicReviewsQuery.data.averageRating}
                  totalCount={publicReviewsQuery.data.totalCount}
                  onClick={() => {
                    setReviewsStaffId(null);
                    setReviewsOpen(true);
                  }}
                />
              </div>
            ) : null}
          </div>
          {team.bio && (
            <div className="border-t px-4 py-2 sm:px-5">
              <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{team.bio}</p>
            </div>
          )}
        </m.header>

        <BusinessPhotoShowcase photos={teamGalleryPhotos} businessName={team.name} />

        {isEmptyCatalog ? (
          <section className="surface-card rounded-2xl px-6 py-12 text-center">
            <p className="type-title-3 text-foreground">{t("team_public_empty_title")}</p>
            <p className="type-footnote mt-1.5 text-muted-foreground">{t("team_public_empty_desc")}</p>
          </section>
        ) : (
          <>
            <Stepper
              steps={steps}
              activeIndex={stepIndex}
              labels={stepLabels}
              ariaLabel={t("team_steps_aria")}
            />

            <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
                <AnimatePresence mode="wait" initial={false}>
                  {currentStep === "staff" ? (
                    <m.div
                      key="step-staff"
                      {...paneMotion}
                      className="grid min-w-0 grid-cols-1 gap-2 p-4 sm:p-6">
                      <LayoutGroup id="public-staff-choices">
                        {allowAnyStaff && (
                          <button
                            type="button"
                            aria-pressed={selectedStaff === "any"}
                            onClick={() => {
                              setSelectedStaff("any");
                              setSelectedSlotIso(null);
                            }}
                            className={cn(
                              "relative flex w-full min-w-0 items-center gap-3 rounded-lg border px-3.5 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-200 sm:gap-4 sm:px-4 sm:py-4",
                              selectedStaff === "any"
                                ? BRAND_CHOICE_ON_CLASS
                                : "hover:border-foreground/30 hover:bg-accent/40"
                            )}>
                            <BrandRadioDot active={selectedStaff === "any"} layoutId="staff-radio" />
                            <Avatar className="size-10">
                              <AvatarFallback className="bg-muted text-foreground">
                                <ShuffleIcon className="size-4" />
                              </AvatarFallback>
                            </Avatar>
                            <span className="min-w-0 flex-1">
                              <span className="block font-medium">{t("team_any_staff")}</span>
                              <span className="block text-muted-foreground text-sm">
                                {t("team_any_staff_desc")}
                              </span>
                            </span>
                          </button>
                        )}

                        {availableStaff.map((person) => {
                          const isSelected =
                            selectedStaff !== null &&
                            selectedStaff !== "any" &&
                            selectedStaff.id === person.id;
                          const countForPerson = person.serviceIds.length;
                          return (
                            <button
                              key={person.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                setSelectedStaff(person);
                                setSelectedSlotIso(null);
                                if (
                                  order === "staff" &&
                                  selectedService &&
                                  !person.serviceIds.includes(selectedService.id)
                                ) {
                                  setSelectedService(null);
                                }
                              }}
                              className={cn(
                                "relative flex w-full min-w-0 items-center gap-3 rounded-lg border px-3.5 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-200 sm:gap-4 sm:px-4 sm:py-4",
                                isSelected
                                  ? BRAND_CHOICE_ON_CLASS
                                  : "hover:border-foreground/30 hover:bg-accent/40"
                              )}>
                              <BrandRadioDot active={isSelected} layoutId="staff-radio" />
                              <Avatar className="size-10">
                                {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt={person.name} />}
                                <AvatarFallback className="bg-[color-mix(in_oklab,var(--brand)_14%,transparent)] text-[var(--brand-ink)] text-xs">
                                  {getInitials(person.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="min-w-0 flex-1">
                                <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                                  <span className="truncate font-medium">{person.name}</span>
                                  {publicReviewsQuery.data?.enabled &&
                                  publicReviewsQuery.data.scope !== "BUSINESS" &&
                                  staffRatingByUserId.has(person.id) ? (
                                    <StaffRatingBadge
                                      averageRating={staffRatingByUserId.get(person.id)?.averageRating ?? 0}
                                      count={staffRatingByUserId.get(person.id)?.count ?? 0}
                                      onClick={() => {
                                        setReviewsStaffId(person.id);
                                        setReviewsOpen(true);
                                      }}
                                    />
                                  ) : null}
                                </span>
                                {person.title && (
                                  <span className="block truncate text-muted-foreground text-sm">
                                    {person.title}
                                  </span>
                                )}
                              </span>
                              <span className="hidden font-mono text-muted-foreground text-xs tabular-nums sm:inline">
                                {t("team_staff_service_count", { count: countForPerson })}
                              </span>
                            </button>
                          );
                        })}
                      </LayoutGroup>

                      <StepNav
                        stepIndex={stepIndex}
                        canNext={canAdvance}
                        backLabel={t("back")}
                        nextLabel={t("continue")}
                        onBack={goBack}
                        onNext={goNext}
                      />
                    </m.div>
                  ) : currentStep === "service" ? (
                    <m.div
                      key="step-service"
                      {...paneMotion}
                      className="grid min-w-0 grid-cols-1 gap-2 p-4 sm:p-6">
                      {order === "staff" && selectedStaff && selectedStaff !== "any" && (
                        <p className="pb-1 text-muted-foreground text-sm">
                          {t("team_services_for_staff", { name: selectedStaff.name })}
                        </p>
                      )}
                      <LayoutGroup id="public-service-choices">
                        {availableServices.map((svc) => {
                          const isSelected = selectedService?.id === svc.id;
                          const addressText = getReadableAddress(svc.locations);
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                setSelectedService(svc);
                                setSelectedSlotIso(null);
                                if (
                                  order === "service" &&
                                  selectedStaff &&
                                  selectedStaff !== "any" &&
                                  !selectedStaff.serviceIds.includes(svc.id)
                                ) {
                                  setSelectedStaff(allowAnyStaff ? "any" : null);
                                }
                              }}
                              className={cn(
                                "relative flex w-full min-w-0 items-center gap-3 rounded-lg border px-3.5 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-200 sm:gap-4 sm:px-4 sm:py-4",
                                isSelected
                                  ? BRAND_CHOICE_ON_CLASS
                                  : "hover:border-foreground/30 hover:bg-accent/40"
                              )}>
                              <BrandRadioDot active={isSelected} layoutId="service-radio" />
                              <ServiceCoverThumbnail
                                photos={servicePhotosById[svc.id]}
                                serviceTitle={svc.title}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block break-words font-medium">{svc.title}</span>
                                {svc.description && (
                                  <span className="mt-0.5 line-clamp-2 block break-words text-muted-foreground text-xs">
                                    {svc.description}
                                  </span>
                                )}
                                <span className="mt-1 flex min-w-0 flex-wrap gap-x-4 text-muted-foreground text-sm">
                                  <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                                    <ClockIcon className="size-3.5" />
                                    {svc.length} {t("minute_timeUnit")}
                                  </span>
                                  {addressText && (
                                    <span className="inline-flex max-w-full min-w-0 items-center gap-1">
                                      <MapPinIcon className="size-3.5 shrink-0" />
                                      <span className="truncate">{addressText}</span>
                                    </span>
                                  )}
                                </span>
                                <DiscountChip price={svc.price} brand className="mt-2" />
                              </span>
                              <PriceTag price={svc.price} className="shrink-0" />
                            </button>
                          );
                        })}
                      </LayoutGroup>

                      <StepNav
                        stepIndex={stepIndex}
                        canNext={canAdvance}
                        backLabel={t("back")}
                        nextLabel={t("continue")}
                        onBack={goBack}
                        onNext={goNext}
                      />
                    </m.div>
                  ) : currentStep === "time" ? (
                    <m.div
                      key="step-time"
                      {...paneMotion}
                      className="grid md:grid-cols-[296px_minmax(0,1fr)]">
                      {/* Mobile 7-day horizontal thumb date strip + optional month calendar */}
                      <div className="border-b p-3.5 md:hidden">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="type-caption font-medium text-foreground">
                            {selectedDateHeading}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic("selection");
                              setShowMobileCalendar((prev) => !prev);
                            }}
                            className="tactile inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                            <CalendarIcon className="size-3.5" aria-hidden="true" />
                            {showMobileCalendar ? t("close") : t("calendar")}
                          </button>
                        </div>

                        {!showMobileCalendar && includedDates.length > 0 && (
                          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                            {includedDates.slice(0, 14).map((dateKey) => {
                              const d = new Date(`${dateKey}T12:00:00`);
                              const active = selectedDateStr === dateKey;
                              const wd = d.toLocaleDateString(locale, { weekday: "short" });
                              const dayNum = d.getDate();
                              return (
                                <button
                                  key={dateKey}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => {
                                    triggerHaptic("selection");
                                    setSelectedDateStr((prev) => {
                                      if (prev === dateKey) return prev;
                                      setSelectedSlotIso(null);
                                      return dateKey;
                                    });
                                  }}
                                  className={cn(
                                    "tactile flex min-h-[54px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 transition-colors",
                                    active
                                      ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]"
                                      : "border-border bg-card text-foreground hover:border-[var(--brand)]/60"
                                  )}>
                                  <span
                                    className={cn(
                                      "text-[10px] font-medium uppercase",
                                      active ? "opacity-85" : "text-muted-foreground"
                                    )}>
                                    {wd}
                                  </span>
                                  <span className="tnum text-sm font-semibold">{dayNum}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {showMobileCalendar && (
                          <div className="pt-2">
                            <DatePicker
                              weekStart={1}
                              locale={locale}
                              isCompact
                              showNoAvailabilityDialog={false}
                              minDate={todayMinDate}
                              browsingDate={browsingMonth}
                              selected={selectedDayjs}
                              slots={slots}
                              includedDates={includedDates}
                              isLoading={scheduleQuery.isPending}
                              onMonthChange={(nextMonth) => {
                                setBrowsingMonth(nextMonth.startOf("month"));
                                setSelectedSlotIso(null);
                              }}
                              onChange={(nextDay) => {
                                const nextStr = nextDay ? nextDay.format("YYYY-MM-DD") : null;
                                setSelectedDateStr((prev) => {
                                  if (prev === nextStr) return prev;
                                  setSelectedSlotIso(null);
                                  return nextStr;
                                });
                                setShowMobileCalendar(false);
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Desktop full month calendar */}
                      <div className="hidden border-r p-4 md:block">
                        <DatePicker
                          weekStart={1}
                          locale={locale}
                          isCompact
                          showNoAvailabilityDialog={false}
                          minDate={todayMinDate}
                          browsingDate={browsingMonth}
                          selected={selectedDayjs}
                          slots={slots}
                          includedDates={includedDates}
                          isLoading={scheduleQuery.isPending}
                          onMonthChange={(nextMonth) => {
                            setBrowsingMonth(nextMonth.startOf("month"));
                            setSelectedSlotIso(null);
                          }}
                          onChange={(nextDay) => {
                            const nextStr = nextDay ? nextDay.format("YYYY-MM-DD") : null;
                            setSelectedDateStr((prev) => {
                              if (prev === nextStr) return prev;
                              setSelectedSlotIso(null);
                              return nextStr;
                            });
                          }}
                        />
                      </div>

                      <div className="flex flex-col justify-between gap-4 p-4 sm:p-6">
                        <div className="grid content-start gap-3">
                          <div className="hidden items-baseline justify-between gap-2 md:flex">
                            <p className="font-medium text-sm">{selectedDateHeading}</p>
                            <span className="font-mono text-[11px] text-muted-foreground">{timeZone}</span>
                          </div>

                          {scheduleQuery.isPending ? (
                            <div className="grid grid-cols-3 gap-2">
                              {Array.from({ length: 9 }, (_, i) => (
                                <div key={i} className="h-11 animate-pulse rounded-md border bg-muted/40" />
                              ))}
                            </div>
                          ) : groupedDaySlots.length > 0 ? (
                            <LayoutGroup id="public-slot-grid">
                              <div className="grid max-h-[340px] gap-3.5 overflow-y-auto pr-0.5">
                                {groupedDaySlots.map((group) => (
                                  <div key={group.key} className="grid gap-1.5">
                                    <span className="type-micro font-medium text-muted-foreground">
                                      {group.label}
                                    </span>
                                    <div className="grid grid-cols-3 gap-2">
                                      {group.items.map((slot, idx) => {
                                        const active = selectedSlotIso === slot.time;
                                        return (
                                          <m.button
                                            key={slot.time}
                                            type="button"
                                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={
                                              reducedMotion
                                                ? REDUCED_TRANSITION
                                                : { ...SPRINGS.snappy, delay: Math.min(idx * 0.01, 0.12) }
                                            }
                                            aria-pressed={active}
                                            onClick={() => {
                                              triggerHaptic("selection");
                                              setSelectedSlotIso(slot.time);
                                            }}
                                            className={cn(
                                              "tactile relative min-h-[44px] rounded-lg border font-mono text-sm tabular-nums transition-colors",
                                              active
                                                ? "border-[var(--brand)] text-[var(--brand-fg)]"
                                                : "hover:border-[var(--brand)]/60"
                                            )}>
                                            {active && (
                                              <m.span
                                                layoutId="team-slot-pill"
                                                className="absolute inset-0 rounded-[7px] bg-[var(--brand)]"
                                                transition={
                                                  reducedMotion ? REDUCED_TRANSITION : SPRINGS.default
                                                }
                                              />
                                            )}
                                            <span className="relative">
                                              {formatSlotTime(slot.time, locale, timeZone)}
                                            </span>
                                          </m.button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </LayoutGroup>
                          ) : (
                            <p className="py-6 text-muted-foreground text-sm">
                              {includedDates.length === 0
                                ? t("team_no_slots_in_month")
                                : t("team_no_slots_on_day")}
                            </p>
                          )}
                        </div>

                        <StepNav
                          stepIndex={stepIndex}
                          canNext={canAdvance}
                          backLabel={t("back")}
                          nextLabel={t("continue")}
                          onBack={goBack}
                          onNext={goNext}
                        />
                      </div>
                    </m.div>
                  ) : (
                    <m.form
                      key="step-details"
                      {...paneMotion}
                      onSubmit={handleDetailsSubmit}
                      className="grid gap-5 p-4 sm:p-6"
                      noValidate>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field invalid={Boolean(triedDetails && nameInvalid)}>
                          <FieldLabel htmlFor="book-name">{t("team_book_name_label")}</FieldLabel>
                          <Input
                            id="book-name"
                            autoComplete="name"
                            value={name}
                            disabled={codeSent || isSubmittingDetails}
                            onChange={(e) => setName(e.target.value)}
                            aria-invalid={(triedDetails && nameInvalid) || undefined}
                          />
                          {triedDetails && nameInvalid && (
                            <FieldError match={true}>{t("team_error_book_name")}</FieldError>
                          )}
                        </Field>

                        {isPhoneConfirmation ? (
                          <Field invalid={Boolean(triedDetails && phoneInvalid)}>
                            <FieldLabel htmlFor="book-phone">{t("team_book_phone_label")}</FieldLabel>
                            <div className="relative flex w-full items-center">
                              <span className="pointer-events-none absolute inset-y-0 left-3 z-10 grid place-items-center font-mono text-muted-foreground text-sm">
                                +90
                              </span>
                              <Input
                                id="book-phone"
                                type="tel"
                                inputMode="numeric"
                                autoComplete="tel-national"
                                placeholder="5xx xxx xx xx"
                                value={phoneInput}
                                disabled={codeSent || isSubmittingDetails}
                                onChange={(e) => setPhoneInput(formatNationalTrPhone(e.target.value))}
                                className="[&_input]:pl-11 font-mono tabular-nums"
                                aria-invalid={(triedDetails && phoneInvalid) || undefined}
                              />
                            </div>
                            {triedDetails && phoneInvalid ? (
                              <FieldError match={true}>{t("team_error_book_phone")}</FieldError>
                            ) : (
                              <FieldDescription>{t("team_book_phone_hint")}</FieldDescription>
                            )}
                          </Field>
                        ) : (
                          <Field invalid={Boolean(triedDetails && emailInvalid)}>
                            <FieldLabel htmlFor="book-email">{t("team_book_email_label")}</FieldLabel>
                            <Input
                              id="book-email"
                              type="text"
                              inputMode="email"
                              autoComplete="email"
                              placeholder="ad@ornek.com"
                              value={emailInput}
                              disabled={codeSent || isSubmittingDetails}
                              onChange={(e) => setEmailInput(e.target.value)}
                              aria-invalid={(triedDetails && emailInvalid) || undefined}
                            />
                            {triedDetails && emailInvalid ? (
                              <FieldError match={true}>{t("team_error_email_invalid")}</FieldError>
                            ) : (
                              <FieldDescription>{t("team_book_email_hint")}</FieldDescription>
                            )}
                          </Field>
                        )}
                      </div>

                      <AnimatePresence initial={false}>
                        {requiresVerification && codeSent ? (
                          <m.div
                            key="otp-box"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                            className="overflow-hidden">
                            <div className="grid gap-3 rounded-lg border border-[var(--brand)]/40 bg-[color-mix(in_oklab,var(--brand)_5%,transparent)] p-4">
                              <p className="flex items-center gap-2 text-sm">
                                {isPhoneConfirmation ? (
                                  <SmartphoneIcon className="size-4 shrink-0 text-[var(--brand-ink)]" />
                                ) : (
                                  <MailIcon className="size-4 shrink-0 text-[var(--brand-ink)]" />
                                )}
                                <span>
                                  {isPhoneConfirmation
                                    ? t(
                                        otpChannel === "whatsapp"
                                          ? "team_otp_sent_to_whatsapp"
                                          : "team_otp_sent_to",
                                        {
                                          phone: `0${phoneDigits}`,
                                        }
                                      )
                                    : t("team_otp_sent_to_email", {
                                        email: trimmedEmail,
                                      })}
                                </span>
                              </p>
                              <InputOTP
                                value={code}
                                onChange={(val) => {
                                  setCode(val);
                                  setOtpError(null);
                                }}
                                disabled={isSubmittingDetails}
                                autoFocus
                                ariaLabel={t("team_otp_aria_label")}
                              />
                              {otpError && <p className="text-destructive-foreground text-xs">{otpError}</p>}
                              <div className="flex flex-wrap items-center gap-4 text-xs">
                                <button
                                  type="button"
                                  disabled={cooldown > 0 || isSubmittingDetails}
                                  onClick={dispatchOtpCode}
                                  className="font-medium text-foreground underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline">
                                  {cooldown > 0
                                    ? t("book_verify_resend_countdown", { seconds: cooldown })
                                    : t("book_verify_resend")}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmittingDetails}
                                  onClick={() => {
                                    setCodeSent(false);
                                    setCode("");
                                    setOtpError(null);
                                  }}
                                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                                  {isPhoneConfirmation ? t("team_change_phone") : t("team_change_email")}
                                </button>
                              </div>
                            </div>
                          </m.div>
                        ) : (
                          <m.div key="extra-fields" className="grid gap-4">
                            {isPhoneConfirmation ? (
                              <Field invalid={Boolean(triedDetails && emailInvalid)}>
                                <FieldLabel htmlFor="book-email">
                                  {t("team_book_email_label")}
                                  <span className="font-normal text-muted-foreground text-xs">
                                    ({t("team_optional")})
                                  </span>
                                </FieldLabel>
                                <Input
                                  id="book-email"
                                  type="text"
                                  inputMode="email"
                                  autoComplete="email"
                                  placeholder="ad@ornek.com"
                                  value={emailInput}
                                  disabled={isSubmittingDetails}
                                  onChange={(e) => setEmailInput(e.target.value)}
                                  aria-invalid={(triedDetails && emailInvalid) || undefined}
                                />
                                {triedDetails && emailInvalid && (
                                  <FieldError match={true}>{t("team_error_email_invalid")}</FieldError>
                                )}
                              </Field>
                            ) : (
                              <Field invalid={Boolean(triedDetails && phoneInvalid)}>
                                <FieldLabel htmlFor="book-phone">
                                  {t("team_book_phone_label")}
                                  <span className="font-normal text-muted-foreground text-xs">
                                    ({t("team_optional")})
                                  </span>
                                </FieldLabel>
                                <div className="relative flex w-full items-center">
                                  <span className="pointer-events-none absolute inset-y-0 left-3 z-10 grid place-items-center font-mono text-muted-foreground text-sm">
                                    +90
                                  </span>
                                  <Input
                                    id="book-phone"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="tel-national"
                                    placeholder="5xx xxx xx xx"
                                    value={phoneInput}
                                    disabled={isSubmittingDetails}
                                    onChange={(e) => setPhoneInput(formatNationalTrPhone(e.target.value))}
                                    className="[&_input]:pl-11 font-mono tabular-nums"
                                    aria-invalid={(triedDetails && phoneInvalid) || undefined}
                                  />
                                </div>
                                {triedDetails && phoneInvalid && (
                                  <FieldError match={true}>{t("team_error_book_phone")}</FieldError>
                                )}
                              </Field>
                            )}

                            <Field>
                              <FieldLabel htmlFor="book-notes">
                                {t("team_book_notes_label")}
                                <span className="font-normal text-muted-foreground text-xs">
                                  ({t("team_optional")})
                                </span>
                              </FieldLabel>
                              <Textarea
                                id="book-notes"
                                rows={2}
                                maxLength={500}
                                value={notes}
                                disabled={isSubmittingDetails}
                                onChange={(e) => setNotes(e.target.value)}
                              />
                            </Field>
                          </m.div>
                        )}
                      </AnimatePresence>

                      {selectedService?.price && (
                        <div className="lg:hidden">
                          <CouponCodeInput
                            eventTypeId={selectedService.id}
                            hasPrice={Boolean(selectedService.price)}
                            attendeeEmail={emailInput}
                            attendeePhone={phoneInput}
                            appliedCoupon={appliedCoupon}
                            onApply={setAppliedCoupon}
                          />
                        </div>
                      )}

                      {isCustomerRestricted && <CustomerRestrictionCard status={customerNoShowStatus} />}

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <Button variant="ghost" disabled={isSubmittingDetails} onClick={goBack}>
                          <ArrowLeftIcon />
                          {t("back")}
                        </Button>
                        {!isCustomerRestricted && (
                          <BrandButton
                            type="submit"
                            disabled={
                              isSubmittingDetails || (requiresVerification && codeSent && code.length < 6)
                            }>
                            {isSubmittingDetails
                              ? t("loading")
                              : !requiresVerification || codeSent
                                ? t("team_confirm_booking_btn")
                                : t("team_send_code_btn")}
                          </BrandButton>
                        )}
                      </div>
                    </m.form>
                  )}
                </AnimatePresence>
              </div>

              <aside className="hidden flex-col overflow-hidden rounded-xl border bg-card lg:flex">
                <div className="grid gap-4 p-5">
                  <p className="font-medium text-sm">{t("book_summary")}</p>
                  {selectedService && (
                    <ServicePhotoStrip
                      photos={servicePhotosById[selectedService.id]}
                      serviceTitle={selectedService.title}
                    />
                  )}
                  <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-sm">
                    <dt className="text-muted-foreground">{t("team_step_staff")}</dt>
                    <dd className="flex flex-wrap items-center gap-1.5 truncate">
                      <span className="truncate">{staffSummaryLabel}</span>
                      {selectedStaff &&
                      selectedStaff !== "any" &&
                      publicReviewsQuery.data?.enabled &&
                      publicReviewsQuery.data.scope !== "BUSINESS" &&
                      staffRatingByUserId.has(selectedStaff.id) ? (
                        <StaffRatingBadge
                          averageRating={staffRatingByUserId.get(selectedStaff.id)?.averageRating ?? 0}
                          count={staffRatingByUserId.get(selectedStaff.id)?.count ?? 0}
                          onClick={() => {
                            setReviewsStaffId(selectedStaff.id);
                            setReviewsOpen(true);
                          }}
                        />
                      ) : null}
                    </dd>

                    <dt className="text-muted-foreground">{t("team_step_service")}</dt>
                    <dd className="truncate">{serviceSummaryLabel}</dd>

                    <dt className="text-muted-foreground">{t("team_step_time")}</dt>
                    <dd className="tabular-nums">{summaryTimeText ?? "—"}</dd>

                    <dt className="text-muted-foreground">{t("team_summary_timezone")}</dt>
                    <dd className="truncate font-mono text-xs">{timeZone}</dd>
                  </dl>
                </div>

                <div className="mt-auto grid gap-3 border-t bg-[color-mix(in_oklab,var(--brand)_5%,transparent)] p-5">
                  {selectedService?.price && (
                    <CouponCodeInput
                      eventTypeId={selectedService.id}
                      hasPrice={Boolean(selectedService.price)}
                      attendeeEmail={emailInput}
                      attendeePhone={phoneInput}
                      appliedCoupon={appliedCoupon}
                      onApply={setAppliedCoupon}
                    />
                  )}
                  <div className="flex items-end justify-between gap-2">
                    <span className="text-muted-foreground text-sm">
                      {appliedCoupon ? t("coupon_net_payable") : t("book_summary_fee")}
                    </span>
                    <AnimatePresence mode="popLayout">
                      {selectedService?.price ? (
                        <m.span
                          key={selectedService.id}
                          className="grid justify-items-end gap-1.5"
                          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                          {appliedCoupon ? (
                            <span className="font-mono font-semibold text-base text-foreground tabular-nums">
                              {formatLira(appliedCoupon.netAmount)}
                            </span>
                          ) : (
                            <>
                              <PriceTag price={selectedService.price} className="text-base" />
                              <DiscountChip price={selectedService.price} brand />
                            </>
                          )}
                        </m.span>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </AnimatePresence>
                  </div>
                  <LoyaltyDiscountSummaryStrip
                    status={customerNoShowStatus}
                    hasCouponApplied={Boolean(appliedCoupon)}
                  />
                  <p className="text-muted-foreground text-xs">{t("book_pay_at_venue")}</p>
                </div>
              </aside>
            </div>

            {selectedService && (
              <>
                <button
                  type="button"
                  data-testid="team-mobile-summary"
                  aria-expanded={mobileSummaryOpen}
                  onClick={() => {
                    triggerHaptic("light");
                    setMobileSummaryOpen(true);
                  }}
                  className="tactile material-regular type-callout sticky bottom-3 z-20 flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left shadow-[var(--elev-md)] lg:hidden">
                  <span className="min-w-0 truncate">
                    <span className="vibrant-text font-medium text-foreground">{selectedService.title}</span>
                    {selectedSlotIso && (
                      <span className="vibrant-muted tnum font-mono text-muted-foreground">
                        {" · "}
                        {formatSlotTime(selectedSlotIso, locale, timeZone)}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono font-medium text-foreground tnum">
                    <span>
                      {appliedCoupon
                        ? formatLira(appliedCoupon.netAmount)
                        : (mobilePriceText ?? `${selectedService.length} ${t("minute_timeUnit")}`)}
                    </span>
                    <ChevronUpIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  </span>
                </button>

                <FluidSheet
                  open={mobileSummaryOpen}
                  onOpenChange={setMobileSummaryOpen}
                  side="bottom"
                  title={t("book_summary")}
                  description={selectedService.title}>
                  <ServicePhotoStrip
                    photos={servicePhotosById[selectedService.id]}
                    serviceTitle={selectedService.title}
                    className="mb-4"
                  />
                  <dl className="type-callout grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
                    <dt className="text-muted-foreground">{t("team_step_staff")}</dt>
                    <dd className="truncate text-foreground">{staffSummaryLabel}</dd>
                    <dt className="text-muted-foreground">{t("team_step_service")}</dt>
                    <dd className="truncate font-medium text-foreground">{serviceSummaryLabel}</dd>
                    <dt className="text-muted-foreground">{t("team_step_time")}</dt>
                    <dd className="tnum text-foreground">{summaryTimeText ?? "—"}</dd>
                    <dt className="text-muted-foreground">{t("team_summary_timezone")}</dt>
                    <dd className="type-caption truncate font-mono text-muted-foreground">{timeZone}</dd>
                  </dl>
                  {selectedService.price && (
                    <div className="mt-4 grid gap-3 rounded-xl border border-border bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] p-4">
                      <CouponCodeInput
                        eventTypeId={selectedService.id}
                        hasPrice={Boolean(selectedService.price)}
                        attendeeEmail={emailInput}
                        attendeePhone={phoneInput}
                        appliedCoupon={appliedCoupon}
                        onApply={setAppliedCoupon}
                      />
                      <div className="flex items-end justify-between gap-3">
                        <span className="type-callout text-muted-foreground">
                          {appliedCoupon ? t("coupon_net_payable") : t("book_summary_fee")}
                        </span>
                        <span className="grid justify-items-end gap-1.5">
                          {appliedCoupon ? (
                            <span className="font-mono font-semibold text-base text-foreground tabular-nums">
                              {formatLira(appliedCoupon.netAmount)}
                            </span>
                          ) : (
                            <>
                              <PriceTag price={selectedService.price} className="text-base" />
                              <DiscountChip price={selectedService.price} brand />
                            </>
                          )}
                        </span>
                      </div>
                      <p className="type-caption text-muted-foreground">{t("book_pay_at_venue")}</p>
                    </div>
                  )}
                </FluidSheet>
              </>
            )}
          </>
        )}

        <p className="text-center text-muted-foreground text-xs">{t("book_built_with")}</p>
      </main>
      <ReviewsDrawer
        open={reviewsOpen}
        onOpenChange={setReviewsOpen}
        teamSlug={team.slug}
        initialStaffUserId={reviewsStaffId}
        businessName={team.name}
      />
      <Toaster position="top-center" />
    </div>
  );
}

export function TeamPublicBookingView({ team }: { team: PublicTeamDto }) {
  return (
    <BookerStoreProvider>
      <LazyMotion strict features={domMax}>
        <TeamPublicBookingInner team={team} />
      </LazyMotion>
    </BookerStoreProvider>
  );
}

export default TeamPublicBookingView;
