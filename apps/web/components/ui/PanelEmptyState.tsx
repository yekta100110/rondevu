"use client";

import { CircleAlertIcon, LockIcon, SearchIcon } from "@coss/ui/icons";
import classNames from "@rondevu/ui/classNames";
import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import { useId, type ReactNode } from "react";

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

/**
 * Editorial SVG canvas with a 0.75px architectural hairline grid,
 * radial mask fade, and one-time crisp entrance draw (static under reduced-motion).
 */
function EditorialSketchCanvas({
  children,
  reducedMotion,
}: {
  children: ReactNode;
  reducedMotion: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const gridId = `pe-grid-${uid}`;
  const radialId = `pe-rad-${uid}`;
  const maskId = `pe-mask-${uid}`;

  return (
    <m.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
      className="relative flex items-center justify-center">
      <svg
        width="184"
        height="100"
        viewBox="0 0 184 100"
        fill="none"
        aria-hidden="true"
        className="text-foreground">
        <defs>
          <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
            <path
              d="M 16 0 L 0 0 0 16"
              fill="none"
              className="stroke-border/55"
              strokeWidth="0.75"
            />
          </pattern>
          <radialGradient id={radialId} cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="58%" stopColor="white" stopOpacity="0.85" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id={maskId}>
            <rect width="184" height="100" fill={`url(#${radialId})`} />
          </mask>
        </defs>

        {/* Architectural 0.75px hairline grid with radial edge fade */}
        <rect width="184" height="100" fill={`url(#${gridId})`} mask={`url(#${maskId})`} />

        {/* Subtle radial content mask for smooth editorial edge fade */}
        <g mask={`url(#${maskId})`}>{children}</g>
      </svg>
    </m.div>
  );
}

function EmptySketchSvg({ sketch }: { sketch: PanelEmptyStateSketch }) {
  const { reducedMotion } = useAccessibilityPrefs();

  const drawTransition = reducedMotion
    ? REDUCED_TRANSITION
    : { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const, delay: 0.1 };

  const focusTransition = reducedMotion
    ? REDUCED_TRANSITION
    : { ...SPRINGS.reposition, delay: 0.18 };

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
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        <rect
          x="16"
          y="12"
          width="152"
          height="22"
          rx="6"
          className="fill-card/90 stroke-border"
          strokeWidth="0.75"
        />
        <rect x="24" y="18" width="3" height="10" rx="1.5" className="fill-muted-foreground/45" />
        <rect x="34" y="20" width="44" height="5" rx="2.5" className="fill-muted-foreground/28" />
        <rect x="134" y="20" width="24" height="5" rx="2.5" className="fill-muted-foreground/18" />

        {/* Single focal highlight: live now indicator line */}
        <m.path
          d="M 12 46 L 172 46"
          className="stroke-foreground/75"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeDasharray="3 3"
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={drawTransition}
        />
        <m.circle
          cx="16"
          cy="46"
          r="3.25"
          className="fill-foreground"
          initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={focusTransition}
        />
        <circle cx="16" cy="46" r="6.5" className="stroke-foreground/20" strokeWidth="0.75" />

        <rect
          x="16"
          y="56"
          width="152"
          height="22"
          rx="6"
          className="fill-card/70 stroke-border/75"
          strokeWidth="0.75"
        />
        <rect x="24" y="62" width="3" height="10" rx="1.5" className="fill-muted-foreground/30" />
        <rect x="34" y="64" width="60" height="5" rx="2.5" className="fill-muted-foreground/20" />
        <rect x="140" y="64" width="18" height="5" rx="2.5" className="fill-muted-foreground/15" />

        <rect
          x="28"
          y="84"
          width="128"
          height="8"
          rx="4"
          className="fill-muted/30 stroke-border/45"
          strokeWidth="0.75"
        />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "stats") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        <line x1="20" y1="24" x2="164" y2="24" className="stroke-border/50" strokeWidth="0.75" />
        <line x1="20" y1="50" x2="164" y2="50" className="stroke-border/50" strokeWidth="0.75" />
        <line x1="20" y1="76" x2="164" y2="76" className="stroke-border/75" strokeWidth="0.75" />

        <rect x="30" y="56" width="16" height="20" rx="4" className="fill-muted/55 stroke-border" strokeWidth="0.75" />
        <rect x="58" y="44" width="16" height="32" rx="4" className="fill-muted/65 stroke-border" strokeWidth="0.75" />
        <rect x="86" y="50" width="16" height="26" rx="4" className="fill-muted/55 stroke-border" strokeWidth="0.75" />
        <rect x="114" y="34" width="16" height="42" rx="4" className="fill-muted/75 stroke-border" strokeWidth="0.75" />
        {/* Single focal highlight: peak bar + drawn trend line */}
        <rect
          x="142"
          y="22"
          width="16"
          height="54"
          rx="4"
          className="fill-foreground/15 stroke-foreground/55"
          strokeWidth="1"
        />

        <m.path
          d="M 38 52 C 54 42, 66 38, 94 44 C 114 48, 126 26, 150 20"
          className="stroke-foreground/80"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={drawTransition}
        />
        <m.circle
          cx="150"
          cy="20"
          r="3.25"
          className="fill-foreground"
          initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={focusTransition}
        />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "cash") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        {/* Single focal highlight: primary ledger card */}
        <m.rect
          x="18"
          y="16"
          width="148"
          height="28"
          rx="8"
          className="fill-card/95 stroke-foreground/45"
          strokeWidth="1"
          initial={reducedMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={focusTransition}
        />
        <circle cx="32" cy="30" r="3.5" className="fill-foreground/80" />
        <rect x="44" y="26.5" width="52" height="6.5" rx="3.25" className="fill-muted-foreground/35" />
        <rect x="122" y="26.5" width="32" height="6.5" rx="3.25" className="fill-foreground/65" />

        <rect
          x="18"
          y="52"
          width="148"
          height="26"
          rx="8"
          className="fill-card/65 stroke-border/75"
          strokeWidth="0.75"
        />
        <circle cx="32" cy="65" r="3" className="fill-muted-foreground/35" />
        <rect x="44" y="62" width="44" height="6" rx="3" className="fill-muted-foreground/22" />
        <rect x="128" y="62" width="26" height="6" rx="3" className="fill-muted-foreground/20" />

        <rect x="38" y="85" width="108" height="4" rx="2" className="fill-muted/60" />
        <m.path
          d="M 40 87 L 106 87"
          className="stroke-foreground/75"
          strokeWidth="4"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "team") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        <m.path
          d="M 64 38 L 120 38 M 92 38 L 92 68"
          className="stroke-foreground/45"
          strokeWidth="0.75"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />

        <rect x="30" y="20" width="36" height="36" rx="10" className="fill-card/80 stroke-border" strokeWidth="0.75" />
        <circle cx="48" cy="35" r="5" className="fill-muted-foreground/35" />
        <rect x="39" y="44" width="18" height="4" rx="2" className="fill-muted-foreground/25" />

        {/* Single focal highlight: center lead card */}
        <m.g
          initial={reducedMotion ? false : { scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={focusTransition}>
          <rect
            x="74"
            y="14"
            width="36"
            height="36"
            rx="10"
            className="fill-card stroke-foreground/55"
            strokeWidth="1"
          />
          <circle cx="92" cy="29" r="5.5" className="fill-foreground/80" />
          <rect x="82" y="39" width="20" height="4" rx="2" className="fill-foreground/45" />
        </m.g>

        <rect x="118" y="20" width="36" height="36" rx="10" className="fill-card/80 stroke-border" strokeWidth="0.75" />
        <circle cx="136" cy="35" r="5" className="fill-muted-foreground/35" />
        <rect x="127" y="44" width="18" height="4" rx="2" className="fill-muted-foreground/25" />

        <rect x="50" y="68" width="84" height="18" rx="6" className="fill-card/75 stroke-border/75" strokeWidth="0.75" />
        <rect x="60" y="74" width="18" height="6" rx="3" className="fill-foreground/35" />
        <rect x="84" y="74" width="18" height="6" rx="3" className="fill-muted-foreground/25" />
        <rect x="108" y="74" width="18" height="6" rx="3" className="fill-foreground/35" />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "availability") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        {[0, 1, 2, 3, 4, 5, 6].map((day) => {
          const x = 18 + day * 22;
          const active = day < 5;
          const isFocus = day === 2;
          return (
            <g key={day}>
              <rect
                x={x}
                y="24"
                width="16"
                height="24"
                rx="5"
                className={
                  isFocus
                    ? "fill-card stroke-foreground/65"
                    : active
                      ? "fill-card/90 stroke-foreground/30"
                      : "fill-muted/25 stroke-border/60"
                }
                strokeWidth={isFocus ? "1" : "0.75"}
              />
              <rect
                x={x + 4}
                y="32"
                width="8"
                height="7"
                rx="2"
                className={
                  isFocus
                    ? "fill-foreground/85"
                    : active
                      ? "fill-foreground/40"
                      : "fill-muted-foreground/20"
                }
              />
            </g>
          );
        })}

        <rect x="18" y="60" width="148" height="22" rx="6" className="fill-card/85 stroke-border" strokeWidth="0.75" />
        <rect x="28" y="68" width="46" height="5.5" rx="2.75" className="fill-muted-foreground/35" />
        <m.path
          d="M 118 71 L 154 71"
          className="stroke-foreground/75"
          strokeWidth="5"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "customers") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        {[16, 44, 72].map((y, idx) => (
          <g key={y}>
            <rect
              x="18"
              y={y}
              width="148"
              height="20"
              rx="6"
              className={
                idx === 0
                  ? "fill-card stroke-foreground/50"
                  : "fill-card/70 stroke-border/75"
              }
              strokeWidth={idx === 0 ? "1" : "0.75"}
            />
            <circle
              cx="32"
              cy={y + 10}
              r="5"
              className={idx === 0 ? "fill-foreground/75" : "fill-muted-foreground/30"}
            />
            <rect
              x="44"
              y={y + 7}
              width={idx === 1 ? 52 : 42}
              height="5.5"
              rx="2.75"
              className={idx === 0 ? "fill-foreground/45" : "fill-muted-foreground/28"}
            />
            {[0, 1, 2, 3].map((dot) => (
              <circle
                key={dot}
                cx={128 + dot * 9}
                cy={y + 10}
                r="2.25"
                className={
                  idx === 0 && dot <= 2
                    ? "fill-foreground/75"
                    : dot <= 2 - idx
                      ? "fill-foreground/35"
                      : "fill-muted-foreground/20"
                }
              />
            ))}
          </g>
        ))}
        {/* Single focal draw accent along top customer row */}
        <m.path
          d="M 18 26 L 18 22 C 18 18.7 20.7 16 24 16 L 56 16"
          className="stroke-foreground/80"
          strokeWidth="1.25"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "feedback") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        {[0, 1, 2, 3, 4].map((star) => (
          <m.circle
            key={star}
            cx={60 + star * 16}
            cy="22"
            r="4.25"
            className={star < 4 ? "fill-foreground/75" : "fill-muted-foreground/20"}
            initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={
              reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.snappy, delay: 0.08 + star * 0.04 }
            }
          />
        ))}
        {/* Single focal highlight: quote card */}
        <rect
          x="22"
          y="36"
          width="140"
          height="24"
          rx="8"
          className="fill-card stroke-foreground/45"
          strokeWidth="1"
        />
        <m.path
          d="M 34 48 L 104 48"
          className="stroke-foreground/65"
          strokeWidth="5"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
        <rect x="132" y="45" width="20" height="5.5" rx="2.75" className="fill-muted-foreground/25" />

        <rect x="32" y="66" width="120" height="20" rx="8" className="fill-card/70 stroke-border/75" strokeWidth="0.75" />
        <rect x="42" y="73" width="60" height="5.5" rx="2.75" className="fill-muted-foreground/25" />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "bookings") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        <rect x="20" y="12" width="144" height="16" rx="5" className="fill-muted/45 stroke-border" strokeWidth="0.75" />
        <rect x="30" y="17.5" width="38" height="5" rx="2.5" className="fill-foreground/30" />
        <rect x="130" y="17.5" width="24" height="5" rx="2.5" className="fill-muted-foreground/25" />

        {/* Single focal highlight: primary booking row with crisp check path */}
        <rect
          x="20"
          y="36"
          width="144"
          height="24"
          rx="7"
          className="fill-card stroke-foreground/50"
          strokeWidth="1"
        />
        <circle cx="34" cy="48" r="6" className="fill-foreground/10 stroke-foreground/65" strokeWidth="1" />
        <m.path
          d="M 31.5 48.2 L 33.3 50 L 36.8 46.2"
          className="stroke-foreground"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
        <rect x="46" y="45" width="58" height="5.5" rx="2.75" className="fill-foreground/45" />
        <rect x="128" y="45" width="26" height="5.5" rx="2.75" className="fill-muted-foreground/28" />

        <rect x="20" y="66" width="144" height="22" rx="7" className="fill-card/65 stroke-border/75" strokeWidth="0.75" />
        <circle cx="34" cy="77" r="5" className="fill-muted-foreground/20" />
        <rect x="46" y="74.5" width="46" height="5" rx="2.5" className="fill-muted-foreground/25" />
      </EditorialSketchCanvas>
    );
  }

  if (sketch === "coupons") {
    return (
      <EditorialSketchCanvas reducedMotion={reducedMotion}>
        <rect
          x="24"
          y="22"
          width="136"
          height="56"
          rx="12"
          strokeDasharray="4 4"
          className="fill-card/90 stroke-foreground/45"
          strokeWidth="1"
        />
        {/* Single focal highlight: percentage emblem */}
        <circle cx="56" cy="50" r="13.5" className="fill-foreground/10 stroke-foreground/65" strokeWidth="1" />
        <m.path
          d="M 51 55 L 61 45"
          className="stroke-foreground"
          strokeWidth="1.6"
          strokeLinecap="round"
          initial={reducedMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={drawTransition}
        />
        <circle cx="52" cy="46" r="1.6" className="fill-foreground" />
        <circle cx="60" cy="54" r="1.6" className="fill-foreground" />

        <rect x="80" y="40" width="60" height="6.5" rx="3.25" className="fill-foreground/45" />
        <rect x="80" y="53" width="40" height="5.5" rx="2.75" className="fill-muted-foreground/25" />
      </EditorialSketchCanvas>
    );
  }

  // services
  return (
    <EditorialSketchCanvas reducedMotion={reducedMotion}>
      {/* Single focal highlight: top service card with duration rail + drawn pill */}
      <rect
        x="18"
        y="16"
        width="148"
        height="30"
        rx="8"
        className="fill-card stroke-foreground/50"
        strokeWidth="1"
      />
      <m.path
        d="M 24 23 L 24 39"
        className="stroke-foreground"
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={reducedMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={drawTransition}
      />
      <rect x="32" y="23" width="60" height="6" rx="3" className="fill-foreground/50" />
      <rect x="32" y="33" width="34" height="4.5" rx="2.25" className="fill-muted-foreground/30" />
      <rect x="130" y="25" width="24" height="12" rx="6" className="fill-foreground/15 stroke-foreground/35" strokeWidth="0.75" />
      <circle cx="148" cy="31" r="3.5" className="fill-foreground/80" />

      <rect x="18" y="54" width="148" height="30" rx="8" className="fill-card/65 stroke-border/75" strokeWidth="0.75" />
      <line x1="24" y1="62" x2="24" y2="76" className="stroke-muted-foreground/35" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="32" y="61" width="48" height="6" rx="3" className="fill-muted-foreground/30" />
      <rect x="32" y="71" width="28" height="4.5" rx="2.25" className="fill-muted-foreground/20" />
      <rect x="130" y="63" width="24" height="12" rx="6" className="fill-muted-foreground/15" />
    </EditorialSketchCanvas>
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
