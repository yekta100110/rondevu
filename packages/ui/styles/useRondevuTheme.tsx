"use client";

import { useEffect } from "react";

type CssVariables = Record<string, string>;

// Sets up CSS Variables based on brand colours and cleans them up on unmount
// so public booking page colours never bleed back into the monochrome panel.
const useRondevuTheme = (theme: Record<string, CssVariables>) => {
  useEffect(() => {
    const applied: Array<{ element: HTMLElement; prop: string }> = [];

    Object.entries(theme).forEach(([key, value]) => {
      if (!value) {
        // should not be reached
        return;
      }
      if (key === "root") {
        const root = document.documentElement;
        Object.entries(value).forEach(([propKey, propValue]) => {
          const prop = `--${propKey}`;
          root.style.setProperty(prop, propValue);
          applied.push({ element: root, prop });
        });
        return;
      }

      const elements = document.querySelectorAll(`.${key}`);
      const nestedEntries = Object.entries(value);
      nestedEntries.forEach(([nestedKey, nestedValue]) => {
        const prop = `--${nestedKey}`;
        elements.forEach((element) => {
          const htmlEl = element as HTMLElement;
          htmlEl.style.setProperty(prop, nestedValue);
          applied.push({ element: htmlEl, prop });
        });
      });
    });

    return () => {
      applied.forEach(({ element, prop }) => {
        element.style.removeProperty(prop);
      });
    };
  }, [theme]);
};

export { useRondevuTheme };
