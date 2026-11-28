"use client";

import { Badge } from "@coss/ui/components/badge";
import { Card, CardDescription, CardHeader, CardPanel } from "@coss/ui/components/card";
import { cn } from "@coss/ui/lib/utils";
import type { BookingDisplayStatus } from "@rondevu/features/dashboard/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { animate, motion, useInView, useMotionValue, useTransform } from "framer-motion";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

export const ease = [0.16, 1, 0.3, 1] as const;

export function fmtClock(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function useFormatDuration() {
  const { t } = useLocale();
  return (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (h === 0) return t("dash_duration_m", { m });
    return t("dash_duration_hm", { h, m: String(m).padStart(2, "0") });
  };
}

export function CountUp({
  to,
  format = (v) => String(v),
  className,
}: {
  to: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  useEffect(() => {
    if (!inView) return;
    const controls = animate(mv, to, { duration: 1.1, ease: [...ease] });
    return () => controls.stop();
  }, [inView, mv, to]);
  return (
    <motion.span ref={ref} className={className}>
      {text}
    </motion.span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  index = 0,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  index?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease, delay: index * 0.05 }}>
      <Card className="h-full gap-1">
        <CardHeader className="p-4 pb-1">
          <CardDescription>{label}</CardDescription>
        </CardHeader>
        <CardPanel className="grid gap-1 p-4 pt-0">
          <span className="font-medium text-xl tabular-nums tracking-tight sm:text-2xl">{value}</span>
          {sub && <span className="text-muted-foreground text-xs">{sub}</span>}
        </CardPanel>
      </Card>
    </motion.div>
  );
}

const STATUS_LABEL: Record<BookingDisplayStatus, string> = {
  confirmed: "dash_status_confirmed",
  pending: "dash_status_pending",
  completed: "dash_status_completed",
  no_show: "dash_status_no_show",
  cancelled: "dash_status_cancelled",
};

/** Monochrome: filled dot = confirmed, grey = completed, hollow ring = pending, struck = cancelled. */
export function StatusBadge({ status, className }: { status: BookingDisplayStatus; className?: string }) {
  const { t } = useLocale();
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 font-mono font-normal text-[11px]",
        status === "cancelled" && "text-muted-foreground line-through",
        (status === "completed" || status === "no_show") && "text-muted-foreground",
        className
      )}>
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "confirmed" && "bg-foreground",
          status === "completed" && "bg-muted-foreground",
          status === "no_show" && "border border-muted-foreground border-dashed",
          status === "pending" && "ring-1 ring-foreground",
          status === "cancelled" && "bg-muted-foreground/50"
        )}
      />
      {t(STATUS_LABEL[status])}
    </Badge>
  );
}

/** Segmented control with a sliding pill; `layoutId` must be unique per page. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  layoutId,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  layoutId: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-8 items-center gap-0.5 rounded-lg border p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative h-full rounded-md px-2.5 font-mono text-xs transition-colors duration-150",
              on ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}>
            {on && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-md bg-accent"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
                aria-hidden="true"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Bars({ rows }: { rows: { key: string; label: string; value: number; right: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-3">
      {rows.map((r, i) => (
        <li key={r.key} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">{r.right}</span>
          </div>
          <span className="relative h-1.5 overflow-hidden rounded-full bg-muted">
            <motion.span
              className="absolute inset-y-0 left-0 rounded-full bg-foreground"
              initial={{ width: 0 }}
              animate={{ width: `${(r.value / max) * 100}%` }}
              transition={{ duration: 0.8, ease, delay: i * 0.06 }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("gap-0", className)}>
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div className="grid gap-0.5">
          <h2 className="font-medium text-sm">{title}</h2>
          {description && <p className="text-muted-foreground text-xs">{description}</p>}
        </div>
        {action}
      </div>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </Card>
  );
}
