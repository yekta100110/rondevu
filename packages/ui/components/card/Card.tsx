import classNames from "@rondevu/ui/classNames";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import Link from "next/link";
import type React from "react";
import type { ReactNode } from "react";
import { Button } from "../button";

const cvaCardTypeByVariant = cva("", {
  variants: {
    variant: {
      basic: "",
      ProfileCard: "",
      SidebarCard: "",
      NewLaunchSidebarCard: "",
    },
    structure: {
      image: "",
      card: "",
      title: "",
      description: "",
    },
  },
  compoundVariants: [
    {
      variant: "basic",
      structure: "image",
      className: "w-10 h-auto",
    },
    {
      variant: "basic",
      structure: "card",
      className: "p-5 bg-default",
    },
    {
      variant: "basic",
      structure: "title",
      className: "type-title-3 mt-4",
    },
    {
      variant: "basic",
      structure: "description",
      className: "type-footnote text-subtle font-normal",
    },
    {
      variant: "ProfileCard",
      structure: "image",
      className: "w-9 h-auto rounded-full",
    },
    {
      variant: "ProfileCard",
      structure: "card",
      className: "w-80 p-4 transition-colors duration-150 hover:bg-muted bg-default",
    },
    {
      variant: "ProfileCard",
      structure: "title",
      className: "type-title-3",
    },
    {
      variant: "ProfileCard",
      structure: "description",
      className: "type-footnote text-subtle font-normal",
    },
    {
      variant: "SidebarCard",
      structure: "image",
      className: "w-9 h-auto rounded-full",
    },
    {
      variant: "SidebarCard",
      structure: "card",
      className: "w-full p-3.5 border border-default bg-default",
    },
    {
      variant: "SidebarCard",
      structure: "title",
      className: "type-callout font-semibold",
    },
    {
      variant: "SidebarCard",
      structure: "description",
      className: "type-caption text-subtle line-clamp-2",
    },
    {
      variant: "NewLaunchSidebarCard",
      structure: "image",
      className: "w-9 h-auto rounded-full",
    },
    {
      variant: "NewLaunchSidebarCard",
      structure: "card",
      className: "w-full p-3.5 border border-default bg-inverted text-inverted",
    },
    {
      variant: "NewLaunchSidebarCard",
      structure: "title",
      className: "type-callout font-semibold text-inverted",
    },
    {
      variant: "NewLaunchSidebarCard",
      structure: "description",
      className: "type-caption text-inverted opacity-80",
    },
  ],
});

type CVACardType = Required<Pick<VariantProps<typeof cvaCardTypeByVariant>, "variant">>;

export interface BaseCardProps extends CVACardType {
  image?: string;
  icon?: ReactNode;
  imageProps?: JSX.IntrinsicElements["img"];
  title: string;
  description: ReactNode;
  containerProps?: JSX.IntrinsicElements["div"];
  actionButton?: {
    href?: string;
    child: ReactNode;
    onClick?: (event: React.MouseEvent<HTMLElement, MouseEvent>) => void;
    "data-testid"?: string;
  };
  learnMore?: {
    href?: string;
    text: string;
    onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  };
  mediaLink?: string;
  mediaLinkOnClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  thumbnailUrl?: string;
  structure?: string;
  coverPhoto?: string;
  buttonClassName?: string;
}

export function Card({
  image,
  title,
  icon,
  description,
  variant,
  actionButton,
  containerProps,
  imageProps,
  mediaLink,
  thumbnailUrl,
  learnMore,
  coverPhoto,
  buttonClassName,
  mediaLinkOnClick,
}: BaseCardProps) {
  const LinkComponent =
    learnMore?.href?.startsWith("https") || learnMore?.href?.startsWith("http") ? "a" : Link;
  return (
    <div
      className={classNames(
        containerProps?.className,
        "surface-card border-default text-default bg-default flex flex-col justify-between rounded-2xl border",
        cvaCardTypeByVariant({ variant, structure: "card" })
      )}
      data-testid="card-container"
      {...containerProps}>
      <div>
        {icon && icon}
        {image && (
          <img
            src={image}
            alt={imageProps?.alt}
            className={classNames(
              imageProps?.className,
              cvaCardTypeByVariant({ variant, structure: "image" })
            )}
            {...imageProps}
          />
        )}
        <h5
          title={title}
          className={classNames(
            "text-emphasis line-clamp-1 font-semibold",
            cvaCardTypeByVariant({ variant, structure: "title" })
          )}>
          {title}
        </h5>
        {description && (
          <p
            title={description.toString()}
            className={classNames(cvaCardTypeByVariant({ variant, structure: "description" }), "pt-1")}>
            {description}
          </p>
        )}
      </div>
      {variant === "SidebarCard" && mediaLink && (
        <a
          onClick={mediaLinkOnClick}
          target="_blank"
          rel="noreferrer noopener"
          href={mediaLink}
          data-testid={actionButton?.["data-testid"]}
          className="group relative my-3 flex aspect-video items-center overflow-hidden rounded-xl">
          <div className="absolute inset-0 bg-black/50 transition group-hover:bg-black/40" />
          <svg
            className="text-inverted absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 transform rounded-full shadow-lg transition-all hover:-mt-px"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg">
            <path
              d="M16 32C24.8366 32 32 24.8366 32 16C32 7.16344 24.8366 0 16 0C7.16344 0 0 7.16344 0 16C0 24.8366 7.16344 32 16 32Z"
              fill="white"
            />
            <path
              d="M12.1667 8.5L23.8334 16L12.1667 23.5V8.5Z"
              fill="#111827"
              stroke="#111827"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <img alt="play feature video" src={thumbnailUrl} />
        </a>
      )}
      {variant === "NewLaunchSidebarCard" && coverPhoto && (
        <img alt="cover" className="mt-3 w-full rounded-xl" src={coverPhoto} />
      )}

      {variant === "basic" && actionButton && (
        <div>
          <Button
            color="secondary"
            href={actionButton?.href}
            className="mt-8"
            EndIcon="arrow-right"
            data-testid={actionButton["data-testid"]}>
            {actionButton?.child}
          </Button>
        </div>
      )}

      {(variant === "SidebarCard" || variant === "NewLaunchSidebarCard") && (
        <div className="mt-2.5 flex items-center justify-between">
          {learnMore && (
            <>
              {learnMore.href ? (
                <LinkComponent
                  href={learnMore.href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={learnMore.onClick}
                  className={classNames(
                    "type-caption text-default cursor-pointer font-medium",
                    buttonClassName
                  )}>
                  {learnMore.text}
                </LinkComponent>
              ) : learnMore.onClick ? (
                <button
                  type="button"
                  onClick={learnMore.onClick}
                  className={classNames(
                    "tactile type-caption text-default cursor-pointer font-medium",
                    buttonClassName
                  )}>
                  {learnMore.text}
                </button>
              ) : undefined}
            </>
          )}
          {actionButton?.child && (
            <button
              type="button"
              className={classNames(
                "tactile type-caption text-default hover:text-emphasis cursor-pointer p-0 font-normal",
                buttonClassName
              )}
              data-testid={actionButton?.["data-testid"]}
              onClick={actionButton?.onClick}>
              {actionButton?.child}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default Card;
