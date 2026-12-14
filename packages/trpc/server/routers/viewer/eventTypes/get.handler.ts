import getEventTypeById from "@rondevu/features/eventtypes/lib/getEventTypeById";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import type { PrismaClient } from "@rondevu/prisma";
import { TRPCError } from "@trpc/server";

import type { TrpcSessionUser } from "../../../types";
import type { TGetInputSchema } from "./get.schema";

type GetOptions = {
  ctx: {
    user: NonNullable<TrpcSessionUser>;
    prisma: PrismaClient;
  };
  input: TGetInputSchema;
};

export const getHandler = async ({ ctx, input }: GetOptions) => {
  try {
    return await getEventTypeById({
      currentOrganizationId: ctx.user.profile?.organizationId ?? null,
      eventTypeId: input.id,
      userId: ctx.user.id,
      prisma: ctx.prisma,
      isTrpcCall: true,
      isUserOrganizationAdmin: !!ctx.user?.organization?.isOrgAdmin,
      userLocale: ctx.user.locale,
    });
  } catch (error) {
    if (error instanceof ErrorWithCode && error.code === ErrorCode.NotFound) {
      throw new TRPCError({ code: "NOT_FOUND", message: error.message });
    }
    throw error;
  }
};
