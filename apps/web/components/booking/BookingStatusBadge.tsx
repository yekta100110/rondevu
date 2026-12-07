import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";

export type BookingDisplayStatus =
  | "confirmed"
  | "completed"
  | "no_show"
  | "pending"
  | "cancelled"
  | "rejected";

const LABEL_KEYS: Record<BookingDisplayStatus, string> = {
  confirmed: "booking_status_confirmed",
  completed: "completed",
  no_show: "dash_status_no_show",
  pending: "pending",
  cancelled: "cancelled",
  rejected: "rejected",
};

export function getBookingDisplayStatus({
  isPending,
  isCancelled,
  isRejected,
  isBookingInPast,
  isNoShow = false,
}: {
  isPending: boolean;
  isCancelled: boolean;
  isRejected: boolean;
  isBookingInPast: boolean;
  isNoShow?: boolean;
}): BookingDisplayStatus {
  if (isRejected) return "rejected";
  if (isCancelled) return "cancelled";
  if (isPending) return "pending";
  if (isBookingInPast && isNoShow) return "no_show";
  if (isBookingInPast) return "completed";
  return "confirmed";
}

/** Zero-pill status indicator: 6px dot + clean sans typography. */
export function BookingStatusBadge({
  status,
  className,
}: {
  status: BookingDisplayStatus;
  className?: string;
}) {
  const { t } = useLocale();
  const isStruck = status === "cancelled" || status === "rejected";
  return (
    <span
      data-testid={`booking-status-${status}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 font-sans font-medium text-[12px] leading-[1.35] tracking-[0.005em] antialiased",
        status === "confirmed" && "text-foreground",
        status === "pending" && "text-foreground/90",
        (isStruck || status === "completed" || status === "no_show") && "text-muted-foreground",
        isStruck && "line-through decoration-muted-foreground/50",
        className
      )}>
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          status === "confirmed" && "bg-emerald-500/90",
          status === "completed" && "bg-muted-foreground/60",
          status === "no_show" && "border border-muted-foreground border-dashed",
          status === "pending" && "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset",
          isStruck && "bg-muted-foreground/35"
        )}
      />
      {t(LABEL_KEYS[status])}
    </span>
  );
}
