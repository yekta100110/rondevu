import { getWaitlistService } from "@rondevu/features/waitlist/di/WaitlistService.container";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  parseNetgsmWebhookPayload,
  resolveNetgsmAppBaseUrl,
  verifyNetgsmWebhookRequest,
} from "../../voice/_verifyNetgsmRequest";

export async function POST(request: NextRequest) {
  const { rawBody, params } = await parseNetgsmWebhookPayload(request);
  if (!verifyNetgsmWebhookRequest(request, rawBody)) {
    return NextResponse.json({ ok: false, message: "Invalid NetGSM webhook signature" }, { status: 403 });
  }

  const digit =
    params.digit ??
    params.dtmf ??
    params.Digits ??
    params.tus ??
    request.nextUrl.searchParams.get("digit") ??
    request.nextUrl.searchParams.get("Digits");

  const offerIdRaw = request.nextUrl.searchParams.get("offerId") ?? params.offerId;
  const offerId = offerIdRaw ? Number(offerIdRaw) : null;
  const callSid =
    params.bulkid ?? params.jobid ?? params.uniqueid ?? params.callSid ?? params.CallSid ?? null;

  const result = await getWaitlistService().handleWaitlistVoiceGather({
    offerId: offerId && Number.isInteger(offerId) && offerId > 0 ? offerId : null,
    callSid,
    digit,
    appBaseUrl: resolveNetgsmAppBaseUrl(request),
  });

  return NextResponse.json({
    ok: true,
    status: result.status,
    bookingUid: result.bookingUid ?? null,
    promptText: result.promptText,
  });
}
