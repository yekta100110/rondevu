import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getLocale } from "@rondevu/features/auth/lib/getLocale";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { loadTranslations } from "@rondevu/i18n/server";
import { IconSprites } from "@rondevu/ui/components/icon";
import { dir } from "i18next";
import { cookies, headers } from "next/headers";
import Script from "next/script";
import type React from "react";

import "../styles/globals.css";
import process from "node:process";
import classNames from "@rondevu/ui/classNames";
import { AppRouterI18nProvider } from "./AppRouterI18nProvider";
import { Providers } from "./providers";
import { SpeculationRules } from "./SpeculationRules";

export const viewport = {
  width: "device-width",
  initialScale: 1.0,
  viewportFit: "cover",
  themeColor: "#09090b",
};

export const metadata = {
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    other: [
      {
        rel: "mask-icon",
        url: "/safari-pinned-tab.svg",
        color: "#0B0B0D",
      },
    ],
  },
  manifest: "/site.webmanifest",
  other: {
    "msapplication-TileColor": "#0B0B0D",
  },
  twitter: {
    site: "@rondevu",
    creator: "@rondevu",
    card: "summary_large_image",
  },
};

const TURKISH_MARKETING_PATHS = new Set(["/", "/pricing", "/plan-bilgi", "/privacy", "/tos"]);

const resolveRouteLocale = async (h: Awaited<ReturnType<typeof headers>>): Promise<string> => {
  const rawPathname = h.get("x-pathname");
  const normalizedPathname = rawPathname ? rawPathname.replace(/\/+$/, "") || "/" : null;

  if (normalizedPathname === "/en" || normalizedPathname?.startsWith("/en/")) {
    return "en";
  }

  if (normalizedPathname && TURKISH_MARKETING_PATHS.has(normalizedPathname)) {
    return "tr";
  }

  return (await getLocale(buildLegacyRequest(h, await cookies()))) ?? "tr";
};

const getInitialProps = async () => {
  const h = await headers();
  const isEmbed = h.get("x-isEmbed") === "true";
  const embedColorScheme = h.get("x-embedColorScheme");
  const newLocale = await resolveRouteLocale(h);
  const direction = dir(newLocale) ?? "ltr";

  return {
    isEmbed,
    embedColorScheme,
    locale: newLocale,
    direction,
  };
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const nonce = h.get("x-csp-nonce") ?? "";

  const country = h.get("cf-ipcountry") || h.get("x-vercel-ip-country") || "Unknown";

  const { locale, direction, isEmbed, embedColorScheme } = await getInitialProps();

  let isLoggedIn = false;
  try {
    const session = await getServerSession({ req: buildLegacyRequest(h, await cookies()) });
    isLoggedIn = !!session?.user?.id;
  } catch {
    isLoggedIn = false;
  }

  const ns = "common";
  const translations = await loadTranslations(locale, ns);

  return (
    <html
      className={classNames(embedColorScheme === "light" ? "light" : "dark", "bg-default antialiased")}
      lang={locale}
      dir={direction}
      style={{ colorScheme: (embedColorScheme as string) || "dark" }}
      suppressHydrationWarning
      data-nextjs-router="app">
      <head nonce={nonce}>
        <style>{`
          :root {
            --font-sans: var(--font-apple-sans);
            --font-display: var(--font-apple-sans);
            --font-heading: var(--font-apple-sans);
            --font-mono: var(--font-apple-mono);
            --font-geist-mono: var(--font-apple-mono);
            font-optical-sizing: auto;
          }
        `}</style>
        <script
          nonce={nonce}
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Fast synchronous theme initialization script respecting embedColorScheme
          dangerouslySetInnerHTML={{
            __html: `(function() {
              try {
                var scheme = ${JSON.stringify(embedColorScheme === "light" ? "light" : "dark")};
                document.documentElement.classList.add(scheme);
                document.documentElement.classList.remove(scheme === "light" ? "dark" : "light");
              } catch (e) {}
            })();`,
          }}
        />
        {process.env.NODE_ENV === "development" && (
          <Script
            src="//unpkg.com/react-grab/dist/index.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
            data-options='{"activationKey":"Meta+c"}'
          />
        )}
      </head>
      <body
        className="bg-default text-emphasis antialiased"
        style={
          isEmbed
            ? {
                background: "transparent",
                // Keep the embed hidden till parent initializes and
                // - gives it the appropriate styles if UI instruction is there.
                // - gives iframe the appropriate height(equal to document height) which can only be known after loading the page once in browser.
                // - Tells iframe which mode it should be in (dark/light) - if there is a a UI instruction for that
                visibility: "hidden",
                // This in addition to visibility: hidden is to ensure that elements with specific opacity set are not visible
                opacity: 0,
              }
            : {
                visibility: "visible",
                opacity: 1,
              }
        }>
        <IconSprites />
        {isLoggedIn && (
          <SpeculationRules
            // URLs In Navigation
            prerenderPathsOnHover={["/event-types", "/availability", "/bookings/upcoming", "/teams", "/apps"]}
          />
        )}

        <Providers isEmbed={isEmbed} nonce={nonce} country={country}>
          <AppRouterI18nProvider translations={translations} locale={locale} ns={ns}>
            {children}
          </AppRouterI18nProvider>
        </Providers>
      </body>
    </html>
  );
}
