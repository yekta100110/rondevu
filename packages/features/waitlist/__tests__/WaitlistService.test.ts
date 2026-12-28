import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import type { VoiceProvider } from "@rondevu/lib/voice";
import {
  WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistOfferStatus,
  WaitlistRankingStrategy,
  WaitlistSlotSource,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CustomerStandingLookupRow,
  OfferWithSlotContext,
  WaitlistEntryRow,
  WaitlistOfferRow,
  WaitlistRepository,
  WaitlistSettingsRow,
  WaitlistSlotRow,
} from "../repositories/WaitlistRepository";
import { WaitlistService } from "../services/WaitlistService";

/**
 * In-memory atomic repository harness simulating DB transactions, optimistic lockVersion,
 * unique activeOfferId lock, and real Booking creation for deterministic concurrency & cascade tests.
 */
class InMemoryWaitlistRepository {
  settings: WaitlistSettingsRow = {
    id: 1,
    ownerUserId: 10,
    teamId: null,
    enabled: true,
    autoCascadeOnCancel: true,
    autoCascadeOnReschedule: true,
    allowPublicAnnouncement: true,
    autoAnnounceWhenQueueEmpty: true,
    defaultChannel: WaitlistChannel.BOTH,
    offerTimeoutMinutes: 15,
    maxCascadeAttempts: 5,
    maxActiveEntriesPerCustomer: 3,
    requirePhoneOtp: true,
    rankingStrategy: WaitlistRankingStrategy.BALANCED,
    createdAt: new Date("2026-12-26T00:00:00Z"),
    updatedAt: new Date("2026-12-26T00:00:00Z"),
  };

  entries: WaitlistEntryRow[] = [];
  slots: WaitlistSlotRow[] = [];
  offers: WaitlistOfferRow[] = [];
  bookings: Array<{ id: number; uid: string; startTime: Date; endTime: Date; attendeePhone: string }> = [];
  standings: CustomerStandingLookupRow[] = [];
  private seq = 100;

  private nextId() {
    this.seq += 1;
    return this.seq;
  }

  async isTeamAdminOrOwner() {
    return true;
  }

  async findEventTypeContext(eventTypeId: number) {
    return {
      id: eventTypeId,
      title: "Klasik Saç Kesimi",
      length: 30,
      userId: 10,
      teamId: null,
      owner: { id: 10, name: "Berber Ali", username: "berber-ali", timeZone: "Europe/Istanbul" },
      team: null,
    };
  }

  async findSettings() {
    return this.settings;
  }

  async upsertSettings(_scope: unknown, data: Partial<WaitlistSettingsRow>) {
    this.settings = { ...this.settings, ...data, updatedAt: new Date() };
    return this.settings;
  }

  async countActiveEntriesForCustomer(_scope: unknown, normalizedPhone: string) {
    return this.entries.filter(
      (e) =>
        e.customerPhone === normalizedPhone &&
        (e.status === WaitlistEntryStatus.ACTIVE || e.status === WaitlistEntryStatus.OFFERED)
    ).length;
  }

  async createEntry(data: {
    publicToken: string;
    ownerUserId: number | null;
    teamId: number | null;
    eventTypeId: number | null;
    preferredStaffUserId: number | null;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    customerTimeZone: string;
    customerLocale: string;
    dateFrom: Date;
    dateTo: Date;
    daysOfWeek: number[];
    timeRanges: unknown;
    preferredChannel: WaitlistChannel;
    whatsappConsentAt: Date | null;
    phoneVerifiedAt: Date | null;
    notes: string | null;
    expiresAt: Date;
  }): Promise<WaitlistEntryRow> {
    const row: WaitlistEntryRow = {
      id: this.nextId(),
      publicToken: data.publicToken,
      ownerUserId: data.ownerUserId,
      teamId: data.teamId,
      eventTypeId: data.eventTypeId,
      eventType: data.eventTypeId ? { id: data.eventTypeId, title: "Klasik Saç Kesimi" } : null,
      preferredStaffUserId: data.preferredStaffUserId,
      preferredStaffUser: data.preferredStaffUserId
        ? { id: data.preferredStaffUserId, name: "Berber Ali", username: "berber-ali" }
        : null,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail,
      customerTimeZone: data.customerTimeZone,
      customerLocale: data.customerLocale,
      dateFrom: data.dateFrom,
      dateTo: data.dateTo,
      daysOfWeek: data.daysOfWeek,
      timeRanges: data.timeRanges as WaitlistEntryRow["timeRanges"],
      preferredChannel: data.preferredChannel,
      whatsappConsentAt: data.whatsappConsentAt,
      phoneVerifiedAt: data.phoneVerifiedAt,
      status: WaitlistEntryStatus.ACTIVE,
      notes: data.notes,
      priorityBoost: 0,
      lastOfferedAt: null,
      fulfilledBookingId: null,
      expiresAt: data.expiresAt,
      createdAt: new Date(Date.now() + this.entries.length * 1000),
      updatedAt: new Date(),
    };
    this.entries.push(row);
    return row;
  }

  async findEntryByToken(token: string) {
    return this.entries.find((e) => e.publicToken === token) ?? null;
  }

  async findEntryById(id: number) {
    return this.entries.find((e) => e.id === id) ?? null;
  }

  async updateEntryStatus(id: number, status: WaitlistEntryStatus) {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) throw new Error("not found");
    entry.status = status;
    return entry;
  }

  async listEntriesForScope() {
    return this.entries;
  }

  async findActiveCandidateEntriesForSlot(params: { eventTypeId: number; slotStartTime: Date; now: Date }) {
    return this.entries.filter(
      (e) =>
        e.status === WaitlistEntryStatus.ACTIVE &&
        e.dateFrom <= params.slotStartTime &&
        e.dateTo >= params.slotStartTime &&
        (!e.expiresAt || e.expiresAt > params.now) &&
        (e.eventTypeId === null || e.eventTypeId === params.eventTypeId)
    );
  }

  async findCustomerStandingsForScope(_scope: unknown, phones: string[], emails: string[]) {
    return this.standings.filter(
      (s) =>
        (s.customerPhone && phones.includes(s.customerPhone)) ||
        (s.customerEmail && emails.includes(s.customerEmail.toLowerCase()))
    );
  }

  async findExistingActiveSlot(params: { eventTypeId: number; staffUserId: number | null; startTime: Date }) {
    return (
      this.slots.find(
        (s) =>
          s.eventTypeId === params.eventTypeId &&
          s.staffUserId === params.staffUserId &&
          s.startTime.getTime() === params.startTime.getTime() &&
          (s.status === WaitlistSlotStatus.OPEN ||
            s.status === WaitlistSlotStatus.LOCKED ||
            s.status === WaitlistSlotStatus.ANNOUNCED)
      ) ?? null
    );
  }

  async createSlot(data: {
    publicToken: string;
    ownerUserId: number | null;
    teamId: number | null;
    eventTypeId: number;
    staffUserId: number | null;
    source: WaitlistSlotSource;
    sourceBookingId: number | null;
    startTime: Date;
    endTime: Date;
    timeZone: string;
    announcementNote?: string | null;
  }): Promise<WaitlistSlotRow> {
    const slot: WaitlistSlotRow = {
      id: this.nextId(),
      publicToken: data.publicToken,
      ownerUserId: data.ownerUserId,
      teamId: data.teamId,
      eventTypeId: data.eventTypeId,
      eventType: {
        id: data.eventTypeId,
        title: "Klasik Saç Kesimi",
        length: 30,
        userId: 10,
        teamId: null,
        team: null,
        owner: { id: 10, name: "Berber Ali", username: "berber-ali", timeZone: "Europe/Istanbul" },
      },
      staffUserId: data.staffUserId,
      staffUser: data.staffUserId
        ? { id: data.staffUserId, name: "Berber Ali", username: "berber-ali", timeZone: "Europe/Istanbul" }
        : null,
      source: data.source,
      sourceBookingId: data.sourceBookingId,
      startTime: data.startTime,
      endTime: data.endTime,
      timeZone: data.timeZone,
      status: WaitlistSlotStatus.OPEN,
      activeOfferId: null,
      lockedUntil: null,
      lockVersion: 0,
      isPublicAnnouncement: false,
      announcedAt: null,
      announcementNote: data.announcementNote ?? null,
      cascadeAttemptCount: 0,
      filledBookingId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      offers: [],
    };
    this.slots.push(slot);
    return slot;
  }

  async findSlotById(slotId: number) {
    const slot = this.slots.find((s) => s.id === slotId);
    if (!slot) return null;
    slot.offers = this.offers.filter((o) => o.slotId === slot.id);
    return slot;
  }

  async hasConflictingBooking(params: {
    hostUserId: number;
    startTime: Date;
    endTime: Date;
  }): Promise<boolean> {
    return this.bookings.some((b) => {
      const start = (b as { startTime?: Date }).startTime;
      const end = (b as { endTime?: Date }).endTime;
      const userId = (b as { userId?: number }).userId;
      if (userId && userId !== params.hostUserId) return false;
      if (!start || !end) return false;
      return start < params.endTime && end > params.startTime;
    });
  }

  async findSlotByPublicToken(publicToken: string) {
    return this.slots.find((s) => s.publicToken === publicToken) ?? null;
  }

  async listSlotsForScope() {
    return this.slots;
  }

  async listPublicAnnouncements(params: { now: Date }) {
    return this.slots.filter(
      (s) =>
        s.isPublicAnnouncement &&
        s.status === WaitlistSlotStatus.ANNOUNCED &&
        s.activeOfferId === null &&
        s.startTime > params.now
    );
  }

  async markSlotAnnounced(params: { slotId: number; announcementNote?: string | null; now: Date }) {
    const slot = this.slots.find((s) => s.id === params.slotId);
    if (!slot) throw new Error("slot not found");
    slot.status = WaitlistSlotStatus.ANNOUNCED;
    slot.isPublicAnnouncement = true;
    slot.announcedAt = params.now;
    if (params.announcementNote !== undefined) slot.announcementNote = params.announcementNote;
    return slot;
  }

  async cancelSlot(slotId: number) {
    const slot = this.slots.find((s) => s.id === slotId);
    if (!slot) throw new Error("slot not found");
    slot.status = WaitlistSlotStatus.CANCELLED;
    slot.activeOfferId = null;
    return slot;
  }

  async acquireAtomicOfferLock(params: {
    slotId: number;
    expectedLockVersion: number;
    entryId: number;
    token: string;
    cascadeOrder: number;
    matchScore: number;
    channel: WaitlistChannel;
    expiresAt: Date;
    now: Date;
  }): Promise<WaitlistOfferRow | null> {
    const slot = this.slots.find((s) => s.id === params.slotId);
    const entry = this.entries.find((e) => e.id === params.entryId);
    if (!slot || !entry) return null;

    // Atomic optimistic lock guard
    if (
      slot.lockVersion !== params.expectedLockVersion ||
      slot.activeOfferId !== null ||
      (slot.status !== WaitlistSlotStatus.OPEN && slot.status !== WaitlistSlotStatus.ANNOUNCED) ||
      entry.status !== WaitlistEntryStatus.ACTIVE
    ) {
      return null;
    }

    entry.status = WaitlistEntryStatus.OFFERED;
    entry.lastOfferedAt = params.now;
    slot.status = WaitlistSlotStatus.LOCKED;
    slot.lockedUntil = params.expiresAt;
    slot.cascadeAttemptCount += 1;
    slot.lockVersion += 1;

    const offer: WaitlistOfferRow = {
      id: this.nextId(),
      slotId: slot.id,
      entryId: entry.id,
      token: params.token,
      cascadeOrder: params.cascadeOrder,
      matchScore: params.matchScore,
      channel: params.channel,
      status: WaitlistOfferStatus.PENDING,
      expiresAt: params.expiresAt,
      sentAt: params.now,
      respondedAt: null,
      responseChannel: null,
      whatsappMessageId: null,
      whatsappSentAt: null,
      whatsappError: null,
      voiceCallSid: null,
      voiceCalledAt: null,
      voiceDigitPressed: null,
      voiceError: null,
      bookingId: null,
      createdAt: params.now,
      updatedAt: params.now,
      entry: {
        id: entry.id,
        customerName: entry.customerName,
        customerPhone: entry.customerPhone,
        customerEmail: entry.customerEmail,
        customerTimeZone: entry.customerTimeZone,
        customerLocale: entry.customerLocale,
      },
    };
    this.offers.push(offer);
    slot.activeOfferId = offer.id;
    slot.offers = this.offers.filter((o) => o.slotId === slot.id);
    return offer;
  }

  async updateOfferDeliveryMetadata(offerId: number, data: Partial<WaitlistOfferRow>) {
    const offer = this.offers.find((o) => o.id === offerId);
    if (offer) Object.assign(offer, data);
  }

  private buildContext(offer: WaitlistOfferRow): OfferWithSlotContext {
    const slot = this.slots.find((s) => s.id === offer.slotId)!;
    const entry = this.entries.find((e) => e.id === offer.entryId)!;
    const booking = offer.bookingId ? (this.bookings.find((b) => b.id === offer.bookingId) ?? null) : null;
    return {
      ...offer,
      booking: booking ? { id: booking.id, uid: booking.uid } : null,
      entry: {
        id: entry.id,
        customerName: entry.customerName,
        customerPhone: entry.customerPhone,
        customerEmail: entry.customerEmail,
        customerTimeZone: entry.customerTimeZone,
        customerLocale: entry.customerLocale,
        status: entry.status,
      },
      slot: {
        id: slot.id,
        publicToken: slot.publicToken,
        ownerUserId: slot.ownerUserId,
        teamId: slot.teamId,
        eventTypeId: slot.eventTypeId,
        staffUserId: slot.staffUserId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeZone: slot.timeZone,
        status: slot.status,
        activeOfferId: slot.activeOfferId,
        lockVersion: slot.lockVersion,
        eventType: slot.eventType,
        staffUser: slot.staffUser,
      },
    };
  }

  async findOfferWithContextByToken(token: string) {
    const offer = this.offers.find((o) => o.token === token);
    return offer ? this.buildContext(offer) : null;
  }

  async findOfferWithContextById(id: number) {
    const offer = this.offers.find((o) => o.id === id);
    return offer ? this.buildContext(offer) : null;
  }

  async findOfferWithContextByVoiceCallSid(sid: string) {
    const offer = this.offers.find((o) => o.voiceCallSid === sid);
    return offer ? this.buildContext(offer) : null;
  }

  async releaseOfferAndUnlockSlot(params: {
    offerId: number;
    slotId: number;
    entryId: number;
    targetOfferStatus: WaitlistOfferStatus;
    responseChannel?: string | null;
    voiceDigitPressed?: string | null;
    restoreEntryToActive?: boolean;
    now: Date;
  }) {
    const offer = this.offers.find((o) => o.id === params.offerId);
    if (!offer || offer.status !== WaitlistOfferStatus.PENDING) return false;

    offer.status = params.targetOfferStatus;
    offer.respondedAt = params.now;
    if (params.responseChannel !== undefined) offer.responseChannel = params.responseChannel;
    if (params.voiceDigitPressed !== undefined) offer.voiceDigitPressed = params.voiceDigitPressed;

    if (params.restoreEntryToActive) {
      const entry = this.entries.find((e) => e.id === params.entryId);
      if (entry && entry.status === WaitlistEntryStatus.OFFERED) {
        entry.status = WaitlistEntryStatus.ACTIVE;
      }
    }

    const slot = this.slots.find((s) => s.id === params.slotId);
    if (slot && slot.activeOfferId === offer.id) {
      slot.status = WaitlistSlotStatus.OPEN;
      slot.activeOfferId = null;
      slot.lockedUntil = null;
      slot.lockVersion += 1;
    }

    return true;
  }

  async confirmOfferAndCreateBookingAtomically(params: {
    offerId: number;
    responseChannel: string;
    voiceDigitPressed?: string | null;
    now: Date;
  }) {
    const offer = this.offers.find((o) => o.id === params.offerId);
    if (!offer || offer.status !== WaitlistOfferStatus.PENDING) {
      return { confirmed: false, reason: "already_processed" as const };
    }
    if (offer.expiresAt.getTime() <= params.now.getTime()) {
      return { confirmed: false, reason: "expired" as const };
    }

    const slot = this.slots.find((s) => s.id === offer.slotId)!;
    const entry = this.entries.find((e) => e.id === offer.entryId)!;

    // Double-booking guard
    const conflict = this.bookings.find((b) => b.startTime < slot.endTime && b.endTime > slot.startTime);
    if (conflict) {
      throw new ErrorWithCode(ErrorCode.BookingConflict, "Çakışan randevu var.");
    }

    offer.status = WaitlistOfferStatus.CONFIRMED;
    offer.respondedAt = params.now;
    offer.responseChannel = params.responseChannel;
    if (params.voiceDigitPressed) offer.voiceDigitPressed = params.voiceDigitPressed;

    const booking = {
      id: this.nextId(),
      uid: `wl_bk_${offer.id}`,
      startTime: slot.startTime,
      endTime: slot.endTime,
      attendeePhone: entry.customerPhone,
    };
    this.bookings.push(booking);

    offer.bookingId = booking.id;
    slot.status = WaitlistSlotStatus.FILLED;
    slot.filledBookingId = booking.id;
    slot.activeOfferId = null;
    slot.lockedUntil = null;
    slot.lockVersion += 1;

    entry.status = WaitlistEntryStatus.CONFIRMED;
    entry.fulfilledBookingId = booking.id;

    return { confirmed: true, bookingId: booking.id, bookingUid: booking.uid };
  }

  async claimPublicAnnouncementAtomically(params: {
    publicToken: string;
    customerName: string;
    customerPhone: string;
    now: Date;
  }) {
    const slot = this.slots.find((s) => s.publicToken === params.publicToken);
    if (!slot || !slot.isPublicAnnouncement || slot.status !== WaitlistSlotStatus.ANNOUNCED) {
      throw new ErrorWithCode(ErrorCode.BookingConflict, "Bu duyuru artık müsait değil.");
    }
    const booking = {
      id: this.nextId(),
      uid: `wla_bk_${slot.id}`,
      startTime: slot.startTime,
      endTime: slot.endTime,
      attendeePhone: params.customerPhone,
    };
    this.bookings.push(booking);
    slot.status = WaitlistSlotStatus.FILLED;
    slot.filledBookingId = booking.id;
    slot.isPublicAnnouncement = false;
    slot.lockVersion += 1;
    return { bookingId: booking.id, bookingUid: booking.uid, slotId: slot.id };
  }

  async findExpiredPendingOffers(now: Date) {
    return this.offers
      .filter((o) => o.status === WaitlistOfferStatus.PENDING && o.expiresAt <= now)
      .map((o) => ({ id: o.id, slotId: o.slotId, entryId: o.entryId, expiresAt: o.expiresAt }));
  }

  async expirePastEntriesAndSlots() {
    return { expiredEntries: 0, expiredSlots: 0 };
  }
}

describe("WaitlistService — atomic lock, cascade, IVR/WhatsApp & no-show integration", () => {
  let repo: InMemoryWaitlistRepository;
  let sendWhatsAppMock: ReturnType<typeof vi.fn>;
  let placeCallMock: ReturnType<typeof vi.fn>;
  let checkOtpMock: ReturnType<typeof vi.fn>;
  let consumeOtpMock: ReturnType<typeof vi.fn>;
  let assertNoShowMock: ReturnType<typeof vi.fn>;
  let notifyBookingMock: ReturnType<typeof vi.fn>;
  let currentNow: Date;
  let service: WaitlistService;

  const SLOT_START = new Date("2026-12-28T07:00:00.000Z"); // Mon 10:00 Istanbul
  const SLOT_END = new Date("2026-12-28T07:30:00.000Z");

  beforeEach(() => {
    repo = new InMemoryWaitlistRepository();
    currentNow = new Date("2026-12-27T08:00:00.000Z");
    sendWhatsAppMock = vi.fn().mockResolvedValue({ success: true, messageId: "wa_msg_1" });
    placeCallMock = vi.fn().mockImplementation(async () => ({
      success: true,
      provider: "twilio" as const,
      mode: "simulation" as const,
      legacyMode: "simulation" as const,
      callSid: `CA_${Math.random().toString(36).slice(2, 10)}`,
    }));
    checkOtpMock = vi.fn().mockResolvedValue({ success: true, channel: "whatsapp" });
    consumeOtpMock = vi.fn();
    assertNoShowMock = vi.fn().mockResolvedValue(undefined);
    notifyBookingMock = vi.fn().mockResolvedValue(undefined);

    const mockVoiceProvider: VoiceProvider = {
      id: "twilio",
      label: "Twilio Voice",
      supportsRawTwiml: true,
      isConfigured: () => true,
      isSimulationMode: () => true,
      getConfigSummary: vi.fn(),
      verifyAccount: vi.fn(),
      buildWebhookUrls: vi.fn(),
      buildTestGatherUrl: vi.fn(),
      placeCall: placeCallMock,
    };

    service = new WaitlistService({
      repository: repo as unknown as WaitlistRepository,
      voiceProvider: mockVoiceProvider,
      sendWhatsAppMessage: sendWhatsAppMock,
      isWhatsAppConfigured: () => true,
      checkPhoneOtp: checkOtpMock,
      consumePhoneOtp: consumeOtpMock,
      assertCustomerNotRestricted: assertNoShowMock,
      notifyBookingCreatedWhatsApp: notifyBookingMock,
      now: () => currentNow,
      appBaseUrl: "https://rondevu.org",
    });
  });

  it("enforces phone OTP, anti-spam cap, and NoShowPolicyService restriction on createEntry", async () => {
    // 1. Restricted customer is rejected
    assertNoShowMock.mockRejectedValueOnce(
      new ErrorWithCode(ErrorCode.CustomerBookingRestricted, "Kısıtlı müşteri")
    );
    await expect(
      service.createEntry({
        eventTypeId: 42,
        customerName: "Kısıtlı Müşteri",
        customerPhone: "05321112233",
        dateFrom: "2026-12-27T09:00:00.000Z",
        dateTo: "2026-12-30T18:00:00.000Z",
        verificationCode: "123456",
      })
    ).rejects.toThrow("Kısıtlı müşteri");

    // 2. Invalid OTP is rejected
    checkOtpMock.mockResolvedValueOnce({ success: false, error: "Geçersiz kod" });
    await expect(
      service.createEntry({
        eventTypeId: 42,
        customerName: "Ali Kaya",
        customerPhone: "05321112244",
        dateFrom: "2026-12-27T09:00:00.000Z",
        dateTo: "2026-12-30T18:00:00.000Z",
        verificationCode: "000000",
      })
    ).rejects.toThrow("Geçersiz kod");

    // 3. Valid entry succeeds and consumes OTP
    const created = await service.createEntry({
      eventTypeId: 42,
      customerName: "Ali Kaya",
      customerPhone: "05321112244",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-30T18:00:00.000Z",
      daysOfWeek: [1, 2],
      timeRanges: [{ startMinute: 9 * 60, endMinute: 12 * 60 }],
      preferredChannel: WaitlistChannel.BOTH,
      whatsappConsent: true,
      verificationCode: "654321",
    });
    expect(created.customerPhone).toBe("+905321112244");
    expect(consumeOtpMock).toHaveBeenCalledWith("+905321112244", "654321");

    // 4. Anti-spam cap (maxActiveEntriesPerCustomer = 1)
    repo.settings.maxActiveEntriesPerCustomer = 1;
    await expect(
      service.createEntry({
        eventTypeId: 42,
        customerName: "Ali Kaya",
        customerPhone: "05321112244",
        dateFrom: "2026-12-27T09:00:00.000Z",
        dateTo: "2026-12-30T18:00:00.000Z",
        verificationCode: "654321",
      })
    ).rejects.toThrow(/en fazla 1 aktif/);
  });

  it("cascades from Candidate 1 (timeout via cron) -> Candidate 2 (IVR digit 1 confirm) -> creates real booking", async () => {
    const entry1 = await service.createEntry({
      eventTypeId: 42,
      customerName: "Birinci Aday",
      customerPhone: "05321000001",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.BOTH,
      whatsappConsent: true,
      verificationCode: "111111",
    });

    const entry2 = await service.createEntry({
      eventTypeId: 42,
      customerName: "İkinci Aday",
      customerPhone: "05321000002",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.VOICE,
      whatsappConsent: false,
      verificationCode: "222222",
    });

    // Booking cancelled -> triggers cascade to Candidate 1 via WhatsApp + Voice
    const firstOutcome = await service.handleBookingFreed({
      source: WaitlistSlotSource.CANCELLATION,
      sourceBookingId: 500,
      eventTypeId: 42,
      staffUserId: 10,
      startTime: SLOT_START,
      endTime: SLOT_END,
      timeZone: "Europe/Istanbul",
    });

    expect(firstOutcome?.status).toBe("OFFERED");
    expect(firstOutcome?.entryId).toBe(entry1.id);
    expect(sendWhatsAppMock).toHaveBeenCalledTimes(1);
    expect(placeCallMock).toHaveBeenCalledTimes(1);

    // Advance time by 16 minutes (> 15 min timeout) and run cron timeout processor
    currentNow = new Date(currentNow.getTime() + 16 * 60 * 1000);
    const cronSummary = await service.processExpiredOffers("https://rondevu.org");
    expect(cronSummary.expiredOffersProcessed).toBe(1);
    expect(cronSummary.cascadedCount).toBe(1);

    // Candidate 2 should now hold the active lock via VOICE
    const slot = await repo.findSlotById(firstOutcome!.slotId);
    const offer2 = repo.offers.find((o) => o.entryId === entry2.id);
    expect(offer2?.status).toBe(WaitlistOfferStatus.PENDING);
    expect(offer2?.channel).toBe(WaitlistChannel.VOICE);
    expect(slot?.activeOfferId).toBe(offer2?.id);

    // Candidate 2 presses '1' on IVR phone call -> atomic booking creation!
    const ivrResult = await service.handleWaitlistVoiceGather({
      offerId: offer2!.id,
      digit: "1",
      appBaseUrl: "https://rondevu.org",
    });

    expect(ivrResult.status).toBe(WaitlistOfferStatus.CONFIRMED);
    expect(ivrResult.bookingUid).toBeTruthy();
    expect(ivrResult.twiml).toContain("randevunuz başarıyla oluşturuldu");
    expect(repo.bookings).toHaveLength(1);
    expect(repo.bookings[0].attendeePhone).toBe("+905321000002");
    expect(slot?.status).toBe(WaitlistSlotStatus.FILLED);
    expect(slot?.activeOfferId).toBeNull();
    expect((await repo.findEntryById(entry2.id))?.status).toBe(WaitlistEntryStatus.CONFIRMED);
  });

  it("immediately cascades to Candidate 2 when Candidate 1 declines via WhatsApp link or IVR digit 2", async () => {
    const entry1 = await service.createEntry({
      eventTypeId: 42,
      customerName: "Reddeden Aday",
      customerPhone: "05322000001",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.WHATSAPP,
      whatsappConsent: true,
      verificationCode: "111111",
    });
    const entry2 = await service.createEntry({
      eventTypeId: 42,
      customerName: "Kabul Eden Aday",
      customerPhone: "05322000002",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.WHATSAPP,
      whatsappConsent: true,
      verificationCode: "222222",
    });

    const outcome = await service.handleBookingFreed({
      source: WaitlistSlotSource.RESCHEDULE,
      eventTypeId: 42,
      staffUserId: 10,
      startTime: SLOT_START,
      endTime: SLOT_END,
      timeZone: "Europe/Istanbul",
    });

    expect(outcome?.entryId).toBe(entry1.id);

    // Candidate 1 clicks decline on one-click WhatsApp link
    const declineRes = await service.respondToOfferByToken({
      token: outcome!.offerToken!,
      action: "decline",
      responseChannel: "whatsapp_link",
    });

    expect(declineRes.status).toBe(WaitlistOfferStatus.DECLINED);
    expect(declineRes.cascadedToNext?.status).toBe("OFFERED");
    expect(declineRes.cascadedToNext?.entryId).toBe(entry2.id);

    // Candidate 2 clicks accept
    const acceptRes = await service.respondToOfferByToken({
      token: declineRes.cascadedToNext!.offerToken!,
      action: "accept",
      responseChannel: "whatsapp_link",
    });

    expect(acceptRes.status).toBe(WaitlistOfferStatus.CONFIRMED);
    expect(acceptRes.bookingUid).toBeTruthy();
    expect(repo.bookings).toHaveLength(1);
    expect(notifyBookingMock).toHaveBeenCalledWith(acceptRes.bookingUid);
  });

  it("prevents race-condition double-locking and double-booking on concurrent accept/cascade", async () => {
    await service.createEntry({
      eventTypeId: 42,
      customerName: "Aday A",
      customerPhone: "05323000001",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.WHATSAPP,
      whatsappConsent: true,
      verificationCode: "111111",
    });

    const { slot } = await service.openManualSlot(10, {
      eventTypeId: 42,
      staffUserId: 10,
      startTime: SLOT_START,
      endTime: SLOT_END,
    });

    // Second concurrent cascade on the already locked slot must return ALREADY_LOCKED
    const secondCascade = await service.cascadeSlotToNextCandidate(slot.id);
    expect(secondCascade.status).toBe("ALREADY_LOCKED");

    // Concurrent double-accept on the same offer token must create only ONE booking
    const offerToken = slot.offers[0].token;
    const [r1, r2] = await Promise.all([
      service.respondToOfferByToken({ token: offerToken, action: "accept" }),
      service.respondToOfferByToken({ token: offerToken, action: "accept" }),
    ]);

    expect(repo.bookings).toHaveLength(1);
    expect([r1.status, r2.status]).toContain(WaitlistOfferStatus.CONFIRMED);
  });

  it("skips no-show restricted candidates in cascade and auto-announces when queue is empty", async () => {
    await service.createEntry({
      eventTypeId: 42,
      customerName: "Sonradan Kısıtlanan",
      customerPhone: "05324000001",
      dateFrom: "2026-12-27T09:00:00.000Z",
      dateTo: "2026-12-31T18:00:00.000Z",
      preferredChannel: WaitlistChannel.WHATSAPP,
      whatsappConsent: true,
      verificationCode: "111111",
    });

    // Customer becomes restricted after entering waitlist
    repo.standings.push({
      customerPhone: "+905324000001",
      customerEmail: null,
      consecutiveAttendedCount: 0,
      loyaltyEligible: false,
      noShowCount: 3,
      restrictedUntil: new Date("2027-01-15T00:00:00.000Z"),
    });

    const outcome = await service.handleBookingFreed({
      source: WaitlistSlotSource.CANCELLATION,
      eventTypeId: 42,
      staffUserId: 10,
      startTime: SLOT_START,
      endTime: SLOT_END,
      timeZone: "Europe/Istanbul",
    });

    // Restricted candidate skipped -> queue empty -> auto-announced!
    expect(outcome?.status).toBe("ANNOUNCED");
    expect(sendWhatsAppMock).not.toHaveBeenCalled();

    const announcements = await service.listPublicAnnouncements({ eventTypeId: 42 });
    expect(announcements).toHaveLength(1);

    // Public customer claims the announced slot atomically
    const claimed = await service.claimPublicAnnouncement({
      publicToken: announcements[0].publicToken,
      customerName: "Hızlı Müşteri",
      customerPhone: "05325556677",
      verificationCode: "999999",
    });
    expect(claimed.bookingUid).toBeTruthy();
    expect(repo.bookings).toHaveLength(1);

    // Second claim attempt fails with conflict
    await expect(
      service.claimPublicAnnouncement({
        publicToken: announcements[0].publicToken,
        customerName: "Geç Kalan",
        customerPhone: "05325556688",
        verificationCode: "999999",
      })
    ).rejects.toThrow(/müsait değil/);
  });

  it("rejects openManualSlot when an accepted/pending booking already overlaps", async () => {
    repo.bookings.push({
      id: 999,
      uid: "bk_conflict",
      userId: 10,
      startTime: new Date(SLOT_START),
      endTime: new Date(SLOT_END),
    });

    await expect(
      service.openManualSlot(10, {
        eventTypeId: 42,
        staffUserId: 10,
        startTime: SLOT_START,
        endTime: SLOT_END,
      })
    ).rejects.toThrow(/zaten bir randevu var/);
  });
});
