"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Switch } from "@coss/ui/components/switch";
import { Textarea } from "@coss/ui/components/textarea";
import { CheckIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamServiceDto, TeamStaffDto } from "@rondevu/features/teams/services/TeamService";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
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
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!state.open) return;
    setConfirmDelete(false);
    setTried(false);
    setFormError(null);
    setSavingEdit(false);

    if (state.mode === "create") {
      setTitle("");
      setLengthInput("45");
      setPriceInput("");
      setDescription("");
      setHidden(false);
      setStaffIds(activeStaff.map((s) => s.id));
    } else {
      const maybeDesc =
        "description" in state.service && typeof state.service.description === "string"
          ? state.service.description
          : "";
      setTitle(state.service.title);
      setLengthInput(String(state.service.length));
      setPriceInput(state.service.price !== null ? String(state.service.price.amount) : "");
      setDescription(maybeDesc);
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

  const updateMutation = trpc.viewer.teams.updateTeamService.useMutation();
  const setStaffServicesMutation = trpc.viewer.teams.setStaffServices.useMutation();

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

  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    setStaffServicesMutation.isPending ||
    deleteMutation.isPending ||
    savingEdit;

  const parsedLength = Number.parseInt(lengthInput, 10);
  const lengthInvalid = !Number.isFinite(parsedLength) || parsedLength < 5 || parsedLength > 720;
  const titleInvalid = title.trim().length < 1 || title.trim().length > 120;

  const trimmedPrice = priceInput.trim();
  const parsedPrice = trimmedPrice === "" ? null : Number(trimmedPrice.replace(",", "."));
  const priceInvalid =
    parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 1_000_000);

  const toggleStaff = (id: number) => {
    triggerHaptic("selection");
    setStaffIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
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

    setSavingEdit(true);
    try {
      const serviceId = state.service.id;
      await updateMutation.mutateAsync({
        teamId,
        eventTypeId: serviceId,
        title: title.trim(),
        length: parsedLength,
        price: parsedPrice,
        hidden,
        ...(description.trim() ? { description: description.trim() } : {}),
      });

      const prevSet = new Set(state.service.hostIds);
      const nextSet = new Set(staffIds);
      const changedStaff = activeStaff.filter((person) => prevSet.has(person.id) !== nextSet.has(person.id));

      if (changedStaff.length > 0) {
        await Promise.all(
          changedStaff.map((person) => {
            const shouldHave = nextSet.has(person.id);
            const nextEventTypeIds = shouldHave
              ? Array.from(new Set([...person.serviceIds, serviceId]))
              : person.serviceIds.filter((id) => id !== serviceId);
            return setStaffServicesMutation.mutateAsync({
              teamId,
              staffId: person.id,
              eventTypeIds: nextEventTypeIds,
            });
          })
        );
      }

      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_service_updated"), "success");
      onClose();
    } catch (err) {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const isCreate = state.open && state.mode === "create";

  return (
    <FluidSheet
      open={state.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      side="responsive"
      title={isCreate ? t("team_add_service") : t("team_edit_service_title")}
      description={isCreate ? t("team_add_service_desc") : t("team_edit_service_desc")}
      closeLabel={t("team_close")}
      className="md:max-w-[480px]"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={isBusy} onClick={onClose}>
            {t("team_cancel")}
          </Button>
          <Button type="submit" form="team-service-form" disabled={isBusy}>
            {isBusy ? t("loading") : isCreate ? t("team_add_service_btn") : t("team_save")}
          </Button>
        </div>
      }>
      {state.open && (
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
                      "tactile tnum min-h-9 rounded-lg border px-3 py-1 font-mono text-xs transition-colors",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-[var(--border)] bg-transparent text-foreground hover:border-[var(--border-strong)]"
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
                className="tnum pr-10 font-mono"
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
                className="tnum pl-7 font-mono"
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

          <div className="grid gap-2">
            <span className="type-callout font-medium text-foreground">{t("team_service_staff_label")}</span>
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
                          "tactile inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                          selected
                            ? "border-foreground bg-foreground text-background"
                            : "border-[var(--border)] bg-transparent text-muted-foreground hover:border-[var(--border-strong)] hover:text-foreground"
                        )}>
                        {selected && <CheckIcon className="size-3" aria-hidden="true" />}
                        <span>{person.name}</span>
                      </button>
                    );
                  })}
                </div>
                {staffIds.length === 0 && (
                  <p
                    role="status"
                    className="rounded-xl border border-[var(--border)] bg-muted px-3 py-2 text-muted-foreground text-xs">
                    {t("team_service_no_staff_warning")}
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground text-xs">{t("team_no_active_staff")}</p>
            )}
          </div>

          {!isCreate && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
              <div className="grid gap-0.5">
                <label
                  htmlFor="svc-visibility-switch"
                  className="type-caption font-medium text-foreground">
                  {t("team_service_show_on_booking")}
                </label>
                <span className="type-micro text-muted-foreground">{t("team_service_hidden_desc")}</span>
              </div>
              <Switch
                id="svc-visibility-switch"
                checked={!hidden}
                disabled={isBusy}
                onCheckedChange={(checked) => {
                  triggerHaptic("selection");
                  setHidden(!checked);
                }}
              />
            </div>
          )}

          {state.mode === "edit" && (
            <div className="grid gap-2 border-t border-[var(--hairline)] pt-4">
              {!confirmDelete ? (
                <Button
                  type="button"
                  variant="destructive-outline"
                  size="sm"
                  className="justify-self-start"
                  disabled={isBusy}
                  onClick={() => setConfirmDelete(true)}>
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                  {t("team_delete_service")}
                </Button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                  <span className="text-xs text-foreground">{t("team_delete_service_confirm")}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => setConfirmDelete(false)}>
                      {t("team_cancel")}
                    </Button>
                    <Button
                      type="button"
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
      )}
    </FluidSheet>
  );
}
