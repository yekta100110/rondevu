import { Badge } from "@coss/ui/components/badge";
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

/** Monochrome status per docs/design-system.md §7: filled dot, hollow ring or struck-through text. */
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
    <Badge
      variant="outline"
      data-testid={`booking-status-${status}`}
      className={cn(
        "shrink-0 gap-1.5 font-mono font-normal text-[11px]",
        (isStruck || status === "completed" || status === "no_show") && "text-muted-foreground",
        isStruck && "line-through",
        className
      )}>
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          status === "confirmed" && "bg-foreground",
          status === "completed" && "bg-muted-foreground",
          status === "no_show" && "border border-muted-foreground border-dashed",
          status === "pending" && "ring-1 ring-foreground ring-inset",
          isStruck && "bg-muted-foreground/50"
        )}
      />
      {t(LABEL_KEYS[status])}
    </Badge>
  );
}
