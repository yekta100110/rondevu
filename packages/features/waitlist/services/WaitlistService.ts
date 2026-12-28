import crypto from "node:crypto";
import process from "node:process";
import dayjs from "@rondevu/dayjs";
import {
  checkPhoneVerification,
  consumePhoneVerification,
} from "@rondevu/features/auth/lib/phoneVerification";
import { getNoShowPolicyService } from "@rondevu/features/noShow/di/NoShowPolicyService.container";
import { notifyBookingWhatsAppSafe } from "@rondevu/features/whatsapp/services/WhatsAppBookingNotificationService";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import {
  type EvolutionSendResult,
  isEvolutionConfigured,
  sendEvolutionTextMessage,
} from "@rondevu/lib/evolutionApi";
import logger from "@rondevu/lib/logger";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { getVoiceProvider, mapNetgsmCallStatus, type VoiceProvider } from "@rondevu/lib/voice";
import {
  WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistOfferStatus,
  WaitlistSlotSource,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";
import {
  buildWaitlistVoiceGatherResponseText,
  buildWaitlistVoiceGatherResponseTwiml,
  buildWaitlistVoiceOfferPromptText,
  buildWaitlistVoiceOfferTwiml,
  buildWaitlistWhatsAppOfferMessage,
  type CandidateStandingSignal,
  DEFAULT_WAITLIST_SETTINGS,
  formatTurkishSlotDateTime,
  normalizeDaysOfWeek,
  normalizeTimeRanges,
  rankWaitlistCandidates,
  resolveEffectiveOfferChannel,
} from "../lib/waitlistMatcher";
import type {
  OfferWithSlotContext,
  WaitlistEntryRow,
  WaitlistOfferRow,
  WaitlistRepository,
  WaitlistSettingsRow,
  WaitlistSlotRow,
} from "../repositories/WaitlistRepository";
import type {
  CreateWaitlistEntryInput,
  OpenManualWaitlistSlotInput,
  PublicWaitlistAnnouncementDetailDto,
  PublicWaitlistAnnouncementDto,
  PublicWaitlistConfigDto,
  PublicWaitlistOfferDetailsDto,
  UpdateWaitlistSettingsInput,
  WaitlistCascadeOutcome,
  WaitlistCronProcessSummary,
  WaitlistEntryDto,
  WaitlistOfferDto,
  WaitlistOfferResponseResult,
  WaitlistScope,
  WaitlistSettingsDto,
  WaitlistSlotDto,
  WaitlistStatsDto,
} from "../types";

const log = logger.getSubLogger({ prefix: ["WaitlistService"] });
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export interface IWaitlistServiceDeps {
  repository: WaitlistRepository;
  voiceProvider?: VoiceProvider;
  sendWhatsAppMessage?: (params: { to: string; text: string }) => Promise<EvolutionSendResult>;
  isWhatsAppConfigured?: () => boolean;
  checkPhoneOtp?: typeof checkPhoneVerification;
  consumePhoneOtp?: typeof consumePhoneVerification;
  assertCustomerNotRestricted?: (params: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }) => Promise<void>;
  notifyBookingCreatedWhatsApp?: (bookingUid: string) => Promise<unknown>;
  now?: () => Date;
  appBaseUrl?: string;
}

function generateSecureToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(20).toString("hex")}`;
}

function toSettingsDto(row: WaitlistSettingsRow | null, scope: WaitlistScope): WaitlistSettingsDto {
  return {
    id: row?.id ?? null,
    ownerUserId: row?.ownerUserId ?? (scope.type === "user" ? scope.userId : null),
    teamId: row?.teamId ?? (scope.type === "team" ? scope.teamId : null),
    enabled: row?.enabled ?? DEFAULT_WAITLIST_SETTINGS.enabled,
    autoCascadeOnCancel: row?.autoCascadeOnCancel ?? DEFAULT_WAITLIST_SETTINGS.autoCascadeOnCancel,
    autoCascadeOnReschedule:
      row?.autoCascadeOnReschedule ?? DEFAULT_WAITLIST_SETTINGS.autoCascadeOnReschedule,
    allowPublicAnnouncement:
      row?.allowPublicAnnouncement ?? DEFAULT_WAITLIST_SETTINGS.allowPublicAnnouncement,
    autoAnnounceWhenQueueEmpty:
      row?.autoAnnounceWhenQueueEmpty ?? DEFAULT_WAITLIST_SETTINGS.autoAnnounceWhenQueueEmpty,
    defaultChannel: row?.defaultChannel ?? DEFAULT_WAITLIST_SETTINGS.defaultChannel,
    offerTimeoutMinutes: row?.offerTimeoutMinutes ?? DEFAULT_WAITLIST_SETTINGS.offerTimeoutMinutes,
    maxCascadeAttempts: row?.maxCascadeAttempts ?? DEFAULT_WAITLIST_SETTINGS.maxCascadeAttempts,
    maxActiveEntriesPerCustomer:
      row?.maxActiveEntriesPerCustomer ?? DEFAULT_WAITLIST_SETTINGS.maxActiveEntriesPerCustomer,
    requirePhoneOtp: row?.requirePhoneOtp ?? DEFAULT_WAITLIST_SETTINGS.requirePhoneOtp,
    rankingStrategy: row?.rankingStrategy ?? DEFAULT_WAITLIST_SETTINGS.rankingStrategy,
  };
}

function toEntryDto(row: WaitlistEntryRow): WaitlistEntryDto {
  return {
    id: row.id,
    publicToken: row.publicToken,
    ownerUserId: row.ownerUserId,
    teamId: row.teamId,
    eventTypeId: row.eventTypeId,
    eventTypeTitle: row.eventType?.title ?? null,
    preferredStaffUserId: row.preferredStaffUserId,
    preferredStaffName: row.preferredStaffUser?.name || row.preferredStaffUser?.username || null,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerEmail: row.customerEmail,
    customerTimeZone: row.customerTimeZone,
    customerLocale: row.customerLocale,
    dateFrom: row.dateFrom.toISOString(),
    dateTo: row.dateTo.toISOString(),
    daysOfWeek: row.daysOfWeek,
    timeRanges: normalizeTimeRanges(row.timeRanges),
    preferredChannel: row.preferredChannel,
    whatsappConsentAt: row.whatsappConsentAt ? row.whatsappConsentAt.toISOString() : null,
    phoneVerifiedAt: row.phoneVerifiedAt ? row.phoneVerifiedAt.toISOString() : null,
    status: row.status,
    notes: row.notes,
    priorityBoost: row.priorityBoost,
    lastOfferedAt: row.lastOfferedAt ? row.lastOfferedAt.toISOString() : null,
    fulfilledBookingId: row.fulfilledBookingId,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toOfferDto(row: WaitlistOfferRow): WaitlistOfferDto {
  return {
    id: row.id,
    slotId: row.slotId,
    entryId: row.entryId,
    token: row.token,
    cascadeOrder: row.cascadeOrder,
    matchScore: row.matchScore,
    channel: row.channel,
    status: row.status,
    expiresAt: row.expiresAt.toISOString(),
    sentAt: row.sentAt.toISOString(),
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    responseChannel: row.responseChannel,
    whatsappMessageId: row.whatsappMessageId,
    whatsappSentAt: row.whatsappSentAt ? row.whatsappSentAt.toISOString() : null,
    whatsappError: row.whatsappError,
    voiceCallSid: row.voiceCallSid,
    voiceCalledAt: row.voiceCalledAt ? row.voiceCalledAt.toISOString() : null,
    voiceDigitPressed: row.voiceDigitPressed,
    voiceError: row.voiceError,
    bookingId: row.bookingId,
    customerName: row.entry?.customerName,
    customerPhone: row.entry?.customerPhone,
  };
}

function toSlotDto(row: WaitlistSlotRow): WaitlistSlotDto {
  return {
    id: row.id,
    publicToken: row.publicToken,
    ownerUserId: row.ownerUserId,
    teamId: row.teamId,
    eventTypeId: row.eventTypeId,
    eventTypeTitle: row.eventType.title,
    staffUserId: row.staffUserId,
    staffName: row.staffUser?.name || row.staffUser?.username || null,
    source: row.source,
    sourceBookingId: row.sourceBookingId,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
    timeZone: row.timeZone,
    status: row.status,
    activeOfferId: row.activeOfferId,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    isPublicAnnouncement: row.isPublicAnnouncement,
    announcedAt: row.announcedAt ? row.announcedAt.toISOString() : null,
    announcementNote: row.announcementNote,
    cascadeAttemptCount: row.cascadeAttemptCount,
    filledBookingId: row.filledBookingId,
    createdAt: row.createdAt.toISOString(),
    offers: row.offers.map(toOfferDto),
  };
}

function resolveBusinessName(slot: {
  eventType: {
    team: { name: string } | null;
    owner: { name: string | null; username: string | null } | null;
  };
}): string {
  return (
    slot.eventType.team?.name || slot.eventType.owner?.name || slot.eventType.owner?.username || "rOndevu"
  );
}

function resolveScopeFromIds(ownerUserId: number | null, teamId: number | null): WaitlistScope {
  if (teamId) return { type: "team", teamId };
  if (ownerUserId) return { type: "user", userId: ownerUserId };
  throw new ErrorWithCode(ErrorCode.BadRequest, "İşletme kapsamı belirlenemedi.");
}

export class WaitlistService {
  private readonly repository: WaitlistRepository;
  private readonly sendWhatsAppMessage: (params: {
    to: string;
    text: string;
  }) => Promise<EvolutionSendResult>;
  private readonly isWhatsAppConfigured: () => boolean;
  private readonly checkPhoneOtp: typeof checkPhoneVerification;
  private readonly consumePhoneOtp: typeof consumePhoneVerification;
  private readonly assertCustomerNotRestricted: (params: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }) => Promise<void>;
  private readonly notifyBookingCreatedWhatsApp: (bookingUid: string) => Promise<unknown>;
  private readonly getNow: () => Date;
  private readonly defaultAppBaseUrl: string;

  constructor(private readonly deps: IWaitlistServiceDeps) {
    this.repository = deps.repository;
    this.sendWhatsAppMessage = deps.sendWhatsAppMessage ?? sendEvolutionTextMessage;
    this.isWhatsAppConfigured = deps.isWhatsAppConfigured ?? isEvolutionConfigured;
    this.checkPhoneOtp = deps.checkPhoneOtp ?? checkPhoneVerification;
    this.consumePhoneOtp = deps.consumePhoneOtp ?? consumePhoneVerification;
    this.assertCustomerNotRestricted =
      deps.assertCustomerNotRestricted ??
      ((params) => getNoShowPolicyService().assertCustomerNotRestrictedForEventType(params));
    this.notifyBookingCreatedWhatsApp =
      deps.notifyBookingCreatedWhatsApp ?? ((uid) => notifyBookingWhatsAppSafe(uid, "BOOKING_CREATED"));
    this.getNow = deps.now ?? (() => new Date());
    this.defaultAppBaseUrl = (
      deps.appBaseUrl ||
      process.env.NEXT_PUBLIC_WEBAPP_URL ||
      "https://rondevu.org"
    ).replace(/\/$/, "");
  }

  private getVoiceProvider(): VoiceProvider {
    return this.deps.voiceProvider ?? getVoiceProvider();
  }

  private async resolveAuthorizedScope(userId: number, teamId?: number | null): Promise<WaitlistScope> {
    if (teamId) {
      const canManage = await this.repository.isTeamAdminOrOwner(userId, teamId);
      if (!canManage) {
        throw new ErrorWithCode(
          ErrorCode.Forbidden,
          "Bu işletmenin bekleme listesi ayarlarını yönetme yetkiniz yok."
        );
      }
      return { type: "team", teamId };
    }
    return { type: "user", userId };
  }

  private assertRowBelongsToScope(
    scope: WaitlistScope,
    row: { ownerUserId: number | null; teamId: number | null }
  ): void {
    const belongs =
      scope.type === "team"
        ? row.teamId === scope.teamId
        : row.ownerUserId === scope.userId && row.teamId === null;
    if (!belongs) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Bu bekleme listesi kaydına erişim yetkiniz yok.");
    }
  }

  async getSettings(userId: number, teamId?: number | null): Promise<WaitlistSettingsDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const row = await this.repository.findSettings(scope);
    return toSettingsDto(row, scope);
  }

  async updateSettings(
    userId: number,
    teamId: number | null | undefined,
    input: UpdateWaitlistSettingsInput
  ): Promise<WaitlistSettingsDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);

    if (
      input.offerTimeoutMinutes !== undefined &&
      (!Number.isInteger(input.offerTimeoutMinutes) ||
        input.offerTimeoutMinutes < 5 ||
        input.offerTimeoutMinutes > 60)
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Onay süresi 5 ile 60 dakika arasında olmalıdır.");
    }

    if (
      input.maxCascadeAttempts !== undefined &&
      (!Number.isInteger(input.maxCascadeAttempts) ||
        input.maxCascadeAttempts < 1 ||
        input.maxCascadeAttempts > 20)
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Maksimum aktarım sayısı 1 ile 20 arasında olmalıdır.");
    }

    if (
      input.maxActiveEntriesPerCustomer !== undefined &&
      (!Number.isInteger(input.maxActiveEntriesPerCustomer) ||
        input.maxActiveEntriesPerCustomer < 1 ||
        input.maxActiveEntriesPerCustomer > 10)
    ) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Müşteri başına aktif sıra talebi limiti 1 ile 10 arasında olmalıdır."
      );
    }

    const updated = await this.repository.upsertSettings(scope, input);
    return toSettingsDto(updated, scope);
  }

  /**
   * Public endpoint: Creates a multi-filter customer waitlist request with OTP verification,
   * anti-spam active-entry cap, and NoShowPolicyService restriction enforcement.
   */
  async createEntry(input: CreateWaitlistEntryInput): Promise<WaitlistEntryDto> {
    const now = this.getNow();
    const customerName = input.customerName.trim();
    if (customerName.length < 2 || customerName.length > 120) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Lütfen geçerli bir ad soyad girin.");
    }

    const normalizedPhone = normalizePhoneNumber(input.customerPhone, "general");
    if (!normalizedPhone || !E164_REGEX.test(normalizedPhone)) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Geçerli bir telefon numarası girin (örn: 05XX XXX XX XX)."
      );
    }

    const dateFrom = new Date(input.dateFrom);
    const dateTo = new Date(input.dateTo);
    if (Number.isNaN(dateFrom.getTime()) || Number.isNaN(dateTo.getTime())) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçerli bir tarih aralığı seçin.");
    }
    if (dateTo.getTime() <= dateFrom.getTime()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Bitiş tarihi başlangıç tarihinden sonra olmalıdır.");
    }
    if (dateTo.getTime() <= now.getTime()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Seçilen tarih aralığı geçmişte olamaz.");
    }

    // Resolve business scope from eventTypeId (authoritative) or explicit ownerUserId/teamId
    let scope: WaitlistScope;
    const resolvedEventTypeId: number | null = input.eventTypeId ?? null;
    if (resolvedEventTypeId) {
      const eventType = await this.repository.findEventTypeContext(resolvedEventTypeId);
      if (!eventType) {
        throw new ErrorWithCode(ErrorCode.EventTypeNotFound, "Seçilen hizmet bulunamadı.");
      }
      scope = resolveScopeFromIds(eventType.userId, eventType.teamId);
    } else {
      scope = resolveScopeFromIds(input.ownerUserId ?? null, input.teamId ?? null);
    }

    const settingsRow = await this.repository.findSettings(scope);
    const settings = toSettingsDto(settingsRow, scope);
    if (!settings.enabled) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Bu işletme şu anda bekleme listesi talebi kabul etmiyor."
      );
    }

    // No-show restriction check (if eventTypeId is known, delegate directly to NoShowPolicyService)
    if (resolvedEventTypeId) {
      await this.assertCustomerNotRestricted({
        eventTypeId: resolvedEventTypeId,
        attendeeEmail: input.customerEmail ?? null,
        attendeePhone: normalizedPhone,
      });
    } else {
      const standings = await this.repository.findCustomerStandingsForScope(
        scope,
        [normalizedPhone],
        input.customerEmail ? [input.customerEmail.trim().toLowerCase()] : []
      );
      const restricted = standings.find(
        (s) => s.restrictedUntil !== null && s.restrictedUntil.getTime() > now.getTime()
      );
      if (restricted) {
        throw new ErrorWithCode(
          ErrorCode.CustomerBookingRestricted,
          "Katılım politikası nedeniyle şu anda bekleme listesine talep oluşturamazsınız."
        );
      }
    }

    // Anti-spam active entry cap per customer phone in this business
    const activeCount = await this.repository.countActiveEntriesForCustomer(scope, normalizedPhone);
    if (activeCount >= settings.maxActiveEntriesPerCustomer) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        `Bu işletmede en fazla ${settings.maxActiveEntriesPerCustomer} aktif bekleme listesi talebiniz olabilir.`
      );
    }

    // Phone OTP verification
    let phoneVerifiedAt: Date | null = null;
    if (settings.requirePhoneOtp) {
      const code = input.verificationCode?.trim();
      if (!code) {
        throw new ErrorWithCode(
          ErrorCode.InvalidVerificationCode,
          "Sıra talebi oluşturmak için telefon doğrulama kodu gereklidir."
        );
      }
      const otpResult = await this.checkPhoneOtp(normalizedPhone, code);
      if (!otpResult.success) {
        throw new ErrorWithCode(
          ErrorCode.InvalidVerificationCode,
          otpResult.error || "Doğrulama kodu geçersiz veya süresi doldu."
        );
      }
      this.consumePhoneOtp(normalizedPhone, code);
      phoneVerifiedAt = now;
    }

    const daysOfWeek = normalizeDaysOfWeek(input.daysOfWeek);
    const timeRanges = normalizeTimeRanges(input.timeRanges);
    const preferredChannel = input.preferredChannel ?? settings.defaultChannel;

    const entry = await this.repository.createEntry({
      publicToken: generateSecureToken("wle"),
      ownerUserId: scope.type === "user" ? scope.userId : null,
      teamId: scope.type === "team" ? scope.teamId : null,
      eventTypeId: resolvedEventTypeId,
      preferredStaffUserId: input.preferredStaffUserId ?? null,
      customerName,
      customerPhone: normalizedPhone,
      customerEmail: input.customerEmail?.trim().toLowerCase() || null,
      customerTimeZone: input.customerTimeZone || "Europe/Istanbul",
      customerLocale: input.customerLocale || "tr",
      dateFrom,
      dateTo,
      daysOfWeek,
      timeRanges,
      preferredChannel,
      whatsappConsentAt: input.whatsappConsent ? now : null,
      phoneVerifiedAt,
      notes: input.notes?.trim() || null,
      expiresAt: dateTo,
    });

    return toEntryDto(entry);
  }

  async getEntryByToken(publicToken: string): Promise<WaitlistEntryDto> {
    const entry = await this.repository.findEntryByToken(publicToken);
    if (!entry) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Bekleme listesi talebi bulunamadı.");
    }
    return toEntryDto(entry);
  }

  async cancelEntryByToken(publicToken: string): Promise<WaitlistEntryDto> {
    const entry = await this.repository.findEntryByToken(publicToken);
    if (!entry) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Bekleme listesi talebi bulunamadı.");
    }
    if (entry.status === WaitlistEntryStatus.CONFIRMED || entry.status === WaitlistEntryStatus.CANCELLED) {
      return toEntryDto(entry);
    }
    const updated = await this.repository.updateEntryStatus(entry.id, WaitlistEntryStatus.CANCELLED);
    return toEntryDto(updated);
  }

  async listEntries(
    userId: number,
    teamId: number | null | undefined,
    options?: { status?: WaitlistEntryStatus; eventTypeId?: number; limit?: number }
  ): Promise<WaitlistEntryDto[]> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const rows = await this.repository.listEntriesForScope(scope, options);
    return rows.map(toEntryDto);
  }

  async cancelEntryAsAdmin(
    userId: number,
    teamId: number | null | undefined,
    entryId: number
  ): Promise<WaitlistEntryDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const entry = await this.repository.findEntryById(entryId);
    if (!entry) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Bekleme listesi talebi bulunamadı.");
    }
    this.assertRowBelongsToScope(scope, entry);
    const updated = await this.repository.updateEntryStatus(entry.id, WaitlistEntryStatus.CANCELLED);
    return toEntryDto(updated);
  }

  async listSlots(
    userId: number,
    teamId: number | null | undefined,
    options?: { status?: WaitlistSlotStatus; limit?: number }
  ): Promise<WaitlistSlotDto[]> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const rows = await this.repository.listSlotsForScope(scope, options);
    return rows.map(toSlotDto);
  }

  async cancelSlot(
    userId: number,
    teamId: number | null | undefined,
    slotId: number
  ): Promise<WaitlistSlotDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const slot = await this.repository.findSlotById(slotId);
    if (!slot) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Boş randevu slotu bulunamadı.");
    }
    this.assertRowBelongsToScope(scope, slot);
    const updated = await this.repository.cancelSlot(slot.id, this.getNow());
    return toSlotDto(updated);
  }

  /**
   * Hook called when an existing booking is cancelled or rescheduled.
   * Creates a WaitlistSlot (if enabled & not already tracked) and triggers cascade matching.
   */
  async handleBookingFreed(params: {
    source: WaitlistSlotSource;
    sourceBookingId?: number | null;
    eventTypeId: number | null | undefined;
    staffUserId?: number | null;
    startTime: Date;
    endTime: Date;
    timeZone?: string | null;
    appBaseUrl?: string;
  }): Promise<WaitlistCascadeOutcome | null> {
    const now = this.getNow();
    if (!params.eventTypeId || params.startTime.getTime() <= now.getTime()) {
      return null;
    }

    const eventType = await this.repository.findEventTypeContext(params.eventTypeId);
    if (!eventType) return null;

    const scope = resolveScopeFromIds(eventType.userId, eventType.teamId);
    const settingsRow = await this.repository.findSettings(scope);
    const settings = toSettingsDto(settingsRow, scope);

    if (!settings.enabled) {
      return { slotId: 0, status: "DISABLED" };
    }
    if (params.source === WaitlistSlotSource.CANCELLATION && !settings.autoCascadeOnCancel) {
      return { slotId: 0, status: "DISABLED" };
    }
    if (params.source === WaitlistSlotSource.RESCHEDULE && !settings.autoCascadeOnReschedule) {
      return { slotId: 0, status: "DISABLED" };
    }

    const staffUserId = params.staffUserId ?? eventType.userId ?? null;
    const existing = await this.repository.findExistingActiveSlot({
      eventTypeId: eventType.id,
      staffUserId,
      startTime: params.startTime,
    });

    const slot =
      existing ??
      (await this.repository.createSlot({
        publicToken: generateSecureToken("wls"),
        ownerUserId: scope.type === "user" ? scope.userId : null,
        teamId: scope.type === "team" ? scope.teamId : null,
        eventTypeId: eventType.id,
        staffUserId,
        source: params.source,
        sourceBookingId: params.sourceBookingId ?? null,
        startTime: params.startTime,
        endTime: params.endTime,
        timeZone:
          params.timeZone || eventType.team?.timeZone || eventType.owner?.timeZone || "Europe/Istanbul",
      }));

    return this.cascadeSlotToNextCandidate(slot.id, params.appBaseUrl);
  }

  /**
   * Business panel action: Manually opens an empty slot and starts cascade (or publishes directly).
   */
  async openManualSlot(
    userId: number,
    input: OpenManualWaitlistSlotInput
  ): Promise<{ slot: WaitlistSlotDto; cascade: WaitlistCascadeOutcome }> {
    const scope = await this.resolveAuthorizedScope(userId, input.teamId);
    const now = this.getNow();

    const eventType = await this.repository.findEventTypeContext(input.eventTypeId);
    if (!eventType) {
      throw new ErrorWithCode(ErrorCode.EventTypeNotFound, "Hizmet bulunamadı.");
    }
    const eventScope = resolveScopeFromIds(eventType.userId, eventType.teamId);
    if (
      eventScope.type !== scope.type ||
      (eventScope.type === "team" && scope.type === "team" && eventScope.teamId !== scope.teamId) ||
      (eventScope.type === "user" && scope.type === "user" && eventScope.userId !== scope.userId)
    ) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Bu hizmet için boş slot açma yetkiniz yok.");
    }

    const startTime = new Date(input.startTime);
    if (Number.isNaN(startTime.getTime()) || startTime.getTime() <= now.getTime()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Boş slot başlangıç saati gelecekte olmalıdır.");
    }

    const endTime = input.endTime
      ? new Date(input.endTime)
      : new Date(startTime.getTime() + Math.max(5, eventType.length) * 60 * 1000);

    if (Number.isNaN(endTime.getTime()) || endTime.getTime() <= startTime.getTime()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Bitiş saati başlangıç saatinden sonra olmalıdır.");
    }

    const staffUserId = input.staffUserId ?? eventType.userId ?? userId;
    if (staffUserId) {
      const hasConflict = await this.repository.hasConflictingBooking({
        hostUserId: staffUserId,
        startTime,
        endTime,
      });
      if (hasConflict) {
        throw new ErrorWithCode(
          ErrorCode.BookingConflict,
          "Bu saatte zaten bir randevu var; çakışan saat boş randevu olarak duyurulamaz."
        );
      }
    }

    const slot = await this.repository.createSlot({
      publicToken: generateSecureToken("wls"),
      ownerUserId: scope.type === "user" ? scope.userId : null,
      teamId: scope.type === "team" ? scope.teamId : null,
      eventTypeId: eventType.id,
      staffUserId,
      source: WaitlistSlotSource.MANUAL,
      sourceBookingId: null,
      startTime,
      endTime,
      timeZone: eventType.team?.timeZone || eventType.owner?.timeZone || "Europe/Istanbul",
      announcementNote: input.announcementNote?.trim() || null,
    });

    if (input.publishDirectly) {
      const announced = await this.repository.markSlotAnnounced({
        slotId: slot.id,
        announcementNote: input.announcementNote?.trim() || null,
        now,
      });
      return {
        slot: toSlotDto(announced),
        cascade: { slotId: slot.id, status: "ANNOUNCED" },
      };
    }

    const cascade = await this.cascadeSlotToNextCandidate(slot.id, input.appBaseUrl);
    const refreshed = (await this.repository.findSlotById(slot.id)) ?? slot;
    return { slot: toSlotDto(refreshed), cascade };
  }

  async triggerCascadeAsAdmin(
    userId: number,
    teamId: number | null | undefined,
    slotId: number,
    appBaseUrl?: string
  ): Promise<WaitlistCascadeOutcome> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const slot = await this.repository.findSlotById(slotId);
    if (!slot) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Boş randevu slotu bulunamadı.");
    }
    this.assertRowBelongsToScope(scope, slot);
    return this.cascadeSlotToNextCandidate(slot.id, appBaseUrl);
  }

  async publishSlotAnnouncement(
    userId: number,
    teamId: number | null | undefined,
    slotId: number,
    announcementNote?: string | null
  ): Promise<WaitlistSlotDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const slot = await this.repository.findSlotById(slotId);
    if (!slot) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Boş randevu slotu bulunamadı.");
    }
    this.assertRowBelongsToScope(scope, slot);

    if (slot.status === WaitlistSlotStatus.FILLED || slot.status === WaitlistSlotStatus.CANCELLED) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Dolu veya iptal edilmiş bir slot duyurulamaz.");
    }
    if (slot.activeOfferId !== null) {
      throw new ErrorWithCode(
        ErrorCode.BookingConflict,
        "Bu slot şu anda bir aday için geçici kilit altında."
      );
    }

    const announced = await this.repository.markSlotAnnounced({
      slotId: slot.id,
      announcementNote: announcementNote?.trim() || slot.announcementNote,
      now: this.getNow(),
    });
    return toSlotDto(announced);
  }

  /**
   * Core Cascade Engine:
   * Ranks eligible candidates, acquires an atomic slot lock, dispatches WhatsApp and/or VoiceProvider IVR,
   * and falls back to public announcement when the queue is empty (if configured).
   */
  async cascadeSlotToNextCandidate(slotId: number, appBaseUrl?: string): Promise<WaitlistCascadeOutcome> {
    const now = this.getNow();
    const slot = await this.repository.findSlotById(slotId);
    if (!slot) {
      return { slotId, status: "SLOT_UNAVAILABLE" };
    }

    if (
      slot.status === WaitlistSlotStatus.FILLED ||
      slot.status === WaitlistSlotStatus.CANCELLED ||
      slot.status === WaitlistSlotStatus.EXPIRED ||
      slot.startTime.getTime() <= now.getTime()
    ) {
      return { slotId: slot.id, status: "SLOT_UNAVAILABLE" };
    }

    if (slot.activeOfferId !== null) {
      return { slotId: slot.id, status: "ALREADY_LOCKED" };
    }

    const scope = resolveScopeFromIds(slot.ownerUserId, slot.teamId);
    const settingsRow = await this.repository.findSettings(scope);
    const settings = toSettingsDto(settingsRow, scope);

    if (slot.cascadeAttemptCount >= settings.maxCascadeAttempts) {
      if (settings.autoAnnounceWhenQueueEmpty && settings.allowPublicAnnouncement) {
        await this.repository.markSlotAnnounced({ slotId: slot.id, now });
        return { slotId: slot.id, status: "ANNOUNCED" };
      }
      return { slotId: slot.id, status: "MAX_ATTEMPTS_REACHED" };
    }

    const candidates = await this.repository.findActiveCandidateEntriesForSlot({
      scope,
      eventTypeId: slot.eventTypeId,
      slotStartTime: slot.startTime,
      now,
    });

    const excludedEntryIds = new Set<number>(slot.offers.map((o) => o.entryId));

    // Bulk load NoShow standings in a single query and index with Map (O(n), never O(n^2))
    const candidatePhones = Array.from(new Set(candidates.map((c) => c.customerPhone)));
    const candidateEmails = Array.from(
      new Set(candidates.map((c) => c.customerEmail).filter((e): e is string => Boolean(e)))
    );
    const standingRows = await this.repository.findCustomerStandingsForScope(
      scope,
      candidatePhones,
      candidateEmails
    );

    const standingByPhone = new Map<string, CandidateStandingSignal>();
    const standingByEmail = new Map<string, CandidateStandingSignal>();
    for (const row of standingRows) {
      const signal: CandidateStandingSignal = {
        consecutiveAttendedCount: row.consecutiveAttendedCount,
        loyaltyEligible: row.loyaltyEligible,
        noShowCount: row.noShowCount,
        isRestricted: row.restrictedUntil !== null && row.restrictedUntil.getTime() > now.getTime(),
      };
      if (row.customerPhone) standingByPhone.set(row.customerPhone, signal);
      if (row.customerEmail) standingByEmail.set(row.customerEmail.toLowerCase(), signal);
    }

    const standingsByEntryId = new Map<number, CandidateStandingSignal>();
    for (const entry of candidates) {
      const match =
        standingByPhone.get(entry.customerPhone) ??
        (entry.customerEmail ? standingByEmail.get(entry.customerEmail.toLowerCase()) : undefined);
      if (match) {
        standingsByEntryId.set(entry.id, match);
      }
    }

    const normalizedEntries = candidates.map((c) => ({
      ...c,
      timeRanges: normalizeTimeRanges(c.timeRanges),
    }));

    const ranked = rankWaitlistCandidates({
      entries: normalizedEntries,
      slot: {
        eventTypeId: slot.eventTypeId,
        staffUserId: slot.staffUserId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeZone: slot.timeZone,
      },
      excludedEntryIds,
      standingsByEntryId,
      strategy: settings.rankingStrategy,
      now,
    });

    if (ranked.length === 0) {
      if (settings.autoAnnounceWhenQueueEmpty && settings.allowPublicAnnouncement) {
        await this.repository.markSlotAnnounced({ slotId: slot.id, now });
        return { slotId: slot.id, status: "ANNOUNCED" };
      }
      return { slotId: slot.id, status: "NO_MATCH" };
    }

    const cleanBaseUrl = (appBaseUrl || this.defaultAppBaseUrl).replace(/\/$/, "");
    let currentLockVersion = slot.lockVersion;
    let currentAttempt = slot.cascadeAttemptCount;

    for (const candidate of ranked) {
      if (currentAttempt >= settings.maxCascadeAttempts) {
        return { slotId: slot.id, status: "MAX_ATTEMPTS_REACHED" };
      }

      const channel = resolveEffectiveOfferChannel({
        businessChannel: settings.defaultChannel,
        candidatePreference: candidate.entry.preferredChannel,
        hasWhatsappConsent: Boolean(candidate.entry.whatsappConsentAt),
      });

      const expiresAt = new Date(now.getTime() + settings.offerTimeoutMinutes * 60 * 1000);
      const token = generateSecureToken("wlo");
      const cascadeOrder = currentAttempt + 1;

      const offer = await this.repository.acquireAtomicOfferLock({
        slotId: slot.id,
        expectedLockVersion: currentLockVersion,
        entryId: candidate.entry.id,
        token,
        cascadeOrder,
        matchScore: candidate.score,
        channel,
        expiresAt,
        now,
      });

      if (!offer) {
        // Either another worker locked the slot concurrently or candidate was just offered another slot
        const latestSlot = await this.repository.findSlotById(slot.id);
        if (!latestSlot || latestSlot.activeOfferId !== null) {
          return { slotId: slot.id, status: "ALREADY_LOCKED" };
        }
        currentLockVersion = latestSlot.lockVersion;
        continue;
      }

      currentLockVersion += 1;
      currentAttempt += 1;

      const dispatched = await this.dispatchOfferNotifications({
        offer,
        slot,
        candidate: candidate.entry,
        channel,
        timeoutMinutes: settings.offerTimeoutMinutes,
        appBaseUrl: cleanBaseUrl,
        now,
      });

      if (!dispatched.anySucceeded) {
        // Both/selected delivery channels failed: release lock and cascade immediately to next candidate
        await this.repository.releaseOfferAndUnlockSlot({
          offerId: offer.id,
          slotId: slot.id,
          entryId: candidate.entry.id,
          targetOfferStatus: WaitlistOfferStatus.FAILED,
          restoreEntryToActive: true,
          now: this.getNow(),
        });
        currentLockVersion += 1;
        continue;
      }

      return {
        slotId: slot.id,
        status: "OFFERED",
        offerId: offer.id,
        offerToken: offer.token,
        entryId: candidate.entry.id,
        channel,
        matchScore: candidate.score,
      };
    }

    if (settings.autoAnnounceWhenQueueEmpty && settings.allowPublicAnnouncement) {
      await this.repository.markSlotAnnounced({ slotId: slot.id, now: this.getNow() });
      return { slotId: slot.id, status: "ANNOUNCED" };
    }

    return { slotId: slot.id, status: "NO_MATCH" };
  }

  private async dispatchOfferNotifications(params: {
    offer: WaitlistOfferRow;
    slot: WaitlistSlotRow;
    candidate: Pick<WaitlistEntryRow, "customerName" | "customerPhone">;
    channel: WaitlistChannel;
    timeoutMinutes: number;
    appBaseUrl: string;
    now: Date;
  }): Promise<{ anySucceeded: boolean }> {
    const businessName = resolveBusinessName(params.slot);
    const staffName = params.slot.staffUser?.name || params.slot.staffUser?.username || null;
    const offerUrl = `${params.appBaseUrl}/waitlist/offer/${params.offer.token}`;
    let whatsappOk = false;
    let voiceOk = false;

    const shouldSendWhatsapp =
      params.channel === WaitlistChannel.WHATSAPP || params.channel === WaitlistChannel.BOTH;
    const shouldCallVoice =
      params.channel === WaitlistChannel.VOICE || params.channel === WaitlistChannel.BOTH;

    if (shouldSendWhatsapp) {
      if (this.isWhatsAppConfigured()) {
        const text = buildWaitlistWhatsAppOfferMessage({
          businessName,
          serviceTitle: params.slot.eventType.title,
          customerName: params.candidate.customerName,
          startTime: params.slot.startTime,
          timeZone: params.slot.timeZone,
          timeoutMinutes: params.timeoutMinutes,
          offerUrl,
          staffName,
        });
        try {
          const waResult = await this.sendWhatsAppMessage({
            to: params.candidate.customerPhone,
            text,
          });
          whatsappOk = waResult.success;
          await this.repository.updateOfferDeliveryMetadata(params.offer.id, {
            whatsappMessageId: waResult.messageId ?? null,
            whatsappSentAt: waResult.success ? params.now : null,
            whatsappError: waResult.success ? null : (waResult.error ?? "WhatsApp mesajı gönderilemedi."),
          });
        } catch (err) {
          await this.repository.updateOfferDeliveryMetadata(params.offer.id, {
            whatsappError: err instanceof Error ? err.message : String(err),
          });
        }
      } else {
        await this.repository.updateOfferDeliveryMetadata(params.offer.id, {
          whatsappError: "WhatsApp servisi yapılandırılmamış.",
        });
      }
    }

    if (shouldCallVoice) {
      const provider = this.getVoiceProvider();
      const timeLabel = formatTurkishSlotDateTime(params.slot.startTime, params.slot.timeZone);
      const outboundUrl = `${params.appBaseUrl}/api/webhooks/${provider.id}/waitlist/outbound?offerId=${params.offer.id}`;
      const gatherActionUrl = `${params.appBaseUrl}/api/webhooks/${provider.id}/waitlist/gather?offerId=${params.offer.id}`;
      const statusCallbackUrl = `${params.appBaseUrl}/api/webhooks/${provider.id}/waitlist/status?offerId=${params.offer.id}`;
      const promptText = buildWaitlistVoiceOfferPromptText({
        businessName,
        serviceTitle: params.slot.eventType.title,
        customerName: params.candidate.customerName,
        timeLabel,
        timeoutMinutes: params.timeoutMinutes,
      });

      try {
        const voiceResult = await provider.placeCall({
          to: params.candidate.customerPhone,
          callId: params.offer.id,
          appBaseUrl: params.appBaseUrl,
          twimlUrl: outboundUrl,
          gatherActionUrl,
          statusCallbackUrl,
          promptText,
          businessName,
          customerName: params.candidate.customerName,
          timeLabel,
        });
        voiceOk = voiceResult.success;
        await this.repository.updateOfferDeliveryMetadata(params.offer.id, {
          voiceCallSid: voiceResult.callSid ?? null,
          voiceCalledAt: voiceResult.success ? params.now : null,
          voiceError: voiceResult.success ? null : (voiceResult.error ?? "Sesli arama başlatılamadı."),
        });
      } catch (err) {
        await this.repository.updateOfferDeliveryMetadata(params.offer.id, {
          voiceError: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { anySucceeded: whatsappOk || voiceOk };
  }

  async getPublicOfferDetails(token: string): Promise<PublicWaitlistOfferDetailsDto> {
    const offer = await this.repository.findOfferWithContextByToken(token);
    if (!offer) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Teklif bulunamadı.");
    }
    const now = this.getNow();
    const isExpired =
      offer.status === WaitlistOfferStatus.EXPIRED || offer.expiresAt.getTime() <= now.getTime();
    const canRespond = offer.status === WaitlistOfferStatus.PENDING && !isExpired;

    return {
      token: offer.token,
      entryPublicToken: offer.entry.publicToken,
      status:
        isExpired && offer.status === WaitlistOfferStatus.PENDING
          ? WaitlistOfferStatus.EXPIRED
          : offer.status,
      sentAt: offer.sentAt.toISOString(),
      expiresAt: offer.expiresAt.toISOString(),
      isExpired,
      canRespond,
      businessName: resolveBusinessName(offer.slot),
      serviceTitle: offer.slot.eventType.title,
      staffName: offer.slot.staffUser?.name || offer.slot.staffUser?.username || null,
      startTime: offer.slot.startTime.toISOString(),
      endTime: offer.slot.endTime.toISOString(),
      timeZone: offer.slot.timeZone,
      customerName: offer.entry.customerName,
      bookingUid: offer.booking?.uid ?? null,
    };
  }

  /**
   * Public one-click accept/decline via WhatsApp link or web page.
   */
  async respondToOfferByToken(params: {
    token: string;
    action: "accept" | "decline";
    responseChannel?: string;
    appBaseUrl?: string;
  }): Promise<WaitlistOfferResponseResult> {
    const offer = await this.repository.findOfferWithContextByToken(params.token);
    if (!offer) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Teklif bulunamadı.");
    }

    return this.handleOfferDecision({
      offer,
      action: params.action,
      responseChannel: params.responseChannel ?? "whatsapp_link",
      appBaseUrl: params.appBaseUrl,
    });
  }

  private async handleOfferDecision(params: {
    offer: OfferWithSlotContext;
    action: "accept" | "decline";
    responseChannel: string;
    voiceDigitPressed?: string | null;
    appBaseUrl?: string;
  }): Promise<WaitlistOfferResponseResult> {
    const now = this.getNow();
    const { offer } = params;

    if (offer.status === WaitlistOfferStatus.CONFIRMED) {
      return {
        offerId: offer.id,
        status: WaitlistOfferStatus.CONFIRMED,
        bookingId: offer.bookingId,
        bookingUid: offer.booking?.uid ?? null,
        message: "Randevunuz zaten onaylanmış.",
      };
    }

    if (offer.status !== WaitlistOfferStatus.PENDING) {
      return {
        offerId: offer.id,
        status: offer.status,
        message: "Bu teklif artık geçerli değil.",
      };
    }

    if (offer.expiresAt.getTime() <= now.getTime()) {
      const released = await this.repository.releaseOfferAndUnlockSlot({
        offerId: offer.id,
        slotId: offer.slot.id,
        entryId: offer.entry.id,
        targetOfferStatus: WaitlistOfferStatus.EXPIRED,
        restoreEntryToActive: true,
        now,
      });
      const cascadedToNext = released
        ? await this.cascadeSlotToNextCandidate(offer.slot.id, params.appBaseUrl)
        : null;
      return {
        offerId: offer.id,
        status: WaitlistOfferStatus.EXPIRED,
        cascadedToNext,
        message: "Bu teklifin onay süresi doldu ve slot sıradaki adaya aktarıldı.",
      };
    }

    if (params.action === "accept") {
      const result = await this.repository.confirmOfferAndCreateBookingAtomically({
        offerId: offer.id,
        responseChannel: params.responseChannel,
        voiceDigitPressed: params.voiceDigitPressed,
        now,
      });

      if (!result.confirmed) {
        return {
          offerId: offer.id,
          status: result.reason === "expired" ? WaitlistOfferStatus.EXPIRED : WaitlistOfferStatus.CANCELLED,
          message: result.reason === "expired" ? "Teklifin süresi doldu." : "Bu teklif artık onaylanamıyor.",
        };
      }

      if (result.bookingUid) {
        await this.notifyBookingCreatedWhatsApp(result.bookingUid).catch((err) => {
          log.warn("Failed to send post-waitlist booking WhatsApp confirmation", {
            bookingUid: result.bookingUid,
            error: err instanceof Error ? err.message : String(err),
          });
        });
      }

      return {
        offerId: offer.id,
        status: WaitlistOfferStatus.CONFIRMED,
        bookingId: result.bookingId ?? null,
        bookingUid: result.bookingUid ?? null,
        message: "Randevunuz onaylandı ve takvime eklendi.",
      };
    }

    // Decline: release atomic lock and cascade immediately to the next candidate
    const released = await this.repository.releaseOfferAndUnlockSlot({
      offerId: offer.id,
      slotId: offer.slot.id,
      entryId: offer.entry.id,
      targetOfferStatus: WaitlistOfferStatus.DECLINED,
      responseChannel: params.responseChannel,
      voiceDigitPressed: params.voiceDigitPressed,
      restoreEntryToActive: true,
      now,
    });

    const cascadedToNext = released
      ? await this.cascadeSlotToNextCandidate(offer.slot.id, params.appBaseUrl)
      : null;

    return {
      offerId: offer.id,
      status: WaitlistOfferStatus.DECLINED,
      cascadedToNext,
      message: "Teklif reddedildi ve boşalan saat sıradaki adaya aktarıldı.",
    };
  }

  /**
   * Twilio Voice outbound TwiML endpoint handler for a waitlist offer.
   */
  async buildWaitlistOutboundTwiml(offerId: number, appBaseUrl: string): Promise<string> {
    const offer = await this.repository.findOfferWithContextById(offerId);
    if (!offer || offer.status !== WaitlistOfferStatus.PENDING) {
      return buildWaitlistVoiceGatherResponseTwiml({ outcome: "expired" });
    }
    const cleanBaseUrl = appBaseUrl.replace(/\/$/, "");
    const businessName = resolveBusinessName(offer.slot);
    const timeLabel = formatTurkishSlotDateTime(offer.slot.startTime, offer.slot.timeZone);
    const timeoutMinutes = Math.max(
      1,
      Math.round((offer.expiresAt.getTime() - offer.sentAt.getTime()) / 60_000)
    );

    return buildWaitlistVoiceOfferTwiml({
      businessName,
      serviceTitle: offer.slot.eventType.title,
      customerName: offer.entry.customerName,
      timeLabel,
      timeoutMinutes,
      gatherActionUrl: `${cleanBaseUrl}/api/webhooks/twilio/waitlist/gather?offerId=${offer.id}`,
    });
  }

  /**
   * Handles DTMF digit (1 = Confirm, 2 = Decline & Cascade) from Twilio Voice or NetGSM IVR.
   */
  async handleWaitlistVoiceGather(params: {
    offerId?: number | null;
    callSid?: string | null;
    digit: string | null | undefined;
    appBaseUrl: string;
  }): Promise<{
    twiml: string;
    promptText: string;
    status: WaitlistOfferStatus | null;
    bookingUid?: string | null;
  }> {
    const offer = params.offerId
      ? await this.repository.findOfferWithContextById(params.offerId)
      : params.callSid
        ? await this.repository.findOfferWithContextByVoiceCallSid(params.callSid)
        : null;

    if (!offer) {
      return {
        twiml: buildWaitlistVoiceGatherResponseTwiml({ outcome: "expired" }),
        promptText: buildWaitlistVoiceGatherResponseText({ outcome: "expired" }),
        status: null,
      };
    }

    const businessName = resolveBusinessName(offer.slot);
    const cleanDigit = params.digit?.trim();

    if (cleanDigit === "1") {
      const res = await this.handleOfferDecision({
        offer,
        action: "accept",
        responseChannel: "voice_ivr",
        voiceDigitPressed: "1",
        appBaseUrl: params.appBaseUrl,
      });
      const outcome = res.status === WaitlistOfferStatus.CONFIRMED ? "confirmed" : "expired";
      return {
        twiml: buildWaitlistVoiceGatherResponseTwiml({ outcome, businessName }),
        promptText: buildWaitlistVoiceGatherResponseText({ outcome, businessName }),
        status: res.status,
        bookingUid: res.bookingUid ?? null,
      };
    }

    if (cleanDigit === "2") {
      const res = await this.handleOfferDecision({
        offer,
        action: "decline",
        responseChannel: "voice_ivr",
        voiceDigitPressed: "2",
        appBaseUrl: params.appBaseUrl,
      });
      const outcome = res.status === WaitlistOfferStatus.DECLINED ? "declined" : "expired";
      return {
        twiml: buildWaitlistVoiceGatherResponseTwiml({ outcome, businessName }),
        promptText: buildWaitlistVoiceGatherResponseText({ outcome, businessName }),
        status: res.status,
      };
    }

    const cleanBaseUrl = params.appBaseUrl.replace(/\/$/, "");
    const retryActionUrl = `${cleanBaseUrl}/api/webhooks/twilio/waitlist/gather?offerId=${offer.id}`;
    return {
      twiml: buildWaitlistVoiceGatherResponseTwiml({
        outcome: "invalid",
        businessName,
        retryActionUrl,
      }),
      promptText: buildWaitlistVoiceGatherResponseText({ outcome: "invalid", businessName }),
      status: offer.status,
    };
  }

  /**
   * Handles call status callbacks (no-answer, busy, failed) from Twilio Voice or NetGSM.
   * For VOICE-only offers, unreachable calls immediately cascade to the next candidate.
   */
  async handleWaitlistVoiceStatus(params: {
    offerId?: number | null;
    callSid?: string | null;
    callStatus: string | null | undefined;
    appBaseUrl?: string;
  }): Promise<{ updated: boolean; cascaded: boolean; status: WaitlistOfferStatus | null }> {
    const offer = params.offerId
      ? await this.repository.findOfferWithContextById(params.offerId)
      : params.callSid
        ? await this.repository.findOfferWithContextByVoiceCallSid(params.callSid)
        : null;

    if (!offer || offer.status !== WaitlistOfferStatus.PENDING) {
      return { updated: false, cascaded: false, status: offer?.status ?? null };
    }

    const normalized = mapNetgsmCallStatus(params.callStatus);
    const isUnansweredOrFailed =
      normalized === "no-answer" ||
      normalized === "busy" ||
      normalized === "failed" ||
      normalized === "canceled" ||
      (normalized === "completed" && !offer.voiceDigitPressed);

    if (!isUnansweredOrFailed) {
      return { updated: false, cascaded: false, status: offer.status };
    }

    await this.repository.updateOfferDeliveryMetadata(offer.id, {
      voiceError: `Voice CallStatus: ${normalized}`,
    });

    // If offer was VOICE-only (no WhatsApp link waiting for click), release lock and cascade immediately
    if (offer.channel === WaitlistChannel.VOICE) {
      const released = await this.repository.releaseOfferAndUnlockSlot({
        offerId: offer.id,
        slotId: offer.slot.id,
        entryId: offer.entry.id,
        targetOfferStatus: WaitlistOfferStatus.EXPIRED,
        responseChannel: "voice_no_answer",
        restoreEntryToActive: true,
        now: this.getNow(),
      });
      if (released) {
        await this.cascadeSlotToNextCandidate(offer.slot.id, params.appBaseUrl);
        return { updated: true, cascaded: true, status: WaitlistOfferStatus.EXPIRED };
      }
    }

    return { updated: true, cascaded: false, status: offer.status };
  }

  /**
   * Cron/scheduler worker: Expires timed-out PENDING offers, unlocks slots, and cascades to next candidates.
   */
  async processExpiredOffers(appBaseUrl?: string): Promise<WaitlistCronProcessSummary> {
    const now = this.getNow();
    const summary: WaitlistCronProcessSummary = {
      expiredOffersProcessed: 0,
      cascadedCount: 0,
      announcedCount: 0,
      exhaustedCount: 0,
      expiredEntriesMarked: 0,
      expiredSlotsMarked: 0,
      errors: 0,
    };

    const expiredOffers = await this.repository.findExpiredPendingOffers(now);
    for (const offer of expiredOffers) {
      try {
        const released = await this.repository.releaseOfferAndUnlockSlot({
          offerId: offer.id,
          slotId: offer.slotId,
          entryId: offer.entryId,
          targetOfferStatus: WaitlistOfferStatus.EXPIRED,
          responseChannel: "timeout",
          restoreEntryToActive: true,
          now,
        });

        if (!released) continue;
        summary.expiredOffersProcessed += 1;

        const outcome = await this.cascadeSlotToNextCandidate(offer.slotId, appBaseUrl);
        if (outcome.status === "OFFERED") {
          summary.cascadedCount += 1;
        } else if (outcome.status === "ANNOUNCED") {
          summary.announcedCount += 1;
        } else {
          summary.exhaustedCount += 1;
        }
      } catch (err) {
        summary.errors += 1;
        log.error("Failed processing expired waitlist offer", {
          offerId: offer.id,
          slotId: offer.slotId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const cleanup = await this.repository.expirePastEntriesAndSlots(now);
    summary.expiredEntriesMarked = cleanup.expiredEntries;
    summary.expiredSlotsMarked = cleanup.expiredSlots;

    return summary;
  }

  async getPublicConfig(params: {
    ownerUserId?: number | null;
    teamId?: number | null;
    eventTypeId?: number | null;
  }): Promise<PublicWaitlistConfigDto> {
    let scope: WaitlistScope;
    if (params.eventTypeId) {
      const et = await this.repository.findEventTypeContext(params.eventTypeId);
      if (!et) {
        return {
          enabled: false,
          offerTimeoutMinutes: DEFAULT_WAITLIST_SETTINGS.offerTimeoutMinutes,
          requirePhoneOtp: DEFAULT_WAITLIST_SETTINGS.requirePhoneOtp,
          allowPublicAnnouncement: false,
        };
      }
      scope = resolveScopeFromIds(et.userId, et.teamId);
    } else if (params.teamId || params.ownerUserId) {
      scope = resolveScopeFromIds(params.ownerUserId ?? null, params.teamId ?? null);
    } else {
      return {
        enabled: false,
        offerTimeoutMinutes: DEFAULT_WAITLIST_SETTINGS.offerTimeoutMinutes,
        requirePhoneOtp: DEFAULT_WAITLIST_SETTINGS.requirePhoneOtp,
        allowPublicAnnouncement: false,
      };
    }

    const row = await this.repository.findSettings(scope);
    const settings = toSettingsDto(row, scope);
    return {
      enabled: settings.enabled,
      offerTimeoutMinutes: settings.offerTimeoutMinutes,
      requirePhoneOtp: settings.requirePhoneOtp,
      allowPublicAnnouncement: settings.allowPublicAnnouncement,
    };
  }

  async getPublicAnnouncementByToken(publicToken: string): Promise<PublicWaitlistAnnouncementDetailDto> {
    const slot = await this.repository.findSlotByPublicToken(publicToken);
    if (!slot || !slot.isPublicAnnouncement) {
      return {
        status: "NOT_FOUND",
        announcement: null,
        ownerUserId: null,
        teamId: null,
        requirePhoneOtp: true,
      };
    }

    const now = this.getNow();
    const scope = resolveScopeFromIds(slot.ownerUserId, slot.teamId);
    const settings = toSettingsDto(await this.repository.findSettings(scope), scope);

    const announcement: PublicWaitlistAnnouncementDto = {
      publicToken: slot.publicToken,
      eventTypeId: slot.eventTypeId,
      serviceTitle: slot.eventType.title,
      businessName: resolveBusinessName(slot),
      staffUserId: slot.staffUserId,
      staffName: slot.staffUser?.name || slot.staffUser?.username || null,
      startTime: slot.startTime.toISOString(),
      endTime: slot.endTime.toISOString(),
      timeZone: slot.timeZone,
      announcementNote: slot.announcementNote,
      announcedAt: slot.announcedAt ? slot.announcedAt.toISOString() : null,
    };

    if (slot.status === WaitlistSlotStatus.FILLED) {
      return {
        status: "FILLED",
        announcement,
        ownerUserId: slot.ownerUserId,
        teamId: slot.teamId,
        requirePhoneOtp: settings.requirePhoneOtp,
      };
    }
    if (slot.status === WaitlistSlotStatus.CANCELLED) {
      return {
        status: "CANCELLED",
        announcement,
        ownerUserId: slot.ownerUserId,
        teamId: slot.teamId,
        requirePhoneOtp: settings.requirePhoneOtp,
      };
    }
    if (slot.status === WaitlistSlotStatus.EXPIRED || slot.startTime.getTime() <= now.getTime()) {
      return {
        status: "EXPIRED",
        announcement,
        ownerUserId: slot.ownerUserId,
        teamId: slot.teamId,
        requirePhoneOtp: settings.requirePhoneOtp,
      };
    }
    if (slot.status !== WaitlistSlotStatus.ANNOUNCED || slot.activeOfferId !== null) {
      return {
        status: "FILLED",
        announcement,
        ownerUserId: slot.ownerUserId,
        teamId: slot.teamId,
        requirePhoneOtp: settings.requirePhoneOtp,
      };
    }

    return {
      status: "ANNOUNCED",
      announcement,
      ownerUserId: slot.ownerUserId,
      teamId: slot.teamId,
      requirePhoneOtp: settings.requirePhoneOtp,
    };
  }

  async listPublicAnnouncements(params: {
    ownerUserId?: number | null;
    teamId?: number | null;
    eventTypeId?: number | null;
  }): Promise<PublicWaitlistAnnouncementDto[]> {
    let scope: WaitlistScope;
    if (params.eventTypeId) {
      const et = await this.repository.findEventTypeContext(params.eventTypeId);
      if (!et) return [];
      scope = resolveScopeFromIds(et.userId, et.teamId);
    } else {
      scope = resolveScopeFromIds(params.ownerUserId ?? null, params.teamId ?? null);
    }

    const slots = await this.repository.listPublicAnnouncements({
      scope,
      eventTypeId: params.eventTypeId ?? undefined,
      now: this.getNow(),
    });

    return slots.map((slot) => ({
      publicToken: slot.publicToken,
      eventTypeId: slot.eventTypeId,
      serviceTitle: slot.eventType.title,
      businessName: resolveBusinessName(slot),
      staffUserId: slot.staffUserId,
      staffName: slot.staffUser?.name || slot.staffUser?.username || null,
      startTime: slot.startTime.toISOString(),
      endTime: slot.endTime.toISOString(),
      timeZone: slot.timeZone,
      announcementNote: slot.announcementNote,
      announcedAt: slot.announcedAt ? slot.announcedAt.toISOString() : null,
    }));
  }

  async claimPublicAnnouncement(params: {
    publicToken: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string | null;
    customerTimeZone?: string;
    customerLocale?: string;
    verificationCode?: string | null;
  }): Promise<{ bookingId: number; bookingUid: string; slotId: number }> {
    const slot = await this.repository.findSlotByPublicToken(params.publicToken);
    if (!slot || !slot.isPublicAnnouncement || slot.status !== WaitlistSlotStatus.ANNOUNCED) {
      throw new ErrorWithCode(ErrorCode.BookingConflict, "Bu boş randevu duyurusu artık müsait değil.");
    }

    const normalizedPhone = normalizePhoneNumber(params.customerPhone, "general");
    if (!normalizedPhone || !E164_REGEX.test(normalizedPhone)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçerli bir telefon numarası girin.");
    }

    const customerName = params.customerName.trim();
    if (customerName.length < 2) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçerli bir ad soyad girin.");
    }

    await this.assertCustomerNotRestricted({
      eventTypeId: slot.eventTypeId,
      attendeeEmail: params.customerEmail ?? null,
      attendeePhone: normalizedPhone,
    });

    const scope = resolveScopeFromIds(slot.ownerUserId, slot.teamId);
    const settings = toSettingsDto(await this.repository.findSettings(scope), scope);
    if (settings.requirePhoneOtp) {
      const code = params.verificationCode?.trim();
      if (!code) {
        throw new ErrorWithCode(
          ErrorCode.InvalidVerificationCode,
          "Randevuyu almak için telefon doğrulama kodu gereklidir."
        );
      }
      const otpRes = await this.checkPhoneOtp(normalizedPhone, code);
      if (!otpRes.success) {
        throw new ErrorWithCode(
          ErrorCode.InvalidVerificationCode,
          otpRes.error || "Doğrulama kodu geçersiz."
        );
      }
      this.consumePhoneOtp(normalizedPhone, code);
    }

    const result = await this.repository.claimPublicAnnouncementAtomically({
      publicToken: params.publicToken,
      customerName,
      customerPhone: normalizedPhone,
      customerEmail: params.customerEmail?.trim().toLowerCase() || null,
      customerTimeZone: params.customerTimeZone || slot.timeZone || "Europe/Istanbul",
      customerLocale: params.customerLocale || "tr",
      now: this.getNow(),
    });

    await this.notifyBookingCreatedWhatsApp(result.bookingUid).catch(() => null);
    return result;
  }

  async getStats(userId: number, teamId?: number | null): Promise<WaitlistStatsDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const raw = await this.repository.getStatsForScope(scope);

    const entryMap = new Map(raw.entryCounts.map((e) => [e.status, e._count.id]));
    const slotMap = new Map(raw.slotCounts.map((s) => [s.status, s._count.id]));

    let confirmedOffers = 0;
    let declinedOffers = 0;
    let expiredOffers = 0;
    let responseMinutesSum = 0;
    let responseMinutesCount = 0;

    for (const offer of raw.offers) {
      if (offer.status === WaitlistOfferStatus.CONFIRMED) confirmedOffers += 1;
      else if (offer.status === WaitlistOfferStatus.DECLINED) declinedOffers += 1;
      else if (offer.status === WaitlistOfferStatus.EXPIRED) expiredOffers += 1;

      if (
        offer.respondedAt &&
        (offer.status === WaitlistOfferStatus.CONFIRMED || offer.status === WaitlistOfferStatus.DECLINED)
      ) {
        const diffMin = Math.max(0, (offer.respondedAt.getTime() - offer.sentAt.getTime()) / 60_000);
        responseMinutesSum += diffMin;
        responseMinutesCount += 1;
      }
    }

    const totalOffersSent = raw.offers.length;
    const conversionRate =
      totalOffersSent > 0 ? Math.round((confirmedOffers / totalOffersSent) * 1000) / 10 : null;
    const averageResponseMinutes =
      responseMinutesCount > 0 ? Math.round((responseMinutesSum / responseMinutesCount) * 10) / 10 : null;

    return {
      activeEntries: entryMap.get(WaitlistEntryStatus.ACTIVE) ?? 0,
      offeredEntries: entryMap.get(WaitlistEntryStatus.OFFERED) ?? 0,
      confirmedEntries: entryMap.get(WaitlistEntryStatus.CONFIRMED) ?? 0,
      openSlots:
        (slotMap.get(WaitlistSlotStatus.OPEN) ?? 0) +
        (slotMap.get(WaitlistSlotStatus.LOCKED) ?? 0) +
        (slotMap.get(WaitlistSlotStatus.OFFERING) ?? 0),
      announcedSlots: slotMap.get(WaitlistSlotStatus.ANNOUNCED) ?? 0,
      filledSlots: slotMap.get(WaitlistSlotStatus.FILLED) ?? 0,
      totalOffersSent,
      confirmedOffers,
      declinedOffers,
      expiredOffers,
      conversionRate,
      averageResponseMinutes,
    };
  }
}

export async function notifyWaitlistBookingFreedSafe(params: {
  source: WaitlistSlotSource;
  sourceBookingId?: number | null;
  eventTypeId: number | null | undefined;
  staffUserId?: number | null;
  startTime: Date;
  endTime: Date;
  timeZone?: string | null;
  appBaseUrl?: string;
}): Promise<WaitlistCascadeOutcome | null> {
  try {
    const { getWaitlistService } = await import("../di/WaitlistService.container");
    return await getWaitlistService().handleBookingFreed(params);
  } catch (err) {
    log.error("Waitlist booking-freed hook failed safely", {
      source: params.source,
      eventTypeId: params.eventTypeId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
