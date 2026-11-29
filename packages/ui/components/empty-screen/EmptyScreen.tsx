import classNames from "@rondevu/ui/classNames";
import type React from "react";
import type { ReactNode } from "react";
import { Button } from "../button";
import type { IconName } from "../icon";
import { Icon } from "../icon";

export function EmptyScreen({
  Icon: icon,
  customIcon,
  avatar,
  headline,
  description,
  buttonText,
  buttonOnClick,
  buttonRaw,
  border = true,
  dashedBorder = true,
  className,
  iconClassName,
  iconWrapperClassName,
  limitWidth = true,
}: {
  Icon?: IconName;
  customIcon?: React.ReactElement;
  avatar?: React.ReactElement;
  headline: string | React.ReactElement;
  description?: string | React.ReactElement;
  buttonText?: string;
  buttonOnClick?: (event: React.MouseEvent<HTMLElement, MouseEvent>) => void;
  buttonRaw?: ReactNode;
  border?: boolean;
  dashedBorder?: boolean;
  iconWrapperClassName?: string;
  iconClassName?: string;
  limitWidth?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-testid="empty-screen"
      className={classNames(
        "flex w-full select-none flex-col items-center justify-center rounded-2xl p-8 lg:p-16",
        border && "border-default border",
        dashedBorder && "border-dashed",
        className
      )}>
      {!avatar ? null : (
        <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full">{avatar}</div>
      )}

      {!icon ? null : (
        <div
          className={classNames(
            "bg-subtle flex h-12 w-12 items-center justify-center rounded-xl",
            iconWrapperClassName
          )}>
          <Icon
            name={icon}
            className={classNames("text-emphasis inline-block h-5 w-5 stroke-[1.5px]", iconClassName)}
          />
        </div>
      )}
      {!customIcon ? null : <>{customIcon}</>}
      <div className={`flex ${limitWidth ? "max-w-[420px]" : ""} flex-col items-center`}>
        <h2
          className={classNames(
            "type-title-3 text-emphasis text-center normal-nums text-balance",
            icon && "mt-4",
            !description && "mb-7"
          )}>
          {headline}
        </h2>
        {description && (
          <div className="type-body text-subtle mb-6 mt-1.5 text-center font-normal text-balance">
            {description}
          </div>
        )}
        {buttonOnClick && buttonText && <Button onClick={(e) => buttonOnClick(e)}>{buttonText}</Button>}
        {buttonRaw}
      </div>
    </div>
  );
}
