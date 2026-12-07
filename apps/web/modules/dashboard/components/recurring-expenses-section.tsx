"use client";

import { Button } from "@coss/ui/components/button";
import { CheckIcon, PencilIcon, PlusIcon, RepeatIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  RecurringExpenseDto,
  RecurringExpenseFrequencyDto,
} from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSegmentedControl, FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useState } from "react";
import { SectionCard } from "./primitives";

interface RecurringExpensesSectionProps {
  canViewFinance: boolean;
  canManageFinance: boolean;
  onLedgerChanged: () => void;
}

const WEEKDAY_OPTIONS_TR = [
  { value: 1, label: "Pazartesi" },
  { value: 2, label: "Salı" },
  { value: 3, label: "Çarşamba" },
  { value: 4, label: "Perşembe" },
  { value: 5, label: "Cuma" },
  { value: 6, label: "Cumartesi" },
  { value: 0, label: "Pazar" },
];

const WEEKDAY_OPTIONS_EN = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

export function RecurringExpensesSection({
  canViewFinance,
  canManageFinance,
  onLedgerChanged,
}: RecurringExpensesSectionProps) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const utils = trpc.useUtils();

  const { data, isPending } = trpc.viewer.dashboardHome.listRecurringExpenses.useQuery(undefined, {
    enabled: canViewFinance,
  });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpenseDto | null>(null);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [frequency, setFrequency] = useState<RecurringExpenseFrequencyDto>("monthly");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [dayOfWeek, setDayOfWeek] = useState("1");
  const [monthOfYear, setMonthOfYear] = useState("1");
  const [startDateKey, setStartDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");

  const invalidate = () => {
    void utils.viewer.dashboardHome.listRecurringExpenses.invalidate();
    onLedgerChanged();
  };

  const createMut = trpc.viewer.dashboardHome.createRecurringExpense.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidate();
      showToast(t("dash_recurring_toast_created"), "success");
      setSheetOpen(false);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const updateMut = trpc.viewer.dashboardHome.updateRecurringExpense.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidate();
      showToast(t("dash_recurring_toast_updated"), "success");
      setSheetOpen(false);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const deleteMut = trpc.viewer.dashboardHome.deleteRecurringExpense.useMutation({
    onSuccess: () => {
      triggerHaptic("light");
      invalidate();
      showToast(t("dash_recurring_toast_deleted"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const postMut = trpc.viewer.dashboardHome.postDueRecurringExpenses.useMutation({
    onSuccess: (res) => {
      triggerHaptic("success");
      invalidate();
      if (res.postedCount > 0) {
        showToast(t("dash_recurring_toast_posted", { count: res.postedCount }), "success");
      } else {
        showToast(t("dash_recurring_toast_already_posted"), "success");
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setAmount("");
    setCategory(isTr ? "Kira" : "Rent");
    setFrequency("monthly");
    setDayOfMonth("1");
    setDayOfWeek("1");
    setMonthOfYear(String(new Date().getMonth() + 1));
    setStartDateKey(new Date().toISOString().slice(0, 10));
    setNote("");
    setSheetOpen(true);
  };

  const openEdit = (item: RecurringExpenseDto) => {
    setEditing(item);
    setTitle(item.title);
    setAmount(String(item.amount));
    setCategory(item.category ?? "");
    setFrequency(item.frequency);
    setDayOfMonth(String(item.dayOfMonth ?? 1));
    setDayOfWeek(String(item.dayOfWeek ?? 1));
    setMonthOfYear(String(item.monthOfYear ?? 1));
    setStartDateKey(item.startDateKey);
    setNote(item.note ?? "");
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const payload = {
      title: title.trim(),
      amount: numericAmount,
      category: category.trim() || null,
      frequency,
      dayOfMonth: frequency === "weekly" ? null : Math.max(1, Math.min(31, Number(dayOfMonth) || 1)),
      dayOfWeek: frequency === "weekly" ? Math.max(0, Math.min(6, Number(dayOfWeek) || 1)) : null,
      monthOfYear: frequency === "yearly" ? Math.max(1, Math.min(12, Number(monthOfYear) || 1)) : null,
      startDateKey,
      note: note.trim() || null,
    };

    if (editing) {
      updateMut.mutate({ expenseId: editing.id, ...payload });
    } else {
      createMut.mutate(payload);
    }
  };

  const frequencyLabel = (freq: RecurringExpenseFrequencyDto) => {
    if (freq === "weekly") return t("dash_recurring_freq_weekly");
    if (freq === "yearly") return t("dash_recurring_freq_yearly");
    return t("dash_recurring_freq_monthly");
  };

  const expenses = data?.expenses ?? [];
  const dueCount = data?.dueCount ?? 0;
  const monthlyEstimate = data?.monthlyEstimate ?? 0;
  const weekdayOptions = isTr ? WEEKDAY_OPTIONS_TR : WEEKDAY_OPTIONS_EN;
  const isMutating = createMut.isPending || updateMut.isPending || deleteMut.isPending || postMut.isPending;

  return (
    <>
      <SectionCard
        title={t("dash_recurring_title")}
        description={
          expenses.length > 0
            ? t("dash_recurring_subtitle_estimate", { amount: formatLira(monthlyEstimate) })
            : t("dash_recurring_subtitle_empty")
        }
        action={
          canManageFinance ? (
            <div className="flex flex-wrap items-center gap-2">
              {dueCount > 0 && (
                <Button size="sm" variant="default" disabled={isMutating} onClick={() => postMut.mutate({})}>
                  <CheckIcon className="mr-1.5 size-3.5" />
                  {t("dash_recurring_post_due_all", { count: dueCount })}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={openCreate}>
                <PlusIcon className="mr-1.5 size-3.5" />
                {t("dash_recurring_add")}
              </Button>
            </div>
          ) : null
        }>
        {isPending ? (
          <div className="py-6 text-center text-muted-foreground text-sm">{t("loading")}</div>
        ) : expenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 px-4 py-8 text-center">
            <RepeatIcon className="mb-2 size-6 text-muted-foreground/70" />
            <p className="font-medium text-foreground text-sm">{t("dash_recurring_empty_title")}</p>
            <p className="mt-1 max-w-md text-muted-foreground text-xs">{t("dash_recurring_empty_desc")}</p>
            {canManageFinance && (
              <Button size="sm" variant="outline" className="mt-4" onClick={openCreate}>
                <PlusIcon className="mr-1.5 size-3.5" />
                {t("dash_recurring_add")}
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {expenses.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                  !item.active && "opacity-60"
                )}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans antialiased">
                    <span className="font-medium text-[14px] text-foreground">{item.title}</span>
                    <span aria-hidden="true" className="text-muted-foreground/45 select-none">
                      ·
                    </span>
                    <span className="text-[12px] text-muted-foreground">
                      {frequencyLabel(item.frequency)}
                    </span>
                    {item.category && (
                      <>
                        <span aria-hidden="true" className="text-muted-foreground/45 select-none">
                          ·
                        </span>
                        <span className="text-[12px] text-muted-foreground">{item.category}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-muted-foreground/45 select-none">
                      ·
                    </span>
                    {!item.active ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-muted-foreground">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-muted-foreground/45"
                        />
                        {t("dash_recurring_status_inactive")}
                      </span>
                    ) : item.isDueNow ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-foreground/90">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset"
                        />
                        {t("dash_recurring_status_due")}
                      </span>
                    ) : item.isPostedForCurrentPeriod ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-foreground">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-emerald-500/90"
                        />
                        {t("dash_recurring_status_posted")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-muted-foreground">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                        />
                        {t("dash_recurring_status_scheduled")}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-sans text-[12px] text-muted-foreground leading-[1.38] tracking-[0.008em] tabular-nums antialiased">
                    {item.nextDueDateKey && (
                      <span className="tabular-nums">
                        {t("dash_recurring_next_due")}: {item.nextDueDateKey}
                      </span>
                    )}
                    {item.lastPostedDateKey && (
                      <span className="tabular-nums">
                        {t("dash_recurring_last_posted")}: {item.lastPostedDateKey}
                      </span>
                    )}
                    {item.note && <span className="truncate">{item.note}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-foreground text-sm tabular-nums">
                    -{formatLira(item.amount)}
                  </span>

                  {canManageFinance && (
                    <>
                      {item.active && !item.isPostedForCurrentPeriod && (
                        <Button
                          size="xs"
                          variant={item.isDueNow ? "default" : "outline"}
                          disabled={isMutating}
                          onClick={() =>
                            postMut.mutate({
                              expenseId: item.id,
                              forceCurrentPeriod: !item.isDueNow,
                            })
                          }>
                          {t("dash_recurring_post_one")}
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={isMutating}
                        onClick={() => updateMut.mutate({ expenseId: item.id, active: !item.active })}>
                        {item.active ? t("dash_recurring_pause") : t("dash_recurring_activate")}
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("edit")}
                        onClick={() => openEdit(item)}>
                        <PencilIcon className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("delete")}
                        disabled={isMutating}
                        onClick={() => deleteMut.mutate({ expenseId: item.id })}>
                        <Trash2Icon className="size-3.5 text-destructive" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <FluidSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        side="responsive"
        title={editing ? t("dash_recurring_edit") : t("dash_recurring_add")}
        description={t("dash_recurring_form_desc")}
        closeLabel={t("close")}>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="font-medium text-foreground text-xs">{t("dash_recurring_field_freq")}</label>
            <FluidSegmentedControl
              size="sm"
              value={frequency}
              onChange={(v) => setFrequency(v as RecurringExpenseFrequencyDto)}
              options={[
                { value: "weekly", label: t("dash_recurring_freq_weekly") },
                { value: "monthly", label: t("dash_recurring_freq_monthly") },
                { value: "yearly", label: t("dash_recurring_freq_yearly") },
              ]}
            />
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-foreground text-xs">{t("dash_recurring_field_title")}</label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("dash_recurring_title_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">{t("dash_cash_col_amount")} (₺)</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="15000"
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">{t("dash_cash_col_category")}</label>
              <input
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={t("dash_cash_category_placeholder")}
                className="h-10 rounded-xl border border-border bg-background px-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {frequency === "weekly" ? (
              <div className="grid gap-1.5">
                <label className="font-medium text-foreground text-xs">
                  {t("dash_recurring_field_weekday")}
                </label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                  className="h-10 rounded-xl border border-border bg-background px-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring">
                  {weekdayOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid gap-1.5">
                <label className="font-medium text-foreground text-xs">
                  {t("dash_recurring_field_day_of_month")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            )}

            {frequency === "yearly" ? (
              <div className="grid gap-1.5">
                <label className="font-medium text-foreground text-xs">
                  {t("dash_recurring_field_month")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={monthOfYear}
                  onChange={(e) => setMonthOfYear(e.target.value)}
                  className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            ) : (
              <div className="grid gap-1.5">
                <label className="font-medium text-foreground text-xs">
                  {t("dash_recurring_field_start_date")}
                </label>
                <input
                  type="date"
                  required
                  value={startDateKey}
                  onChange={(e) => setStartDateKey(e.target.value)}
                  className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            )}
          </div>

          {frequency === "yearly" && (
            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">
                {t("dash_recurring_field_start_date")}
              </label>
              <input
                type="date"
                required
                value={startDateKey}
                onChange={(e) => setStartDateKey(e.target.value)}
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}

          <div className="grid gap-1.5">
            <label className="font-medium text-muted-foreground text-xs">
              {t("dash_cash_note_optional")}
            </label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("dash_cash_note_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isMutating || !title.trim() || !amount}>
              {t("save")}
            </Button>
          </div>
        </form>
      </FluidSheet>
    </>
  );
}
