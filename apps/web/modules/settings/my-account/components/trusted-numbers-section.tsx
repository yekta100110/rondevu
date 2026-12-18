"use client";

import { Button } from "@coss/ui/components/button";
import { Input } from "@coss/ui/components/input";
import { Switch } from "@coss/ui/components/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { PlusIcon, SearchIcon, ShieldCheckIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TrustedPhoneDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useMemo, useState } from "react";
import { SectionCard } from "~/dashboard/components/primitives";

function validatePhoneInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = normalizePhoneNumber(trimmed, "general");
  if (!normalized || !/^\+\d{10,15}$/.test(normalized)) return null;
  return normalized;
}

export function TrustedNumbersSection({
  skipTrustedPhones,
  onSkipTrustedPhonesChange,
  readOnly,
  onUndoBanner,
}: {
  skipTrustedPhones: boolean;
  onSkipTrustedPhonesChange: (next: boolean) => void;
  readOnly: boolean;
  onUndoBanner: (banner: { message: string; onUndo: () => void }) => void;
}) {
  const { t, i18n } = useLocale();
  const utils = trpc.useUtils();
  const [phoneInput, setPhoneInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [search, setSearch] = useState("");
  const [duplicateId, setDuplicateId] = useState<number | null>(null);

  const { data: trustedList = [], isPending } = trpc.viewer.voiceConfirmation.listTrustedPhones.useQuery();

  const addMut = trpc.viewer.voiceConfirmation.addTrustedPhone.useMutation({
    onSuccess: (added) => {
      triggerHaptic("success");
      setPhoneInput("");
      setNoteInput("");
      setDuplicateId(null);
      void utils.viewer.voiceConfirmation.listTrustedPhones.invalidate();
      onUndoBanner({
        message: t("confirm_toast_trusted_added"),
        onUndo: () => removeMut.mutate({ id: added.id }),
      });
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const removeMut = trpc.viewer.voiceConfirmation.removeTrustedPhone.useMutation({
    onSuccess: (_res, vars) => {
      triggerHaptic("selection");
      void utils.viewer.voiceConfirmation.listTrustedPhones.invalidate();
      if (vars.phone) {
        const phoneToRestore = vars.phone;
        onUndoBanner({
          message: t("confirm_toast_trusted_removed"),
          onUndo: () => addMut.mutate({ phone: phoneToRestore }),
        });
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const normalizedInput = useMemo(() => validatePhoneInput(phoneInput), [phoneInput]);
  const showPhoneError = phoneInput.trim().length > 0 && normalizedInput === null;
  const existingDuplicate = useMemo(() => {
    if (!normalizedInput) return null;
    return trustedList.find((item) => item.phone === normalizedInput) ?? null;
  }, [normalizedInput, trustedList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trustedList;
    return trustedList.filter(
      (item) =>
        item.phone.toLowerCase().includes(q) ||
        (item.label ?? "").toLowerCase().includes(q) ||
        (item.note ?? "").toLowerCase().includes(q)
    );
  }, [search, trustedList]);

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    [i18n.language]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !normalizedInput) return;
    if (existingDuplicate) {
      setDuplicateId(existingDuplicate.id);
      triggerHaptic("warning");
      return;
    }
    const labelText = noteInput.trim() || null;
    addMut.mutate({
      phone: normalizedInput,
      label: labelText,
    });
  };

  const handleRemove = (item: TrustedPhoneDto) => {
    if (readOnly) return;
    removeMut.mutate({ id: item.id, phone: item.phone });
  };

  return (
    <SectionCard
      title={t("voice_trusted_card_title")}
      action={
        <span className="type-micro tnum font-mono text-muted-foreground">
          {t("voice_trusted_count", { count: trustedList.length })}
        </span>
      }
      bodyClassName="grid gap-4">
      {/* Auto-confirm toggle */}
      <div className="flex items-start justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 p-3.5">
        <div className="min-w-0">
          <p className="font-medium text-foreground text-sm">{t("voice_trusted_auto_approve")}</p>
          <p className="mt-0.5 text-muted-foreground text-xs leading-relaxed">
            {t("voice_trusted_auto_approve_desc")}
          </p>
        </div>
        <Switch
          checked={skipTrustedPhones}
          disabled={readOnly}
          onCheckedChange={(checked) => {
            triggerHaptic("selection");
            onSkipTrustedPhonesChange(Boolean(checked));
          }}
          aria-label={t("voice_trusted_auto_approve")}
        />
      </div>

      {/* Inline Add Form */}
      {!readOnly && (
        <form onSubmit={handleAdd} className="grid gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <Input
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setDuplicateId(null);
                }}
                placeholder={t("voice_trusted_phone_placeholder")}
                aria-invalid={showPhoneError}
                className="tnum font-mono"
              />
            </div>
            <div className="sm:col-span-5">
              <Input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={t("voice_trusted_note_placeholder")}
                maxLength={100}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                size="sm"
                className="h-9 w-full"
                disabled={!normalizedInput || addMut.isPending}>
                <PlusIcon className="size-3.5" />
                {t("voice_trusted_add_btn")}
              </Button>
            </div>
          </div>
          {showPhoneError && <p className="text-[11px] text-destructive">{t("voice_trusted_phone_error")}</p>}
          {existingDuplicate && (
            <p className="text-[11px] text-[var(--signal-warn)]">{t("voice_trusted_duplicate")}</p>
          )}
        </form>
      )}

      {/* Search bar */}
      {trustedList.length > 0 && (
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("voice_trusted_search_placeholder")}
            className="pl-8"
          />
        </div>
      )}

      {/* List */}
      {isPending ? (
        <div className="grid gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 animate-pulse rounded-lg bg-muted/40" />
          ))}
        </div>
      ) : trustedList.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border/60 border-dashed px-4 py-8 text-center">
          <ShieldCheckIcon className="size-5 text-muted-foreground/60" />
          <p className="max-w-sm text-muted-foreground text-xs leading-relaxed">{t("voice_trusted_empty")}</p>
        </div>
      ) : filteredList.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground text-xs">{t("dash_filter_empty")}</p>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("voice_trusted_col_customer")}</TableHead>
                  <TableHead>{t("voice_trusted_col_phone")}</TableHead>
                  <TableHead>{t("voice_trusted_col_added")}</TableHead>
                  {!readOnly && <TableHead className="text-right">{t("dash_col_actions")}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredList.map((item) => (
                  <TableRow
                    key={item.id}
                    className={cn(duplicateId === item.id && "bg-[var(--signal-warn)]/10")}>
                    <TableCell className="font-medium text-foreground text-xs">
                      {item.label || item.note || "—"}
                    </TableCell>
                    <TableCell className="tnum font-mono text-xs text-foreground">{item.phone}</TableCell>
                    <TableCell className="tnum text-muted-foreground text-xs">
                      {dateFmt.format(new Date(item.createdAt))}
                    </TableCell>
                    {!readOnly && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={removeMut.isPending}
                          onClick={() => handleRemove(item)}
                          className="text-muted-foreground hover:text-destructive">
                          <Trash2Icon className="size-3.5" />
                          {t("voice_trusted_remove_btn")}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card List */}
          <div className="grid gap-2 sm:hidden">
            {filteredList.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5",
                  duplicateId === item.id && "border-[var(--signal-warn)]"
                )}>
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground text-xs">
                    {item.label || item.note || item.phone}
                  </p>
                  <p className="tnum truncate font-mono text-[11px] text-muted-foreground">{item.phone}</p>
                </div>
                {!readOnly && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={removeMut.isPending}
                    onClick={() => handleRemove(item)}
                    className="shrink-0 text-muted-foreground hover:text-destructive">
                    <Trash2Icon className="size-3.5" />
                    {t("voice_trusted_remove_btn")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </SectionCard>
  );
}
