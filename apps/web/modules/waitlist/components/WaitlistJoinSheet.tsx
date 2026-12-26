"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Spinner } from "@coss/ui/components/spinner";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  MessageCircleIcon,
  PhoneIcon,
  ShuffleIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import {
  BRAND_BUTTON_CLASS,
  BRAND_CHOICE_ON_CLASS,
  BRAND_SCOPE_CLASS,
} from "@rondevu/features/bookings/components/brandScope";
import type { WaitlistEntryDto, WaitlistTimeRange } from "@rondevu/features/waitlist/types";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { WaitlistChannel } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import {
  CustomerRestrictionCard,
  useCustomerNoShowStatus,
} from "@rondevu/web/modules/bookings/components/CustomerNoShowStatusBanner";
import { resolveOtpErrorMessage } from "@rondevu/web/modules/bookings/lib/resolveOtpErrorMessage";
import { InputOTP } from "@rondevu/web/modules/team/components/input-otp";
import { AnimatePresence, domMax, LazyMotion, m } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildHalfHourOptions,
  channelDisplayLabel,
  computeQuickDateRange,
  formatMinutesAsClock,
  formatTrMobileInput,
  formatWeekdaysSummary,
  maskTrPhone,
  type QuickDatePreset,
  TIME_PRESETS,
  WEEKDAY_ITEMS,
} from "../lib/waitlistFormatters";

export interface WaitlistServiceOption {
  id: number;
  title: string;
  length?: number;
  priceLabel?: string | null;
}

export interface WaitlistStaffOption {
  id: number;
  name: string;
}

export interface WaitlistJoinSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessName: string;
  businessPhone?: string | null;
  ownerUserId?: number | null;
  teamId?: number | null;
  services: WaitlistServiceOption[];
  staffOptions?: WaitlistStaffOption[];
  initialEventTypeId?: number | null;
  initialStaffUserId?: number | null;
  /** Optional YYYY-MM-DD preselected day (e.g., from a full day in calendar) */
  initialDateYmd?: string | null;
  offerTimeoutMinutes?: number;
  requirePhoneOtp?: boolean;
}

type DateMode = "quick" | "weekdays";
type SheetStep = "form" | "otp" | "success" | "duplicate";

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function WaitlistJoinSheet({
  open,
  onOpenChange,
  businessName,
  businessPhone,
  ownerUserId,
  teamId,
  services,
  staffOptions = [],
  initialEventTypeId,
  initialStaffUserId = null,
  initialDateYmd = null,
  offerTimeoutMinutes = 10,
  requirePhoneOtp = true,
}: WaitlistJoinSheetProps) {
  const { t, i18n } = useLocale();
  const locale = i18n.language || "tr";
  const { reducedMotion } = useAccessibilityPrefs();
  const isTeamMode = Boolean(teamId) && staffOptions.length > 0;

  const [step, setStep] = useState<SheetStep>("form");
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(
    initialEventTypeId ?? services[0]?.id ?? null
  );
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(initialStaffUserId ?? null);
  const [editingService, setEditingService] = useState(!initialEventTypeId);

  const [dateMode, setDateMode] = useState<DateMode>("quick");
  const [quickPreset, setQuickPreset] = useState<QuickDatePreset>(initialDateYmd ? "today" : "next_7_days");
  const [showCustomDates, setShowCustomDates] = useState(false);
  const [customDateFrom, setCustomDateFrom] = useState<string>(() => toDateInputValue(new Date()));
  const [customDateTo, setCustomDateTo] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateInputValue(d);
  });
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [selectedTimeIds, setSelectedTimeIds] = useState<string[]>(["morning", "afternoon"]);
  const [allDaySelected, setAllDaySelected] = useState(false);
  const [showCustomTime, setShowCustomTime] = useState(false);
  const [customStartMinute, setCustomStartMinute] = useState(14 * 60);
  const [customEndMinute, setCustomEndMinute] = useState(18 * 60);

  const [channel, setChannel] = useState<WaitlistChannel>(WaitlistChannel.WHATSAPP);
  const [customerName, setCustomerName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [triedSubmit, setTriedSubmit] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdEntry, setCreatedEntry] = useState<WaitlistEntryDto | null>(null);
  const autoVerifyInFlightRef = useRef(false);

  const halfHourOptions = useMemo(() => buildHalfHourOptions(), []);

  useEffect(() => {
    if (!open) return;
    setStep("form");
    setTriedSubmit(false);
    setOtpCode("");
    setOtpError(null);
    setSubmitError(null);
    setSelectedServiceId(initialEventTypeId ?? services[0]?.id ?? null);
    setSelectedStaffId(initialStaffUserId ?? null);
    setEditingService(!initialEventTypeId);
    if (initialDateYmd) {
      setDateMode("quick");
      setQuickPreset("today");
      setCustomDateFrom(initialDateYmd);
      setCustomDateTo(initialDateYmd);
    } else {
      setQuickPreset("next_7_days");
    }
  }, [open, initialEventTypeId, initialStaffUserId, initialDateYmd, services]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const phoneDigits = phoneInput.replace(/\D/g, "");
  const phoneValid = /^5\d{9}$/.test(phoneDigits);
  const normalizedPhone = phoneValid ? normalizePhoneNumber(phoneDigits, "twilio") : "";
  const nameValid = customerName.trim().length >= 2;

  const { status: noShowStatus } = useCustomerNoShowStatus({
    eventTypeId: selectedServiceId ?? services[0]?.id ?? null,
    attendeePhone: phoneValid ? normalizedPhone : null,
  });
  const isRestricted = Boolean(noShowStatus?.restricted);

  const sendCodeMutation = trpc.viewer.auth.sendVerifyEmailCode.useMutation();
  const createEntryMutation = trpc.viewer.waitlist.createEntry.useMutation();

  const resolvedTimeRanges = useMemo<WaitlistTimeRange[]>(() => {
    if (allDaySelected) return [];
    const list: WaitlistTimeRange[] = [];
    for (const preset of TIME_PRESETS) {
      if (selectedTimeIds.includes(preset.id)) {
        list.push({ startMinute: preset.startMinute, endMinute: preset.endMinute });
      }
    }
    if (showCustomTime && customEndMinute > customStartMinute) {
      list.push({ startMinute: customStartMinute, endMinute: customEndMinute });
    }
    return list;
  }, [allDaySelected, selectedTimeIds, showCustomTime, customStartMinute, customEndMinute]);

  const customTimeInvalid = showCustomTime && customEndMinute <= customStartMinute;
  const timeSelectionEmpty = !allDaySelected && resolvedTimeRanges.length === 0;
  const weekdaysInvalid = dateMode === "weekdays" && selectedWeekdays.length === 0;

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? services[0] ?? null,
    [services, selectedServiceId]
  );

  const selectedStaff = useMemo(
    () => (selectedStaffId ? (staffOptions.find((s) => s.id === selectedStaffId) ?? null) : null),
    [staffOptions, selectedStaffId]
  );

  const resolveDatesPayload = (): { dateFrom: Date; dateTo: Date; daysOfWeek: number[] } => {
    if (dateMode === "weekdays") {
      const now = new Date();
      const from = new Date(now);
      from.setHours(0, 0, 0, 0);
      const to = new Date(now);
      to.setDate(to.getDate() + 30);
      to.setHours(23, 59, 59, 999);
      return { dateFrom: from, dateTo: to, daysOfWeek: selectedWeekdays };
    }
    if (showCustomDates && customDateFrom && customDateTo) {
      const from = new Date(`${customDateFrom}T00:00:00`);
      const to = new Date(`${customDateTo}T23:59:59`);
      if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to > from) {
        return { dateFrom: from, dateTo: to, daysOfWeek: [] };
      }
    }
    const { dateFrom, dateTo } = computeQuickDateRange(quickPreset, new Date(), initialDateYmd);
    return { dateFrom, dateTo, daysOfWeek: [] };
  };

  const submitWaitlistEntry = async (codeForSubmission?: string) => {
    setSubmitError(null);
    setOtpError(null);
    const { dateFrom, dateTo, daysOfWeek } = resolveDatesPayload();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul";

    try {
      const entry = await createEntryMutation.mutateAsync({
        ownerUserId: ownerUserId ?? null,
        teamId: teamId ?? null,
        eventTypeId: selectedService?.id ?? null,
        preferredStaffUserId: isTeamMode ? selectedStaffId : null,
        customerName: customerName.trim(),
        customerPhone: normalizedPhone,
        customerTimeZone: tz,
        customerLocale: locale,
        dateFrom: dateFrom.toISOString(),
        dateTo: dateTo.toISOString(),
        daysOfWeek,
        timeRanges: resolvedTimeRanges,
        preferredChannel: channel,
        whatsappConsent: channel === WaitlistChannel.WHATSAPP || channel === WaitlistChannel.BOTH,
        verificationCode: codeForSubmission ?? null,
      });
      setCreatedEntry(entry);
      triggerHaptic("success");
      setStep("success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("en fazla") || message.toLowerCase().includes("zaten")) {
        setStep("duplicate");
        return;
      }
      if (step === "otp") {
        const resolved = resolveOtpErrorMessage(err, t, "code_provided_invalid");
        setOtpError(resolved);
        setOtpCode("");
        triggerHaptic("error");
      } else {
        setSubmitError(message || t("waitlist_network_error"));
        triggerHaptic("error");
      }
    }
  };

  const dispatchOtp = async () => {
    if (!normalizedPhone) return;
    setOtpError(null);
    setSubmitError(null);
    try {
      const smsEmail = contructEmailFromPhoneNumber(normalizedPhone);
      const res = await sendCodeMutation.mutateAsync({
        email: smsEmail,
        username: customerName.trim(),
        language: locale,
        eventTypeId: selectedService?.id,
      });
      if (res && typeof res === "object" && "ok" in res && res.ok === false) {
        setSubmitError(t("waitlist_network_error"));
        return;
      }
      setOtpCode("");
      setResendCooldown(45);
      setStep("otp");
      triggerHaptic("selection");
    } catch (err) {
      const resolved = resolveOtpErrorMessage(err, t, "waitlist_network_error");
      setSubmitError(resolved);
      showToast(resolved, "error");
    }
  };

  const handleContinue = async () => {
    setTriedSubmit(true);
    setSubmitError(null);
    if (
      !nameValid ||
      !phoneValid ||
      isRestricted ||
      timeSelectionEmpty ||
      customTimeInvalid ||
      weekdaysInvalid
    ) {
      triggerHaptic("error");
      return;
    }
    if (!requirePhoneOtp) {
      await submitWaitlistEntry();
      return;
    }
    await dispatchOtp();
  };

  useEffect(() => {
    if (step !== "otp" || otpCode.length !== 6 || autoVerifyInFlightRef.current) return;
    autoVerifyInFlightRef.current = true;
    void submitWaitlistEntry(otpCode).finally(() => {
      autoVerifyInFlightRef.current = false;
    });
  }, [otpCode, step]);

  const toggleTimePreset = (id: string) => {
    triggerHaptic("selection");
    setAllDaySelected(false);
    setSelectedTimeIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleWeekday = (day: number) => {
    triggerHaptic("selection");
    setSelectedWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const summaryDateTime = useMemo(() => {
    const datePart =
      dateMode === "weekdays"
        ? formatWeekdaysSummary(selectedWeekdays, locale)
        : showCustomDates
          ? `${customDateFrom} – ${customDateTo}`
          : quickPreset === "today"
            ? initialDateYmd || t("waitlist_quick_today")
            : quickPreset === "tomorrow"
              ? t("waitlist_quick_tomorrow")
              : quickPreset === "this_week"
                ? t("waitlist_quick_this_week")
                : t("waitlist_quick_next_7_days");

    const timePart = allDaySelected
      ? t("waitlist_time_all_day")
      : resolvedTimeRanges
          .map((r) => `${formatMinutesAsClock(r.startMinute)}–${formatMinutesAsClock(r.endMinute)}`)
          .join(", ");

    return `${datePart} · ${timePart}`;
  }, [
    dateMode,
    selectedWeekdays,
    locale,
    showCustomDates,
    customDateFrom,
    customDateTo,
    quickPreset,
    initialDateYmd,
    allDaySelected,
    resolvedTimeRanges,
    t,
  ]);

  const minDateStr = toDateInputValue(new Date());
  const maxDateStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return toDateInputValue(d);
  })();

  const isBusy = sendCodeMutation.isPending || createEntryMutation.isPending;

  return (
    <LazyMotion features={domMax} strict>
      <FluidSheet
        open={open}
        onOpenChange={onOpenChange}
        side="responsive"
        modal
        title={
          step === "otp"
            ? t("waitlist_otp_title")
            : step === "success"
              ? t("waitlist_success_title")
              : t("waitlist_sheet_title")
        }
        description={step === "form" ? businessName : undefined}
        className={cn(BRAND_SCOPE_CLASS, "md:max-w-[460px]")}
        footer={
          step === "form" ? (
            <div className="grid gap-2">
              {submitError && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-xs">
                  <span>{submitError}</span>
                  <button
                    type="button"
                    onClick={handleContinue}
                    className="shrink-0 font-medium underline underline-offset-2">
                    {t("waitlist_retry")}
                  </button>
                </div>
              )}
              <Button
                type="button"
                onClick={handleContinue}
                disabled={isBusy || isRestricted}
                className={cn("min-h-[48px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
                {sendCodeMutation.isPending ? (
                  <>
                    <Spinner className="size-4" />
                    {t("waitlist_sending_code")}
                  </>
                ) : createEntryMutation.isPending ? (
                  <>
                    <Spinner className="size-4" />
                    {t("waitlist_verifying")}
                  </>
                ) : (
                  t("waitlist_continue_cta")
                )}
              </Button>
            </div>
          ) : step === "otp" ? (
            <Button
              type="button"
              onClick={() => void submitWaitlistEntry(otpCode)}
              disabled={isBusy || otpCode.length < 6}
              className={cn("min-h-[48px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
              {createEntryMutation.isPending ? (
                <>
                  <Spinner className="size-4" />
                  {t("waitlist_verifying")}
                </>
              ) : (
                t("waitlist_verify_and_join")
              )}
            </Button>
          ) : step === "success" ? (
            <div className="grid gap-2">
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className={cn("min-h-[48px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
                {t("waitlist_done_cta")}
              </Button>
              <button
                type="button"
                onClick={() => setStep("form")}
                className="py-1 text-center text-muted-foreground text-xs transition-colors hover:text-foreground">
                {t("waitlist_edit_prefs")}
              </button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] w-full">
              {t("waitlist_done_cta")}
            </Button>
          )
        }>
        <AnimatePresence mode="wait" initial={false}>
          {step === "form" && (
            <m.div
              key="form"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
              className="grid gap-5">
              {/* 1. Service & Staff */}
              {services.length > 0 && (
                <section className="grid gap-2.5">
                  {!editingService && selectedService ? (
                    <div className="surface-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="type-callout truncate font-medium text-foreground">
                          {selectedService.title}
                        </p>
                        <p className="type-caption tnum text-muted-foreground">
                          {[
                            selectedService.length ? `${selectedService.length} dk` : null,
                            selectedService.priceLabel ?? null,
                            isTeamMode ? (selectedStaff?.name ?? t("waitlist_staff_any")) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingService(true)}
                        className="shrink-0 text-muted-foreground text-xs font-medium underline underline-offset-4 hover:text-foreground">
                        {t("waitlist_change_selection")}
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      <Field>
                        <FieldLabel htmlFor="waitlist-service">{t("waitlist_service_label")}</FieldLabel>
                        <select
                          id="waitlist-service"
                          value={selectedService?.id ?? ""}
                          onChange={(e) => setSelectedServiceId(Number(e.target.value))}
                          className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-[var(--brand)]">
                          {services.map((srv) => (
                            <option key={srv.id} value={srv.id}>
                              {srv.title}
                              {srv.length ? ` (${srv.length} dk)` : ""}
                            </option>
                          ))}
                        </select>
                      </Field>

                      {isTeamMode && (
                        <div className="grid gap-1.5">
                          <span className="text-sm font-medium text-foreground">
                            {t("waitlist_staff_label")}
                          </span>
                          <div className="grid gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("selection");
                                setSelectedStaffId(null);
                              }}
                              className={cn(
                                "tactile flex min-h-[44px] items-center gap-2.5 rounded-xl border border-border px-3.5 text-left text-sm transition-colors",
                                selectedStaffId === null
                                  ? BRAND_CHOICE_ON_CLASS
                                  : "hover:border-foreground/30 hover:bg-accent/40"
                              )}>
                              <ShuffleIcon className="size-4 shrink-0" />
                              <span className="font-medium">{t("waitlist_staff_any")}</span>
                            </button>
                            <div className="grid grid-cols-2 gap-1.5">
                              {staffOptions.map((member) => {
                                const active = selectedStaffId === member.id;
                                return (
                                  <button
                                    key={member.id}
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic("selection");
                                      setSelectedStaffId(member.id);
                                    }}
                                    className={cn(
                                      "tactile flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-border px-3 text-left text-sm transition-colors",
                                      active
                                        ? BRAND_CHOICE_ON_CLASS
                                        : "hover:border-foreground/30 hover:bg-accent/40"
                                    )}>
                                    <span className="truncate font-medium">{member.name}</span>
                                    {active && <CheckIcon className="size-3.5 shrink-0" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* 2. Date Preference */}
              <section className="grid gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t("waitlist_date_label")}</span>
                  <FluidSegmentedControl<DateMode>
                    size="sm"
                    value={dateMode}
                    onChange={setDateMode}
                    ariaLabel={t("waitlist_date_label")}
                    options={[
                      { value: "quick", label: t("waitlist_date_mode_quick") },
                      { value: "weekdays", label: t("waitlist_date_mode_weekdays") },
                    ]}
                  />
                </div>

                {dateMode === "quick" ? (
                  <div className="grid gap-2">
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "today", label: initialDateYmd || t("waitlist_quick_today") },
                          { id: "tomorrow", label: t("waitlist_quick_tomorrow") },
                          { id: "this_week", label: t("waitlist_quick_this_week") },
                          { id: "next_7_days", label: t("waitlist_quick_next_7_days") },
                        ] as const
                      ).map((opt) => {
                        const active = !showCustomDates && quickPreset === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              triggerHaptic("selection");
                              setShowCustomDates(false);
                              setQuickPreset(opt.id);
                            }}
                            className={cn(
                              "tactile flex min-h-[44px] items-center justify-center rounded-xl border border-border px-3 text-sm font-medium transition-colors",
                              active
                                ? BRAND_CHOICE_ON_CLASS
                                : "text-foreground hover:border-foreground/30 hover:bg-accent/40"
                            )}>
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCustomDates((prev) => !prev)}
                      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                      <CalendarIcon className="size-3.5" />
                      {t("waitlist_custom_date_range")}
                    </button>

                    {showCustomDates && (
                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 p-3">
                        <Field>
                          <FieldLabel htmlFor="wl-date-from" className="text-xs">
                            {t("waitlist_date_from")}
                          </FieldLabel>
                          <Input
                            id="wl-date-from"
                            type="date"
                            min={minDateStr}
                            max={maxDateStr}
                            value={customDateFrom}
                            onChange={(e) => setCustomDateFrom(e.target.value)}
                          />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="wl-date-to" className="text-xs">
                            {t("waitlist_date_to")}
                          </FieldLabel>
                          <Input
                            id="wl-date-to"
                            type="date"
                            min={customDateFrom || minDateStr}
                            max={maxDateStr}
                            value={customDateTo}
                            onChange={(e) => setCustomDateTo(e.target.value)}
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-1.5">
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAY_ITEMS.map((item) => {
                        const active = selectedWeekdays.includes(item.day);
                        return (
                          <button
                            key={item.day}
                            type="button"
                            onClick={() => toggleWeekday(item.day)}
                            className={cn(
                              "tactile flex h-11 items-center justify-center rounded-xl border border-border text-xs font-medium transition-colors",
                              active
                                ? BRAND_CHOICE_ON_CLASS
                                : "text-foreground hover:border-foreground/30 hover:bg-accent/40"
                            )}>
                            {locale.startsWith("tr") ? item.tr : item.en}
                          </button>
                        );
                      })}
                    </div>
                    {triedSubmit && weekdaysInvalid && (
                      <p className="type-caption text-destructive">{t("waitlist_weekday_required")}</p>
                    )}
                  </div>
                )}
              </section>

              {/* 3. Time Windows */}
              <section className="grid gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t("waitlist_time_label")}</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setAllDaySelected((prev) => !prev);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                      allDaySelected
                        ? BRAND_CHOICE_ON_CLASS
                        : "border-border text-muted-foreground hover:text-foreground"
                    )}>
                    {t("waitlist_time_all_day")}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {TIME_PRESETS.map((preset) => {
                    const active = !allDaySelected && selectedTimeIds.includes(preset.id);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => toggleTimePreset(preset.id)}
                        className={cn(
                          "tactile flex min-h-[52px] flex-col items-start justify-center rounded-xl border border-border px-3 py-2 text-left transition-colors",
                          active ? BRAND_CHOICE_ON_CLASS : "hover:border-foreground/30 hover:bg-accent/40"
                        )}>
                        <span className="text-sm font-medium text-foreground">{t(preset.labelKey)}</span>
                        <span className="type-caption tnum text-muted-foreground">{preset.rangeLabel}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAllDaySelected(false);
                    setShowCustomTime((prev) => !prev);
                  }}
                  className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                  <ClockIcon className="size-3.5" />
                  {t("waitlist_time_custom")}
                </button>

                {showCustomTime && !allDaySelected && (
                  <div className="grid gap-2 rounded-xl border border-border/70 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <Field>
                        <FieldLabel htmlFor="wl-time-start" className="text-xs">
                          {t("waitlist_time_start")}
                        </FieldLabel>
                        <select
                          id="wl-time-start"
                          value={customStartMinute}
                          onChange={(e) => setCustomStartMinute(Number(e.target.value))}
                          className="tnum h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
                          {halfHourOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="wl-time-end" className="text-xs">
                          {t("waitlist_time_end")}
                        </FieldLabel>
                        <select
                          id="wl-time-end"
                          value={customEndMinute}
                          onChange={(e) => setCustomEndMinute(Number(e.target.value))}
                          className="tnum h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
                          {halfHourOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    {customTimeInvalid && (
                      <p className="type-caption text-destructive">{t("waitlist_time_range_invalid")}</p>
                    )}
                  </div>
                )}

                {triedSubmit && timeSelectionEmpty && (
                  <p className="type-caption text-destructive">{t("waitlist_time_required")}</p>
                )}
              </section>

              {/* 4. Notification Channel */}
              <section className="grid gap-2">
                <span className="text-sm font-medium text-foreground">{t("waitlist_channel_label")}</span>
                <div className="grid gap-2" role="radiogroup" aria-label={t("waitlist_channel_label")}>
                  {(
                    [
                      {
                        value: WaitlistChannel.WHATSAPP,
                        title: t("waitlist_channel_whatsapp"),
                        desc: t("waitlist_channel_whatsapp_desc"),
                        icon: MessageCircleIcon,
                      },
                      {
                        value: WaitlistChannel.VOICE,
                        title: t("waitlist_channel_call"),
                        desc: t("waitlist_channel_call_desc"),
                        icon: PhoneIcon,
                      },
                      {
                        value: WaitlistChannel.BOTH,
                        title: t("waitlist_channel_both"),
                        desc: t("waitlist_channel_both_desc"),
                        icon: MessageCircleIcon,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = channel === opt.value;
                    const IconComp = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          triggerHaptic("selection");
                          setChannel(opt.value);
                        }}
                        className={cn(
                          "tactile flex min-h-[52px] items-center gap-3 rounded-xl border border-border px-3.5 py-2.5 text-left transition-colors",
                          active ? BRAND_CHOICE_ON_CLASS : "hover:border-foreground/30 hover:bg-accent/40"
                        )}>
                        <IconComp className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-foreground">{opt.title}</span>
                          <span className="type-caption block text-muted-foreground">{opt.desc}</span>
                        </span>
                        <span
                          className={cn(
                            "size-4 shrink-0 rounded-full border",
                            active
                              ? "border-[var(--brand)] bg-[var(--brand)] shadow-[inset_0_0_0_3px_var(--background)]"
                              : "border-muted-foreground/40"
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 5. Contact Info (Name & Phone only) */}
              <section className="grid gap-3">
                <Field invalid={Boolean(triedSubmit && !nameValid)}>
                  <FieldLabel htmlFor="waitlist-name">{t("waitlist_name_label")}</FieldLabel>
                  <Input
                    id="waitlist-name"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t("waitlist_name_placeholder")}
                    disabled={isBusy}
                  />
                  {triedSubmit && !nameValid && <FieldError>{t("waitlist_name_invalid")}</FieldError>}
                </Field>

                <Field invalid={Boolean(triedSubmit && !phoneValid)}>
                  <FieldLabel htmlFor="waitlist-phone">{t("waitlist_phone_label")}</FieldLabel>
                  <div className="flex items-center gap-2">
                    <span className="tnum flex h-10 shrink-0 items-center rounded-xl border border-input bg-muted/40 px-3 text-sm font-medium text-muted-foreground">
                      +90
                    </span>
                    <Input
                      id="waitlist-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(formatTrMobileInput(e.target.value))}
                      placeholder="532 123 45 67"
                      disabled={isBusy}
                      className="tnum"
                    />
                  </div>
                  {triedSubmit && !phoneValid && <FieldError>{t("waitlist_phone_invalid")}</FieldError>}
                </Field>

                <p className="type-caption text-muted-foreground">{t("waitlist_phone_privacy_note")}</p>

                {isRestricted && (
                  <CustomerRestrictionCard status={noShowStatus} businessPhone={businessPhone} />
                )}
              </section>
            </m.div>
          )}

          {step === "otp" && (
            <m.div
              key="otp"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
              className="grid gap-5 py-2">
              <div className="grid gap-1.5">
                <p className="type-callout text-muted-foreground">
                  {t("waitlist_otp_subtitle", { phone: maskTrPhone(normalizedPhone) })}
                </p>
                <button
                  type="button"
                  onClick={() => setStep("form")}
                  className="w-fit text-xs font-medium text-foreground underline underline-offset-4">
                  {t("waitlist_change_phone")}
                </button>
              </div>

              <div className="grid justify-items-center gap-3 py-2">
                <InputOTP
                  value={otpCode}
                  onChange={(val) => {
                    setOtpError(null);
                    setOtpCode(val);
                  }}
                  ariaLabel={t("waitlist_otp_title")}
                  disabled={createEntryMutation.isPending}
                />
                {otpError && <p className="type-caption text-center text-destructive">{otpError}</p>}
              </div>

              <div className="text-center">
                {resendCooldown > 0 ? (
                  <span className="type-caption tnum text-muted-foreground">
                    {t("waitlist_resend_countdown", { seconds: resendCooldown })}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={sendCodeMutation.isPending}
                    onClick={() => void dispatchOtp()}
                    className="text-xs font-medium text-foreground underline underline-offset-4 disabled:opacity-50">
                    {t("waitlist_resend_now")}
                  </button>
                )}
              </div>
            </m.div>
          )}

          {step === "success" && (
            <m.div
              key="success"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
              className="grid gap-5 py-3">
              <div className="flex flex-col items-center gap-3 text-center">
                <svg className="size-12 text-emerald-500" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                  <m.circle
                    cx="24"
                    cy="24"
                    r="21"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.45 }}
                  />
                  <m.path
                    d="M15 24.5L21 30.5L33.5 18"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: reducedMotion ? 0 : 0.2, duration: reducedMotion ? 0.01 : 0.3 }}
                  />
                </svg>
                <p className="type-callout text-muted-foreground">
                  {t("waitlist_success_subtitle", {
                    channel: channelDisplayLabel(createdEntry?.preferredChannel ?? channel, locale),
                  })}
                </p>
              </div>

              <div className="surface-card grid divide-y divide-[var(--hairline)] rounded-2xl px-4">
                {selectedService && (
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <span className="type-caption text-muted-foreground">{t("waitlist_service_label")}</span>
                    <span className="type-callout text-right font-medium text-foreground">
                      {selectedService.title}
                      {isTeamMode && selectedStaff ? ` · ${selectedStaff.name}` : ""}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="type-caption text-muted-foreground">
                    {t("waitlist_summary_date_time")}
                  </span>
                  <span className="type-callout tnum text-right font-medium text-foreground">
                    {summaryDateTime}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="type-caption text-muted-foreground">{t("waitlist_summary_channel")}</span>
                  <span className="type-callout text-right font-medium text-foreground">
                    {channelDisplayLabel(createdEntry?.preferredChannel ?? channel, locale)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="type-caption text-muted-foreground">{t("waitlist_summary_window")}</span>
                  <span className="type-callout tnum text-right font-medium text-foreground">
                    {t("waitlist_summary_window_value", { minutes: offerTimeoutMinutes })}
                  </span>
                </div>
              </div>
            </m.div>
          )}

          {step === "duplicate" && (
            <m.div
              key="duplicate"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={REDUCED_TRANSITION}
              className="surface-card grid gap-2 rounded-2xl p-5 text-center">
              <p className="type-title-3 font-semibold text-foreground">{t("waitlist_duplicate_title")}</p>
              <p className="type-callout text-muted-foreground">{t("waitlist_duplicate_subtitle")}</p>
            </m.div>
          )}
        </AnimatePresence>
      </FluidSheet>
    </LazyMotion>
  );
}
