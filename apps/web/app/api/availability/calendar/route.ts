import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { isSameOriginRequest } from "@lib/server/isSameOriginRequest";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import {
  getCalendarCredentials,
  getConnectedCalendars,
} from "@rondevu/features/calendars/lib/CalendarManager";
import { SelectedCalendarRepository } from "@rondevu/features/selectedCalendar/repositories/SelectedCalendarRepository";
import { UserRepository } from "@rondevu/features/users/repositories/UserRepository";
import { HttpError } from "@rondevu/lib/http-error";
import notEmpty from "@rondevu/lib/notEmpty";
import prisma from "@rondevu/prisma";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const selectedCalendarSelectSchema = z.object({
  integration: z.string(),
  externalId: z.string(),
  credentialId: z.coerce.number(),
  delegationCredentialId: z.string().nullish().default(null),
  eventTypeId: z.coerce.number().nullish(),
});

async function authMiddleware() {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });

  if (!session?.user?.id) {
    throw new HttpError({ statusCode: 401, message: "Not authenticated" });
  }

  const userRepo = new UserRepository(prisma);
  const userWithCredentials = await userRepo.findUserWithCredentials({
    id: session.user.id,
  });

  if (!userWithCredentials) {
    throw new HttpError({ statusCode: 401, message: "Not authenticated" });
  }

  return userWithCredentials;
}

// TODO: It doesn't seem to be used from within the app. It is possible that someone outside rOndevu is using this GET endpoint
async function getHandler() {
  const user = await authMiddleware();

  const selectedCalendarIds = await SelectedCalendarRepository.findMany({
    where: { userId: user.id },
    select: { externalId: true },
  });
  // get user's credentials + their connected integrations
  const calendarCredentials = getCalendarCredentials(user.credentials);
  // get all the connected integrations' calendars (from third party)
  const { connectedCalendars } = await getConnectedCalendars(
    calendarCredentials,
    user.userLevelSelectedCalendars
  );

  const calendars = connectedCalendars.flatMap((c) => c.calendars).filter(notEmpty);
  const selectableCalendars = calendars.map((cal) => {
    return { selected: selectedCalendarIds.findIndex((s) => s.externalId === cal.externalId) > -1, ...cal };
  });

  return NextResponse.json(selectableCalendars);
}

async function assertCalendarMutationAccess(
  req: NextRequest,
  userId: number,
  refs: {
    credentialId?: number;
    delegationCredentialId?: string | null;
    eventTypeId?: number | null;
  }
) {
  if (!isSameOriginRequest(req)) {
    throw new HttpError({ statusCode: 403, message: "Invalid request origin" });
  }

  const hasAccess = await getBillingService().hasAccess(userId);
  if (!hasAccess) {
    throw new HttpError({ statusCode: 403, message: "billing_access_required" });
  }

  if (typeof refs.credentialId === "number") {
    const credential = await prisma.credential.findFirst({
      where: {
        id: refs.credentialId,
        OR: [{ userId }, { team: { members: { some: { userId, accepted: true } } } }],
      },
      select: { id: true },
    });
    if (!credential) {
      throw new HttpError({ statusCode: 403, message: "Forbidden credential" });
    }
  }

  if (refs.delegationCredentialId) {
    const delegation = await prisma.delegationCredential.findFirst({
      where: {
        id: refs.delegationCredentialId,
        organization: { members: { some: { userId, accepted: true } } },
      },
      select: { id: true },
    });
    if (!delegation) {
      throw new HttpError({ statusCode: 403, message: "Forbidden delegation credential" });
    }
  }

  if (typeof refs.eventTypeId === "number") {
    const eventType = await prisma.eventType.findFirst({
      where: {
        id: refs.eventTypeId,
        OR: [
          { userId },
          { users: { some: { id: userId } } },
          { team: { members: { some: { userId, accepted: true } } } },
        ],
      },
      select: { id: true },
    });
    if (!eventType) {
      throw new HttpError({ statusCode: 403, message: "Forbidden event type" });
    }
  }
}

async function postHandler(req: NextRequest) {
  const user = await authMiddleware();

  const body = await req.json();
  const { integration, externalId, credentialId, eventTypeId, delegationCredentialId } =
    selectedCalendarSelectSchema.parse(body);

  await assertCalendarMutationAccess(req, user.id, {
    credentialId,
    delegationCredentialId,
    eventTypeId,
  });

  await SelectedCalendarRepository.upsert({
    userId: user.id,
    integration,
    externalId,
    credentialId,
    delegationCredentialId,
    eventTypeId: eventTypeId ?? null,
  });

  return NextResponse.json({ message: "Calendar Selection Saved" });
}

async function deleteHandler(req: NextRequest) {
  const user = await authMiddleware();
  const searchParams = Object.fromEntries(req.nextUrl.searchParams.entries());

  const { integration, externalId, credentialId, delegationCredentialId, eventTypeId } =
    selectedCalendarSelectSchema.parse(searchParams);

  await assertCalendarMutationAccess(req, user.id, {
    credentialId,
    delegationCredentialId,
    eventTypeId,
  });

  await SelectedCalendarRepository.delete({
    where: {
      userId: user.id,
      externalId,
      integration,
      eventTypeId: eventTypeId ?? null,
    },
  });

  return NextResponse.json({ message: "Calendar Selection Saved" });
}

export const POST = defaultResponderForAppDir(postHandler);
export const DELETE = defaultResponderForAppDir(deleteHandler);
export const GET = defaultResponderForAppDir(getHandler);
