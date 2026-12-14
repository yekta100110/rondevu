import { WEBAPP_URL } from "@rondevu/lib/constants";
import { sanitizeTimezone } from "@rondevu/lib/dayjs";
import type { Prisma } from "@rondevu/prisma/client";
import { CreationSource, RedirectType } from "@rondevu/prisma/enums";
import { UserSchema } from "@rondevu/prisma/zod/modelSchema/UserSchema";
import { authedAdminProcedure } from "@rondevu/trpc/server/procedures/authedProcedure";
import { router } from "@rondevu/trpc/server/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export type UserAdminRouter = typeof userAdminRouter;
export type UserAdminRouterOutputs = inferRouterOutputs<UserAdminRouter>;

const userIdSchema = z.object({ userId: z.coerce.number() });

const listUsersInputSchema = z
  .object({
    limit: z.number().int().min(1).max(100).default(50),
    cursor: z.number().int().positive().optional(),
  })
  .optional();

const adminUserListSelect = {
  id: true,
  username: true,
  email: true,
  name: true,
  timeZone: true,
  weekStart: true,
  theme: true,
  defaultScheduleId: true,
  locale: true,
  timeFormat: true,
  allowDynamicBooking: true,
  identityProvider: true,
  role: true,
  createdDate: true,
  locked: true,
} satisfies Prisma.UserSelect;

const adminUserDetailSelect = {
  ...adminUserListSelect,
  bio: true,
  avatarUrl: true,
  movedToProfileId: true,
} satisfies Prisma.UserSelect;

const userBodySchema = UserSchema.pick({
  name: true,
  email: true,
  username: true,
  bio: true,
  timeZone: true,
  weekStart: true,
  theme: true,
  defaultScheduleId: true,
  locale: true,
  timeFormat: true,
  allowDynamicBooking: true,
  identityProvider: true,
  role: true,
  avatarUrl: true,
});

const authedAdminProcedureWithRequestedUser = authedAdminProcedure.use(async ({ ctx, next, getRawInput }) => {
  const { prisma } = ctx;
  const parsed = userIdSchema.safeParse(await getRawInput());
  if (!parsed.success) throw new TRPCError({ code: "BAD_REQUEST", message: "User id is required" });
  const { userId: id } = parsed.data;
  const user = await prisma.user.findUnique({ where: { id }, select: adminUserDetailSelect });
  if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  return next({
    ctx: {
      user: ctx.user,
      requestedUser: user,
    },
  });
});

export const userAdminRouter = router({
  get: authedAdminProcedureWithRequestedUser.input(userIdSchema).query(async ({ ctx }) => {
    const { requestedUser } = ctx;
    return { user: requestedUser };
  }),
  list: authedAdminProcedure.input(listUsersInputSchema).query(async ({ ctx, input }) => {
    const { prisma } = ctx;
    const limit = input?.limit ?? 50;
    const cursor = input?.cursor;

    const rows = await prisma.user.findMany({
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: { id: "asc" },
      select: adminUserListSelect,
    });

    let nextCursor: number | undefined;
    if (rows.length > limit) {
      const nextItem = rows.pop();
      nextCursor = nextItem?.id;
    }

    return {
      items: rows,
      nextCursor,
    };
  }),
  add: authedAdminProcedure.input(userBodySchema).mutation(async ({ ctx, input }) => {
    const { prisma } = ctx;
    const safeTimezone = sanitizeTimezone(input.timeZone);
    const created = await prisma.user.create({
      data: {
        ...input,
        timeZone: safeTimezone,
        creationSource: CreationSource.WEBAPP,
        schedules: {
          create: {
            name: "Çalışma saatleri",
            timeZone: safeTimezone,
            availability: {
              createMany: {
                data: [
                  {
                    days: [1, 2, 3, 4, 5],
                    startTime: new Date("1970-01-01T09:00:00Z"),
                    endTime: new Date("1970-01-01T17:00:00Z"),
                  },
                ],
              },
            },
          },
        },
      },
      select: {
        ...adminUserDetailSelect,
        schedules: {
          select: {
            id: true,
          },
          take: 1,
        },
      },
    });

    const defaultScheduleId = created.schedules?.[0]?.id ?? created.defaultScheduleId;
    if (created.schedules?.[0]?.id) {
      await prisma.user.update({
        where: { id: created.id },
        data: { defaultScheduleId: created.schedules[0].id },
        select: { id: true },
      });
    }

    const { schedules: _schedules, ...user } = created;
    return {
      user: { ...user, defaultScheduleId },
      message: `User with id: ${user.id} added successfully`,
    };
  }),
  update: authedAdminProcedureWithRequestedUser
    .input(userBodySchema.partial())
    .mutation(async ({ ctx, input }) => {
      const { prisma, requestedUser } = ctx;
      if (input.timeZone !== undefined) {
        input.timeZone = sanitizeTimezone(input.timeZone);
      }

      const user = await prisma.$transaction(async (tx) => {
        const userInternal = await tx.user.update({
          where: { id: requestedUser.id },
          data: input,
          select: adminUserDetailSelect,
        });

        if (requestedUser.movedToProfileId && input.username) {
          const profile = await tx.profile.update({
            where: {
              id: requestedUser.movedToProfileId,
            },
            data: {
              username: input.username,
            },
            select: {
              organizationId: true,
            },
          });

          if (requestedUser.username && profile.organizationId) {
            const data = await tx.team.findUnique({
              where: {
                id: profile.organizationId,
              },
              select: {
                slug: true,
              },
            });

            if (!data?.slug) {
              throw new Error("Team has no attached slug.");
            }

            const orgUrlPrefix = WEBAPP_URL;
            const toUrl = `${orgUrlPrefix}/${input.username}`;

            await tx.tempOrgRedirect.updateMany({
              where: {
                type: RedirectType.User,
                from: requestedUser.username,
              },
              data: {
                toUrl,
              },
            });
          }

          return userInternal;
        }

        if (input.username) {
          await tx.profile.updateMany({
            where: {
              userId: requestedUser.id,
            },
            data: {
              username: input.username,
            },
          });
        }

        return userInternal;
      });
      return { user, message: `User with id: ${user.id} updated successfully` };
    }),
  delete: authedAdminProcedureWithRequestedUser.input(userIdSchema).mutation(async ({ ctx }) => {
    const { prisma, requestedUser } = ctx;
    await prisma.user.delete({ where: { id: requestedUser.id } });
    return { message: `User with id: ${requestedUser.id} deleted successfully` };
  }),
});
