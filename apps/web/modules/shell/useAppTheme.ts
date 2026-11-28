"use client";

import useTheme from "@rondevu/lib/hooks/useTheme";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";

// The rOndevu panel stays strictly monochrome (docs/design-system.md §1, §8);
// business brand colours are applied only on public booking pages via useBrandColors.
export const useAppTheme = () => {
  const { data: user } = useMeQuery();
  useTheme(user?.appTheme);
};
