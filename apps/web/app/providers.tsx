"use client";

import { ToastProvider } from "@coss/ui/components/toast";
import useIsBookingPage from "@lib/hooks/useIsBookingPage";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { MotionProvider, StageProvider } from "@rondevu/ui/components/fluid";
import { NotificationSoundHandler } from "@rondevu/web/components/notification-sound-handler";
import { WebPushProvider } from "@rondevu/web/modules/notifications/components/WebPushContext";
import { TrpcProvider } from "app/_trpc/trpc-provider";
import { SessionProvider } from "next-auth/react";
import CacheProvider from "react-inlinesvg/provider";
import { GeoProvider } from "./GeoContext";

type ProvidersProps = {
  isEmbed: boolean;
  children: React.ReactNode;
  nonce: string | undefined;
  country: string;
};

export function Providers({ isEmbed, children, country }: ProvidersProps) {
  const isBookingPage = useIsBookingPage();

  return (
    <GeoProvider country={country}>
      <SessionProvider>
        <TrpcProvider>
          <MotionProvider>
            <TooltipProvider delayDuration={0}>
              <ToastProvider position="bottom-center">
                {!isEmbed && !isBookingPage && <NotificationSoundHandler />}
                {/* @ts-expect-error react-inlinesvg/provider is incompatible with @types/react@18.0.26. Remove when these types are compatible. */}
                <CacheProvider>
                  <WebPushProvider>
                    <StageProvider disabled={isEmbed}>{children}</StageProvider>
                  </WebPushProvider>
                </CacheProvider>
              </ToastProvider>
            </TooltipProvider>
          </MotionProvider>
        </TrpcProvider>
      </SessionProvider>
    </GeoProvider>
  );
}
