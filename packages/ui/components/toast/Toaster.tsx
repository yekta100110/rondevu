"use client";

import { CircleAlertIcon, CircleCheckIcon, InfoIcon, LoaderIcon, TriangleAlertIcon } from "@coss/ui/icons";
import type * as React from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Apple Design translucent Sonner Toaster wrapper (§12, §17).
 */
export function Toaster({ position = "bottom-center", toastOptions, ...props }: ToasterProps) {
  return (
    <Sonner
      position={position}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <CircleAlertIcon className="size-4" />,
        loading: <LoaderIcon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--glass-regular-bg)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "1rem",
        } as React.CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        className:
          `material-regular !rounded-2xl !border-default !text-emphasis ${toastOptions?.className ?? ""}`.trim(),
      }}
      {...props}
    />
  );
}
