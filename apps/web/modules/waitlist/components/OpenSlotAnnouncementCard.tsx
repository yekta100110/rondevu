"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Spinner } from "@coss/ui/components/spinner";
import { cn } from "@coss/ui/lib/utils";
import { BRAND_BUTTON_CLASS, BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import type { PublicWaitlistAnnouncementDto } from "@rondevu/features/waitlist/types";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { trpc } from "@rondevu/trpc/react";
import {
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
import { domMax, LazyMotion, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatSlotDateRangeLabel, formatTrMobileInput, maskTrPhone } from "../lib/waitlistFormatters";

export interface OpenSlotAnnouncementCardProps {
  announcement: PublicWaitlistAnnouncementDto;
  requirePhoneOtp?: boolean;
  businessPhone?: string | null;
  claimed?: boolean;
  onClaimed?: (bookingUid: string) => void;
  onNotifySimilar?: () => void;
}

export function OpenSlotAnnouncementCard({
  announcement,
  requirePhoneOtp = true,
  businessPhone,
  claimed: initialClaimed = false,
  onClaimed,
  onNotifySimilar,
}: OpenSlotAnnouncementCardProps) {
  const { t, i18n } = useLocale();
  const locale = i18n.language || "tr";
  const { reducedMotion } = useAccessibilityPrefs();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState<"contact" | "otp" | "done">("contact");
  const [claimedLocally, setClaimedLocally] = useState(initialClaimed);
  const [confirmedBookingUid, setConfirmedBookingUid] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const autoVerifyRef = useRef(false);

  const { dayLabel, fullLabel } = formatSlotDateRangeLabel(
    announcement.startTime,
    announcement.endTime,
    announcement.timeZone,
    locale
  );
  const isToday = dayLabel === "Bugün" || dayLabel === "Today";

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
    eventTypeId: announcement.eventTypeId,
    attendeePhone: phoneValid ? normalizedPhone : null,
  });
  const isRestricted = Boolean(noShowStatus?.restricted);

  const sendCodeMutation = trpc.viewer.auth.sendVerifyEmailCode.useMutation();
  const claimMutation = trpc.viewer.waitlist.claimPublicAnnouncement.useMutation();

  const submitClaim = async (code?: string) => {
    setOtpError(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || announcement.timeZone || "Europe/Istanbul";
    try {
      const result = await claimMutation.mutateAsync({
        publicToken: announcement.publicToken,
        customerName: customerName.trim(),
        customerPhone: normalizedPhone,
        customerTimeZone: tz,
        customerLocale: locale,
        verificationCode: code ?? null,
      });
      setConfirmedBookingUid(result.bookingUid);
      setStep("done");
      triggerHaptic("success");
      onClaimed?.(result.bookingUid);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("müsait değil") || msg.includes("CONFLICT")) {
        setClaimedLocally(true);
        setSheetOpen(false);
        showToast(t("open_slot_claimed_title"), "error");
        return;
      }
      const resolved = resolveOtpErrorMessage(err, t, "code_provided_invalid");
      setOtpError(resolved);
      setOtpCode("");
      triggerHaptic("error");
    }
  };

  const dispatchOtp = async () => {
    if (!normalizedPhone) return;
    setOtpError(null);
    try {
      const smsEmail = contructEmailFromPhoneNumber(normalizedPhone);
      await sendCodeMutation.mutateAsync({
        email: smsEmail,
        username: customerName.trim(),
        language: locale,
        eventTypeId: announcement.eventTypeId,
      });
      setOtpCode("");
      setResendCooldown(45);
      setStep("otp");
      triggerHaptic("selection");
    } catch (err) {
      const resolved = resolveOtpErrorMessage(err, t, "waitlist_network_error");
      showToast(resolved, "error");
    }
  };

  const handleContinue = async () => {
    setTriedSubmit(true);
    if (!nameValid || !phoneValid || isRestricted) {
      triggerHaptic("error");
      return;
    }
    if (!requirePhoneOtp) {
      await submitClaim();
      return;
    }
    await dispatchOtp();
  };

  useEffect(() => {
    if (step !== "otp" || otpCode.length !== 6 || autoVerifyRef.current) return;
    autoVerifyRef.current = true;
    void submitClaim(otpCode).finally(() => {
      autoVerifyRef.current = false;
    });
  }, [otpCode, step]);

  if (claimedLocally && !confirmedBookingUid) {
    return (
      <div className="surface-card grid gap-3 rounded-2xl border border-border/70 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-muted-foreground/50" aria-hidden="true" />
          <span className="type-caption font-medium text-muted-foreground">
            {t("open_slot_claimed_title")}
          </span>
        </div>
        <p className="type-footnote text-muted-foreground">{t("open_slot_claimed_subtitle")}</p>
        {onNotifySimilar && (
          <Button
            type="button"
            variant="outline"
            onClick={onNotifySimilar}
            className="min-h-[44px] w-full sm:w-fit">
            {t("open_slot_notify_similar")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <LazyMotion features={domMax} strict>
      <div className="surface-elevated grid gap-3.5 rounded-2xl border border-[var(--brand)]/25 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="type-caption font-medium text-foreground">
              {isToday ? t("open_slot_badge_today") : t("open_slot_badge_just_opened")}
            </span>
          </div>
          <span className="type-micro text-muted-foreground">{t("open_slot_first_come")}</span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 grid gap-1">
            <p className="type-title-3 tnum font-semibold text-foreground">{fullLabel}</p>
            <p className="type-footnote text-muted-foreground">
              {[announcement.serviceTitle, announcement.staffName].filter(Boolean).join(" · ")}
            </p>
            {announcement.announcementNote && (
              <p className="type-footnote text-muted-foreground/90">{announcement.announcementNote}</p>
            )}
          </div>
          <Button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setStep("contact");
              setSheetOpen(true);
            }}
            className={cn("min-h-[44px] w-full shrink-0 border-transparent sm:w-auto", BRAND_BUTTON_CLASS)}>
            {t("open_slot_claim_cta")}
          </Button>
        </div>
      </div>

      <FluidSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        side="responsive"
        modal
        title={step === "done" ? t("offer_confirmed_title") : t("open_slot_claim_sheet_title")}
        description={step !== "done" ? `${fullLabel} · ${announcement.serviceTitle}` : undefined}
        className={cn(BRAND_SCOPE_CLASS, "md:max-w-[440px]")}
        footer={
          step === "contact" ? (
            <Button
              type="button"
              onClick={handleContinue}
              disabled={sendCodeMutation.isPending || claimMutation.isPending || isRestricted}
              className={cn("min-h-[48px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
              {sendCodeMutation.isPending ? (
                <>
                  <Spinner className="size-4" />
                  {t("waitlist_sending_code")}
                </>
              ) : (
                t("waitlist_continue_cta")
              )}
            </Button>
          ) : step === "otp" ? (
            <Button
              type="button"
              onClick={() => void submitClaim(otpCode)}
              disabled={claimMutation.isPending || otpCode.length < 6}
              className={cn("min-h-[48px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
              {claimMutation.isPending ? (
                <>
                  <Spinner className="size-4" />
                  {t("waitlist_verifying")}
                </>
              ) : (
                t("waitlist_verify_and_book")
              )}
            </Button>
          ) : (
            <div className="grid gap-2">
              {confirmedBookingUid && (
                <Link
                  href={`/booking/${confirmedBookingUid}`}
                  className={cn(
                    "inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-transparent px-4 text-sm font-medium",
                    BRAND_BUTTON_CLASS
                  )}>
                  {t("offer_view_booking")}
                </Link>
              )}
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                {t("waitlist_done_cta")}
              </Button>
            </div>
          )
        }>
        {step === "contact" && (
          <div className="grid gap-4">
            <Field invalid={Boolean(triedSubmit && !nameValid)}>
              <FieldLabel htmlFor="claim-name">{t("waitlist_name_label")}</FieldLabel>
              <Input
                id="claim-name"
                autoComplete="name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t("waitlist_name_placeholder")}
              />
              {triedSubmit && !nameValid && <FieldError>{t("waitlist_name_invalid")}</FieldError>}
            </Field>

            <Field invalid={Boolean(triedSubmit && !phoneValid)}>
              <FieldLabel htmlFor="claim-phone">{t("waitlist_phone_label")}</FieldLabel>
              <div className="flex items-center gap-2">
                <span className="tnum flex h-10 shrink-0 items-center rounded-xl border border-input bg-muted/40 px-3 text-sm font-medium text-muted-foreground">
                  +90
                </span>
                <Input
                  id="claim-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(formatTrMobileInput(e.target.value))}
                  placeholder="532 123 45 67"
                  className="tnum"
                />
              </div>
              {triedSubmit && !phoneValid && <FieldError>{t("waitlist_phone_invalid")}</FieldError>}
            </Field>

            <p className="type-caption text-muted-foreground">{t("waitlist_phone_privacy_note")}</p>
            {isRestricted && <CustomerRestrictionCard status={noShowStatus} businessPhone={businessPhone} />}
          </div>
        )}

        {step === "otp" && (
          <m.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
            className="grid gap-4 py-2">
            <p className="type-callout text-muted-foreground">
              {t("waitlist_otp_subtitle", { phone: maskTrPhone(normalizedPhone) })}
            </p>
            <div className="grid justify-items-center gap-3 py-2">
              <InputOTP
                value={otpCode}
                onChange={(val) => {
                  setOtpError(null);
                  setOtpCode(val);
                }}
                ariaLabel={t("waitlist_otp_title")}
                disabled={claimMutation.isPending}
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
                  onClick={() => void dispatchOtp()}
                  className="text-xs font-medium text-foreground underline underline-offset-4">
                  {t("waitlist_resend_now")}
                </button>
              )}
            </div>
          </m.div>
        )}

        {step === "done" && (
          <div className="grid justify-items-center gap-3 py-4 text-center">
            <svg className="size-12 text-emerald-500" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <m.circle
                cx="24"
                cy="24"
                r="21"
                stroke="currentColor"
                strokeWidth="2.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: reducedMotion ? 0.01 : 0.4 }}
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
            <p className="type-callout text-muted-foreground">{t("offer_confirmed_subtitle")}</p>
          </div>
        )}
      </FluidSheet>
    </LazyMotion>
  );
}
