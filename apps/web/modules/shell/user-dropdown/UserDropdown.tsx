"use client";

import {
  EllipsisIcon,
  LogOutIcon,
  MessageCircleIcon,
  MoonIcon,
  PaintbrushIcon,
  UserIcon,
} from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import classNames from "@rondevu/ui/classNames";
import { Avatar } from "@rondevu/ui/components/avatar";
import {
  OriginMenuItem,
  OriginMenuSeparator,
  OriginPopover,
  triggerHaptic,
} from "@rondevu/ui/components/fluid";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useState } from "react";

const WHATSAPP_SUPPORT_URL = "https://wa.me/905521191987";

interface UserDropdownProps {
  small?: boolean;
  align?: "start" | "center" | "end";
}

export function UserDropdown({ small, align }: UserDropdownProps) {
  const { t } = useLocale();
  const { data: user, isPending } = useMeQuery();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user && !isPending) {
    return null;
  }

  const displayName = isPending ? t("loading") : user?.name || user?.username || "rOndevu";
  const displayEmail = user?.email ?? "";
  const resolvedAlign = align ?? (small ? "end" : "start");

  const triggerButton = (
    <button
      type="button"
      disabled={isPending}
      data-testid="user-dropdown-trigger-button"
      aria-label={displayName}
      className={classNames(
        "todesktop:!bg-transparent tactile group mx-0 flex cursor-pointer appearance-none items-center text-left outline-none transition-colors touch-manipulation active:scale-[0.98]",
        "hover:bg-foreground/[0.045] dark:hover:bg-white/[0.05]",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
        small
          ? "mx-auto size-9 justify-center rounded-[10px] p-0"
          : "w-full gap-2.5 rounded-[10px] px-2 py-1.5"
      )}>
      <Avatar
        size={small ? "xsm" : "sm"}
        imageSrc={user?.avatarUrl ?? user?.avatar}
        alt={user?.username ? `${user.username} Avatar` : "User Avatar"}
        className={classNames("shrink-0 overflow-hidden", small ? "size-6" : "size-7")}
      />
      {!small && (
        <>
          <span className="min-w-0 flex-1">
            <span className="type-footnote block truncate font-medium leading-tight text-foreground">
              {displayName}
            </span>
            {displayEmail && (
              <span className="type-micro block truncate leading-tight text-muted-foreground">
                {displayEmail}
              </span>
            )}
          </span>
          <EllipsisIcon
            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
            aria-hidden="true"
          />
        </>
      )}
    </button>
  );

  return (
    <OriginPopover
      open={menuOpen}
      onOpenChange={setMenuOpen}
      align={resolvedAlign}
      sideOffset={6}
      className="w-[224px]"
      trigger={
        small ? (
          <Tooltip side="right" sideOffset={10} content={displayName}>
            {triggerButton}
          </Tooltip>
        ) : (
          triggerButton
        )
      }>
      {(close) => {
        const menuLinkClass =
          "tactile type-footnote flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-emphasis transition-colors hover:bg-foreground/[0.07]";
        return (
          <div className="flex flex-col">
            <Link
              href="/settings/my-account/profile"
              role="menuitem"
              onClick={() => {
                triggerHaptic("selection");
                close();
              }}
              className={menuLinkClass}>
              <UserIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{t("my_profile")}</span>
            </Link>
            <Link
              href="/settings/my-account/out-of-office"
              role="menuitem"
              onClick={() => {
                triggerHaptic("selection");
                close();
              }}
              className={menuLinkClass}>
              <MoonIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{t("out_of_office")}</span>
            </Link>
            <Link
              href="/settings/my-account/appearance"
              role="menuitem"
              onClick={() => {
                triggerHaptic("selection");
                close();
              }}
              className={menuLinkClass}>
              <PaintbrushIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{t("appearance")}</span>
            </Link>

            <OriginMenuSeparator />

            <a
              href={WHATSAPP_SUPPORT_URL}
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => {
                triggerHaptic("selection");
                close();
              }}
              className={menuLinkClass}>
              <MessageCircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{t("whatsapp_support")}</span>
            </a>

            <OriginMenuSeparator />

            <OriginMenuItem
              destructive
              onSelect={() => {
                close();
                signOut({ callbackUrl: "/auth/logout" });
              }}>
              <LogOutIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t("sign_out")}</span>
            </OriginMenuItem>
          </div>
        );
      }}
    </OriginPopover>
  );
}
