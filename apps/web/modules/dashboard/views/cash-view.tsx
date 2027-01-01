"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { DownloadIcon, PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  LedgerEntryDto,
  LedgerEntryKind,
  LedgerEntryStatus,
} from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  CountUp,
  FluidSegmentedControl,
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SectionCard } from "../components/primitives";
import { RecurringExpensesSection } from "../components/recurring-expenses-section";
import { TodaySkeleton } from "../components/skeletons";

type KindFilter = "all" | LedgerEntryKind;
type StatusFilter = "all" | LedgerEntryStatus;
type CashTab = "movements" | "recurring";

function parseKindParam(raw: string | null): KindFilter {
  if (raw === "income" || raw === "expense" || raw === "credit" || raw === "debt") return raw;
  return "all";
}

function parseStatusParam(raw: string | null): StatusFilter {
  if (raw === "open" || raw === "settled") return raw;
  return "all";
}

export function CashView() {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();

  const [activeTab, setActiveTab] = useState<CashTab>("movements");
  const [kindFilter, setKindFilter] = useState<KindFilter>(() =>
    parseKindParam(searchParams?.get("kind") ?? null)
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    parseStatusParam(searchParams?.get("status") ?? null)
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(() => searchParams?.get("category") ?? "");
  const [fromDateKey, setFromDateKey] = useState<string>("");
  const [toDateKey, setToDateKey] = useState<string>("");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntryDto | null>(null);
  const [formKind, setFormKind] = useState<LedgerEntryKind>("income");
  const [formTitle, setFormTitle] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formDateKey, setFormDateKey] = useState("");
  const [formNote, setFormNote] = useState("");

  useEffect(() => {
    const nextKind = parseKindParam(searchParams?.get("kind") ?? null);
    const nextStatus = parseStatusParam(searchParams?.get("status") ?? null);
    const nextCat = searchParams?.get("category") ?? "";
    setKindFilter(nextKind);
    setStatusFilter(nextStatus);
    if (nextCat) setCategoryFilter(nextCat);
  }, [searchParams]);

  const { data: me, isPending: isMePending } = trpc.viewer.me.get.useQuery();
  const canViewFinance =
    !isMePending &&
    Boolean(me) &&
    (me?.accountMode !== "team" || !me?.teamPermissions || me.teamPermissions.canViewFinance);
  const canManageFinance =
    !isMePending &&
    Boolean(me) &&
    (me?.accountMode !== "team" || !me?.teamPermissions || me.teamPermissions.canManageFinance);

  const queryInput = useMemo(
    () => ({
      ...(kindFilter !== "all" ? { kind: kindFilter } : {}),
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
      ...(fromDateKey ? { fromDateKey } : {}),
      ...(toDateKey ? { toDateKey } : {}),
    }),
    [kindFilter, statusFilter, categoryFilter, fromDateKey, toDateKey]
  );

  const { data, isPending, isError, error, isFetching, refetch } =
    trpc.viewer.dashboardHome.listLedger.useQuery(queryInput, {
      enabled: canViewFinance,
      placeholderData: (prev) => prev,
    });

  const invalidateAll = () => {
    void utils.viewer.dashboardHome.invalidate();
    void utils.viewer.dashboard.invalidate();
  };

  const addMut = trpc.viewer.dashboardHome.addLedgerEntry.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidateAll();
      showToast(t("dash_toast_entry_added"), "success");
      setSheetOpen(false);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const updateMut = trpc.viewer.dashboardHome.updateLedgerEntry.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidateAll();
      showToast(t("dash_toast_entry_updated"), "success");
      setSheetOpen(false);
      setEditingEntry(null);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const settleMut = trpc.viewer.dashboardHome.settleLedgerEntry.useMutation({
    onSuccess: (entry) => {
      triggerHaptic("success");
      invalidateAll();
      showToast(entry.status === "settled" ? t("dash_toast_collected") : t("dash_toast_reopened"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const deleteMut = trpc.viewer.dashboardHome.deleteLedgerEntry.useMutation({
    onSuccess: () => {
      triggerHaptic("selection");
      invalidateAll();
      showToast(t("dash_toast_entry_deleted"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const isMutating = addMut.isPending || updateMut.isPending || settleMut.isPending || deleteMut.isPending;

  const dayFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    [i18n.language]
  );

  if (isMePending) return <TodaySkeleton />;

  if (!canViewFinance || error?.data?.code === "FORBIDDEN") {
    return (
      <PanelEmptyState
        data-testid="cash-forbidden-card"
        variant="restricted"
        sketch="lock"
        title={t("dash_cash_forbidden_title")}
        description={t("dash_cash_forbidden_desc")}
        primaryAction={
          <Button size="sm" variant="outline" render={<Link href="/bugun" />}>
            {t("dash_nav_home")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  if (isPending && !data) return <TodaySkeleton />;
  if (isError || !data) {
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("something_went_wrong")}
        primaryAction={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCwIcon className="size-3.5" />
            {t("try_again")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  const openCreateSheet = () => {
    setEditingEntry(null);
    setFormKind("income");
    setFormTitle("");
    setFormAmount("");
    setFormCategory("");
    setFormDateKey("");
    setFormNote("");
    setSheetOpen(true);
  };

  const openEditSheet = (entry: LedgerEntryDto) => {
    setEditingEntry(entry);
    setFormKind(entry.kind);
    setFormTitle(entry.title);
    setFormAmount(String(entry.amount));
    setFormCategory(entry.category ?? "");
    setFormDateKey(entry.dateKey);
    setFormNote(entry.note ?? "");
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(formAmount.replace(",", "."));
    if (!formTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    if (editingEntry) {
      updateMut.mutate({
        entryId: editingEntry.id,
        title: formTitle.trim(),
        amount: parsedAmount,
        category: formCategory.trim() || null,
        note: formNote.trim() || null,
        ...(formDateKey ? { dateKey: formDateKey } : {}),
      });
      return;
    }

    addMut.mutate({
      kind: formKind,
      title: formTitle.trim(),
      amount: parsedAmount,
      category: formCategory.trim() || null,
      note: formNote.trim() || undefined,
      ...(formDateKey ? { dateKey: formDateKey } : {}),
    });
  };

  const kindLabel = (kind: LedgerEntryKind) => {
    if (kind === "income") return t("dash_cash_type_income");
    if (kind === "expense") return t("dash_cash_type_expense");
    if (kind === "credit") return t("dash_credit_badge");
    return t("dash_cash_type_debt");
  };

  const handleExportCsv = () => {
    const header = [
      t("dash_cash_col_date"),
      t("dash_cash_col_desc"),
      t("dash_cash_col_category"),
      t("dash_cash_col_type"),
      t("dash_cash_col_status"),
      t("dash_cash_col_amount"),
    ];
    const rows = data.entries.map((entry) => [
      entry.dateKey,
      entry.title,
      entry.category ?? "",
      kindLabel(entry.kind),
      entry.status === "settled" ? t("dash_credit_settled") : t("dash_cash_status_open"),
      entry.amount,
    ]);
    const csv = `\uFEFF${toCsv([header, ...rows])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "rondevu-gelir-gider.csv";
    link.click();
    URL.revokeObjectURL(url);
    triggerHaptic("success");
  };

  const hasActiveFilter = Boolean(
    kindFilter !== "all" || statusFilter !== "all" || categoryFilter || fromDateKey || toDateKey
  );

  const resetFilters = () => {
    setKindFilter("all");
    setStatusFilter("all");
    setCategoryFilter("");
    setFromDateKey("");
    setToDateKey("");
  };

  return (
    <div
      data-testid="detailed-cash-view"
      className={cn("grid w-full gap-4 transition-opacity duration-150", isFetching && "opacity-90")}>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="type-title-2">{t("dash_cash_page_title")}</h1>
          <p className="type-footnote text-muted-foreground">{t("dash_cash_page_desc")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageFinance && (
            <Button size="sm" onClick={openCreateSheet} data-testid="cash-add-entry-btn">
              <PlusIcon />
              {t("dash_cash_add_entry")}
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            disabled={data.entries.length === 0}
            onClick={handleExportCsv}
            aria-label={t("dash_csv")}
            title={t("dash_csv")}>
            <DownloadIcon className="size-4" />
          </Button>
          <Button variant="outline" size="sm" render={<Link href="/istatistik" />}>
            {t("dash_nav_stats")}
          </Button>
        </div>
      </div>

      {/* 4-Figure Monochrome Summary Bar */}
      <div
        className="grid grid-cols-2 divide-x divide-y divide-[var(--hairline)] overflow-hidden rounded-xl border border-[var(--hairline)] bg-card/80 lg:grid-cols-4 lg:divide-y-0"
        data-testid="cash-summary-cards">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setActiveTab("movements");
            setKindFilter(kindFilter === "income" ? "all" : "income");
          }}
          className={cn(
            "tactile flex flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
            kindFilter === "income" && "bg-foreground/[0.05] dark:bg-white/[0.06]"
          )}>
          <span className="type-micro font-medium text-muted-foreground">{t("dash_cash_type_income")}</span>
          <CountUp
            to={Math.round(data.totals.income)}
            format={(v) => formatLira(v)}
            className="tnum text-lg font-semibold text-foreground"
          />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setActiveTab("movements");
            setKindFilter(kindFilter === "expense" ? "all" : "expense");
          }}
          className={cn(
            "tactile flex flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
            kindFilter === "expense" && "bg-foreground/[0.05] dark:bg-white/[0.06]"
          )}>
          <span className="type-micro font-medium text-muted-foreground">{t("dash_cash_type_expense")}</span>
          <CountUp
            to={Math.round(data.totals.expense)}
            format={(v) => (v > 0 ? `-${formatLira(v)}` : formatLira(0))}
            className="tnum text-lg font-semibold text-destructive"
          />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setActiveTab("movements");
            setKindFilter("all");
          }}
          className={cn(
            "tactile flex flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
            kindFilter === "all" && "bg-foreground/[0.05] dark:bg-white/[0.06]"
          )}>
          <span className="type-micro font-medium text-muted-foreground">{t("dash_kpi_net_cash")}</span>
          <CountUp
            to={Math.round(data.totals.net)}
            format={(v) => (v < 0 ? `-${formatLira(Math.abs(v))}` : formatLira(v))}
            className={cn(
              "tnum text-lg font-semibold",
              data.totals.net < 0 ? "text-destructive" : "text-foreground"
            )}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setActiveTab("movements");
            setKindFilter(kindFilter === "credit" ? "all" : "credit");
          }}
          className={cn(
            "tactile flex flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
            (kindFilter === "credit" || kindFilter === "debt") && "bg-foreground/[0.05] dark:bg-white/[0.06]"
          )}>
          <span className="type-micro inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            {t("dash_cash_open_credit")}
            {data.totals.openCredit > 0 && (
              <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
            )}
          </span>
          <CountUp
            to={Math.round(data.totals.openCredit)}
            format={(v) => formatLira(v)}
            className="tnum text-lg font-semibold text-foreground"
          />
        </button>
      </div>

      {/* Horizontal Proportional Monochrome Split Bar: Gelir / Gider / Alacak */}
      {(() => {
        const inc = Math.max(0, data.totals.income);
        const exp = Math.max(0, data.totals.expense);
        const crd = Math.max(0, data.totals.openCredit);
        const sum = inc + exp + crd;
        const incPct = sum > 0 ? Math.round((inc / sum) * 100) : 0;
        const expPct = sum > 0 ? Math.round((exp / sum) * 100) : 0;
        const crdPct = sum > 0 ? Math.max(0, 100 - incPct - expPct) : 0;
        return (
          <div className="rounded-xl border border-[var(--hairline)] bg-card/60 px-4 py-3">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-muted/60"
              role="img"
              aria-label={`Gelir %${incPct}, Gider %${expPct}, Alacak %${crdPct}`}>
              {inc > 0 && (
                <m.div
                  initial={reducedMotion ? false : { width: 0 }}
                  animate={{ width: `${(inc / sum) * 100}%` }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="h-full bg-foreground"
                />
              )}
              {exp > 0 && (
                <m.div
                  initial={reducedMotion ? false : { width: 0 }}
                  animate={{ width: `${(exp / sum) * 100}%` }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="h-full bg-foreground/40"
                />
              )}
              {crd > 0 && (
                <m.div
                  initial={reducedMotion ? false : { width: 0 }}
                  animate={{ width: `${(crd / sum) * 100}%` }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="h-full bg-foreground/15"
                />
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="type-micro tnum inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground" aria-hidden="true" />
                {t("dash_cash_type_income")} %{incPct}
              </span>
              <span className="type-micro tnum inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground/40" aria-hidden="true" />
                {t("dash_cash_type_expense")} %{expPct}
              </span>
              <span className="type-micro tnum inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full border border-foreground/30 bg-foreground/15" aria-hidden="true" />
                Alacak %{crdPct}
              </span>
            </div>
          </div>
        );
      })()}

      {/* 2 Clean Tabs: Kasa Hareketleri | Sabit Giderler */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FluidSegmentedControl<CashTab>
          id="cash-main-tabs"
          size="sm"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: "movements", label: t("dash_cash_tab_movements") },
            { value: "recurring", label: t("dash_cash_tab_recurring") },
          ]}
        />
      </div>

      {activeTab === "movements" ? (
        <>
          {/* Filters */}
          <div className="surface-card flex flex-wrap items-center gap-2 rounded-xl p-3">
            <FluidSegmentedControl
              id="cash-kind-filter"
              size="sm"
              value={kindFilter}
              onChange={setKindFilter}
              options={[
                { value: "all", label: t("dash_cash_filter_all") },
                { value: "income", label: t("dash_cash_type_income") },
                { value: "expense", label: t("dash_cash_type_expense") },
                { value: "credit", label: t("dash_credit_badge") },
                { value: "debt", label: t("dash_cash_type_debt") },
              ]}
            />

            <FluidSegmentedControl
              id="cash-status-filter"
              size="sm"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: t("dash_cash_status_all") },
                { value: "open", label: t("dash_cash_status_open") },
                { value: "settled", label: t("dash_credit_settled") },
              ]}
            />

            {data.categories.length > 0 && (
              <select
                aria-label={t("dash_cash_col_category")}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground">
                <option value="">{t("dash_cash_all_categories")}</option>
                {data.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label={t("dash_stats_from")}
                value={fromDateKey}
                onChange={(e) => setFromDateKey(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
              />
              <span className="text-muted-foreground text-xs">–</span>
              <input
                type="date"
                aria-label={t("dash_stats_to")}
                value={toDateKey}
                onChange={(e) => setToDateKey(e.target.value)}
                className="h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
              />
              {(kindFilter !== "all" ||
                statusFilter !== "all" ||
                categoryFilter ||
                fromDateKey ||
                toDateKey) && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setKindFilter("all");
                    setStatusFilter("all");
                    setCategoryFilter("");
                    setFromDateKey("");
                    setToDateKey("");
                  }}>
                  {t("clear")}
                </Button>
              )}
            </div>
          </div>

          {/* Category Summary Chips */}
          {data.summaryByCategory.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {data.summaryByCategory.slice(0, 8).map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === cat.category ? "" : cat.category)}
                  className={cn(
                    "tactile flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors",
                    categoryFilter === cat.category
                      ? "border-foreground bg-accent/40"
                      : "border-border/70 bg-card hover:border-foreground/30 dark:border-white/[0.07] dark:bg-[#161618]"
                  )}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-xs text-foreground">{cat.category}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{cat.count}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-2.5 font-mono text-[11px] tabular-nums">
                    {cat.income > 0 && <span className="text-foreground">+{formatLira(cat.income)}</span>}
                    {cat.expense > 0 && <span className="text-[#F87171]">-{formatLira(cat.expense)}</span>}
                    {cat.openCredit > 0 && (
                      <span className="text-[#F59E0B]">{formatLira(cat.openCredit)}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Entries Table */}
          <SectionCard
            title={t("dash_cash_entries_title")}
            action={
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {t("dash_cash_entries_count", { count: data.entries.length })}
              </span>
            }>
            {data.entries.length === 0 ? (
              hasActiveFilter ? (
                <PanelEmptyState
                  variant="no-results"
                  sketch="search"
                  compact
                  title={t("panel_empty_cash_filtered_title")}
                  description={t("panel_empty_cash_filtered_desc")}
                  primaryAction={
                    <Button size="sm" variant="outline" onClick={resetFilters}>
                      {t("panel_clear_filters")}
                    </Button>
                  }
                  secondaryAction={
                    canManageFinance ? (
                      <Button size="sm" onClick={openCreateSheet}>
                        <PlusIcon className="size-3.5" />
                        {t("dash_cash_add_entry")}
                      </Button>
                    ) : undefined
                  }
                  className="border-0 bg-transparent shadow-none"
                />
              ) : (
                <PanelEmptyState
                  variant="first-use"
                  sketch="cash"
                  title={t("panel_empty_cash_title")}
                  description={t("panel_empty_cash_desc")}
                  primaryAction={
                    canManageFinance ? (
                      <Button size="sm" onClick={openCreateSheet}>
                        <PlusIcon className="size-3.5" />
                        {t("panel_empty_cash_cta")}
                      </Button>
                    ) : undefined
                  }
                  secondaryAction={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        document
                          .getElementById("recurring-expenses-section")
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}>
                      {t("dash_cash_define_recurring")}
                    </Button>
                  }
                  className="border-0 bg-transparent shadow-none"
                />
              )
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("dash_cash_col_date")}</TableHead>
                      <TableHead>{t("dash_cash_col_desc")}</TableHead>
                      <TableHead className="hidden md:table-cell">{t("dash_cash_col_category")}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t("dash_cash_col_type")}</TableHead>
                      <TableHead className="text-right">{t("dash_cash_col_amount")}</TableHead>
                      {canManageFinance && (
                        <TableHead className="text-right">{t("dash_cash_col_action")}</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <AnimatePresence initial={false}>
                      {data.entries.map((entry) => {
                        const isNegative = entry.kind === "expense" || entry.kind === "debt";
                        return (
                          <m.tr
                            key={entry.id}
                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                            className="border-b transition-colors hover:bg-muted/30">
                          <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                            {dayFmt.format(new Date(`${entry.dateKey}T12:00:00Z`))}
                          </TableCell>
                          <TableCell className="max-w-[240px]">
                            <span className="block truncate font-medium text-sm text-foreground">
                              {entry.title}
                            </span>
                            {(entry.note || entry.clientName) && (
                              <span className="block truncate text-xs text-muted-foreground">
                                {[entry.clientName, entry.note].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <span className="text-xs text-muted-foreground">{entry.category || "—"}</span>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-mono font-normal text-[11px]",
                                entry.status === "open" && "border-[#F59E0B]/40 text-[#F59E0B]"
                              )}>
                              {kindLabel(entry.kind)}
                              {entry.kind === "credit" || entry.kind === "debt"
                                ? ` · ${entry.status === "settled" ? t("dash_credit_settled") : t("dash_cash_status_open")}`
                                : ""}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "whitespace-nowrap text-right font-mono text-xs tabular-nums",
                              isNegative && "text-[#F87171]"
                            )}>
                            {isNegative ? "-" : ""}
                            {formatLira(entry.amount)}
                          </TableCell>
                          {canManageFinance && (
                            <TableCell className="text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                {(entry.kind === "credit" || entry.kind === "debt") && (
                                  <Button
                                    size="xs"
                                    variant={entry.status === "open" ? "default" : "ghost"}
                                    disabled={isMutating}
                                    onClick={() =>
                                      settleMut.mutate({
                                        entryId: entry.id,
                                        settled: entry.status === "open",
                                      })
                                    }>
                                    {entry.status === "open"
                                      ? entry.kind === "credit"
                                        ? t("dash_action_collect")
                                        : t("dash_action_mark_paid")
                                      : t("dash_action_reopen")}
                                  </Button>
                                )}
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  disabled={isMutating}
                                  aria-label={t("edit")}
                                  onClick={() => openEditSheet(entry)}>
                                  <PencilIcon className="size-3.5 text-muted-foreground" />
                                </Button>
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  disabled={isMutating}
                                  aria-label={t("delete")}
                                  onClick={() => deleteMut.mutate({ entryId: entry.id })}>
                                  <Trash2Icon className="size-3.5 text-muted-foreground" />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </m.tr>
                      );
                    })}
                    </AnimatePresence>
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </>
      ) : (
        /* Recurring Fixed Expenses (Rent, Bills, Salaries) */
        <div id="recurring-expenses-section">
          <RecurringExpensesSection
            canViewFinance={canViewFinance}
            canManageFinance={canManageFinance}
            onLedgerChanged={invalidateAll}
          />
        </div>
      )}

      {/* Add / Edit Entry Sheet */}
      <FluidSheet
        open={sheetOpen}
        onOpenChange={(next) => {
          setSheetOpen(next);
          if (!next) setEditingEntry(null);
        }}
        side="responsive"
        title={editingEntry ? t("dash_cash_edit_entry") : t("dash_cash_add_entry")}
        description={t("dash_cash_add_desc")}
        closeLabel={t("close")}>
        <form className="grid gap-4" onSubmit={handleSubmit}>
          {!editingEntry && (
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
                    setFormKind(opt.value);
                  }}
                  className={cn(
                    "h-9 rounded-lg border text-xs font-medium transition-colors",
                    formKind === opt.value
                      ? "border-foreground bg-foreground text-background dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#121214]"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-foreground">{t("dash_cash_col_desc")}</label>
            <input
              type="text"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder={t("dash_cash_title_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label className="font-medium text-xs text-foreground">{t("dash_cash_col_amount")} (₺)</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="500"
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="font-medium text-xs text-foreground">{t("dash_cash_col_date")}</label>
              <input
                type="date"
                value={formDateKey}
                onChange={(e) => setFormDateKey(e.target.value)}
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-foreground">{t("dash_cash_col_category")}</label>
            <input
              type="text"
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value)}
              placeholder={t("dash_cash_category_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid gap-1.5">
            <label className="font-medium text-xs text-muted-foreground">
              {t("dash_cash_note_optional")}
            </label>
            <input
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder={t("dash_cash_note_placeholder")}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isMutating || !formTitle.trim() || !formAmount}>
              {t("save")}
            </Button>
          </div>
        </form>
      </FluidSheet>
    </div>
  );
}

export default CashView;
