"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@coss/ui/components/sheet";
import { Textarea } from "@coss/ui/components/textarea";
import { CheckIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamServiceDto, TeamStaffDto } from "@rondevu/features/teams/services/TeamService";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";
import { translateTeamError } from "./team-utils";

const DURATION_PRESETS = [15, 30, 45, 60, 90] as const;

export type ServiceSheetState =
  | { open: false }
  | { open: true; mode: "create" }
  | { open: true; mode: "edit"; service: TeamServiceDto };

export function ServiceSheet({
  teamId,
  activeStaff,
  state,
  onClose,
}: {
  teamId: number;
  activeStaff: TeamStaffDto[];
  state: ServiceSheetState;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const [title, setTitle] = useState("");
  const [lengthInput, setLengthInput] = useState("45");
  const [priceInput, setPriceInput] = useState("");
  const [description, setDescription] = useState("");
  const [hidden, setHidden] = useState(false);
  const [staffIds, setStaffIds] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!state.open) return;
    setConfirmDelete(false);
    setTried(false);
    setFormError(null);

    if (state.mode === "create") {
      setTitle("");
      setLengthInput("45");
      setPriceInput("");
      setDescription("");
      setHidden(false);
      setStaffIds(activeStaff.map((s) => s.id));
    } else {
      setTitle(state.service.title);
      setLengthInput(String(state.service.length));
      setPriceInput(state.service.price !== null ? String(state.service.price.amount) : "");
      setDescription("");
      setHidden(state.service.hidden);
      setStaffIds(state.service.hostIds);
    }
  }, [state, activeStaff]);

  const createMutation = trpc.viewer.teams.createTeamService.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_service_created"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const updateMutation = trpc.viewer.teams.updateTeamService.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_service_updated"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const deleteMutation = trpc.viewer.teams.deleteTeamService.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_service_deleted"), "success");
      onClose();
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const isBusy = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const parsedLength = Number.parseInt(lengthInput, 10);
  const lengthInvalid = !Number.isFinite(parsedLength) || parsedLength < 5 || parsedLength > 720;
  const titleInvalid = title.trim().length < 1 || title.trim().length > 120;

  const trimmedPrice = priceInput.trim();
  const parsedPrice = trimmedPrice === "" ? null : Number(trimmedPrice.replace(",", "."));
  const priceInvalid =
    parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 1_000_000);

  const toggleStaff = (id: number) => {
    setStaffIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!state.open) return;
    setTried(true);
    setFormError(null);

    if (titleInvalid || lengthInvalid || priceInvalid) return;

    if (state.mode === "create") {
      createMutation.mutate({
        teamId,
        title: title.trim(),
        length: parsedLength,
        price: parsedPrice,
        description: description.trim() ? description.trim() : null,
        staffIds,
      });
      return;
    }

    updateMutation.mutate({
      teamId,
      eventTypeId: state.service.id,
      title: title.trim(),
      length: parsedLength,
      price: parsedPrice,
      hidden,
      ...(description.trim() ? { description: description.trim() } : {}),
    });
  };

  const isCreate = state.open && state.mode === "create";

  return (
    <Sheet open={state.open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SheetPopup side="right">
        {state.open && (
          <>
            <SheetHeader>
              <SheetTitle>{isCreate ? t("team_add_service") : t("team_edit_service_title")}</SheetTitle>
              <SheetDescription>
                {isCreate ? t("team_add_service_desc") : t("team_edit_service_desc")}
              </SheetDescription>
            </SheetHeader>

            <SheetPanel>
              <form id="team-service-form" onSubmit={handleSubmit} className="grid gap-4" noValidate>
                <Field>
                  <FieldLabel htmlFor="svc-title">{t("team_service_title_label")}</FieldLabel>
                  <Input
                    id="svc-title"
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("team_service_title_placeholder")}
                    aria-invalid={(tried && titleInvalid) || undefined}
                  />
                  {tried && titleInvalid && <FieldError>{t("team_error_service_title_required")}</FieldError>}
                </Field>

                <Field>
                  <FieldLabel htmlFor="svc-length">{t("team_service_duration_label")}</FieldLabel>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((preset) => {
                      const active = parsedLength === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            triggerHaptic("selection");
                            setLengthInput(String(preset));
                          }}
                          className={cn(
                            "tactile rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums transition-colors",
                            active
                              ? "border-foreground bg-foreground text-background"
                              : "border-border hover:border-foreground/40"
                          )}>
                          {preset} {t("minute_timeUnit")}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative w-36">
                    <Input
                      id="svc-length"
                      type="number"
                      min={5}
                      max={720}
                      inputMode="numeric"
                      value={lengthInput}
                      onChange={(e) => setLengthInput(e.target.value)}
                      className="pr-10 font-mono tabular-nums"
                      aria-invalid={(tried && lengthInvalid) || undefined}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center font-mono text-muted-foreground text-xs">
                      {t("minute_timeUnit")}
                    </span>
                  </div>
                  {tried && lengthInvalid && <FieldError>{t("team_error_service_duration")}</FieldError>}
                </Field>

                <Field>
                  <FieldLabel htmlFor="svc-price">
                    {t("book_price_list")}
                    <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
                  </FieldLabel>
                  <div className="relative w-44">
                    <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center font-mono text-muted-foreground text-sm">
                      ₺
                    </span>
                    <Input
                      id="svc-price"
                      inputMode="decimal"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value.replace(/[^0-9.,]/g, ""))}
                      placeholder="750"
                      className="pl-7 font-mono tabular-nums"
                      aria-invalid={(tried && priceInvalid) || undefined}
                    />
                  </div>
                  {tried && priceInvalid ? (
                    <FieldError>{t("team_error_service_price")}</FieldError>
                  ) : (
                    <FieldDescription>{t("team_service_price_hint")}</FieldDescription>
                  )}
                </Field>

                <Field>
                  <FieldLabel htmlFor="svc-description">
                    {t("team_service_description_label")}
                    <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
                  </FieldLabel>
                  <Textarea
                    id="svc-description"
                    rows={2}
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("team_service_description_placeholder")}
                  />
                </Field>

                {isCreate ? (
                  <div className="grid gap-2">
                    <span className="font-medium text-foreground text-sm">
                      {t("team_service_staff_label")}
                    </span>
                    {activeStaff.length > 0 ? (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {activeStaff.map((person) => {
                            const selected = staffIds.includes(person.id);
                            return (
                              <button
                                key={person.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleStaff(person.id)}
                                className={cn(
                                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                                  selected
                                    ? "border-foreground bg-foreground text-background"
                                    : "border-border bg-background text-foreground hover:border-foreground/40"
                                )}>
                                {selected && <CheckIcon className="size-3" />}
                                <span>{person.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        {staffIds.length === 0 && (
                          <p
                            role="status"
                            className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-muted-foreground text-xs">
                            {t("team_service_no_staff_warning")}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted-foreground text-xs">{t("team_no_active_staff")}</p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="grid gap-0.5">
                      <span className="font-medium text-xs">{t("team_service_hidden_label")}</span>
                      <span className="text-muted-foreground text-[11px]">
                        {t("team_service_hidden_desc")}
                      </span>
                    </div>
                    <Button
                      size="xs"
                      variant={hidden ? "default" : "outline"}
                      onClick={() => setHidden((prev) => !prev)}>
                      {hidden ? t("team_hidden_badge") : t("team_visible_badge")}
                    </Button>
                  </div>
                )}

                {state.mode === "edit" && (
                  <div className="grid gap-2 border-t pt-4">
                    {!confirmDelete ? (
                      <Button
                        variant="destructive-outline"
                        size="sm"
                        className="justify-self-start"
                        disabled={isBusy}
                        onClick={() => setConfirmDelete(true)}>
                        <Trash2Icon />
                        {t("team_delete_service")}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                        <span className="text-xs">{t("team_delete_service_confirm")}</span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setConfirmDelete(false)}>
                            {t("team_cancel")}
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() => deleteMutation.mutate({ teamId, eventTypeId: state.service.id })}>
                            {deleteMutation.isPending ? t("loading") : t("team_confirm_delete")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {formError && <p className="text-destructive-foreground text-xs">{formError}</p>}
              </form>
            </SheetPanel>

            <SheetFooter>
              <SheetClose render={<Button variant="outline" />} disabled={isBusy}>
                {t("team_cancel")}
              </SheetClose>
              <Button type="submit" form="team-service-form" disabled={isBusy}>
                {isBusy ? t("loading") : isCreate ? t("team_add_service_btn") : t("team_save")}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetPopup>
    </Sheet>
  );
}
