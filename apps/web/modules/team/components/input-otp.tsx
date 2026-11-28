"use client";

import { cn } from "@coss/ui/lib/utils";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export function InputOTP({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRef.current?.focus();
    }
  }, [autoFocus, disabled]);

  return (
    <div
      className={cn("relative w-fit", disabled ? "cursor-not-allowed opacity-60" : "cursor-text")}
      onClick={() => {
        if (!disabled) inputRef.current?.focus();
      }}>
      <input
        ref={inputRef}
        aria-label={ariaLabel}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        disabled={disabled}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="absolute inset-0 opacity-0"
      />
      <div className="flex gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, idx) => {
          const active = focused && !disabled && idx === Math.min(value.length, 5);
          const char = value[idx];
          return (
            <span
              key={idx}
              className={cn(
                "grid h-11 w-9 place-items-center rounded-md border bg-background font-mono text-lg tabular-nums transition-colors",
                active && "border-[var(--brand)] shadow-[0_0_0_1px_var(--brand)]"
              )}>
              {char ? (
                <motion.span initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {char}
                </motion.span>
              ) : active ? (
                <span className="h-5 w-px animate-pulse bg-foreground" />
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}
