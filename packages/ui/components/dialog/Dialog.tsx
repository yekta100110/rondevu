"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { cva, type VariantProps } from "class-variance-authority";
import type { ForwardRefExoticComponent, ReactNode } from "react";
import React from "react";
import type { ButtonProps } from "../button";
import { Button } from "../button";
import { useStage } from "../fluid/stage-context";
import type { IconName } from "../icon";
import { Icon } from "../icon";

const dialogClasses = cva(
  "material-thick text-default scroll-bar fixed left-1/2 top-1/2 z-50 m-auto w-[95vw] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-default text-left focus-visible:outline-none sm:align-middle data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-200",
  {
    variants: {
      size: {
        xl: "px-8 pt-7 sm:max-w-360",
        lg: "px-8 pt-7 sm:max-w-280",
        md: "px-7 pt-7 sm:max-w-3xl",
        default: "px-7 pt-7 sm:max-w-140",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

export type DialogProps = React.ComponentProps<(typeof DialogPrimitive)["Root"]>;

export function Dialog(props: DialogProps) {
  const { children, ...dialogProps } = props;
  const stage = useStage();

  React.useEffect(() => {
    if (dialogProps.open === undefined || !stage) return;
    stage.setDepth(dialogProps.open ? 0.65 : 0);
    return () => stage.setDepth(0);
  }, [dialogProps.open, stage]);

  return <DialogPrimitive.Root {...dialogProps}>{children}</DialogPrimitive.Root>;
}

type DialogContentProps = React.ComponentProps<(typeof DialogPrimitive)["Content"]> & {
  type?: "creation" | "confirmation";
  title?: string;
  description?: string | JSX.Element | null;
  closeText?: string;
  actionDisabled?: boolean;
  Icon?: IconName;
  enableOverflow?: boolean;
  hideCloseButton?: boolean;
  forceOverlayWhenNoModal?: boolean;
  preventCloseOnOutsideClick?: boolean;
} & VariantProps<typeof dialogClasses>;

export const DialogContent = React.forwardRef<HTMLDivElement, DialogContentProps>(
  (
    {
      children,
      title,
      Icon: icon,
      enableOverflow = true,
      hideCloseButton = false,
      forceOverlayWhenNoModal,
      type = "creation",
      preventCloseOnOutsideClick,
      ...props
    },
    forwardedRef
  ) => {
    const { t } = useLocale();
    return (
      <DialogPrimitive.Portal>
        {forceOverlayWhenNoModal ? (
          <div className="fadeIn fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[3px] transition-opacity" />
        ) : (
          <DialogPrimitive.Overlay className="fadeIn fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[3px] transition-opacity" />
        )}
        <DialogPrimitive.Content
          {...props}
          onPointerDownOutside={(e) => {
            if (preventCloseOnOutsideClick) {
              e.preventDefault();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={classNames(
            dialogClasses({ size: props.size }),
            "max-h-[92svh]",
            enableOverflow ? "overflow-y-auto" : "overflow-visible",
            `${props.className || ""}`
          )}
          ref={forwardedRef}>
          {!hideCloseButton && (
            <DialogPrimitive.Close
              aria-label={t("close")}
              className="tactile text-subtle hover:bg-subtle hover:text-emphasis focus-visible:ring-ring absolute top-3 right-3 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2">
              <Icon name="x" className="size-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          )}
          {type === "creation" && (
            <div>
              <DialogHeader title={title} subtitle={props.description} />
              <div data-testid="dialog-creation" className="flex flex-col">
                {children}
              </div>
            </div>
          )}
          {type === "confirmation" && (
            <div>
              <DialogHeader title={title} subtitle={props.description} icon={icon} />
              <div data-testid="dialog-confirmation" className="flex flex-col">
                {children}
              </div>
            </div>
          )}
          {!type && children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  }
);

type DialogHeaderProps = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: IconName;
} & React.HTMLAttributes<HTMLDivElement>;

export function DialogHeader(props: DialogHeaderProps) {
  if (!props.title) return null;

  return (
    <div className="mb-4 pe-10">
      <div className={classNames("flex gap-3", props.subtitle ? "items-start" : "items-center")}>
        {props.icon && (
          <div className="bg-subtle flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
            <Icon name={props.icon} className="text-emphasis h-4 w-4" />
          </div>
        )}
        <div>
          <h2 data-testid="dialog-title" className="type-title-3 text-emphasis" id="modal-title">
            {props.title}
          </h2>
          {props.subtitle && (
            <p className="type-footnote text-subtle mt-1" data-testid="dialog-subtitle">
              {props.subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

type DialogFooterProps = {
  children: React.ReactNode;
  showDivider?: boolean;
  noSticky?: boolean;
} & React.HTMLAttributes<HTMLDivElement>;

export function DialogFooter(props: DialogFooterProps) {
  return (
    <div
      className={classNames(
        "border-default bottom-0 -mx-7 mt-7 rounded-b-2xl border-t bg-muted/45",
        props?.noSticky ? "" : "sticky",
        props.className
      )}>
      {props.showDivider && <div data-testid="divider" className="border-subtle border-t" />}
      <div className="flex justify-end space-x-2 px-7 py-4 font-sans rtl:space-x-reverse">
        {props.children}
      </div>
    </div>
  );
}

DialogContent.displayName = "DialogContent";

export const DialogTrigger: ForwardRefExoticComponent<
  DialogPrimitive.DialogTriggerProps & React.RefAttributes<HTMLButtonElement>
> = React.forwardRef((props, ref) => {
  return <DialogPrimitive.Trigger {...props} ref={ref} />;
});

DialogTrigger.displayName = "DialogTrigger";

export function DialogClose(
  props: {
    "data-testid"?: string;
    dialogCloseProps?: React.ComponentProps<(typeof DialogPrimitive)["Close"]>;
    children?: ReactNode;
    onClick?: (e: React.MouseEvent<HTMLElement, MouseEvent>) => void;
    disabled?: boolean;
    color?: ButtonProps["color"];
  } & React.ComponentProps<typeof Button>
) {
  const { t } = useLocale();
  const { className, ...buttonProps } = props;

  return (
    <DialogPrimitive.Close asChild {...props.dialogCloseProps}>
      <Button
        data-testid={props["data-testid"] || "dialog-rejection"}
        color={props.color || "minimal"}
        className={classNames(props.color === "destructive" && "destructive", className)}
        {...buttonProps}>
        {props.children ? props.children : t("close")}
      </Button>
    </DialogPrimitive.Close>
  );
}
