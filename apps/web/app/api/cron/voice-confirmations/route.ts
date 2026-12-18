import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { validateCronAuth } from "@rondevu/lib/validateCronAuth";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

async function postHandler(request: NextRequest) {
  if (!validateCronAuth(request)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_WEBAPP_URL?.replace(/\/$/, "") ||
    `${request.nextUrl.protocol}//${request.nextUrl.host}`;

  const summary = await getVoiceConfirmationService().processDueVoiceConfirmations(new Date(), appBaseUrl);
  return NextResponse.json(summary);
}

export const POST = defaultResponderForAppDir(postHandler);
