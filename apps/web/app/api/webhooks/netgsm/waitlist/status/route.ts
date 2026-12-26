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

  const offerIdRaw = request.nextUrl.searchParams.get("offerId") ?? params.offerId;
  const offerId = offerIdRaw ? Number(offerIdRaw) : null;
  const callSid =
    params.bulkid ?? params.jobid ?? params.uniqueid ?? params.callSid ?? params.CallSid ?? null;
  const callStatus = params.status ?? params.callStatus ?? params.CallStatus ?? params.durum ?? null;

  const result = await getWaitlistService().handleWaitlistVoiceStatus({
    offerId: offerId && Number.isInteger(offerId) && offerId > 0 ? offerId : null,
    callSid,
    callStatus,
    appBaseUrl: resolveNetgsmAppBaseUrl(request),
  });

  return NextResponse.json({ ok: true, ...result });
}
