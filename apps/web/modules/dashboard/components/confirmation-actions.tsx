"use client";

import { Button } from "@coss/ui/components/button";
import {
  CheckIcon,
  EllipsisIcon,
  MessageCircleIcon,
  PhoneCallIcon,
  ShieldCheckIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamDailyScheduleBookingDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { OriginPopover } from "@rondevu/ui/components/fluid";
import { type ConfirmationDisplayStatus, deriveConfirmationStatus } from "./confirmation-badge";

const CALL_COOLDOWN_MS = 5 * 60 * 1000;

export function isCallOnCooldown(booking: TeamDailyScheduleBookingDto, nowMs: number): boolean {
  const calledAt = booking.voiceCall?.calledAt;
  if (!calledAt) return false;
  const diff = nowMs - new Date(calledAt).getTime();
  return diff >= 0 && diff < CALL_COOLDOWN_MS;
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

export interface ConfirmationActionHandlers {
  onConfirm: (booking: TeamDailyScheduleBookingDto) => void;
  onCancel: (booking: TeamDailyScheduleBookingDto) => void;
  onCallAgain: (booking: TeamDailyScheduleBookingDto) => void;
  onToggleTrusted: (booking: TeamDailyScheduleBookingDto) => void;
  callingBookingId?: number | null;
  isMutating?: boolean;
}

export function ConfirmationActionMenu({
  booking,
  handlers,
  triggerClassName,
}: {
  booking: TeamDailyScheduleBookingDto;
  handlers: ConfirmationActionHandlers;
  triggerClassName?: string;
}) {
  const { t } = useLocale();
  const status: ConfirmationDisplayStatus = deriveConfirmationStatus(booking);
  const hasPhone = Boolean(booking.normalizedPhone || booking.customerPhone);
  const canConfirm = status === "pending" || status === "called";
  const canCancel = status !== "cancelled";
  const canCall = (status === "pending" || status === "called") && hasPhone;
  const onCooldown = isCallOnCooldown(booking, Date.now());
  const isCallingThis = handlers.callingBookingId === booking.bookingId;
  const waHref = booking.customerPhone ? `https://wa.me/${toWhatsAppDigits(booking.customerPhone)}` : null;

  return (
    <OriginPopover
      align="end"
      sideOffset={6}
      className="w-56 p-1.5"
      trigger={
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className={cn("size-7 rounded-lg text-muted-foreground hover:text-foreground", triggerClassName)}
          disabled={handlers.isMutating}
          aria-label={t("dash_booking_more_actions")}
          onClick={(e) => e.stopPropagation()}>
          <EllipsisIcon className="size-3.5" />
        </Button>
      }>
      {(close) => (
        <div
          className="flex flex-col gap-0.5"
          role="menu"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}>
          {canConfirm && (
            <button
              type="button"
              role="menuitem"
              disabled={handlers.isMutating}
              onClick={() => {
                handlers.onConfirm(booking);
                close();
              }}
              className="tactile flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
              <CheckIcon className="size-3.5 text-emerald-500/90" />
              <span>{t("confirm_action_approve")}</span>
            </button>
          )}

          {canCall && (
            <button
              type="button"
              role="menuitem"
              disabled={handlers.isMutating || onCooldown || isCallingThis}
              title={onCooldown ? t("confirm_action_call_cooldown") : undefined}
              onClick={() => {
                handlers.onCallAgain(booking);
                close();
              }}
              className="tactile flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] disabled:opacity-50 dark:hover:bg-white/[0.07]">
              <PhoneCallIcon className="size-3.5 text-muted-foreground" />
              <span className="truncate">
                {isCallingThis
                  ? t("confirm_action_calling")
                  : onCooldown
                    ? t("confirm_action_call_cooldown")
                    : t("confirm_action_call_again")}
              </span>
            </button>
          )}

          {hasPhone && (
            <button
              type="button"
              role="menuitem"
              disabled={handlers.isMutating}
              onClick={() => {
                handlers.onToggleTrusted(booking);
                close();
              }}
              className="tactile flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
              <ShieldCheckIcon className="size-3.5 text-muted-foreground" />
              <span className="truncate">
                {booking.isTrustedPhone
                  ? t("confirm_action_remove_trusted")
                  : t("confirm_action_add_trusted")}
              </span>
            </button>
          )}

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => close()}
              className="tactile flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
              <MessageCircleIcon className="size-3.5 text-muted-foreground" />
              <span>WhatsApp</span>
            </a>
          )}

          {canCancel && (
            <>
              <div className="my-1 border-border/60 border-t" />
              <button
                type="button"
                role="menuitem"
                disabled={handlers.isMutating}
                onClick={() => {
                  handlers.onCancel(booking);
                  close();
                }}
                className="tactile flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-[#F87171] text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                <XIcon className="size-3.5" />
                <span>{t("confirm_action_cancel")}</span>
              </button>
            </>
          )}
        </div>
      )}
    </OriginPopover>
  );
}

export function ConfirmationQuickButtons({
  booking,
  handlers,
  fullWidth = false,
}: {
  booking: TeamDailyScheduleBookingDto;
  handlers: ConfirmationActionHandlers;
  fullWidth?: boolean;
}) {
  const { t } = useLocale();
  const status = deriveConfirmationStatus(booking);
  const hasPhone = Boolean(booking.normalizedPhone || booking.customerPhone);
  const canConfirm = status === "pending" || status === "called";
  const canCancel = status !== "cancelled";
  const canCall = (status === "pending" || status === "called") && hasPhone;
  const onCooldown = isCallOnCooldown(booking, Date.now());
  const isCallingThis = handlers.callingBookingId === booking.bookingId;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", fullWidth && "grid grid-cols-2")}>
      {canConfirm && (
        <Button
          type="button"
          size="xs"
          disabled={handlers.isMutating}
          onClick={(e) => {
            e.stopPropagation();
            handlers.onConfirm(booking);
          }}
          className={cn(fullWidth && "h-9 w-full justify-center")}>
          <CheckIcon className="size-3.5" />
          {t("confirm_action_approve")}
        </Button>
      )}
      {canCall && (
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={handlers.isMutating || onCooldown || isCallingThis}
          title={onCooldown ? t("confirm_action_call_cooldown") : t("confirm_action_call_again")}
          onClick={(e) => {
            e.stopPropagation();
            handlers.onCallAgain(booking);
          }}
          className={cn(fullWidth && "h-9 w-full justify-center")}>
          <PhoneCallIcon className="size-3.5" />
          {isCallingThis ? t("confirm_action_calling") : t("confirm_action_call_again")}
        </Button>
      )}
      {hasPhone && fullWidth && (
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={handlers.isMutating}
          onClick={(e) => {
            e.stopPropagation();
            handlers.onToggleTrusted(booking);
          }}
          className="h-9 w-full justify-center">
          <ShieldCheckIcon className="size-3.5" />
          <span className="truncate">
            {booking.isTrustedPhone ? t("confirm_action_remove_trusted") : t("confirm_action_add_trusted")}
          </span>
        </Button>
      )}
      {canCancel && fullWidth && (
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={handlers.isMutating}
          onClick={(e) => {
            e.stopPropagation();
            handlers.onCancel(booking);
          }}
          className="h-9 w-full justify-center text-[#F87171] hover:text-[#F87171]">
          <XIcon className="size-3.5" />
          {t("confirm_action_cancel")}
        </Button>
      )}
    </div>
  );
}
