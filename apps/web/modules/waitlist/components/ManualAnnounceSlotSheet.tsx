"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Spinner } from "@coss/ui/components/spinner";
import { CheckIcon, CopyIcon, MessageCircleIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useMemo, useState } from "react";
import { buildHalfHourOptions, buildPublicAnnouncementWhatsAppText } from "../lib/waitlistFormatters";

interface ServiceItem {
  id: number;
  title: string;
  length: number;
}

interface ManualAnnounceSlotSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: ServiceItem[];
  onPublished: () => void;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ManualAnnounceSlotSheet({
  open,
  onOpenChange,
  services,
  onPublished,
}: ManualAnnounceSlotSheetProps) {
  const { t, i18n } = useLocale();
  const locale = i18n.language || "tr";

  const [eventTypeId, setEventTypeId] = useState<number>(services[0]?.id ?? 0);
  const [dateChoice, setDateChoice] = useState<"today" | "tomorrow" | "custom">("today");
  const [customDate, setCustomDate] = useState<string>(() => toYmd(new Date()));
  const [startMinute, setStartMinute] = useState<number>(15 * 60);
  const [publishDirectly, setPublishDirectly] = useState(false);
  const [note, setNote] = useState("");
  const [resultState, setResultState] = useState<null | {
    kind: "queue" | "public" | "nomatch";
    shareUrl: string;
    startTime: string;
    endTime: string;
    timeZone: string;
    serviceTitle: string;
    staffName: string | null;
    note: string | null;
  }>(null);

  const halfHourOptions = useMemo(() => buildHalfHourOptions(), []);
  const openManualMutation = trpc.viewer.waitlist.openManualSlot.useMutation();
  const upcomingBookingsQuery = trpc.viewer.bookings.get.useQuery(
    { filters: { statuses: ["upcoming", "unconfirmed"] }, limit: 100, offset: 0 },
    { enabled: open, staleTime: 30_000 }
  );

  useEffect(() => {
    if (!open) return;
    setResultState(null);
    setNote("");
    if (services.length > 0 && !services.some((s) => s.id === eventTypeId)) {
      setEventTypeId(services[0].id);
    }
  }, [open, services, eventTypeId]);

  const selectedService = services.find((s) => s.id === eventTypeId) ?? services[0] ?? null;

  const resolveStartDate = (): Date => {
    const base = new Date();
    if (dateChoice === "tomorrow") {
      base.setDate(base.getDate() + 1);
    } else if (dateChoice === "custom" && customDate) {
      const parsed = new Date(`${customDate}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        parsed.setHours(Math.floor(startMinute / 60), startMinute % 60, 0, 0);
        return parsed;
      }
    }
    base.setHours(Math.floor(startMinute / 60), startMinute % 60, 0, 0);
    return base;
  };

  const conflictingBooking = useMemo(() => {
    const list = upcomingBookingsQuery.data?.bookings ?? [];
    if (!selectedService || list.length === 0) return null;
    const start = resolveStartDate();
    const endMs = start.getTime() + (selectedService.length || 30) * 60_000;
    const startMs = start.getTime();
    return (
      list.find((b) => {
        const bStart = new Date(b.startTime).getTime();
        const bEnd = new Date(b.endTime).getTime();
        return bStart < endMs && bEnd > startMs;
      }) ?? null
    );
  }, [upcomingBookingsQuery.data?.bookings, selectedService, dateChoice, customDate, startMinute]);

  const handlePublish = async () => {
    if (!selectedService) return;
    const start = resolveStartDate();
    const end = new Date(start.getTime() + (selectedService.length || 30) * 60_000);

    try {
      const res = await openManualMutation.mutateAsync({
        eventTypeId: selectedService.id,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        announcementNote: note.trim() || null,
        publishDirectly,
      });

      const shareUrl = `${WEBAPP_URL}/bos-randevu/${res.slot.publicToken}`;
      let outcomeKind: "queue" | "public" | "nomatch" = "nomatch";
      if (res.cascade.status === "OFFERED") {
        outcomeKind = "queue";
      } else if (res.cascade.status === "ANNOUNCED" || res.slot.isPublicAnnouncement) {
        outcomeKind = "public";
      }

      setResultState({
        kind: outcomeKind,
        shareUrl,
        startTime: res.slot.startTime,
        endTime: res.slot.endTime,
        timeZone: res.slot.timeZone,
        serviceTitle: res.slot.eventTypeTitle,
        staffName: res.slot.staffName,
        note: res.slot.announcementNote,
      });
      triggerHaptic("success");
      onPublished();
    } catch (err) {
      triggerHaptic("error");
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const copyText = async (text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic("success");
      showToast(toastMsg, "success");
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  return (
    <FluidSheet
      open={open}
      onOpenChange={onOpenChange}
      side="responsive"
      modal
      title={
        resultState
          ? resultState.kind === "queue"
            ? t("panel_waitlist_manual_success_queue")
            : resultState.kind === "public"
              ? t("panel_waitlist_manual_success_public")
              : t("panel_waitlist_manual_success_nomatch")
          : t("panel_waitlist_manual_title")
      }
      description={!resultState ? t("panel_waitlist_manual_subtitle") : undefined}
      className="md:max-w-[440px]"
      footer={
        resultState ? (
          <Button type="button" onClick={() => onOpenChange(false)} className="min-h-[44px] w-full">
            {t("panel_waitlist_manual_see_live")}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => void handlePublish()}
            disabled={openManualMutation.isPending || !selectedService || Boolean(conflictingBooking)}
            className="min-h-[44px] w-full">
            {openManualMutation.isPending ? (
              <Spinner className="size-4" />
            ) : (
              t("panel_waitlist_manual_publish")
            )}
          </Button>
        )
      }>
      {resultState ? (
        <div className="grid gap-4 py-2">
          <div className="flex items-center gap-2.5 text-emerald-500">
            <CheckIcon className="size-5" />
            <span className="type-callout font-medium text-foreground">{resultState.serviceTitle}</span>
          </div>

          {resultState.kind === "public" && (
            <div className="grid gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void copyText(resultState.shareUrl, t("link_copied"))}
                className="min-h-[42px] w-full justify-start">
                <CopyIcon className="size-4" />
                {t("panel_waitlist_copy_link")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  void copyText(
                    buildPublicAnnouncementWhatsAppText({
                      startTime: resultState.startTime,
                      endTime: resultState.endTime,
                      timeZone: resultState.timeZone,
                      serviceTitle: resultState.serviceTitle,
                      staffName: resultState.staffName,
                      shareUrl: resultState.shareUrl,
                      note: resultState.note,
                      locale,
                    }),
                    t("panel_waitlist_wa_copied")
                  )
                }
                className="min-h-[42px] w-full justify-start">
                <MessageCircleIcon className="size-4" />
                {t("panel_waitlist_copy_wa_text")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          <Field>
            <FieldLabel htmlFor="manual-slot-service">{t("waitlist_service_label")}</FieldLabel>
            <select
              id="manual-slot-service"
              value={selectedService?.id ?? ""}
              onChange={(e) => setEventTypeId(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              {services.map((srv) => (
                <option key={srv.id} value={srv.id}>
                  {srv.title} ({srv.length} dk)
                </option>
              ))}
            </select>
          </Field>

          <div className="grid gap-2">
            <span className="text-sm font-medium text-foreground">{t("panel_waitlist_manual_date")}</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "today", label: t("waitlist_quick_today") },
                  { id: "tomorrow", label: t("waitlist_quick_tomorrow") },
                  { id: "custom", label: t("waitlist_date_from") },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setDateChoice(opt.id);
                  }}
                  className={cn(
                    "tactile flex h-10 items-center justify-center rounded-xl border text-xs font-medium transition-colors",
                    dateChoice === opt.id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-foreground hover:bg-accent/50"
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
            {dateChoice === "custom" && (
              <Input
                type="date"
                min={toYmd(new Date())}
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
              />
            )}
          </div>

          <Field>
            <FieldLabel htmlFor="manual-slot-time">{t("panel_waitlist_manual_time")}</FieldLabel>
            <select
              id="manual-slot-time"
              value={startMinute}
              onChange={(e) => setStartMinute(Number(e.target.value))}
              className="tnum h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              {halfHourOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {conflictingBooking && (
              <p
                role="alert"
                className="mt-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                Bu saatte zaten mevcut bir randevu var ({conflictingBooking.title}). Çakışan saat boş randevu
                olarak duyurulamaz.
              </p>
            )}
          </Field>

          <div className="grid gap-2">
            <span className="text-sm font-medium text-foreground">{t("panel_waitlist_manual_method")}</span>
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setPublishDirectly(false);
                }}
                className={cn(
                  "tactile grid gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                  !publishDirectly
                    ? "border-foreground bg-foreground/[0.06]"
                    : "border-border hover:bg-accent/40"
                )}>
                <span className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_manual_method_queue")}
                </span>
                <span className="type-caption text-muted-foreground">
                  {t("panel_waitlist_manual_method_queue_desc")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setPublishDirectly(true);
                }}
                className={cn(
                  "tactile grid gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                  publishDirectly
                    ? "border-foreground bg-foreground/[0.06]"
                    : "border-border hover:bg-accent/40"
                )}>
                <span className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_manual_method_public")}
                </span>
                <span className="type-caption text-muted-foreground">
                  {t("panel_waitlist_manual_method_public_desc")}
                </span>
              </button>
            </div>
          </div>

          <Field>
            <FieldLabel htmlFor="manual-slot-note">{t("panel_waitlist_manual_note")}</FieldLabel>
            <Input
              id="manual-slot-note"
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("panel_waitlist_manual_note_placeholder")}
            />
          </Field>
        </div>
      )}
    </FluidSheet>
  );
}
