import { authedAdminProcedure } from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";
import { ZAdminAssignFeatureToTeamSchema } from "./assignFeatureToTeam.schema";
import { ZCreateCouponSchema } from "./createCoupon.schema";
import { ZCreateSelfHostedLicenseSchema } from "./createSelfHostedLicenseKey.schema";
import { ZAdminGetTeamsForFeatureSchema } from "./getTeamsForFeature.schema";
import { ZListMembersSchema } from "./listPaginated.schema";
import { ZAdminLockUserAccountSchema } from "./lockUserAccount.schema";
import { ZAdminRemoveTwoFactor } from "./removeTwoFactor.schema";
import { ZAdminPasswordResetSchema } from "./sendPasswordReset.schema";
import { ZSendTestSMSSchema } from "./sendTestSMS.schema";
import { ZSetSMSLockState } from "./setSMSLockState.schema";
import { toggleFeatureFlag } from "./toggleFeatureFlag.procedure";
import { ZAdminUnassignFeatureFromTeamSchema } from "./unassignFeatureFromTeam.schema";
import { ZUpdatePlanContactSchema } from "./updatePlanContact.schema";
import {
  ZPreviewVoiceTwimlSchema,
  ZSendTestVoiceCallSchema,
  ZVerifyVoiceConfigSchema,
} from "./voiceConfirmationTest.handler";
import { watchlistRouter } from "./watchlist/_router";

const NAMESPACE = "admin";

const namespaced = (s: string) => `${NAMESPACE}.${s}`;

export const adminRouter = router({
  listPaginated: authedAdminProcedure.input(ZListMembersSchema).query(async (opts) => {
    const { default: handler } = await import("./listPaginated.handler");
    return handler(opts);
  }),
  sendPasswordReset: authedAdminProcedure.input(ZAdminPasswordResetSchema).mutation(async (opts) => {
    const { default: handler } = await import("./sendPasswordReset.handler");
    return handler(opts);
  }),
  lockUserAccount: authedAdminProcedure.input(ZAdminLockUserAccountSchema).mutation(async (opts) => {
    const { default: handler } = await import("./lockUserAccount.handler");
    return handler(opts);
  }),
  toggleFeatureFlag,
  removeTwoFactor: authedAdminProcedure.input(ZAdminRemoveTwoFactor).mutation(async (opts) => {
    const { default: handler } = await import("./removeTwoFactor.handler");
    return handler(opts);
  }),
  getSMSLockStateTeamsUsers: authedAdminProcedure.query(async (opts) => {
    const { default: handler } = await import("./getSMSLockStateTeamsUsers.handler");
    return handler(opts);
  }),
  getSMSConfig: authedAdminProcedure.query(async (opts) => {
    const { default: handler } = await import("./getSMSConfig.handler");
    return handler(opts);
  }),
  sendTestSMS: authedAdminProcedure.input(ZSendTestSMSSchema).mutation(async (opts) => {
    const { default: handler } = await import("./sendTestSMS.handler");
    return handler(opts);
  }),
  getVoiceConfig: authedAdminProcedure.query(async (opts) => {
    const { getVoiceConfigHandler } = await import("./voiceConfirmationTest.handler");
    return getVoiceConfigHandler(opts);
  }),
  verifyVoiceConfig: authedAdminProcedure.input(ZVerifyVoiceConfigSchema).mutation(async (opts) => {
    const { verifyVoiceConfigHandler } = await import("./voiceConfirmationTest.handler");
    return verifyVoiceConfigHandler(opts);
  }),
  previewVoiceTwiml: authedAdminProcedure.input(ZPreviewVoiceTwimlSchema).query(async (opts) => {
    const { previewVoiceTwimlHandler } = await import("./voiceConfirmationTest.handler");
    return previewVoiceTwimlHandler(opts);
  }),
  sendTestVoiceCall: authedAdminProcedure.input(ZSendTestVoiceCallSchema).mutation(async (opts) => {
    const { sendTestVoiceCallHandler } = await import("./voiceConfirmationTest.handler");
    return sendTestVoiceCallHandler(opts);
  }),
  setSMSLockState: authedAdminProcedure.input(ZSetSMSLockState).mutation(async (opts) => {
    const { default: handler } = await import("./setSMSLockState.handler");
    return handler(opts);
  }),
  createSelfHostedLicense: authedAdminProcedure
    .input(ZCreateSelfHostedLicenseSchema)
    .mutation(async (opts) => {
      const { default: handler } = await import("./createSelfHostedLicenseKey.handler");
      return handler(opts);
    }),
  createCoupon: authedAdminProcedure.input(ZCreateCouponSchema).mutation(async (opts) => {
    const { default: handler } = await import("./createCoupon.handler");
    return handler(opts);
  }),
  getTeamsForFeature: authedAdminProcedure.input(ZAdminGetTeamsForFeatureSchema).query(async (opts) => {
    const { default: handler } = await import("./getTeamsForFeature.handler");
    return handler(opts);
  }),
  assignFeatureToTeam: authedAdminProcedure.input(ZAdminAssignFeatureToTeamSchema).mutation(async (opts) => {
    const { default: handler } = await import("./assignFeatureToTeam.handler");
    return handler(opts);
  }),
  unassignFeatureFromTeam: authedAdminProcedure
    .input(ZAdminUnassignFeatureFromTeamSchema)
    .mutation(async (opts) => {
      const { default: handler } = await import("./unassignFeatureFromTeam.handler");
      return handler(opts);
    }),
  getPlanContact: authedAdminProcedure.query(async (opts) => {
    const { default: handler } = await import("./getPlanContact.handler");
    return handler(opts);
  }),
  updatePlanContact: authedAdminProcedure.input(ZUpdatePlanContactSchema).mutation(async (opts) => {
    const { default: handler } = await import("./updatePlanContact.handler");
    return handler(opts);
  }),
  watchlist: watchlistRouter,
});
