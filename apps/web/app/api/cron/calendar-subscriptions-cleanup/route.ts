import { CalendarCacheEventRepository } from "@rondevu/features/calendar-subscription/lib/cache/CalendarCacheEventRepository";
import { CalendarCacheEventService } from "@rondevu/features/calendar-subscription/lib/cache/CalendarCacheEventService";
import { PrismaSelectedSlotRepository } from "@rondevu/features/selectedSlots/repositories/PrismaSelectedSlotRepository";
import { validateCronAuth } from "@rondevu/lib/validateCronAuth";
import { prisma } from "@rondevu/prisma";
import { defaultResponderForAppDir } from "@rondevu/web/app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * Cron webhook
 * Cleanup stale calendar cache and expired selected slots
 *
 * @param request
 * @returns
 */
async function getHandler(request: NextRequest) {
  if (!validateCronAuth(request)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  // instantiate dependencies
  const calendarCacheEventRepository = new CalendarCacheEventRepository(prisma);
  const calendarCacheEventService = new CalendarCacheEventService({
    calendarCacheEventRepository,
  });
  try {
    await calendarCacheEventService.cleanupStaleCache();
    if (typeof prisma?.selectedSlots?.deleteMany === "function") {
      const selectedSlotsRepo = new PrismaSelectedSlotRepository(prisma);
      await selectedSlotsRepo.deleteManyExpiredSlotsAcrossAllEvents({
        currentTimeInUtc: new Date().toISOString(),
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Unknown error";
    console.error(`[calendar-subscriptions-cleanup] ${message}:`, e);
    return NextResponse.json({ message }, { status: 500 });
  }
}

export const GET = defaultResponderForAppDir(getHandler);
