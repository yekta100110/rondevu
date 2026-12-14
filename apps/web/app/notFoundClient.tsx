"use client";

import { IS_RONDEVU, WEBSITE_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Button } from "@rondevu/ui/components/button";
import { Reveal } from "@rondevu/ui/components/fluid";
import { Icon } from "@rondevu/ui/components/icon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

enum PageType {
  USER = "USER",
  OTHER = "OTHER",
}

function getPageInfo(pathname: string) {
  const [routerUsername] = pathname?.replace("%20", "-").split(/[?#]/) ?? [];
  return {
    username: routerUsername ?? "",
    pageType: PageType.USER,
    url: `${WEBSITE_URL}/signup?username=${(routerUsername ?? "").replace("/", "")}`,
  };
}

export function NotFound({ host: _host }: { host: string }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  const { username, pageType, url } = getPageInfo(pathname);
  const isBookingSuccessPage = pathname?.startsWith("/booking");
  const isSubpage = pathname?.includes("/", 2) || isBookingSuccessPage;

  useLayoutEffect(() => {
    if (typeof window !== "undefined") {
      window.RondevuPageStatus = "404";
    }
  }, []);

  const links = [
    {
      title: t("pricing"),
      description: t("pricing_page_subtitle", {
        defaultValue: "Aylık ve yıllık plan detaylarını inceleyin.",
      }),
      icon: "credit-card" as const,
      href: "/pricing",
    },
    {
      title: t("contact_support"),
      description: "destek@rondevu.org · 0552 119 19 87",
      icon: "mail" as const,
      href: "/plan-bilgi",
    },
  ];

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background px-4 py-16 text-foreground"
      data-testid="404-page">
      <main className="mx-auto w-full max-w-xl">
        <Reveal className="text-center">
          <p className="type-caption tnum font-mono font-medium text-muted-foreground">{t("error_404")}</p>
          <h1 className="type-title-1 mt-2 text-foreground">
            {isBookingSuccessPage
              ? t("booking_not_found", { defaultValue: "Randevu bulunamadı" })
              : t("page_doesnt_exist")}
          </h1>
          {isSubpage ? (
            <p className="type-body mt-3 text-muted-foreground">{t("check_spelling_mistakes_or_go_back")}</p>
          ) : IS_RONDEVU ? (
            <a
              target="_blank"
              href={url}
              className="type-body mt-3 inline-block text-muted-foreground hover:text-foreground"
              rel="noreferrer">
              {t(`404_the_${pageType.toLowerCase()}`)}{" "}
              {username ? (
                <>
                  <strong className="font-medium text-foreground">{username}</strong>
                  {` ${t("is_still_available")} `}
                  <span className="underline underline-offset-4">{t("register_now")}</span>.
                </>
              ) : null}
            </a>
          ) : (
            <p className="type-body mt-3 text-muted-foreground">
              {t(`404_the_${pageType.toLowerCase()}`)}{" "}
              {username ? (
                <>
                  <strong className="font-medium text-foreground">{username}</strong>{" "}
                  {t("is_still_available")}
                </>
              ) : null}
            </p>
          )}
        </Reveal>

        <Reveal delay={0.08} className="mt-10 space-y-6">
          {!isSubpage && IS_RONDEVU && (
            <div className="rounded-2xl border border-foreground/20 bg-card p-4 shadow-[var(--elev-sm)]">
              <a
                href={url}
                target="_blank"
                className="tactile relative flex items-center gap-4 rounded-xl p-2"
                rel="noreferrer">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
                  <Icon name="check" className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="type-callout font-medium text-foreground">
                    {t("register")} <strong>{username}</strong>
                  </h3>
                  <p className="type-footnote text-muted-foreground">
                    {t(`404_claim_entity_${pageType.toLowerCase()}`)}
                  </p>
                </div>
                <Icon
                  name="chevron-right"
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </a>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--elev-sm)]">
            <div className="border-border border-b px-5 py-3">
              <h2 className="type-caption font-medium text-muted-foreground">{t("popular_pages")}</h2>
            </div>
            <ul role="list" className="divide-y divide-border">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="tactile flex items-center gap-4 px-5 py-4 transition-colors hover:bg-foreground/[0.03]">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                      <Icon name={link.icon} className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="type-callout font-medium text-foreground">{link.title}</h3>
                      <p className="type-footnote text-muted-foreground">{link.description}</p>
                    </div>
                    <Icon
                      name="chevron-right"
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-center pt-2">
            <Button href="/" color="primary">
              {t("or_go_back_home")}
            </Button>
          </div>
        </Reveal>
      </main>
    </div>
  );
}
