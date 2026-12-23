import process from "node:process";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { getRegularBookingService } from "@rondevu/features/bookings/di/RegularBookingService.container";
import { BotDetectionService } from "@rondevu/features/bot-detection";
import { serializeAppliedCoupon } from "@rondevu/features/coupons/lib/couponMath";
import { CouponService } from "@rondevu/features/coupons/services/CouponService";
import { getDashboardHomeService } from "@rondevu/features/dashboard-home/di/DashboardHomeService.container";
import { serializeAppliedLoyalty } from "@rondevu/features/dashboard-home/lib/customerCrmMath";
import { EventTypeRepository } from "@rondevu/features/eventtypes/repositories/eventTypeRepository";
import { FeaturesRepository } from "@rondevu/features/flags/features.repository";
import { getNoShowPolicyService } from "@rondevu/features/noShow/di/NoShowPolicyService.container";
import { serializeAppliedNoShowLoyalty } from "@rondevu/features/noShow/lib/noShowPolicyMath";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { checkCfTurnstileToken } from "@rondevu/lib/server/checkCfTurnstileToken";
import { defaultResponder } from "@rondevu/lib/server/defaultResponder";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import type { TraceContext } from "@rondevu/lib/tracing";
import { prisma } from "@rondevu/prisma";
import { CreationSource } from "@rondevu/prisma/enums";
import type { NextApiRequest } from "next";

async function handler(req: NextApiRequest & { userId?: number; traceContext: TraceContext }) {
  const userIp = getIP(req);

  if (process.env.NEXT_PUBLIC_CLOUDFLARE_USE_TURNSTILE_IN_BOOKER === "1") {
    await checkCfTurnstileToken({
      token: req.body["cfToken"] as string,
      remoteIp: userIp,
    });
  }

  // Check for bot detection using feature flag
  const featuresRepository = new FeaturesRepository(prisma);
  const eventTypeRepository = new EventTypeRepository(prisma);
  const botDetectionService = new BotDetectionService(featuresRepository, eventTypeRepository);

  await botDetectionService.checkBotDetection({
    eventTypeId: req.body.eventTypeId,
    headers: req.headers,
  });

  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `createBooking:${piiHasher.hash(userIp)}`,
  });

  const session = await getServerSession({ req });

  // Validate and resolve couponCode / loyalty discount server-side; strip untrusted client-supplied values.
  const rawMetadata: Record<string, string> = {};
  if (req.body?.metadata && typeof req.body.metadata === "object" && !Array.isArray(req.body.metadata)) {
    for (const [key, value] of Object.entries(req.body.metadata as Record<string, unknown>)) {
      if (typeof value === "string") {
        rawMetadata[key] = value;
      }
    }
  }

  delete rawMetadata.appliedCoupon;
  delete rawMetadata.appliedLoyalty;
  delete rawMetadata.appliedNoShowLoyalty;
  const rawCouponCode = typeof rawMetadata.couponCode === "string" ? rawMetadata.couponCode.trim() : "";
  delete rawMetadata.couponCode;

  const attendeeEmail =
    typeof req.body?.responses?.email === "string"
      ? req.body.responses.email
      : typeof req.body?.email === "string"
        ? req.body.email
        : null;
  const attendeePhone =
    typeof req.body?.responses?.attendeePhoneNumber === "string"
      ? req.body.responses.attendeePhoneNumber
      : typeof req.body?.smsReminderNumber === "string"
        ? req.body.smsReminderNumber
        : null;

  const createBookingRequest = async () => {
    /* To mimic API behavior and comply with types */
    req.body = {
      ...req.body,
      metadata: rawMetadata,
      creationSource: CreationSource.WEBAPP,
    };

    const regularBookingService = getRegularBookingService();
    return regularBookingService.createBooking({
      bookingData: req.body,
      bookingMeta: {
        userId: session?.user?.id || -1,
        hostname: req.headers.host || "",
        forcedSlug: req.headers["x-rondevu-force-slug"] as string | undefined,
        traceContext: req.traceContext,
      },
    });
  };

  if (typeof req.body?.eventTypeId === "number") {
    if (rawCouponCode) {
      const lockKey = `${req.body.eventTypeId}:${rawCouponCode.trim().toUpperCase()}`;
      return CouponService.withCouponLock(lockKey, async () => {
        const couponService = new CouponService(prisma);
        const validation = await couponService.validateCouponForEventType({
          eventTypeId: req.body.eventTypeId,
          code: rawCouponCode,
          attendeeEmail,
          attendeePhone,
        });

        if (!validation.valid) {
          throw new HttpError({ statusCode: 400, message: `coupon_invalid_${validation.reason}` });
        }
        rawMetadata.appliedCoupon = serializeAppliedCoupon(validation.appliedCoupon);
        return createBookingRequest();
      });
    }
    let appliedNoShowLoyalty = null;
    try {
      appliedNoShowLoyalty = await getNoShowPolicyService().resolveLoyaltyDiscountForBooking({
        eventTypeId: req.body.eventTypeId,
        attendeeEmail,
        attendeePhone,
      });
    } catch {
      appliedNoShowLoyalty = null;
    }

    if (appliedNoShowLoyalty) {
      rawMetadata.appliedNoShowLoyalty = serializeAppliedNoShowLoyalty(appliedNoShowLoyalty);
    } else {
      let appliedLoyalty = null;
      try {
        appliedLoyalty = await getDashboardHomeService().resolveLoyaltyDiscountForEventType({
          eventTypeId: req.body.eventTypeId,
          attendeeEmail,
          attendeePhone,
        });
      } catch {
        appliedLoyalty = null;
      }
      if (appliedLoyalty) {
        rawMetadata.appliedLoyalty = JSON.stringify(serializeAppliedLoyalty(appliedLoyalty));
      }
    }
  }

  return createBookingRequest();
}

export default defaultResponder(handler, "/api/book/event");
