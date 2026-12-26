"use client";

import { Spinner } from "@coss/ui/components/spinner";
import { cn } from "@coss/ui/lib/utils";
import { BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { useState } from "react";
import { Toaster } from "sonner";
import { OpenSlotAnnouncementCard } from "../components/OpenSlotAnnouncementCard";
import { WaitlistJoinSheet } from "../components/WaitlistJoinSheet";

interface PublicAnnouncementViewProps {
  token: string;
}

export function PublicAnnouncementView({ token }: PublicAnnouncementViewProps) {
  const { t } = useLocale();
  const [waitlistOpen, setWaitlistOpen] = useState(false);

  const query = trpc.viewer.waitlist.getPublicAnnouncement.useQuery(
    { token },
    { enabled: Boolean(token), retry: false }
  );

  const data = query.data;
  const announcement = data?.announcement ?? null;
  const isAvailable = data?.status === "ANNOUNCED" && announcement !== null;

  return (
    <div className={cn("min-h-[100dvh] bg-background text-foreground antialiased", BRAND_SCOPE_CLASS)}>
      <main className="mx-auto flex min-h-[100dvh] max-w-[520px] flex-col justify-between px-4 py-8">
        <header className="flex h-11 items-center gap-2.5">
          {announcement && (
            <>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-xs font-semibold text-foreground">
                {announcement.businessName.slice(0, 2).toUpperCase()}
              </div>
              <span className="type-callout truncate font-semibold text-foreground">
                {announcement.businessName}
              </span>
            </>
          )}
        </header>

        <div className="my-auto py-6">
          {query.isLoading ? (
            <div className="surface-elevated grid justify-items-center rounded-2xl p-8">
              <Spinner className="size-6" />
            </div>
          ) : !announcement || data?.status === "NOT_FOUND" ? (
            <div className="surface-elevated grid gap-3 rounded-2xl p-6 text-center">
              <h1 className="type-title-3 font-semibold text-foreground">{t("offer_invalid_title")}</h1>
              <p className="type-callout text-muted-foreground">{t("offer_invalid_subtitle")}</p>
            </div>
          ) : (
            <OpenSlotAnnouncementCard
              announcement={announcement}
              requirePhoneOtp={data?.requirePhoneOtp ?? true}
              claimed={!isAvailable}
              onNotifySimilar={() => setWaitlistOpen(true)}
            />
          )}
        </div>

        <footer className="py-2 text-center">
          <p className="text-muted-foreground text-xs">{t("book_built_with")}</p>
        </footer>
      </main>

      {announcement && (
        <WaitlistJoinSheet
          open={waitlistOpen}
          onOpenChange={setWaitlistOpen}
          businessName={announcement.businessName}
          ownerUserId={data?.ownerUserId ?? null}
          teamId={data?.teamId ?? null}
          services={[{ id: announcement.eventTypeId, title: announcement.serviceTitle }]}
          initialEventTypeId={announcement.eventTypeId}
          initialStaffUserId={announcement.staffUserId}
          requirePhoneOtp={data?.requirePhoneOtp ?? true}
        />
      )}
      <Toaster position="bottom-center" />
    </div>
  );
}
