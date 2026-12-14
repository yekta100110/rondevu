import { randomUUID } from "node:crypto";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { isSameOriginRequest } from "@lib/server/isSameOriginRequest";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import { HttpError } from "@rondevu/lib/http-error";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import sharp from "sharp";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const FALLBACK_DIMENSION = 1280;
const PRIMARY_QUALITY = 82;
const FALLBACK_QUALITY = 72;
const TARGET_MAX_BINARY_BYTES = 240_000;

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp"]);

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
  }

  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const billing = getBillingService();
  const hasPersonalAccess = await billing.hasAccess(session.user.id);
  const hasTeamAccess = hasPersonalAccess || (await billing.findFirstCoveredTeamId(session.user.id)) !== null;
  if (!hasTeamAccess) {
    return NextResponse.json({ error: "payment_required" }, { status: 402 });
  }

  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `galleryUpload:${session.user.id}`,
    });
  } catch (err) {
    if (err instanceof HttpError && err.statusCode === 429) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    throw err;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form_data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "file_too_large" }, { status: 400 });
  }

  if (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return NextResponse.json({ error: "unsupported_format" }, { status: 400 });
  }

  try {
    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(inputBuffer, { limitInputPixels: 40_000_000 }).metadata();
    if (!meta.format || !ALLOWED_SHARP_FORMATS.has(meta.format)) {
      return NextResponse.json({ error: "unsupported_format" }, { status: 400 });
    }

    let outputBuffer = await sharp(inputBuffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: PRIMARY_QUALITY, effort: 4 })
      .toBuffer();

    if (outputBuffer.byteLength > TARGET_MAX_BINARY_BYTES) {
      outputBuffer = await sharp(inputBuffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({
          width: FALLBACK_DIMENSION,
          height: FALLBACK_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: FALLBACK_QUALITY, effort: 4 })
        .toBuffer();
    }

    const url = `data:image/webp;base64,${outputBuffer.toString("base64")}`;
    return NextResponse.json({
      id: randomUUID(),
      url,
    });
  } catch {
    return NextResponse.json({ error: "image_processing_failed" }, { status: 400 });
  }
}
