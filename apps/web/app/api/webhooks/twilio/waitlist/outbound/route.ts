import { getWaitlistService } from "@rondevu/features/waitlist/di/WaitlistService.container";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  parseTwilioFormParams,
  resolveAppBaseUrl,
  verifyTwilioWebhookRequest,
} from "../../voice/_verifyTwilioRequest";

const XML_HEADERS = { "Content-Type": "application/xml; charset=utf-8" };

export async function POST(request: NextRequest) {
  const params = await parseTwilioFormParams(request);
  if (!verifyTwilioWebhookRequest(request, params)) {
    return new NextResponse("Invalid Twilio signature", { status: 403 });
  }

  const offerIdRaw = request.nextUrl.searchParams.get("offerId");
  const offerId = offerIdRaw ? Number(offerIdRaw) : null;
  if (!offerId || !Number.isInteger(offerId) || offerId <= 0) {
    return new NextResponse("Missing offerId", { status: 400 });
  }

  const twiml = await getWaitlistService().buildWaitlistOutboundTwiml(offerId, resolveAppBaseUrl(request));
  return new NextResponse(twiml, { status: 200, headers: XML_HEADERS });
}
