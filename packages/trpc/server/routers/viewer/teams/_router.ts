import authedProcedure, { authedProcedureWithoutPaywall } from "../../../procedures/authedProcedure";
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
} from "./teams.schema";

const loadTeamService = async () => {
  const { getTeamService } = await import("@rondevu/features/teams/di/TeamService.container");
  return getTeamService();
};

export const teamsRouter = router({
  get: authedProcedure.input(ZTeamGetSchema).query(async ({ ctx, input }) =>
    (await loadTeamService()).getOverview(ctx.user.id, input?.teamId)
  ),

  pendingInvites: authedProcedureWithoutPaywall.query(async ({ ctx }) =>
    (await loadTeamService()).listPendingInvites(ctx.user.id)
  ),

  create: authedProcedure.input(ZTeamCreateSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).create(ctx.user.id, input)
  ),

  update: authedProcedure.input(ZTeamUpdateSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).update(ctx.user.id, input)
  ),

  addManagedStaff: authedProcedure.input(ZAddManagedStaffSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).addManagedStaff(ctx.user.id, input)
  ),

  updateStaff: authedProcedure.input(ZUpdateStaffSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).updateStaff(ctx.user.id, input)
  ),

  removeStaff: authedProcedure.input(ZRemoveStaffSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).removeStaff(ctx.user.id, input)
  ),

  inviteMember: authedProcedure.input(ZInviteMemberSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).inviteMember(ctx.user.id, input)
  ),

  acceptInvite: authedProcedureWithoutPaywall.input(ZAcceptInviteSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).acceptInvite(ctx.user.id, input)
  ),

  convertStaffToInvite: authedProcedure.input(ZConvertStaffToInviteSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).convertStaffToInvite(ctx.user.id, input)
  ),

  setStaffServices: authedProcedure.input(ZSetStaffServicesSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).setStaffServices(ctx.user.id, input)
  ),

  createTeamService: authedProcedure.input(ZCreateTeamServiceSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).createService(ctx.user.id, input)
  ),

  updateTeamService: authedProcedure.input(ZUpdateTeamServiceSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).updateService(ctx.user.id, input)
  ),

  deleteTeamService: authedProcedure.input(ZDeleteTeamServiceSchema).mutation(async ({ ctx, input }) =>
    (await loadTeamService()).deleteService(ctx.user.id, input)
  ),
});
