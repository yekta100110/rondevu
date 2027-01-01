"use client";

import { Button } from "@coss/ui/components/button";
import {
  CheckIcon,
  CopyIcon,
  MessageCircleIcon,
  PhoneCallIcon,
  PhoneIcon,
  ShieldCheckIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import { useEffect, useState } from "react";
import { type ConfirmationActionHandlers, isCallOnCooldown } from "../confirmation-actions";
import { ConfirmationBadge } from "../confirmation-badge";
import { fmtClock, useFormatDuration } from "../primitives";
import { formatCalledTime, type TeamBookingWithStaff, toWhatsAppDigits } from "./types";

interface TeamBookingInspectorContentProps {
  entry: TeamBookingWithStaff;
  timeZone: string;
  handlers: ConfirmationActionHandlers;
  onClose?: () => void;
  showCloseButton?: boolean;
}

export function TeamBookingInspectorContent({
  entry,
  timeZone,
  handlers,
  onClose,
  showCloseButton = false,
}: TeamBookingInspectorContentProps) {
  const { t, i18n } = useLocale();
  const formatDuration = useFormatDuration();
  const [phoneCopied, setPhoneCopied] = useState(false);

  const { booking, staff, status } = entry;
  const calledTime = formatCalledTime(booking.voiceCall?.calledAt, timeZone, i18n.language);
  const waHref = booking.customerPhone ? `https://wa.me/${toWhatsAppDigits(booking.customerPhone)}` : null;
  const hasPhone = Boolean(booking.normalizedPhone || booking.customerPhone);
  const canConfirm = status === "pending" || status === "called";
  const canCancel = status !== "cancelled";
  const canCall = (status === "pending" || status === "called") && hasPhone;
  const onCooldown = isCallOnCooldown(booking, Date.now());
  const isCallingThis = handlers.callingBookingId === booking.bookingId;

  const startClock = fmtClock(booking.startMinute);
  const endClock = fmtClock(booking.startMinute + Math.max(15, booking.durationMinutes));

  useEffect(() => {
    setPhoneCopied(false);
  }, [booking.bookingId]);

  return (
    <div className="grid gap-3.5">
      {/* 1. Single-glance Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ConfirmationBadge status={status} />
          <span className="tnum font-mono text-muted-foreground text-xs">
            {startClock} – {endClock} · {formatDuration(booking.durationMinutes)}
          </span>
        </div>
        {showCloseButton && onClose && (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t("close")}
            onClick={() => {
              triggerHaptic("selection");
              onClose();
            }}
            className="size-7 shrink-0 rounded-lg text-muted-foreground hover:text-foreground">
            <XIcon className="size-4" />
          </Button>
        )}
      </div>

      {/* 2. Customer & Contact Block */}
      <div className="grid gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
        <div className="min-w-0">
          <p
            className={cn(
              "type-callout truncate font-semibold text-foreground",
              status === "cancelled" && "line-through opacity-75"
            )}>
            {booking.customerName ?? t("dash_unknown_client")}
          </p>
          <p className="type-footnote truncate text-muted-foreground">{booking.serviceTitle}</p>
        </div>

        <div className="flex items-center justify-between gap-2 border-[var(--hairline)] border-t pt-2 text-xs">
          <span className="text-muted-foreground">{t("dash_col_staff")}</span>
          <span className="truncate font-medium text-foreground">{staff.name}</span>
        </div>

        {booking.customerPhone && (
          <div className="flex items-center justify-between gap-2 border-[var(--hairline)] border-t pt-2 text-xs">
            <span className="tnum truncate font-mono text-foreground">{booking.customerPhone}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label={t("copy")}
                title={t("copy")}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(booking.customerPhone ?? "");
                    triggerHaptic("success");
                    showToast(t("copied"), "success");
                    setPhoneCopied(true);
                    setTimeout(() => setPhoneCopied(false), 1500);
                  } catch {
                    showToast(t("something_went_wrong"), "error");
                  }
                }}
                className="tactile inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-[var(--border)] bg-card text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground max-lg:min-h-[40px] max-lg:min-w-[40px]">
                {phoneCopied ? (
                  <CheckIcon className="size-3.5 text-emerald-500" />
                ) : (
                  <CopyIcon className="size-3.5" />
                )}
              </button>
              <a
                href={`tel:${booking.customerPhone}`}
                aria-label={t("phone")}
                title={t("phone")}
                className="tactile inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-[var(--border)] bg-card text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground max-lg:min-h-[40px] max-lg:min-w-[40px]">
                <PhoneIcon className="size-3.5" />
              </a>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp"
                  title="WhatsApp"
                  className="tactile inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-[var(--border)] bg-card text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground max-lg:min-h-[40px] max-lg:min-w-[40px]">
                  <MessageCircleIcon className="size-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Voice Call History */}
      {booking.voiceCall && (
        <div className="grid gap-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2 text-muted-foreground">
            <span>
              {calledTime ? t("confirm_called_at", { time: calledTime }) : t("confirm_status_called")}
            </span>
            <span className="tnum font-mono text-[11px]">
              {booking.voiceCall.attempts > 0 ? `#${booking.voiceCall.attempts}` : ""}
              {booking.voiceCall.digitPressed ? ` · ${booking.voiceCall.digitPressed}` : ""}
            </span>
          </div>
          {booking.voiceCall.lastError && (
            <p className="truncate text-[11px] text-amber-600 dark:text-amber-400">
              {booking.voiceCall.lastError}
            </p>
          )}
        </div>
      )}

      {/* 4. Hierarchical Primary Status Transitions */}
      <div className="grid gap-2">
        {canConfirm && (
          <Button
            type="button"
            disabled={handlers.isMutating}
            onClick={() => handlers.onConfirm(booking)}
            className="tactile h-9 w-full justify-center">
            <CheckIcon className="size-4" />
            {t("confirm_action_approve")}
          </Button>
        )}

        {(canCall || hasPhone) && (
          <div className={cn("grid gap-2", canCall && hasPhone ? "grid-cols-2" : "grid-cols-1")}>
            {canCall && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={handlers.isMutating || onCooldown || isCallingThis}
                title={onCooldown ? t("confirm_action_call_cooldown") : t("confirm_action_call_again")}
                onClick={() => handlers.onCallAgain(booking)}
                className="tactile h-9 w-full justify-center">
                <PhoneCallIcon className="size-3.5" />
                <span className="truncate">
                  {isCallingThis
                    ? t("confirm_action_calling")
                    : onCooldown
                      ? t("confirm_action_call_cooldown")
                      : t("confirm_action_call_again")}
                </span>
              </Button>
            )}
            {hasPhone && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={handlers.isMutating}
                onClick={() => handlers.onToggleTrusted(booking)}
                className="tactile h-9 w-full justify-center">
                <ShieldCheckIcon className="size-3.5" />
                <span className="truncate">
                  {booking.isTrustedPhone
                    ? t("confirm_action_remove_trusted")
                    : t("confirm_action_add_trusted")}
                </span>
              </Button>
            )}
          </div>
        )}

        {canCancel && (
          <div className="mt-1 border-[var(--hairline)] border-t pt-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={handlers.isMutating}
              onClick={() => handlers.onCancel(booking)}
              className="tactile h-9 w-full justify-center text-[#F87171] hover:bg-[#F87171]/10 hover:text-[#F87171]">
              <XIcon className="size-3.5" />
              {t("confirm_action_cancel")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

interface TeamBookingInspectorDrawerProps {
  entry: TeamBookingWithStaff | null;
  timeZone: string;
  handlers: ConfirmationActionHandlers;
  onClose: () => void;
  /** When true (5+ staff), floats as a .material-thick overlay on the right edge so columns don't jump. */
  overlay?: boolean;
}

/** Desktop scrim-free 340px parallel drawer (opens only when a booking is selected). */
export function TeamBookingInspectorDrawer({
  entry,
  timeZone,
  handlers,
  onClose,
  overlay = false,
}: TeamBookingInspectorDrawerProps) {
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <AnimatePresence initial={false}>
      {entry && (
        <m.aside
          key="team-booking-inspector-drawer"
          data-testid="team-booking-inspector"
          initial={
            reducedMotion ? { opacity: 0 } : overlay ? { opacity: 0, x: 24 } : { opacity: 0, x: 24, width: 0 }
          }
          animate={
            reducedMotion ? { opacity: 1 } : overlay ? { opacity: 1, x: 0 } : { opacity: 1, x: 0, width: 340 }
          }
          exit={
            reducedMotion ? { opacity: 0 } : overlay ? { opacity: 0, x: 24 } : { opacity: 0, x: 24, width: 0 }
          }
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.drawer}
          className={cn(
            "material-thick hidden h-full shrink-0 overflow-hidden rounded-xl border border-[var(--border-strong)] shadow-md lg:flex lg:flex-col",
            overlay && "absolute top-0 right-0 bottom-0 z-40 w-[340px]"
          )}>
          <div className="h-full w-[340px] overflow-y-auto overscroll-contain p-3.5">
            <AnimatePresence mode="wait">
              <m.div
                key={entry.booking.bookingId}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                <TeamBookingInspectorContent
                  entry={entry}
                  timeZone={timeZone}
                  handlers={handlers}
                  onClose={onClose}
                  showCloseButton
                />
              </m.div>
            </AnimatePresence>
          </div>
        </m.aside>
      )}
    </AnimatePresence>
  );
}
