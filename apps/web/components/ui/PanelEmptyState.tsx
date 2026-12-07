"use client";

import { CircleAlertIcon, LockIcon, SearchIcon } from "@coss/ui/icons";
import classNames from "@rondevu/ui/classNames";
import type { ReactNode } from "react";

export type PanelEmptyStateVariant = "first-use" | "clear" | "no-results" | "restricted" | "error";

export type PanelEmptyStateSketch =
  | "timeline"
  | "stats"
  | "cash"
  | "team"
  | "availability"
  | "services"
  | "customers"
  | "feedback"
  | "bookings"
  | "coupons"
  | "search"
  | "lock"
  | "error";

export interface PanelEmptyStateProps {
  variant?: PanelEmptyStateVariant;
  sketch?: PanelEmptyStateSketch;
  icon?: ReactNode;
  compact?: boolean;
  title: ReactNode;
  description?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
  "data-testid"?: string;
}

const VARIANT_PADDING: Record<PanelEmptyStateVariant, string> = {
  "first-use": "py-14",
  clear: "py-12",
  "no-results": "py-10",
  restricted: "py-12",
  error: "py-10",
};

function EmptySketchSvg({ sketch }: { sketch: PanelEmptyStateSketch }) {
  if (sketch === "search") {
    return (
      <div className="flex size-12 items-center justify-center rounded-2xl border border-border/80 bg-muted/40 text-muted-foreground shadow-[inset_0_1px_0_var(--glass-specular)]">
        <SearchIcon className="size-5" aria-hidden="true" />
      </div>
    );
  }
  if (sketch === "lock") {
    return (
      <div className="flex size-12 items-center justify-center rounded-2xl border border-border/80 bg-muted/40 text-muted-foreground shadow-[inset_0_1px_0_var(--glass-specular)]">
        <LockIcon className="size-5" aria-hidden="true" />
      </div>
    );
  }
  if (sketch === "error") {
    return (
      <div className="flex size-12 items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive">
        <CircleAlertIcon className="size-5" aria-hidden="true" />
      </div>
    );
  }

  if (sketch === "timeline") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <rect
          x="12"
          y="10"
          width="152"
          height="22"
          rx="6"
          className="fill-muted/40 stroke-border"
          strokeWidth="1"
        />
        <rect x="20" y="16" width="3" height="10" rx="1.5" className="fill-muted-foreground/50" />
        <rect x="30" y="18" width="44" height="6" rx="3" className="fill-muted-foreground/30" />
        <rect x="130" y="18" width="24" height="6" rx="3" className="fill-muted-foreground/20" />

        <line
          x1="8"
          y1="44"
          x2="168"
          y2="44"
          className="stroke-foreground/45"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx="12" cy="44" r="2.5" className="fill-foreground/60" />

        <rect
          x="12"
          y="54"
          width="152"
          height="22"
          rx="6"
          className="fill-muted/25 stroke-border/70"
          strokeWidth="1"
        />
        <rect x="20" y="60" width="3" height="10" rx="1.5" className="fill-muted-foreground/35" />
        <rect x="30" y="62" width="60" height="6" rx="3" className="fill-muted-foreground/20" />
        <rect x="136" y="62" width="18" height="6" rx="3" className="fill-muted-foreground/15" />

        <rect
          x="24"
          y="82"
          width="128"
          height="8"
          rx="4"
          className="fill-muted/20 stroke-border/40"
          strokeWidth="1"
        />
      </svg>
    );
  }

  if (sketch === "stats") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <line x1="16" y1="22" x2="160" y2="22" className="stroke-border/40" strokeWidth="1" />
        <line x1="16" y1="48" x2="160" y2="48" className="stroke-border/40" strokeWidth="1" />
        <line x1="16" y1="74" x2="160" y2="74" className="stroke-border/60" strokeWidth="1" />

        <rect x="26" y="54" width="16" height="20" rx="4" className="fill-muted/50 stroke-border" />
        <rect x="54" y="42" width="16" height="32" rx="4" className="fill-muted/60 stroke-border" />
        <rect x="82" y="48" width="16" height="26" rx="4" className="fill-muted/50 stroke-border" />
        <rect x="110" y="30" width="16" height="44" rx="4" className="fill-muted/70 stroke-border" />
        <rect
          x="138"
          y="20"
          width="16"
          height="54"
          rx="4"
          className="fill-foreground/15 stroke-foreground/30"
        />

        <path
          d="M34 50 C 50 40, 62 36, 90 42 C 110 46, 122 24, 146 18"
          className="stroke-foreground/45"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="146" cy="18" r="3" className="fill-foreground/60" />
      </svg>
    );
  }

  if (sketch === "cash") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <rect
          x="14"
          y="14"
          width="148"
          height="28"
          rx="8"
          className="fill-muted/40 stroke-border"
          strokeWidth="1"
        />
        <circle cx="28" cy="28" r="3.5" className="fill-foreground/40" />
        <rect x="40" y="24" width="52" height="7" rx="3.5" className="fill-muted-foreground/30" />
        <rect x="118" y="24" width="32" height="7" rx="3.5" className="fill-foreground/25" />

        <rect
          x="14"
          y="50"
          width="148"
          height="28"
          rx="8"
          className="fill-muted/25 stroke-border/70"
          strokeWidth="1"
        />
        <circle cx="28" cy="64" r="3.5" className="fill-muted-foreground/35" />
        <rect x="40" y="60" width="44" height="7" rx="3.5" className="fill-muted-foreground/20" />
        <rect x="124" y="60" width="26" height="7" rx="3.5" className="fill-muted-foreground/20" />

        <rect x="34" y="84" width="108" height="4" rx="2" className="fill-muted/50" />
        <rect x="34" y="84" width="66" height="4" rx="2" className="fill-foreground/30" />
      </svg>
    );
  }

  if (sketch === "team") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <line x1="60" y1="36" x2="116" y2="36" className="stroke-border" strokeWidth="1" />
        <line x1="88" y1="36" x2="88" y2="66" className="stroke-border" strokeWidth="1" />

        <rect x="26" y="18" width="36" height="36" rx="10" className="fill-muted/40 stroke-border" />
        <circle cx="44" cy="33" r="5" className="fill-muted-foreground/35" />
        <rect x="35" y="42" width="18" height="4" rx="2" className="fill-muted-foreground/25" />

        <rect
          x="70"
          y="14"
          width="36"
          height="36"
          rx="10"
          className="fill-foreground/10 stroke-foreground/30"
        />
        <circle cx="88" cy="29" r="5.5" className="fill-foreground/45" />
        <rect x="78" y="39" width="20" height="4" rx="2" className="fill-foreground/30" />

        <rect x="114" y="18" width="36" height="36" rx="10" className="fill-muted/40 stroke-border" />
        <circle cx="132" cy="33" r="5" className="fill-muted-foreground/35" />
        <rect x="123" y="42" width="18" height="4" rx="2" className="fill-muted-foreground/25" />

        <rect x="46" y="66" width="84" height="18" rx="6" className="fill-muted/30 stroke-border/70" />
        <rect x="56" y="72" width="18" height="6" rx="3" className="fill-foreground/25" />
        <rect x="80" y="72" width="18" height="6" rx="3" className="fill-muted-foreground/25" />
        <rect x="104" y="72" width="18" height="6" rx="3" className="fill-foreground/25" />
      </svg>
    );
  }

  if (sketch === "availability") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        {[0, 1, 2, 3, 4, 5, 6].map((day) => {
          const x = 14 + day * 22;
          const active = day < 5;
          return (
            <g key={day}>
              <rect
                x={x}
                y="24"
                width="16"
                height="22"
                rx="5"
                className={
                  active ? "fill-foreground/15 stroke-foreground/35" : "fill-muted/20 stroke-border/60"
                }
                strokeWidth="1"
              />
              <rect
                x={x + 4}
                y="32"
                width="8"
                height="6"
                rx="2"
                className={active ? "fill-foreground/45" : "fill-muted-foreground/20"}
              />
            </g>
          );
        })}
        <rect x="14" y="58" width="148" height="20" rx="6" className="fill-muted/35 stroke-border" />
        <rect x="24" y="65" width="46" height="6" rx="3" className="fill-muted-foreground/35" />
        <rect x="122" y="65" width="30" height="6" rx="3" className="fill-foreground/25" />
      </svg>
    );
  }

  if (sketch === "customers") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        {[14, 42, 70].map((y, idx) => (
          <g key={y}>
            <rect
              x="14"
              y={y}
              width="148"
              height="20"
              rx="6"
              className={idx === 0 ? "fill-muted/45 stroke-border" : "fill-muted/25 stroke-border/70"}
            />
            <circle cx="28" cy={y + 10} r="5" className="fill-foreground/30" />
            <rect
              x="40"
              y={y + 7}
              width={idx === 1 ? 52 : 42}
              height="6"
              rx="3"
              className="fill-muted-foreground/30"
            />
            {[0, 1, 2, 3].map((dot) => (
              <circle
                key={dot}
                cx={124 + dot * 9}
                cy={y + 10}
                r="2.5"
                className={dot <= 2 - idx ? "fill-foreground/45" : "fill-muted-foreground/20"}
              />
            ))}
          </g>
        ))}
      </svg>
    );
  }

  if (sketch === "feedback") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        {[0, 1, 2, 3, 4].map((star) => (
          <circle
            key={star}
            cx={56 + star * 16}
            cy="20"
            r="4.5"
            className={star < 4 ? "fill-foreground/40" : "fill-muted-foreground/20"}
          />
        ))}
        <rect x="18" y="36" width="140" height="22" rx="8" className="fill-muted/40 stroke-border" />
        <rect x="28" y="44" width="74" height="6" rx="3" className="fill-foreground/30" />
        <rect x="128" y="44" width="20" height="6" rx="3" className="fill-muted-foreground/20" />
        <rect x="28" y="64" width="120" height="20" rx="8" className="fill-muted/25 stroke-border/70" />
        <rect x="38" y="71" width="60" height="6" rx="3" className="fill-muted-foreground/25" />
      </svg>
    );
  }

  if (sketch === "bookings") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <rect x="16" y="10" width="144" height="16" rx="5" className="fill-muted/50 stroke-border" />
        <rect x="26" y="15" width="38" height="6" rx="3" className="fill-foreground/30" />
        <rect x="126" y="15" width="24" height="6" rx="3" className="fill-muted-foreground/25" />

        <rect x="16" y="34" width="144" height="24" rx="7" className="fill-muted/35 stroke-border" />
        <circle cx="30" cy="46" r="5" className="fill-foreground/20 stroke-foreground/45" />
        <rect x="42" y="42" width="58" height="6" rx="3" className="fill-foreground/30" />
        <rect x="124" y="42" width="26" height="6" rx="3" className="fill-muted-foreground/25" />

        <rect x="16" y="64" width="144" height="22" rx="7" className="fill-muted/20 stroke-border/70" />
        <circle cx="30" cy="75" r="5" className="fill-muted-foreground/20" />
        <rect x="42" y="72" width="46" height="6" rx="3" className="fill-muted-foreground/25" />
      </svg>
    );
  }

  if (sketch === "coupons") {
    return (
      <svg
        width="176"
        height="96"
        viewBox="0 0 176 96"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <rect
          x="20"
          y="20"
          width="136"
          height="56"
          rx="12"
          strokeDasharray="5 4"
          className="fill-muted/35 stroke-foreground/35"
          strokeWidth="1.2"
        />
        <circle cx="52" cy="48" r="13" className="fill-foreground/15 stroke-foreground/35" />
        <line
          x1="47"
          y1="53"
          x2="57"
          y2="43"
          className="stroke-foreground/60"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="48" cy="44" r="1.5" className="fill-foreground/60" />
        <circle cx="56" cy="52" r="1.5" className="fill-foreground/60" />
        <rect x="76" y="38" width="60" height="7" rx="3.5" className="fill-foreground/35" />
        <rect x="76" y="51" width="40" height="6" rx="3" className="fill-muted-foreground/25" />
      </svg>
    );
  }

  // services
  return (
    <svg
      width="176"
      height="96"
      viewBox="0 0 176 96"
      fill="none"
      aria-hidden="true"
      className="text-foreground">
      <rect x="14" y="14" width="148" height="30" rx="8" className="fill-muted/40 stroke-border" />
      <rect x="24" y="22" width="60" height="6" rx="3" className="fill-foreground/35" />
      <rect x="24" y="32" width="34" height="5" rx="2.5" className="fill-muted-foreground/25" />
      <rect x="128" y="23" width="24" height="12" rx="6" className="fill-foreground/20" />

      <rect x="14" y="52" width="148" height="30" rx="8" className="fill-muted/25 stroke-border/70" />
      <rect x="24" y="60" width="48" height="6" rx="3" className="fill-muted-foreground/30" />
      <rect x="24" y="70" width="28" height="5" rx="2.5" className="fill-muted-foreground/20" />
      <rect x="128" y="61" width="24" height="12" rx="6" className="fill-muted-foreground/15" />
    </svg>
  );
}

export function PanelEmptyState({
  variant = "clear",
  sketch,
  icon,
  compact = false,
  title,
  description,
  primaryAction,
  secondaryAction,
  className,
  "data-testid": dataTestId,
}: PanelEmptyStateProps) {
  const resolvedSketch: PanelEmptyStateSketch =
    sketch ??
    (variant === "no-results"
      ? "search"
      : variant === "restricted"
        ? "lock"
        : variant === "error"
          ? "error"
          : "timeline");

  return (
    <div
      data-testid={dataTestId}
      className={classNames(
        "relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-border bg-card px-6 text-center shadow-[inset_0_1px_0_var(--glass-specular)]",
        compact ? "py-8" : VARIANT_PADDING[variant],
        className
      )}>
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-2xl border border-border/80 bg-muted/40 text-muted-foreground shadow-[inset_0_1px_0_var(--glass-specular)]">
          {icon}
        </div>
      ) : (
        <EmptySketchSvg sketch={resolvedSketch} />
      )}

      <h3
        className={classNames(
          "mt-4 max-w-[42ch] text-foreground",
          compact ? "type-callout font-semibold" : "type-title-3"
        )}>
        {title}
      </h3>

      {description && (
        <p className="type-footnote mt-1.5 max-w-[42ch] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}

      {(primaryAction || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {primaryAction}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
