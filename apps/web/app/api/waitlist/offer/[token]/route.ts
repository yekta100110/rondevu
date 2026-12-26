import { getWaitlistService } from "@rondevu/features/waitlist/di/WaitlistService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const ZRespondBodySchema = z.object({
  action: z.enum(["accept", "decline"]),
});

function errorToStatus(code: string): number {
  if (code === ErrorCode.NotFound) return 404;
  if (code === ErrorCode.Forbidden) return 403;
  if (code === ErrorCode.BookingConflict) return 409;
  return 400;
}

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 8) {
    return NextResponse.json({ message: "Geçersiz teklif bağlantısı." }, { status: 400 });
  }

  try {
    const details = await getWaitlistService().getPublicOfferDetails(token);
    return NextResponse.json(details, { status: 200 });
  } catch (err) {
    if (err instanceof ErrorWithCode) {
      return NextResponse.json({ message: err.message }, { status: errorToStatus(err.code) });
    }
    return NextResponse.json({ message: "Teklif bilgisi alınamadı." }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || token.length < 8) {
    return NextResponse.json({ message: "Geçersiz teklif bağlantısı." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = ZRespondBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Geçersiz işlem." }, { status: 400 });
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_WEBAPP_URL?.replace(/\/$/, "") ||
    `${request.nextUrl.protocol}//${request.nextUrl.host}`;

  try {
    const result = await getWaitlistService().respondToOfferByToken({
      token,
      action: parsed.data.action,
      responseChannel: "whatsapp_link",
      appBaseUrl,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof ErrorWithCode) {
      return NextResponse.json({ message: err.message }, { status: errorToStatus(err.code) });
    }
    return NextResponse.json({ message: "İşlem tamamlanamadı." }, { status: 500 });
  }
}
