import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import { getTeamPermissionService } from "@rondevu/features/team-rbac/di/TeamPermissionService.container";
import {
  assignableStaffRoleSchema,
  teamPermissionOverridesSchema,
  toMembershipRole,
} from "@rondevu/features/team-rbac/lib/permissions";
import { getTeamBookingConfigService } from "@rondevu/features/team-rbac/services/TeamBookingConfigService";
import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import authedProcedure, { authedProcedureWithoutPaywall } from "../../../procedures/authedProcedure";
import publicProcedure from "../../../procedures/publicProcedure";
import { router } from "../../../trpc";
import {
  ZAcceptInviteSchema,
  ZAddManagedStaffSchema,
  ZConvertStaffToInviteSchema,
  ZCreateTeamServiceSchema,
  ZDeleteTeamServiceSchema,
  ZInviteMemberSchema,
  ZRemoveStaffSchema,
  ZSetStaffServicesSchema,
  ZTeamCreateSchema,
  ZTeamGetSchema,
  ZTeamUpdateSchema,
  ZUpdateStaffSchema,
  ZUpdateTeamServiceSchema,
} from "../teams/teams.schema";

const loadTeamService = async () => {
  const { getTeamService } = await import("@rondevu/features/teams/di/TeamService.container");
  return getTeamService();
};

const ZInviteMemberRbacSchema = ZInviteMemberSchema.extend({
  staffRole: assignableStaffRoleSchema.optional(),
  permissionOverrides: teamPermissionOverridesSchema.optional(),
});

const ZAddManagedStaffRbacSchema = ZAddManagedStaffSchema.extend({
  staffRole: assignableStaffRoleSchema.optional(),
  permissionOverrides: teamPermissionOverridesSchema.optional(),
});

const ZUpdateStaffRbacSchema = ZUpdateStaffSchema.extend({
  staffRole: assignableStaffRoleSchema.optional(),
  permissionOverrides: teamPermissionOverridesSchema.nullable().optional(),
});

const ZUpdateStaffPermissionsSchema = z.object({
  teamId: z.number().int().positive(),
  staffId: z.number().int().positive(),
  staffRole: assignableStaffRoleSchema.optional(),
  permissionOverrides: teamPermissionOverridesSchema.nullable().optional(),
});

const ZTeamUpdateRbacSchema = ZTeamUpdateSchema.extend({
  allowAnyStaff: z.boolean().optional(),
});

const ZPublicTeamBookingConfigSchema = z.object({
  teamId: z.number().int().positive(),
});

export const teamsRbacRouter = router({
  get: authedProcedure.input(ZTeamGetSchema).query(async ({ ctx, input }) => {
    const teamService = await loadTeamService();
    const overview = await teamService.getOverview(ctx.user.id, input?.teamId);
    if (!overview) return null;

    const permService = getTeamPermissionService();
    const bookingConfigService = getTeamBookingConfigService();
    const [rbacMap, viewerAccess, allowAnyStaff] = await Promise.all([
      permService.getTeamMembersRbacMap(overview.team.id),
      permService.resolveTeamAccessForUser(ctx.user.id, overview.team.id),
      bookingConfigService.getAllowAnyStaff(overview.team.id),
    ]);

    return {
      ...overview,
      team: {
        ...overview.team,
        allowAnyStaff,
      },
      viewerStaffRole: viewerAccess?.staffRole ?? overview.viewerRole,
      viewerPermissions: viewerAccess?.permissions ?? null,
      staff: overview.staff.map((member) => {
        const rbac = rbacMap.get(member.id);
        return {
          ...member,
          staffRole: rbac?.staffRole ?? (member.role === "MEMBER" ? "STAFF" : member.role),
          permissions: rbac?.permissions ?? null,
          permissionOverrides: rbac?.permissionOverrides ?? {},
        };
      }),
    };
  }),

  publicBookingConfig: publicProcedure
    .input(ZPublicTeamBookingConfigSchema)
    .query(async ({ input }) => getTeamBookingConfigService().getPublicBookingConfig(input.teamId)),

  myPermissions: authedProcedureWithoutPaywall.query(async ({ ctx }) => {
    const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
    const permService = getTeamPermissionService();
    const [active, teams, entitlement] = await Promise.all([
      permService.resolveActiveWorkspaceAccess(ctx.user.id, workspacePref),
      permService.resolveAllTeamAccessForUser(ctx.user.id),
      getBillingService().getTeamCreationEntitlement(ctx.user.id),
    ]);
    return {
      active,
      teams,
      teamCreation: entitlement,
    };
  }),

  pendingInvites: authedProcedureWithoutPaywall.query(async ({ ctx }) =>
    (await loadTeamService()).listPendingInvites(ctx.user.id)
  ),

  create: authedProcedure.input(ZTeamCreateSchema).mutation(async ({ ctx, input }) => {
    await getBillingService().assertCanCreateTeam(ctx.user.id);
    return (await loadTeamService()).create(ctx.user.id, input);
  }),

  update: authedProcedure.input(ZTeamUpdateRbacSchema).mutation(async ({ ctx, input }) => {
    const { allowAnyStaff, ...baseInput } = input;
    const hasBaseUpdate =
      baseInput.name !== undefined ||
      baseInput.slug !== undefined ||
      baseInput.bio !== undefined ||
      baseInput.logo !== undefined ||
      baseInput.bookingOrder !== undefined;

    let result: { id: number; slug: string | null } | null = null;
    if (hasBaseUpdate) {
      result = await (await loadTeamService()).update(ctx.user.id, baseInput);
    }
    if (allowAnyStaff !== undefined) {
      result = await getTeamBookingConfigService().updateAllowAnyStaff(
        ctx.user.id,
        input.teamId,
        allowAnyStaff
      );
    }
    return result ?? { id: input.teamId, slug: null };
  }),

  addManagedStaff: authedProcedure.input(ZAddManagedStaffRbacSchema).mutation(async ({ ctx, input }) => {
    const { staffRole, permissionOverrides, ...baseInput } = input;
    const created = await (await loadTeamService()).addManagedStaff(ctx.user.id, baseInput);
    if (staffRole !== undefined || permissionOverrides !== undefined) {
      await getTeamPermissionService().setMemberRoleAndPermissions(ctx.user.id, {
        teamId: input.teamId,
        staffId: created.id,
        staffRole: staffRole === "ADMIN" ? "STAFF" : staffRole,
        permissionOverrides,
      });
    }
    return created;
  }),

  updateStaff: authedProcedure.input(ZUpdateStaffRbacSchema).mutation(async ({ ctx, input }) => {
    const { staffRole, permissionOverrides, ...baseInput } = input;
    const mappedRole = staffRole !== undefined ? toMembershipRole(staffRole) : baseInput.role;

    const hasProfileOrRoleUpdate =
      baseInput.name !== undefined ||
      baseInput.title !== undefined ||
      baseInput.avatar !== undefined ||
      baseInput.workingHours !== undefined ||
      mappedRole !== undefined;

    if (hasProfileOrRoleUpdate) {
      await (await loadTeamService()).updateStaff(ctx.user.id, {
        ...baseInput,
        role: mappedRole,
      });
    }

    if (staffRole !== undefined || permissionOverrides !== undefined) {
      await getTeamPermissionService().setMemberRoleAndPermissions(ctx.user.id, {
        teamId: input.teamId,
        staffId: input.staffId,
        staffRole,
        permissionOverrides,
      });
    }

    return { id: input.staffId };
  }),

  updateStaffPermissions: authedProcedure
    .input(ZUpdateStaffPermissionsSchema)
    .mutation(async ({ ctx, input }) =>
      getTeamPermissionService().setMemberRoleAndPermissions(ctx.user.id, input)
    ),

  removeStaff: authedProcedure
    .input(ZRemoveStaffSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).removeStaff(ctx.user.id, input)),

  inviteMember: authedProcedure.input(ZInviteMemberRbacSchema).mutation(async ({ ctx, input }) => {
    const { staffRole, permissionOverrides, ...baseInput } = input;
    const membershipRole = staffRole !== undefined ? toMembershipRole(staffRole) : baseInput.role;

    const invited = await (await loadTeamService()).inviteMember(ctx.user.id, {
      ...baseInput,
      role: membershipRole,
    });

    if (staffRole !== undefined || permissionOverrides !== undefined) {
      await getTeamPermissionService().setMemberRoleAndPermissions(ctx.user.id, {
        teamId: input.teamId,
        staffId: invited.id,
        staffRole,
        permissionOverrides,
      });
    }

    return invited;
  }),

  acceptInvite: authedProcedureWithoutPaywall
    .input(ZAcceptInviteSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).acceptInvite(ctx.user.id, input)),

  convertStaffToInvite: authedProcedure
    .input(ZConvertStaffToInviteSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).convertStaffToInvite(ctx.user.id, input)),

  setStaffServices: authedProcedure
    .input(ZSetStaffServicesSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).setStaffServices(ctx.user.id, input)),

  createTeamService: authedProcedure
    .input(ZCreateTeamServiceSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).createService(ctx.user.id, input)),

  updateTeamService: authedProcedure
    .input(ZUpdateTeamServiceSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).updateService(ctx.user.id, input)),

  deleteTeamService: authedProcedure
    .input(ZDeleteTeamServiceSchema)
    .mutation(async ({ ctx, input }) => (await loadTeamService()).deleteService(ctx.user.id, input)),

  dailySchedule: authedProcedure
    .input(
      z.object({
        teamId: z.number().int().positive().optional(),
        dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
    )
    .query(async ({ ctx, input }) => {
      const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
      const resolvedTeamId =
        input.teamId ??
        (workspacePref?.mode === "team" && workspacePref.teamId ? workspacePref.teamId : undefined);
      try {
        return await getVoiceConfirmationService().getTeamDailySchedule({
          userId: ctx.user.id,
          teamId: resolvedTeamId,
          dateKey: input.dateKey,
          viewerTimeZone: ctx.user.timeZone,
        });
      } catch (err) {
        if (err instanceof ErrorWithCode) {
          throw new TRPCError({
            code: err.code === ErrorCode.Forbidden ? "FORBIDDEN" : "BAD_REQUEST",
            message: err.message,
          });
        }
        throw err;
      }
    }),
});
