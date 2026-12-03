import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { PermissionCheckService } from "@rondevu/features/team-rbac/services/PermissionCheckService";
import { prisma } from "@rondevu/prisma";
import { MembershipRole } from "@rondevu/prisma/enums";
import { eventTypesRouter } from "@rondevu/trpc/server/routers/viewer/eventTypes/_router";
import { EventTypeWebWrapper } from "@rondevu/web/modules/event-types/components/EventTypeWebWrapper";
import { createRouterCaller, getTRPCContext } from "app/_trpc/context";
import type { PageProps, ReadonlyHeaders, ReadonlyRequestCookies } from "app/_types";
import { _generateMetadata } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

const querySchema = z.object({
  type: z
    .string()
    .refine((val) => !Number.isNaN(Number(val)), {
      message: "event-type id must be a string that can be cast to a number",
    })
    .transform((val) => Number(val)),
});

export const generateMetadata = async () => {
  return await _generateMetadata(
    (t) => `${t("event_type")}`,
    () => "",
    undefined,
    undefined,
    "/event-types"
  );
};

const getEventType = async (
  eventTypeId: number,
  reqHeaders: ReadonlyHeaders,
  reqCookies: ReadonlyRequestCookies
) => {
  const caller = await createRouterCaller(eventTypesRouter, await getTRPCContext(reqHeaders, reqCookies));
  return await caller.get({ id: eventTypeId });
};

const ServerPage = async ({ params }: PageProps) => {
  await requirePaidAccess();
  const _headers = await headers();
  const _cookies = await cookies();
  const session = await getServerSession({ req: buildLegacyRequest(_headers, _cookies) });
  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  const parsed = querySchema.safeParse(await params);
  if (!parsed.success) {
    throw new Error("Invalid Event Type id");
  }
  const eventTypeId = parsed.data.type;

  const data = await getEventType(eventTypeId, _headers, _cookies);
  if (!data?.eventType) {
    throw new Error("This event type does not exist");
  }

  let canManage = true;
  if (data.eventType.teamId) {
    const permissionCheckService = new PermissionCheckService(prisma);
    canManage = await permissionCheckService.checkPermission({
      userId: session.user.id,
      teamId: data.eventType.teamId,
      permission: "eventType.update",
      fallbackRoles: [MembershipRole.ADMIN, MembershipRole.OWNER],
    });
  }

  const permissions = {
    eventTypes: {
      canRead: true,
      canCreate: canManage,
      canUpdate: canManage,
      canDelete: canManage,
    },
  };

  return <EventTypeWebWrapper data={data} id={eventTypeId} permissions={permissions} />;
};

export default ServerPage;
