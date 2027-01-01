import publicProcedure from "../../procedures/publicProcedure";
import { router } from "../../trpc";
import { ZCheckCustomerNoShowStatusInputSchema } from "./checkCustomerNoShowStatus.schema";
import { ZUserEmailVerificationRequiredSchema } from "./checkIfUserEmailVerificationRequired.schema";
import { ZGetPublicReviewsInputSchema } from "./getPublicReviews.schema";
import { ZGetReviewLinkContextInputSchema } from "./getReviewLinkContext.schema";
import { ZMarkHostAsNoShowInputSchema } from "./markHostAsNoShow.schema";
import { event } from "./procedures/event";
import { ZSubmitPublicReviewInputSchema } from "./submitPublicReview.schema";
import { ZSubmitRatingInputSchema } from "./submitRating.schema";

// things that unauthenticated users can query about themselves
export const publicViewerRouter = router({
  countryCode: publicProcedure.query(async (opts) => {
    const { default: handler } = await import("./countryCode.handler");
    return handler(opts);
  }),
  submitRating: publicProcedure.input(ZSubmitRatingInputSchema).mutation(async (opts) => {
    const { default: handler } = await import("./submitRating.handler");
    return handler(opts);
  }),
  markHostAsNoShow: publicProcedure.input(ZMarkHostAsNoShowInputSchema).mutation(async (opts) => {
    const { default: handler } = await import("./markHostAsNoShow.handler");
    return handler(opts);
  }),
  event,

  checkIfUserEmailVerificationRequired: publicProcedure
    .input(ZUserEmailVerificationRequiredSchema)
    .query(async (opts) => {
      const { default: handler } = await import("./checkIfUserEmailVerificationRequired.handler");
      return handler(opts);
    }),
  getPlanContact: publicProcedure.query(async () => {
    const { default: handler } = await import("./getPlanContact.handler");
    return handler();
  }),
  getPublicReviews: publicProcedure.input(ZGetPublicReviewsInputSchema).query(async (opts) => {
    const { default: handler } = await import("./getPublicReviews.handler");
    return handler(opts);
  }),
  getReviewLinkContext: publicProcedure.input(ZGetReviewLinkContextInputSchema).query(async (opts) => {
    const { default: handler } = await import("./getReviewLinkContext.handler");
    return handler(opts);
  }),
  submitPublicReview: publicProcedure.input(ZSubmitPublicReviewInputSchema).mutation(async (opts) => {
    const { default: handler } = await import("./submitPublicReview.handler");
    return handler(opts);
  }),
  checkCustomerNoShowStatus: publicProcedure
    .input(ZCheckCustomerNoShowStatusInputSchema)
    .query(async (opts) => {
      const { default: handler } = await import("./checkCustomerNoShowStatus.handler");
      return handler(opts);
    }),
});
