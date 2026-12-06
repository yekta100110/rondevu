"use client";

import useTheme from "@rondevu/lib/hooks/useTheme";

// rOndevu uses a single dark monochrome surface across the panel;
// business brand colours are applied only on public booking pages via useBrandColors.
export const useAppTheme = () => {
  useTheme("dark");
};
