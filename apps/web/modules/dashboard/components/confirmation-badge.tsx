"use client";

import { PhoneIcon, ShieldCheckIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamDailyScheduleBookingDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";

export type ConfirmationDisplayStatus = "pending" | "called" | "confirmed" | "cancelled" | "trusted";

export function deriveConfirmationStatus(
  booking: Pick<TeamDailyScheduleBookingDto, "bookingStatus" | "isTrustedPhone" | "voiceCall">
): ConfirmationDisplayStatus {
  const callStatus = booking.voiceCall?.status;
  if (
    booking.bookingStatus === "CANCELLED" ||
    booking.bookingStatus === "REJECTED" ||
    callStatus === "CANCELLED"
  ) {
    return "cancelled";
  }
  if (callStatus === "SKIPPED_TRUSTED") return "trusted";
  if (callStatus === "CONFIRMED") return "confirmed";
  if (callStatus === "CALLING" || callStatus === "NO_ANSWER" || callStatus === "FAILED") {
    return "called";
  }
  if (booking.isTrustedPhone && !callStatus) return "trusted";
  return "pending";
}

export function confirmationAccentBarClass(status: ConfirmationDisplayStatus): string {
  switch (status) {
    case "confirmed":
    case "trusted":
      return "bg-emerald-500/90";
    case "called":
      return "bg-[var(--signal-warn)]";
    case "pending":
      return "bg-amber-400/80";
    case "cancelled":
      return "bg-muted-foreground/35";
  }
}

const STATUS_LABEL_KEY: Record<ConfirmationDisplayStatus, string> = {
  pending: "confirm_status_pending",
  called: "confirm_status_called",
  confirmed: "confirm_status_confirmed",
  cancelled: "confirm_status_cancelled",
  trusted: "confirm_status_trusted",
};

/** Zero-pill monochrome confirmation indicator: 6px dot/icon + crisp typography. */
export function ConfirmationBadge({
  status,
  compact = false,
  className,
}: {
  status: ConfirmationDisplayStatus;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useLocale();
  const label = t(STATUS_LABEL_KEY[status]);

  return (
    <span
      title={label}
      data-confirmation-status={status}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 font-sans font-medium text-[11px] leading-none tracking-[0.005em] antialiased",
        status === "confirmed" || status === "trusted"
          ? "text-foreground"
          : status === "cancelled"
            ? "text-muted-foreground line-through decoration-muted-foreground/50"
            : "text-foreground/90",
        className
      )}>
      {status === "trusted" ? (
        <ShieldCheckIcon className="size-3 shrink-0 text-emerald-500/90" aria-hidden="true" />
      ) : status === "called" ? (
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          <span className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]" />
          <PhoneIcon className="size-2.5 shrink-0 text-muted-foreground" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            status === "confirmed" && "bg-emerald-500/90",
            status === "pending" && "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset",
            status === "cancelled" && "bg-muted-foreground/35"
          )}
        />
      )}
      {!compact && <span>{label}</span>}
    </span>
  );
}
