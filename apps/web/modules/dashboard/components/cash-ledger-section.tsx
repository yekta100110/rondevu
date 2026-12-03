"use client";

import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { ArrowUpRightIcon, DownloadIcon, PlusIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  DashboardHomeDto,
  HomeCashRowDto,
  LedgerEntryKind,
} from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { FluidSheet, OriginPopover, triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtClock, SectionCard } from "./primitives";

export type CashFilter = "all" | "cashflow" | "credit";

function CreditAmountPopover({
  onConfirm,
  disabled,
  label,
}: {
  onConfirm: (amount: number) => void;
  disabled?: boolean;
  label: string;
}) {
  const { t } = useLocale();
  const [rawAmount, setRawAmount] = useState("");

  return (
    <OriginPopover
      align="end"
      sideOffset={6}
      className="w-56 p-3"
      trigger={
        <Button size="xs" variant="outline" disabled={disabled}>
          {label}
        </Button>
      }>
      {(close) => (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(rawAmount.replace(",", "."));
            if (!Number.isFinite(parsed) || parsed <= 0) return;
            onConfirm(parsed);
            setRawAmount("");
            close();
          }}>
          <label className="font-medium text-xs text-foreground">{t("dash_credit_amount_prompt")}</label>
          <input
            type="number"
            min="1"
            step="any"
            autoFocus
            placeholder="450"
            value={rawAmount}
            onChange={(e) => setRawAmount(e.target.value)}
            className="h-8 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <Button type="submit" size="xs" disabled={!rawAmount || Number(rawAmount) <= 0}>
            {t("dash_credit_save")}
          </Button>
        </form>
      )}
    </OriginPopover>
  );
}

export function CashLedgerSection({
  data,
  filter,
  onFilterChange,
  onMarkNoShow,
  onMarkCredit,
  onSettleLedger,
  onDeleteLedger,
  onAddLedger,
  isMutating,
}: {
  data: DashboardHomeDto;
  filter: CashFilter;
  onFilterChange: (next: CashFilter) => void;
  onMarkNoShow: (bookingId: number, noShow: boolean) => void;
  onMarkCredit: (bookingId: number, amount?: number) => void;
  onSettleLedger: (entryId: string, settled: boolean) => void;
  onDeleteLedger: (entryId: string) => void;
  onAddLedger: (payload: { kind: LedgerEntryKind; amount: number; title: string; note?: string }) => void;
  isMutating: boolean;
}) {
  const { t, i18n } = useLocale();
  const canManageFinance = data.permissions.canManageFinance;
  const canMarkNoShowOrDebt = data.permissions.canMarkNoShowOrDebt;
  const [showAll, setShowAll] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [kind, setKind] = useState<LedgerEntryKind>("income");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const dayFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    [i18n.language]
  );

  const filteredRows = useMemo(() => {
    if (filter === "credit") {
      return data.cashRows.filter((r) => r.rowType === "credit" || r.rowType === "debt");
    }
    if (filter === "cashflow") {
      return data.cashRows.filter(
        (r) => r.rowType === "income" || r.rowType === "expense" || r.rowType === "booking"
      );
    }
    return data.cashRows;
  }, [data.cashRows, filter]);

  const visibleRows = showAll ? filteredRows : filteredRows.slice(0, 6);

  const collected = Math.max(0, data.kpis.totalIncome);
  const openCredit = Math.max(0, data.kpis.openCreditTotal);
  const expense = Math.max(0, data.kpis.totalExpense);
  const barTotal = Math.max(1, collected + openCredit + expense);
  const collectedPct = (collected / barTotal) * 100;
  const openCreditPct = (openCredit / barTotal) * 100;
  const expensePct = (expense / barTotal) * 100;

  const handleDownloadCsv = () => {
    const header = [
      t("dash_cash_col_date"),
      t("dash_cash_col_desc"),
      t("dash_cash_col_type"),
      t("dash_cash_col_status"),
      t("dash_cash_col_amount"),
    ];
    const rows = filteredRows.map((r) => [
      r.startMinute !== null ? `${r.dateKey} ${fmtClock(r.startMinute)}` : r.dateKey,
      r.subtitle ? `${r.title} (${r.subtitle})` : r.title,
      r.rowType,
      r.status,
      r.amount,
    ]);
    const csv = `\uFEFF${toCsv([header, ...rows])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rondevu-kasa-${data.period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    triggerHaptic("success");
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(amount.replace(",", "."));
    if (!title.trim() || !Number.isFinite(parsed) || parsed <= 0) return;
    onAddLedger({
      kind,
      amount: parsed,
      title: title.trim(),
      note: note.trim() || undefined,
    });
    setTitle("");
    setAmount("");
    setNote("");
    setAddSheetOpen(false);
  };

  const rowTypeLabel = (row: HomeCashRowDto): string => {
    if (row.rowType === "booking") {
      return row.status === "no_show" ? t("dash_status_no_show") : t("dash_cash_type_booking");
    }
    if (row.rowType === "income") return t("dash_cash_type_income");
    if (row.rowType === "expense") return t("dash_cash_type_expense");
    if (row.rowType === "debt") return t("dash_cash_type_debt");
    return row.status === "open" ? t("dash_credit_badge") : t("dash_credit_settled");
  };

  return (
    <SectionCard
      title={t("dash_cash_title")}
      action={
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <div
            role="tablist"
            aria-label={t("dash_cash_title")}
            className="inline-flex h-8 items-center gap-0.5 rounded-lg bg-foreground/[0.06] p-0.5 dark:bg-white/[0.06]">
            {(
              [
                { value: "all", label: t("dash_cash_filter_all") },
                { value: "cashflow", label: t("dash_cash_filter_cashflow") },
                { value: "credit", label: t("dash_cash_filter_credit") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={filter === opt.value}
                onClick={() => {
                  triggerHaptic("selection");
                  onFilterChange(opt.value);
                }}
                className={cn(
                  "h-full rounded-[6px] px-2.5 text-xs font-medium transition-colors",
                  filter === opt.value
                    ? "bg-card text-foreground shadow-xs dark:bg-[#222226] dark:text-[#F4F4F2]"
                    : "text-muted-foreground hover:text-foreground"
                )}>
                {opt.label}
              </button>
            ))}
          </div>

          {canManageFinance && (
            <Button size="sm" variant="outline" onClick={() => setAddSheetOpen(true)}>
              <PlusIcon />
              <span className="hidden sm:inline">{t("dash_cash_add_entry")}</span>
            </Button>
          )}

          <Button size="sm" variant="ghost" render={<Link href="/kasa" />}>
            <span className="hidden sm:inline">{t("dash_cash_detailed_link")}</span>
            <ArrowUpRightIcon className="size-3.5" />
          </Button>

          {data.period !== "today" && (
            <Button
              size="icon-sm"
              variant="outline"
              onClick={handleDownloadCsv}
              disabled={filteredRows.length === 0}
              aria-label={t("dash_csv")}
              title={t("dash_csv")}>
              <DownloadIcon className="size-3.5" />
            </Button>
          )}
        </div>
      }
      bodyClassName="grid gap-4">
      {/* 3px Cash Ratio Bar */}
      <div className="grid gap-2">
        <div className="flex h-[3px] w-full overflow-hidden rounded-full bg-foreground/[0.07] dark:bg-white/[0.07]">
          {collected > 0 && (
            <span className="h-full bg-foreground dark:bg-[#F4F4F2]" style={{ width: `${collectedPct}%` }} />
          )}
          {openCredit > 0 && (
            <span className="h-full bg-[#F59E0B]/80" style={{ width: `${openCreditPct}%` }} />
          )}
          {expense > 0 && (
            <span className="h-full bg-foreground/25 dark:bg-white/20" style={{ width: `${expensePct}%` }} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground dark:bg-[#F4F4F2]" />
            {t("dash_cash_collected")}:{" "}
            <strong className="font-medium text-foreground">{formatLira(collected)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#F59E0B]/80" />
            {t("dash_cash_open_credit")}:{" "}
            <strong className="font-medium text-foreground">{formatLira(openCredit)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground/25 dark:bg-white/25" />
            {t("dash_cash_expense")}:{" "}
            <strong className="font-medium text-foreground">{formatLira(expense)}</strong>
          </span>
        </div>
      </div>

      {/* Ledger Table */}
      {visibleRows.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground text-sm">{t("dash_cash_empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("dash_cash_col_date")}</TableHead>
                <TableHead>{t("dash_cash_col_desc")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("dash_cash_col_type")}</TableHead>
                <TableHead className="text-right">{t("dash_cash_col_amount")}</TableHead>
                <TableHead className="text-right">{t("dash_cash_col_action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((row) => {
                const isBooking = row.rowType === "booking" && row.bookingId !== null;
                const isOpenReceivable =
                  row.rowType === "credit" && row.status === "open" && row.ledgerEntryId;
                const isOpenDebt = row.rowType === "debt" && row.status === "open" && row.ledgerEntryId;
                const isNegative = row.rowType === "expense" || row.rowType === "debt";

                return (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                      {dayFmt.format(new Date(`${row.dateKey}T12:00:00Z`))}
                      {row.startMinute !== null && (
                        <span className="ml-1.5 text-foreground">{fmtClock(row.startMinute)}</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      <span
                        className={cn(
                          "font-medium text-sm",
                          row.status === "no_show" && "text-muted-foreground line-through"
                        )}>
                        {row.title}
                      </span>
                      {row.subtitle && (
                        <span className="block truncate text-xs text-muted-foreground">{row.subtitle}</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono font-normal text-[11px]",
                          (row.status === "open" || row.status === "no_show") &&
                            "border-[#F59E0B]/40 text-[#F59E0B]"
                        )}>
                        {rowTypeLabel(row)}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-nowrap text-right font-mono text-xs tabular-nums",
                        row.status === "no_show" && "text-muted-foreground line-through",
                        isNegative && "text-[#F87171]"
                      )}>
                      {row.amount > 0 ? `${isNegative ? "-" : ""}${formatLira(row.amount)}` : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canMarkNoShowOrDebt &&
                          isBooking &&
                          row.bookingId !== null &&
                          row.status !== "no_show" && (
                            <>
                              <Button
                                size="xs"
                                variant="ghost"
                                disabled={isMutating}
                                onClick={() => onMarkNoShow(row.bookingId!, true)}>
                                {t("dash_action_no_show")}
                              </Button>
                              {row.amount > 0 ? (
                                <Button
                                  size="xs"
                                  variant="outline"
                                  disabled={isMutating}
                                  onClick={() => onMarkCredit(row.bookingId!, row.amount)}>
                                  {t("dash_action_credit")}
                                </Button>
                              ) : (
                                <CreditAmountPopover
                                  disabled={isMutating}
                                  label={t("dash_action_credit")}
                                  onConfirm={(amt) => onMarkCredit(row.bookingId!, amt)}
                                />
                              )}
                            </>
                          )}

                        {canMarkNoShowOrDebt &&
                          isBooking &&
                          row.bookingId !== null &&
                          row.status === "no_show" && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={isMutating}
                              onClick={() => onMarkNoShow(row.bookingId!, false)}>
                              {t("dash_action_undo")}
                            </Button>
                          )}

                        {canManageFinance && isOpenReceivable && row.ledgerEntryId && (
                          <Button
                            size="xs"
                            variant="default"
                            disabled={isMutating}
                            onClick={() => onSettleLedger(row.ledgerEntryId!, true)}>
                            {t("dash_action_collect")}
                          </Button>
                        )}

                        {canManageFinance && isOpenDebt && row.ledgerEntryId && (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={isMutating}
                            onClick={() => onSettleLedger(row.ledgerEntryId!, true)}>
                            {t("dash_action_mark_paid")}
                          </Button>
                        )}

                        {canManageFinance && row.ledgerEntryId && row.bookingId === null && (
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={isMutating}
                            aria-label={t("delete")}
                            onClick={() => onDeleteLedger(row.ledgerEntryId!)}>
                            <Trash2Icon className="size-3.5 text-muted-foreground" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {filteredRows.length > 6 && (
        <div className="flex justify-center">
          <Button size="sm" variant="ghost" onClick={() => setShowAll((prev) => !prev)}>
            {showAll ? t("dash_show_less") : t("dash_see_all_count", { count: filteredRows.length })}
          </Button>
        </div>
      )}

      {/* Add Ledger Entry Sheet */}
      <FluidSheet
        open={addSheetOpen}
        onOpenChange={setAddSheetOpen}
        side="responsive"
        title={t("dash_cash_add_entry")}
        description={t("dash_cash_add_desc")}
        closeLabel={t("close")}>
        <form className="grid gap-4" onSubmit={handleAddSubmit}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { value: "income", label: t("dash_cash_type_income") },
                { value: "expense", label: t("dash_cash_type_expense") },
                { value: "credit", label: t("dash_credit_badge") },
                { value: "debt", label: t("dash_cash_type_debt") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setKind(opt.value);
                }}
                className={cn(
                  "h-9 rounded-lg border text-xs font-medium transition-colors",
                  kind === opt.value
                    ? "border-foreground bg-foreground text-background dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#121214]"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}>
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-foreground">{t("dash_cash_col_desc")}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("dash_cash_title_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-foreground">{t("dash_cash_col_amount")} (₺)</label>
            <input
              type="number"
              required
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="500"
              className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-muted-foreground">
              {t("dash_cash_note_optional")}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("dash_cash_note_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddSheetOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isMutating || !title.trim() || !amount}>
              {t("save")}
            </Button>
          </div>
        </form>
      </FluidSheet>
    </SectionCard>
  );
}
