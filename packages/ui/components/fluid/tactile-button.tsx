"use client";

import classNames from "@rondevu/ui/classNames";
import * as React from "react";
import type { HapticKind } from "../../lib/fluid-motion";
import type { ButtonProps } from "../button/Button";
import { Button } from "../button/Button";

export type TactileButtonProps = ButtonProps & {
  /** Optional haptic cue fired on the same frame as commit (§13). */
  haptic?: HapticKind | false;
};

/**
 * Apple-style instant pointer-down tactile button (§1, §10, §13).
 * Delegates directly to Button (which embeds useTactilePress + 10px hysteresis).
 */
export const TactileButton = React.forwardRef<HTMLAnchorElement | HTMLButtonElement, TactileButtonProps>(
  function TactileButton({ className, ...props }, forwardedRef) {
    const mergedProps = {
      ...props,
      className: classNames("tactile", className),
    } as ButtonProps;

    return <Button ref={forwardedRef} {...mergedProps} />;
  }
);

TactileButton.displayName = "TactileButton";
