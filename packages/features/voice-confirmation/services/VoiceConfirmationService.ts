import process from "node:process";
import dayjs from "@rondevu/dayjs";
import handleCancelBooking from "@rondevu/features/bookings/lib/handleCancelBooking";
import { priceFromMetadata } from "@rondevu/features/dashboard/lib/dashboardMath";
import { localMinuteOfDay } from "@rondevu/features/dashboard/lib/viewUtils";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import {
  buildGatherResponseTwiml,
  buildVoiceConfirmationTwiml,
  type PlaceVoiceCallInput,
  type PlaceVoiceCallResult,
} from "@rondevu/lib/twilioVoice";
import {
  buildGatherResponsePromptText,
  buildVoiceConfirmationPromptText,
  getVoiceProvider,
  mapNetgsmCallStatus,
  type VoiceProvider,
} from "@rondevu/lib/voice";
import {
  BookingStatus,
  MembershipRole,
  VoiceConfirmationStatus,
  VoiceConfirmScheduleMode,
} from "@rondevu/prisma/enums";
import type {
  TrustedPhoneRow,
  VoiceCallRow,
  VoiceConfirmationRepository,
  VoiceScope,
  VoiceSettingsRow,
} from "../repositories/VoiceConfirmationRepository";
import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleDto,
  TeamDailyScheduleStaffDto,
  TrustedPhoneDto,
  UpdateVoiceConfirmationSettingsInput,
  VoiceConfirmationCallDto,
  VoiceConfirmationSettingsDto,
  VoiceConfirmationStatsDto,
  VoiceCronProcessSummary,
} from "../types";

export interface IVoiceConfirmationServiceDeps {
  repository: VoiceConfirmationRepository;
  voiceProvider?: VoiceProvider;
  placeCall?: (input: PlaceVoiceCallInput) => Promise<PlaceVoiceCallResult>;
  cancelBooking?: (params: {
    bookingId: number;
    bookingUid: string;
    userId?: number;
    reason: string;
  }) => Promise<void>;
}

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const TERMINAL_OR_ACTIVE_STATUSES: ReadonlySet<VoiceConfirmationStatus> = new Set([
  VoiceConfirmationStatus.CONFIRMED,
  VoiceConfirmationStatus.CANCELLED,
  VoiceConfirmationStatus.SKIPPED_TRUSTED,
  VoiceConfirmationStatus.CALLING,
]);

function toSettingsDto(
  row: VoiceSettingsRow | null,
  scope: VoiceScope,
  simulationMode: boolean
): VoiceConfirmationSettingsDto {
  return {
    id: row?.id ?? null,
    ownerUserId: row?.ownerUserId ?? (scope.type === "user" ? scope.userId : null),
    teamId: row?.teamId ?? (scope.type === "team" ? scope.teamId : null),
    enabled: row?.enabled ?? false,
    scheduleMode: row?.scheduleMode ?? VoiceConfirmScheduleMode.HOURS_BEFORE,
    hoursBefore: row?.hoursBefore ?? 3,
    fixedTimeHHMM: row?.fixedTimeHHMM ?? "09:00",
    skipTrustedPhones: row?.skipTrustedPhones ?? true,
    maxRetries: row?.maxRetries ?? 2,
    simulationMode,
  };
}

function toTrustedPhoneDto(row: TrustedPhoneRow): TrustedPhoneDto {
  return {
    id: row.id,
    userId: row.userId,
    teamId: row.teamId,
    phone: row.phone,
    label: row.label,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  };
}

function toVoiceCallDto(row: VoiceCallRow): VoiceConfirmationCallDto {
  return {
    id: row.id,
    bookingId: row.bookingId,
    phone: row.phone,
    status: row.status,
    twilioCallSid: row.twilioCallSid,
    digitPressed: row.digitPressed,
    attempts: row.attempts,
    scheduledFor: row.scheduledFor.toISOString(),
    calledAt: row.calledAt ? row.calledAt.toISOString() : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    lastError: row.lastError,
  };
}

export function computeVoiceCallScheduledFor(params: {
  bookingStart: Date;
  timeZone: string;
  scheduleMode: VoiceConfirmScheduleMode;
  hoursBefore: number;
  fixedTimeHHMM: string;
}): Date {
  const hours = Math.max(1, Math.min(24, params.hoursBefore));
  if (params.scheduleMode === VoiceConfirmScheduleMode.FIXED_TIME_ON_DAY) {
    const match = HHMM_REGEX.exec(params.fixedTimeHHMM);
    const hour = match ? Number(match[1]) : 9;
    const minute = match ? Number(match[2]) : 0;
    const dateKey = dayjs(params.bookingStart).tz(params.timeZone).format("YYYY-MM-DD");
    const hh = String(hour).padStart(2, "0");
    const mm = String(minute).padStart(2, "0");
    const localDay = dayjs.tz(`${dateKey} ${hh}:${mm}`, "YYYY-MM-DD HH:mm", params.timeZone);
    if (localDay.isValid() && localDay.valueOf() < params.bookingStart.getTime()) {
      return localDay.toDate();
    }
  }

  return new Date(params.bookingStart.getTime() - hours * 60 * 60 * 1000);
}

export function summarizeVoiceConfirmationCalls(
  calls: { bookingId: number; status: VoiceConfirmationStatus; createdAt?: Date }[]
): VoiceConfirmationStatsDto {
  // Keep latest call status per bookingId (assuming input ordered desc by createdAt, or compare dates)
  const latestByBooking = new Map<number, { status: VoiceConfirmationStatus; ts: number }>();
  for (const call of calls) {
    const ts = call.createdAt ? call.createdAt.getTime() : 0;
    const existing = latestByBooking.get(call.bookingId);
    if (!existing || ts > existing.ts) {
      latestByBooking.set(call.bookingId, { status: call.status, ts });
    }
  }

  let confirmed = 0;
  let cancelled = 0;
  let noAnswer = 0;
  let failed = 0;
  let skippedTrusted = 0;
  let pending = 0;
  let calling = 0;

  for (const entry of Array.from(latestByBooking.values())) {
    switch (entry.status) {
      case VoiceConfirmationStatus.CONFIRMED:
        confirmed += 1;
        break;
      case VoiceConfirmationStatus.CANCELLED:
        cancelled += 1;
        break;
      case VoiceConfirmationStatus.NO_ANSWER:
        noAnswer += 1;
        break;
      case VoiceConfirmationStatus.FAILED:
        failed += 1;
        break;
      case VoiceConfirmationStatus.SKIPPED_TRUSTED:
        skippedTrusted += 1;
        break;
      case VoiceConfirmationStatus.CALLING:
        calling += 1;
        break;
      case VoiceConfirmationStatus.PENDING:
        pending += 1;
        break;
    }
  }

  const total = latestByBooking.size;
  const resolved = confirmed + cancelled + noAnswer;
  const confirmRate = resolved > 0 ? Math.round((confirmed / resolved) * 1000) / 10 : null;

  return {
    total,
    confirmed,
    cancelled,
    noAnswer,
    failed,
    skippedTrusted,
    pending,
    calling,
    confirmRate,
  };
}

function formatTurkishTimeLabel(startTime: Date, timeZone: string): string {
  const local = dayjs(startTime).tz(timeZone);
  return `saat ${local.format("HH:mm")}`;
}

async function defaultCancelBooking(params: {
  bookingId: number;
  bookingUid: string;
  userId?: number;
  reason: string;
}): Promise<void> {
  await handleCancelBooking({
    userId: params.userId,
    bookingData: {
      id: params.bookingId,
      uid: params.bookingUid,
      cancellationReason: params.reason,
      allRemainingBookings: false,
    },
  });
}

export class VoiceConfirmationService {
  private readonly customPlaceCall?: (input: PlaceVoiceCallInput) => Promise<PlaceVoiceCallResult>;
  private readonly cancelBooking: (params: {
    bookingId: number;
    bookingUid: string;
    userId?: number;
    reason: string;
  }) => Promise<void>;

  constructor(private readonly deps: IVoiceConfirmationServiceDeps) {
    this.customPlaceCall = deps.placeCall;
    this.cancelBooking = deps.cancelBooking ?? defaultCancelBooking;
  }

  private getProvider(): VoiceProvider {
    return this.deps.voiceProvider ?? getVoiceProvider();
  }

  private async dispatchVoiceCall(params: {
    to: string;
    callId: number;
    appBaseUrl: string;
    businessName?: string;
    customerName?: string | null;
    timeLabel?: string;
  }): Promise<{ success: boolean; callSid?: string; error?: string }> {
    const provider = this.getProvider();
    const webhookUrls = provider.buildWebhookUrls({
      callId: params.callId,
      appBaseUrl: params.appBaseUrl,
    });

    if (this.customPlaceCall) {
      return this.customPlaceCall({
        to: params.to,
        twimlUrl: webhookUrls.outboundUrl,
        statusCallbackUrl: webhookUrls.statusUrl,
      });
    }

    const promptText =
      params.businessName && params.timeLabel
        ? buildVoiceConfirmationPromptText({
            businessName: params.businessName,
            customerName: params.customerName,
            timeLabel: params.timeLabel,
          })
        : undefined;

    return provider.placeCall({
      to: params.to,
      callId: params.callId,
      appBaseUrl: params.appBaseUrl,
      twimlUrl: webhookUrls.outboundUrl,
      gatherActionUrl: webhookUrls.gatherUrl,
      statusCallbackUrl: webhookUrls.statusUrl,
      promptText,
      businessName: params.businessName,
      customerName: params.customerName,
      timeLabel: params.timeLabel,
    });
  }

  private async assertTeamAdminAccess(userId: number, teamId: number): Promise<void> {
    const membership = await this.deps.repository.findUserTeamMembershipRole(userId, teamId);
    if (
      !membership ||
      (membership.role !== MembershipRole.OWNER && membership.role !== MembershipRole.ADMIN)
    ) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Bu ekip için yetkiniz bulunmuyor.");
    }
  }

  async resolveScope(userId: number, teamId?: number | null): Promise<VoiceScope> {
    if (teamId) {
      await this.assertTeamAdminAccess(userId, teamId);
      return { type: "team", teamId };
    }
    return { type: "user", userId };
  }

  async getSettings(userId: number, teamId?: number | null): Promise<VoiceConfirmationSettingsDto> {
    const scope = await this.resolveScope(userId, teamId);
    const row = await this.deps.repository.findSettings(scope);
    return toSettingsDto(row, scope, this.getProvider().isSimulationMode());
  }

  async updateSettings(
    userId: number,
    teamId: number | null | undefined,
    input: UpdateVoiceConfirmationSettingsInput
  ): Promise<VoiceConfirmationSettingsDto> {
    const scope = await this.resolveScope(userId, teamId);

    if (input.hoursBefore !== undefined && (input.hoursBefore < 1 || input.hoursBefore > 24)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Arama süresi 1 ile 24 saat arasında olmalıdır.");
    }
    if (input.maxRetries !== undefined && (input.maxRetries < 0 || input.maxRetries > 5)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tekrar deneme sayısı 0 ile 5 arasında olmalıdır.");
    }
    if (input.fixedTimeHHMM !== undefined && !HHMM_REGEX.test(input.fixedTimeHHMM)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Sabit saat HH:MM biçiminde olmalıdır.");
    }

    const updated = await this.deps.repository.upsertSettings(scope, input);
    return toSettingsDto(updated, scope, this.getProvider().isSimulationMode());
  }

  async listTrustedPhones(userId: number, teamId?: number | null): Promise<TrustedPhoneDto[]> {
    const scope = await this.resolveScope(userId, teamId);
    const rows = await this.deps.repository.listTrustedPhones(scope);
    return rows.map(toTrustedPhoneDto);
  }

  async addTrustedPhone(
    userId: number,
    teamId: number | null | undefined,
    input: { phone: string; label?: string | null; note?: string | null }
  ): Promise<TrustedPhoneDto> {
    const scope = await this.resolveScope(userId, teamId);
    const normalized = normalizePhoneNumber(input.phone, "general");
    if (!normalized || normalized.length < 8) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçerli bir telefon numarası girin.");
    }
    const row = await this.deps.repository.upsertTrustedPhone(scope, {
      phone: normalized,
      label: input.label?.trim() || null,
      note: input.note?.trim() || null,
    });
    return toTrustedPhoneDto(row);
  }

  async removeTrustedPhone(
    userId: number,
    teamId: number | null | undefined,
    identifier: { id?: number; phone?: string }
  ): Promise<{ removed: number }> {
    const scope = await this.resolveScope(userId, teamId);
    const normalizedPhone = identifier.phone ? normalizePhoneNumber(identifier.phone, "general") : undefined;
    if (identifier.id === undefined && !normalizedPhone) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Silinecek güvenilir numara belirtilmedi.");
    }
    const removed = await this.deps.repository.deleteTrustedPhone(scope, {
      id: identifier.id,
      phone: normalizedPhone,
    });
    return { removed };
  }

  async buildOutboundTwimlForCall(callId: number, appBaseUrl: string): Promise<string> {
    const call = await this.deps.repository.findVoiceCallById(callId);
    if (!call) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Sesli teyit kaydı bulunamadı.");
    }

    const businessName =
      call.booking.eventType?.team?.name ||
      call.booking.user?.name ||
      call.booking.user?.username ||
      "rOndevu";
    const timeZone =
      call.booking.eventType?.team?.timeZone || call.booking.user?.timeZone || "Europe/Istanbul";
    const customerName = call.booking.attendees[0]?.name ?? null;
    const timeLabel = formatTurkishTimeLabel(call.booking.startTime, timeZone);
    const gatherActionUrl = `${appBaseUrl.replace(/\/$/, "")}/api/webhooks/twilio/voice/gather?callId=${call.id}`;

    return buildVoiceConfirmationTwiml({
      businessName,
      customerName,
      timeLabel,
      gatherActionUrl,
    });
  }

  async handleGatherCallback(params: {
    callId?: number | null;
    callSid?: string | null;
    digit: string | null | undefined;
    appBaseUrl: string;
  }): Promise<{ twiml: string; promptText: string; status: VoiceConfirmationStatus | null }> {
    const call = params.callId
      ? await this.deps.repository.findVoiceCallById(params.callId)
      : params.callSid
        ? await this.deps.repository.findVoiceCallBySid(params.callSid)
        : null;

    if (!call) {
      return {
        twiml: buildGatherResponseTwiml({ digit: null }),
        promptText: buildGatherResponsePromptText({ digit: null }),
        status: null,
      };
    }

    const businessName =
      call.booking.eventType?.team?.name ||
      call.booking.user?.name ||
      call.booking.user?.username ||
      "rOndevu";
    const digit = params.digit?.trim();
    const now = new Date();

    if (digit === "1") {
      if (call.booking.status === BookingStatus.CANCELLED || call.booking.status === BookingStatus.REJECTED) {
        return {
          twiml: buildGatherResponseTwiml({ digit: "2", businessName }),
          promptText: buildGatherResponsePromptText({ digit: "2", businessName }),
          status: VoiceConfirmationStatus.CANCELLED,
        };
      }
      await this.deps.repository.updateVoiceCall(call.id, {
        status: VoiceConfirmationStatus.CONFIRMED,
        digitPressed: "1",
        respondedAt: now,
        lastError: null,
      });
      if (call.booking.status === BookingStatus.PENDING) {
        await this.deps.repository.markBookingAccepted(call.booking.id);
      }
      return {
        twiml: buildGatherResponseTwiml({ digit: "1", businessName }),
        promptText: buildGatherResponsePromptText({ digit: "1", businessName }),
        status: VoiceConfirmationStatus.CONFIRMED,
      };
    }

    if (digit === "2") {
      if (
        call.status === VoiceConfirmationStatus.CANCELLED &&
        (call.booking.status === BookingStatus.CANCELLED || call.booking.status === BookingStatus.REJECTED)
      ) {
        return {
          twiml: buildGatherResponseTwiml({ digit: "2", businessName }),
          promptText: buildGatherResponsePromptText({ digit: "2", businessName }),
          status: VoiceConfirmationStatus.CANCELLED,
        };
      }
      if (call.booking.status !== BookingStatus.CANCELLED && call.booking.status !== BookingStatus.REJECTED) {
        await this.cancelBooking({
          bookingId: call.booking.id,
          bookingUid: call.booking.uid,
          userId: call.booking.userId ?? undefined,
          reason: "Sesli teyit aramasında müşteri tarafından iptal edildi (2 tuşlandı).",
        });
      }
      await this.deps.repository.updateVoiceCall(call.id, {
        status: VoiceConfirmationStatus.CANCELLED,
        digitPressed: "2",
        respondedAt: now,
        lastError: null,
      });
      return {
        twiml: buildGatherResponseTwiml({ digit: "2", businessName }),
        promptText: buildGatherResponsePromptText({ digit: "2", businessName }),
        status: VoiceConfirmationStatus.CANCELLED,
      };
    }

    const retryActionUrl = this.getProvider().buildWebhookUrls({
      callId: call.id,
      appBaseUrl: params.appBaseUrl,
    }).gatherUrl;
    return {
      twiml: buildGatherResponseTwiml({ digit, businessName, retryActionUrl }),
      promptText: buildGatherResponsePromptText({ digit, businessName, hasRetry: true }),
      status: call.status,
    };
  }

  async handleStatusCallback(params: {
    callId?: number | null;
    callSid?: string | null;
    callStatus: string | null | undefined;
  }): Promise<{ updated: boolean; status: VoiceConfirmationStatus | null }> {
    const call = params.callId
      ? await this.deps.repository.findVoiceCallById(params.callId)
      : params.callSid
        ? await this.deps.repository.findVoiceCallBySid(params.callSid)
        : null;

    if (!call) return { updated: false, status: null };

    // Do not overwrite terminal customer decision (CONFIRMED / CANCELLED)
    if (
      call.status === VoiceConfirmationStatus.CONFIRMED ||
      call.status === VoiceConfirmationStatus.CANCELLED
    ) {
      return { updated: false, status: call.status };
    }

    const normalizedStatus = mapNetgsmCallStatus(params.callStatus);
    let nextStatus: VoiceConfirmationStatus | null = null;

    if (normalizedStatus === "no-answer" || normalizedStatus === "busy") {
      nextStatus = VoiceConfirmationStatus.NO_ANSWER;
    } else if (normalizedStatus === "failed" || normalizedStatus === "canceled") {
      nextStatus = VoiceConfirmationStatus.FAILED;
    } else if (normalizedStatus === "completed" && !call.digitPressed) {
      nextStatus = VoiceConfirmationStatus.NO_ANSWER;
    }

    if (!nextStatus) {
      return { updated: false, status: call.status };
    }

    await this.deps.repository.updateVoiceCall(call.id, {
      status: nextStatus,
      lastError: normalizedStatus === "failed" ? `Voice CallStatus: ${normalizedStatus}` : null,
    });
    return { updated: true, status: nextStatus };
  }

  async processDueVoiceConfirmations(
    now: Date = new Date(),
    appBaseUrl: string = process.env.NEXT_PUBLIC_WEBAPP_URL || "https://rondevu.org"
  ): Promise<VoiceCronProcessSummary> {
    const enabledSettings = await this.deps.repository.findEnabledSettings();
    const provider = this.getProvider();
    const mode = provider.isSimulationMode() ? "simulation" : provider.id;
    const summary: VoiceCronProcessSummary = {
      settingsChecked: enabledSettings.length,
      bookingsEvaluated: 0,
      callsTriggered: 0,
      skippedTrusted: 0,
      failedCalls: 0,
      mode,
    };

    const lookaheadEnd = new Date(now.getTime() + 26 * 60 * 60 * 1000);
    const cleanBaseUrl = appBaseUrl.replace(/\/$/, "");
    const processedBookingIds = new Set<number>();

    for (const setting of enabledSettings) {
      const isTeam = Boolean(setting.teamId && setting.team);
      const scope: VoiceScope = isTeam
        ? { type: "team", teamId: setting.teamId as number }
        : { type: "user", userId: setting.ownerUserId as number };

      const timeZone = isTeam
        ? setting.team?.timeZone || "Europe/Istanbul"
        : setting.ownerUser?.timeZone || "Europe/Istanbul";

      const [trustedPhones, bookings] = await Promise.all([
        this.deps.repository.findTrustedPhoneSet(scope),
        isTeam
          ? this.deps.repository.findUpcomingBookingsForTeam(
              setting.team?.eventTypes.map((e) => e.id) ?? [],
              setting.team?.members.map((m) => m.userId) ?? [],
              now,
              lookaheadEnd
            )
          : this.deps.repository.findUpcomingBookingsForUser(
              setting.ownerUserId as number,
              now,
              lookaheadEnd
            ),
      ]);

      for (const booking of bookings) {
        if (processedBookingIds.has(booking.id)) {
          continue;
        }
        processedBookingIds.add(booking.id);
        summary.bookingsEvaluated += 1;

        try {
          const rawPhone = booking.attendees[0]?.phoneNumber || booking.smsReminderNumber;
          if (!rawPhone) continue;
          const normalizedPhone = normalizePhoneNumber(rawPhone, "general");
          if (!normalizedPhone || normalizedPhone.length < 8) continue;

          const latestCall = booking.voiceConfirmationCalls[0] ?? null;
          if (latestCall && TERMINAL_OR_ACTIVE_STATUSES.has(latestCall.status)) {
            continue;
          }

          const scheduledFor = computeVoiceCallScheduledFor({
            bookingStart: booking.startTime,
            timeZone,
            scheduleMode: setting.scheduleMode,
            hoursBefore: setting.hoursBefore,
            fixedTimeHHMM: setting.fixedTimeHHMM,
          });

          // Not due yet
          if (scheduledFor.getTime() > now.getTime()) {
            continue;
          }

          // Trusted phone check
          if (setting.skipTrustedPhones && trustedPhones.has(normalizedPhone)) {
            if (latestCall) {
              await this.deps.repository.updateVoiceCall(latestCall.id, {
                status: VoiceConfirmationStatus.SKIPPED_TRUSTED,
                respondedAt: now,
              });
            } else {
              await this.deps.repository.createVoiceCall({
                bookingId: booking.id,
                phone: normalizedPhone,
                status: VoiceConfirmationStatus.SKIPPED_TRUSTED,
                attempts: 0,
                scheduledFor,
                respondedAt: now,
              });
            }
            summary.skippedTrusted += 1;
            continue;
          }

          // Retry cap check (1 initial attempt + maxRetries)
          const maxAttempts = 1 + Math.max(0, setting.maxRetries);
          const currentAttempts = latestCall?.attempts ?? 0;
          if (currentAttempts >= maxAttempts) {
            continue;
          }

          const callRecord = latestCall
            ? await this.deps.repository.updateVoiceCall(latestCall.id, {
                status: VoiceConfirmationStatus.CALLING,
                attempts: currentAttempts + 1,
                calledAt: now,
                lastError: null,
              })
            : await this.deps.repository.createVoiceCall({
                bookingId: booking.id,
                phone: normalizedPhone,
                status: VoiceConfirmationStatus.CALLING,
                attempts: 1,
                scheduledFor,
                calledAt: now,
              });

          const businessName =
            (isTeam ? setting.team?.name : setting.ownerUser?.name || setting.ownerUser?.username) ||
            "rOndevu";
          const customerName = booking.attendees[0]?.name ?? null;
          const timeLabel = formatTurkishTimeLabel(booking.startTime, timeZone);

          const result = await this.dispatchVoiceCall({
            to: normalizedPhone,
            callId: callRecord.id,
            appBaseUrl: cleanBaseUrl,
            businessName,
            customerName,
            timeLabel,
          });

          if (result.success) {
            await this.deps.repository.updateVoiceCall(callRecord.id, {
              twilioCallSid: result.callSid ?? null,
            });
            summary.callsTriggered += 1;
          } else {
            await this.deps.repository.updateVoiceCall(callRecord.id, {
              status: VoiceConfirmationStatus.FAILED,
              lastError: result.error ?? "Sesli arama başlatılamadı.",
            });
            summary.failedCalls += 1;
          }
        } catch (err) {
          console.error("[voice-confirmation] Failed processing booking in cron batch", {
            bookingId: booking.id,
            error: err instanceof Error ? err.message : String(err),
          });
          summary.failedCalls += 1;
        }
      }
    }

    return summary;
  }

  private async assertBookingAccess(userId: number, bookingId: number) {
    const booking = await this.deps.repository.findBookingForVoiceAction(bookingId);
    if (!booking) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Randevu bulunamadı.");
    }

    if (booking.userId === userId) {
      return booking;
    }

    const teamId = booking.eventType?.teamId;
    if (teamId) {
      const membership = await this.deps.repository.findUserTeamMembershipRole(userId, teamId);
      if (
        membership &&
        (membership.role === MembershipRole.OWNER || membership.role === MembershipRole.ADMIN)
      ) {
        return booking;
      }
    }

    throw new ErrorWithCode(ErrorCode.Forbidden, "Bu randevu üzerinde işlem yapma yetkiniz yok.");
  }

  async triggerManualCall(params: {
    userId: number;
    bookingId: number;
    appBaseUrl: string;
  }): Promise<VoiceConfirmationCallDto> {
    const booking = await this.assertBookingAccess(params.userId, params.bookingId);
    if (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.REJECTED) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "İptal edilmiş veya reddedilmiş randevular için sesli arama başlatılamaz."
      );
    }
    const rawPhone = booking.attendees[0]?.phoneNumber || booking.smsReminderNumber;
    if (!rawPhone) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Müşteriye ait telefon numarası bulunamadı.");
    }
    const normalizedPhone = normalizePhoneNumber(rawPhone, "general");
    if (!normalizedPhone || normalizedPhone.length < 8) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Müşteri telefon numarası geçersiz.");
    }

    const now = new Date();
    const latestCall = booking.voiceConfirmationCalls[0] ?? null;
    const nextAttempts = (latestCall?.attempts ?? 0) + 1;

    const callRecord = latestCall
      ? await this.deps.repository.updateVoiceCall(latestCall.id, {
          status: VoiceConfirmationStatus.CALLING,
          attempts: nextAttempts,
          calledAt: now,
          lastError: null,
        })
      : await this.deps.repository.createVoiceCall({
          bookingId: booking.id,
          phone: normalizedPhone,
          status: VoiceConfirmationStatus.CALLING,
          attempts: 1,
          scheduledFor: now,
          calledAt: now,
        });

    const cleanBaseUrl = params.appBaseUrl.replace(/\/$/, "");
    const businessName =
      booking.eventType?.team?.name || booking.user?.name || booking.user?.username || "rOndevu";
    const timeZone = booking.eventType?.team?.timeZone || booking.user?.timeZone || "Europe/Istanbul";
    const customerName = booking.attendees[0]?.name ?? null;
    const timeLabel = formatTurkishTimeLabel(booking.startTime, timeZone);

    const result = await this.dispatchVoiceCall({
      to: normalizedPhone,
      callId: callRecord.id,
      appBaseUrl: cleanBaseUrl,
      businessName,
      customerName,
      timeLabel,
    });

    if (!result.success) {
      const failed = await this.deps.repository.updateVoiceCall(callRecord.id, {
        status: VoiceConfirmationStatus.FAILED,
        lastError: result.error ?? "Sesli arama başlatılamadı.",
      });
      return toVoiceCallDto(failed);
    }

    const updated = await this.deps.repository.updateVoiceCall(callRecord.id, {
      twilioCallSid: result.callSid ?? null,
    });
    return toVoiceCallDto(updated);
  }

  async manualConfirmOrCancel(params: {
    userId: number;
    bookingId: number;
    action: "confirm" | "cancel";
    reason?: string;
  }): Promise<VoiceConfirmationCallDto> {
    const booking = await this.assertBookingAccess(params.userId, params.bookingId);
    if (
      params.action === "confirm" &&
      (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.REJECTED)
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İptal edilmiş veya reddedilmiş randevular onaylanamaz.");
    }

    const rawPhone = booking.attendees[0]?.phoneNumber || booking.smsReminderNumber || "";
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone, "general") : "";
    const now = new Date();
    const latestCall = booking.voiceConfirmationCalls[0] ?? null;
    const nextStatus =
      params.action === "confirm" ? VoiceConfirmationStatus.CONFIRMED : VoiceConfirmationStatus.CANCELLED;

    if (params.action === "confirm") {
      if (booking.status === BookingStatus.PENDING) {
        await this.deps.repository.markBookingAccepted(booking.id);
      }
    } else if (booking.status !== BookingStatus.CANCELLED && booking.status !== BookingStatus.REJECTED) {
      await this.cancelBooking({
        bookingId: booking.id,
        bookingUid: booking.uid,
        userId: params.userId,
        reason: params.reason?.trim() || "Ekip panelinden manuel olarak iptal edildi.",
      });
    }

    const callRecord = latestCall
      ? await this.deps.repository.updateVoiceCall(latestCall.id, {
          status: nextStatus,
          respondedAt: now,
          lastError: null,
        })
      : await this.deps.repository.createVoiceCall({
          bookingId: booking.id,
          phone: normalizedPhone || "manual",
          status: nextStatus,
          attempts: 0,
          scheduledFor: now,
          respondedAt: now,
        });

    return toVoiceCallDto(callRecord);
  }

  async getTeamDailySchedule(params: {
    userId: number;
    teamId?: number;
    dateKey: string;
    viewerTimeZone: string;
  }): Promise<TeamDailyScheduleDto> {
    const membership = await this.deps.repository.findTeamWithMembersForOwner(params.userId, params.teamId);
    if (!membership) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Ekip günlük programını görüntüleme yetkiniz yok.");
    }

    const team = membership.team;
    const timeZone = team.timeZone || params.viewerTimeZone || "Europe/Istanbul";
    const startDay = dayjs.tz(params.dateKey, timeZone).startOf("day");
    if (!startDay.isValid()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçersiz tarih.");
    }
    const endDay = startDay.add(1, "day");

    const teamEventTypeIds = team.eventTypes.map((e) => e.id);
    const memberUserIds = team.members.map((m) => m.user.id);
    const scope: VoiceScope = { type: "team", teamId: team.id };

    const [settingsRow, trustedPhoneSet, bookings] = await Promise.all([
      this.deps.repository.findSettings(scope),
      this.deps.repository.findTrustedPhoneSet(scope),
      this.deps.repository.findTeamBookingsForDay(
        teamEventTypeIds,
        memberUserIds,
        startDay.toDate(),
        endDay.toDate()
      ),
    ]);

    const staffMap = new Map<number, TeamDailyScheduleStaffDto>();
    for (const member of team.members) {
      if (!staffMap.has(member.user.id)) {
        staffMap.set(member.user.id, {
          userId: member.user.id,
          name: member.user.name || member.user.username || `#${member.user.id}`,
          email: member.user.email,
          avatarUrl: member.user.avatarUrl,
          role: member.role,
          bookings: [],
        });
      }
    }

    let totalBookings = 0;
    let confirmedCount = 0;
    let cancelledCount = 0;
    let pendingCount = 0;
    let noAnswerCount = 0;
    let skippedTrustedCount = 0;

    for (const row of bookings) {
      const attendee = row.attendees[0];
      const rawPhone = attendee?.phoneNumber || row.smsReminderNumber || null;
      const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone, "general") : null;
      const isTrustedPhone = normalizedPhone ? trustedPhoneSet.has(normalizedPhone) : false;
      const latestCall = row.voiceConfirmationCalls[0] ? toVoiceCallDto(row.voiceConfirmationCalls[0]) : null;

      const dto: TeamDailyScheduleBookingDto = {
        bookingId: row.id,
        bookingUid: row.uid,
        start: row.startTime.toISOString(),
        end: row.endTime.toISOString(),
        startMinute: localMinuteOfDay(row.startTime, timeZone),
        durationMinutes: Math.max(0, Math.round((row.endTime.getTime() - row.startTime.getTime()) / 60000)),
        bookingStatus: row.status,
        serviceTitle: row.eventType?.title ?? row.title,
        customerName: attendee?.name ?? null,
        customerEmail: attendee?.email ?? null,
        customerPhone: rawPhone,
        normalizedPhone,
        isTrustedPhone,
        voiceCall: latestCall,
      };

      const hostId = row.userId ?? 0;
      const staffEntry = staffMap.get(hostId);
      if (staffEntry) {
        staffEntry.bookings.push(dto);
      }

      totalBookings += 1;
      if (latestCall) {
        if (latestCall.status === VoiceConfirmationStatus.CONFIRMED) confirmedCount += 1;
        else if (latestCall.status === VoiceConfirmationStatus.CANCELLED) cancelledCount += 1;
        else if (latestCall.status === VoiceConfirmationStatus.NO_ANSWER) noAnswerCount += 1;
        else if (latestCall.status === VoiceConfirmationStatus.SKIPPED_TRUSTED) skippedTrustedCount += 1;
        else pendingCount += 1;
      } else if (row.status === BookingStatus.CANCELLED || row.status === BookingStatus.REJECTED) {
        cancelledCount += 1;
      } else {
        pendingCount += 1;
      }
    }

    return {
      teamId: team.id,
      teamName: team.name,
      dateKey: params.dateKey,
      timeZone,
      voiceSettings: toSettingsDto(settingsRow, scope, this.getProvider().isSimulationMode()),
      staff: Array.from(staffMap.values()),
      summary: {
        totalBookings,
        confirmedCount,
        cancelledCount,
        pendingCount,
        noAnswerCount,
        skippedTrustedCount,
      },
    };
  }

  async getStatsForScope(params: {
    userId: number;
    eventTypeIds: number[];
    from: Date;
    to: Date;
  }): Promise<VoiceConfirmationStatsDto> {
    const calls = await this.deps.repository.aggregateVoiceCallsForScope(params);
    return summarizeVoiceConfirmationCalls(calls);
  }

  async getStatsByBookingIds(bookingIds: number[]): Promise<VoiceConfirmationStatsDto> {
    const calls = await this.deps.repository.aggregateVoiceCallsByBookingIds(bookingIds);
    return summarizeVoiceConfirmationCalls(calls);
  }

  async getDashboardStatsEnrichment(params: { userId: number; from: Date; to: Date; now?: Date }): Promise<{
    revenueSummary: {
      total: number;
      completedRevenue: number;
      confirmedRevenue: number;
      averageBookingValue: number;
    };
    staffRevenueByUserId: Map<number, { completed: number; revenue: number }>;
    voiceConfirmation: VoiceConfirmationStatsDto;
  }> {
    const now = params.now ?? new Date();
    const memberships = await this.deps.repository.findAcceptedMembershipsEventTypeIds(params.userId);
    const ownedEventTypeIds: number[] = [];
    const teamEventTypeIds: number[] = [];
    for (const m of memberships) {
      const ids = m.team.eventTypes.map((e) => e.id);
      teamEventTypeIds.push(...ids);
      if (m.role === MembershipRole.OWNER) ownedEventTypeIds.push(...ids);
    }

    const [bookings, calls] = await Promise.all([
      this.deps.repository.findBookingsForRevenueEnrichment({
        userId: params.userId,
        eventTypeIds: teamEventTypeIds.length > 0 ? teamEventTypeIds : ownedEventTypeIds,
        from: params.from,
        to: params.to,
      }),
      this.deps.repository.aggregateVoiceCallsForScope({
        userId: params.userId,
        eventTypeIds: ownedEventTypeIds,
        from: params.from,
        to: params.to,
      }),
    ]);

    let completedRevenue = 0;
    let confirmedRevenue = 0;
    let paidBookingCount = 0;
    const staffRevenueByUserId = new Map<number, { completed: number; revenue: number }>();

    for (const row of bookings) {
      const noShow = row.noShowHost === true || row.attendees[0]?.noShow === true;
      if (noShow) continue;

      const price = row.eventType ? (priceFromMetadata(row.eventType.metadata, now) ?? 0) : 0;
      const isCompleted = row.status === BookingStatus.ACCEPTED && row.endTime <= now;
      const isConfirmed = row.status === BookingStatus.ACCEPTED && row.endTime > now;

      if (isCompleted) {
        completedRevenue += price;
        if (price > 0) paidBookingCount += 1;
      } else if (isConfirmed) {
        confirmedRevenue += price;
        if (price > 0) paidBookingCount += 1;
      }

      if (row.userId !== null) {
        const entry = staffRevenueByUserId.get(row.userId) ?? { completed: 0, revenue: 0 };
        if (isCompleted) entry.completed += 1;
        if (isCompleted || isConfirmed) entry.revenue += price;
        staffRevenueByUserId.set(row.userId, entry);
      }
    }

    const total = Math.round((completedRevenue + confirmedRevenue) * 100) / 100;
    completedRevenue = Math.round(completedRevenue * 100) / 100;
    confirmedRevenue = Math.round(confirmedRevenue * 100) / 100;
    const averageBookingValue = paidBookingCount > 0 ? Math.round((total / paidBookingCount) * 100) / 100 : 0;

    return {
      revenueSummary: {
        total,
        completedRevenue,
        confirmedRevenue,
        averageBookingValue,
      },
      staffRevenueByUserId,
      voiceConfirmation: summarizeVoiceConfirmationCalls(calls),
    };
  }
}
