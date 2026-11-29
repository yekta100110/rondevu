"use client";

import { SearchIcon } from "@coss/ui/icons";
import classNames from "@rondevu/ui/classNames";
import { AnimatePresence, motion } from "framer-motion";
import * as React from "react";
import { createPortal } from "react-dom";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../lib/fluid-motion";
import { useStage } from "./stage-context";

export type CommandPaletteItem = {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
};

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly CommandPaletteItem[];
  placeholder?: string;
  emptyMessage?: (query: string) => string;
  enableGlobalShortcut?: boolean;
  ariaLabel?: string;
}

/**
 * Apple Spotlight-inspired translucent command palette (§12, §17).
 * Materializes with SPRINGS.snappy and subtly pushes back the stage while open.
 */
export function CommandPalette({
  open,
  onOpenChange,
  items,
  placeholder = "Randevu, müşteri veya sayfa ara...",
  emptyMessage = (q) => `“${q}” için eşleşen kayıt bulunamadı.`,
  enableGlobalShortcut = true,
  ariaLabel = "Hızlı arama",
}: CommandPaletteProps) {
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const { reducedMotion } = useAccessibilityPrefs();
  const stage = useStage();

  React.useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enableGlobalShortcut, open, onOpenChange]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      stage?.setDepth(0.5);
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => {
        cancelAnimationFrame(id);
        stage?.setDepth(0);
      };
    }
    stage?.setDepth(0);
    return undefined;
  }, [open, stage]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    if (!q) return items.slice(0, 10);
    return items.filter(
      (item) =>
        item.label.toLocaleLowerCase("tr-TR").includes(q) ||
        item.meta?.toLocaleLowerCase("tr-TR").includes(q) ||
        item.group.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [items, query]);

  const run = (item: CommandPaletteItem) => {
    triggerHaptic("selection");
    onOpenChange(false);
    item.onSelect();
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12svh]"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}>
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={REDUCED_TRANSITION}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-[var(--scrim)] backdrop-blur-[3px]"
          />
          <motion.div
            initial={
              reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -10, filter: "blur(8px)" }
            }
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6, filter: "blur(6px)" }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
            className="material-thick border-default relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border">
            <div className="border-default flex items-center gap-3 border-b px-4 py-3.5">
              <SearchIcon className="text-subtle size-4 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIndex((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter" && filtered[activeIndex]) {
                    e.preventDefault();
                    run(filtered[activeIndex]);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    onOpenChange(false);
                  }
                }}
                placeholder={placeholder}
                className="type-callout text-emphasis placeholder:text-subtle w-full bg-transparent outline-none"
              />
              <kbd className="type-micro text-subtle rounded-md bg-foreground/[0.07] px-1.5 py-0.5 font-mono">
                ESC
              </kbd>
            </div>

            <div className="max-h-[52svh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="type-footnote text-subtle px-3 py-8 text-center">{emptyMessage(query)}</p>
              ) : (
                <ul className="grid gap-0.5">
                  {filtered.map((item, i) => {
                    const active = i === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={() => run(item)}
                          className={classNames(
                            "tactile flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                            active ? "text-emphasis bg-foreground/[0.08]" : "text-default hover:text-emphasis"
                          )}>
                          {item.icon && (
                            <span className="text-emphasis grid size-8 shrink-0 place-items-center rounded-lg bg-foreground/[0.06]">
                              {item.icon}
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="type-callout block truncate font-medium">{item.label}</span>
                            {item.meta && (
                              <span className="type-caption text-subtle block truncate">{item.meta}</span>
                            )}
                          </span>
                          <span className="type-micro text-subtle shrink-0">{item.group}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
