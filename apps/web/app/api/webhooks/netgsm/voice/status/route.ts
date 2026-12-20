import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { mapNetgsmCallStatus } from "@rondevu/lib/voice";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { parseNetgsmWebhookPayload, verifyNetgsmWebhookRequest } from "../_verifyNetgsmRequest";

export async function POST(request: NextRequest) {
  const { rawBody, params } = await parseNetgsmWebhookPayload(request);
  if (!verifyNetgsmWebhookRequest(request, rawBody)) {
    return NextResponse.json({ ok: false, message: "Invalid NetGSM webhook signature" }, { status: 403 });
  }

  const callIdRaw = request.nextUrl.searchParams.get("callId") ?? params.callId;
  const callId = callIdRaw ? Number(callIdRaw) : null;
  const callSid =
    params.bulkid ?? params.jobid ?? params.uniqueid ?? params.callSid ?? params.CallSid ?? null;
  const rawStatus = params.status ?? params.state ?? params.callStatus ?? params.CallStatus ?? null;
  const callStatus = mapNetgsmCallStatus(rawStatus);

  const result = await getVoiceConfirmationService().handleStatusCallback({
    callId: callId && Number.isInteger(callId) && callId > 0 ? callId : null,
    callSid,
    callStatus,
  });

  return NextResponse.json({ ok: true, ...result });
}
