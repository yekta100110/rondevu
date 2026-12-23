import { CouponService } from "@rondevu/features/coupons/services/CouponService";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import { prisma } from "@rondevu/prisma";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const validateCouponInputSchema = z.object({
  eventTypeId: z.number().int().positive(),
  code: z.string().trim().min(1).max(64),
  attendeeEmail: z.string().trim().max(254).optional().nullable(),
  attendeePhone: z.string().trim().max(40).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `api:public-coupons-validate:${piiHasher.hash(getIP(request))}`,
    });
  } catch {
    return NextResponse.json(
      { valid: false, reason: "rate_limited" },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ valid: false, reason: "invalid_json" }, { status: 400 });
  }

  const parsed = validateCouponInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ valid: false, reason: "invalid_input" }, { status: 400 });
  }

  const service = new CouponService(prisma);
  const result = await service.validateCouponForEventType({
    eventTypeId: parsed.data.eventTypeId,
    code: parsed.data.code,
    attendeeEmail: parsed.data.attendeeEmail,
    attendeePhone: parsed.data.attendeePhone,
  });

  // Genericize customer-history reason on the unauthenticated public endpoint to prevent email/phone oracle probing.
  const safeResult =
    !result.valid && result.reason === "customer_already_used"
      ? { valid: false as const, reason: "usage_limit_reached" as const }
      : result;

  return NextResponse.json(safeResult, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
