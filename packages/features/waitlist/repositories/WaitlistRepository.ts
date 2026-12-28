import crypto from "node:crypto";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import type { Prisma, PrismaClient } from "@rondevu/prisma/client";
import {
  BookingStatus,
  CreationSource,
  MembershipRole,
  type WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistOfferStatus,
  type WaitlistRankingStrategy,
  type WaitlistSlotSource,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";
import type { WaitlistScope, WaitlistTimeRange } from "../types";

const SETTINGS_SELECT = {
  id: true,
  ownerUserId: true,
  teamId: true,
  enabled: true,
  autoCascadeOnCancel: true,
  autoCascadeOnReschedule: true,
  allowPublicAnnouncement: true,
  autoAnnounceWhenQueueEmpty: true,
  defaultChannel: true,
  offerTimeoutMinutes: true,
  maxCascadeAttempts: true,
  maxActiveEntriesPerCustomer: true,
  requirePhoneOtp: true,
  rankingStrategy: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.WaitlistSettingsSelect;

const ENTRY_SELECT = {
  id: true,
  publicToken: true,
  ownerUserId: true,
  teamId: true,
  eventTypeId: true,
  eventType: {
    select: {
      id: true,
      title: true,
    },
  },
  preferredStaffUserId: true,
  preferredStaffUser: {
    select: {
      id: true,
      name: true,
      username: true,
    },
  },
  customerName: true,
  customerPhone: true,
  customerEmail: true,
  customerTimeZone: true,
  customerLocale: true,
  dateFrom: true,
  dateTo: true,
  daysOfWeek: true,
  timeRanges: true,
  preferredChannel: true,
  whatsappConsentAt: true,
  phoneVerifiedAt: true,
  status: true,
  notes: true,
  priorityBoost: true,
  lastOfferedAt: true,
  fulfilledBookingId: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.WaitlistEntrySelect;

const OFFER_SELECT = {
  id: true,
  slotId: true,
  entryId: true,
  token: true,
  cascadeOrder: true,
  matchScore: true,
  channel: true,
  status: true,
  expiresAt: true,
  sentAt: true,
  respondedAt: true,
  responseChannel: true,
  whatsappMessageId: true,
  whatsappSentAt: true,
  whatsappError: true,
  voiceCallSid: true,
  voiceCalledAt: true,
  voiceDigitPressed: true,
  voiceError: true,
  bookingId: true,
  createdAt: true,
  updatedAt: true,
  entry: {
    select: {
      id: true,
      publicToken: true,
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      customerTimeZone: true,
      customerLocale: true,
    },
  },
} satisfies Prisma.WaitlistOfferSelect;

const SLOT_SELECT = {
  id: true,
  publicToken: true,
  ownerUserId: true,
  teamId: true,
  eventTypeId: true,
  eventType: {
    select: {
      id: true,
      title: true,
      length: true,
      userId: true,
      teamId: true,
      team: {
        select: {
          id: true,
          name: true,
          timeZone: true,
        },
      },
      owner: {
        select: {
          id: true,
          name: true,
          username: true,
          timeZone: true,
        },
      },
    },
  },
  staffUserId: true,
  staffUser: {
    select: {
      id: true,
      name: true,
      username: true,
      timeZone: true,
    },
  },
  source: true,
  sourceBookingId: true,
  startTime: true,
  endTime: true,
  timeZone: true,
  status: true,
  activeOfferId: true,
  lockedUntil: true,
  lockVersion: true,
  isPublicAnnouncement: true,
  announcedAt: true,
  announcementNote: true,
  cascadeAttemptCount: true,
  filledBookingId: true,
  createdAt: true,
  updatedAt: true,
  offers: {
    select: OFFER_SELECT,
    orderBy: { cascadeOrder: "asc" as const },
  },
} satisfies Prisma.WaitlistSlotSelect;

export type WaitlistSettingsRow = Prisma.WaitlistSettingsGetPayload<{ select: typeof SETTINGS_SELECT }>;
export type WaitlistEntryRow = Prisma.WaitlistEntryGetPayload<{ select: typeof ENTRY_SELECT }>;
export type WaitlistOfferRow = Prisma.WaitlistOfferGetPayload<{ select: typeof OFFER_SELECT }>;
export type WaitlistSlotRow = Prisma.WaitlistSlotGetPayload<{ select: typeof SLOT_SELECT }>;

export interface OfferWithSlotContext {
  id: number;
  slotId: number;
  entryId: number;
  token: string;
  cascadeOrder: number;
  matchScore: number;
  channel: WaitlistChannel;
  status: WaitlistOfferStatus;
  expiresAt: Date;
  sentAt: Date;
  respondedAt: Date | null;
  responseChannel: string | null;
  voiceCallSid: string | null;
  voiceDigitPressed: string | null;
  bookingId: number | null;
  booking: {
    id: number;
    uid: string;
  } | null;
  entry: {
    id: number;
    publicToken?: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    customerTimeZone: string;
    customerLocale: string;
    status: WaitlistEntryStatus;
  };
  slot: {
    id: number;
    publicToken: string;
    ownerUserId: number | null;
    teamId: number | null;
    eventTypeId: number;
    staffUserId: number | null;
    startTime: Date;
    endTime: Date;
    timeZone: string;
    status: WaitlistSlotStatus;
    activeOfferId: number | null;
    lockVersion: number;
    eventType: {
      id: number;
      title: string;
      length: number;
      userId: number | null;
      teamId: number | null;
      team: { id: number; name: string; timeZone: string } | null;
      owner: { id: number; name: string | null; username: string | null; timeZone: string } | null;
    };
    staffUser: { id: number; name: string | null; username: string | null } | null;
  };
}

export interface EventTypeContextRow {
  id: number;
  title: string;
  length: number;
  userId: number | null;
  teamId: number | null;
  owner: {
    id: number;
    name: string | null;
    username: string | null;
    timeZone: string;
  } | null;
  team: {
    id: number;
    name: string;
    timeZone: string;
  } | null;
}

export interface CustomerStandingLookupRow {
  customerPhone: string | null;
  customerEmail: string | null;
  consecutiveAttendedCount: number;
  loyaltyEligible: boolean;
  noShowCount: number;
  restrictedUntil: Date | null;
}

export class WaitlistRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async isTeamAdminOrOwner(userId: number, teamId: number): Promise<boolean> {
    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_teamId: { userId, teamId },
      },
      select: {
        accepted: true,
        role: true,
      },
    });
    if (!membership || !membership.accepted) return false;
    return membership.role === MembershipRole.OWNER || membership.role === MembershipRole.ADMIN;
  }

  async findEventTypeContext(eventTypeId: number): Promise<EventTypeContextRow | null> {
    return this.prisma.eventType.findUnique({
      where: { id: eventTypeId },
      select: {
        id: true,
        title: true,
        length: true,
        userId: true,
        teamId: true,
        owner: {
          select: {
            id: true,
            name: true,
            username: true,
            timeZone: true,
          },
        },
        team: {
          select: {
            id: true,
            name: true,
            timeZone: true,
          },
        },
      },
    });
  }

  async findSettings(scope: WaitlistScope): Promise<WaitlistSettingsRow | null> {
    if (scope.type === "team") {
      return this.prisma.waitlistSettings.findUnique({
        where: { teamId: scope.teamId },
        select: SETTINGS_SELECT,
      });
    }
    return this.prisma.waitlistSettings.findUnique({
      where: { ownerUserId: scope.userId },
      select: SETTINGS_SELECT,
    });
  }

  async upsertSettings(
    scope: WaitlistScope,
    data: {
      enabled?: boolean;
      autoCascadeOnCancel?: boolean;
      autoCascadeOnReschedule?: boolean;
      allowPublicAnnouncement?: boolean;
      autoAnnounceWhenQueueEmpty?: boolean;
      defaultChannel?: WaitlistChannel;
      offerTimeoutMinutes?: number;
      maxCascadeAttempts?: number;
      maxActiveEntriesPerCustomer?: number;
      requirePhoneOtp?: boolean;
      rankingStrategy?: WaitlistRankingStrategy;
    }
  ): Promise<WaitlistSettingsRow> {
    if (scope.type === "team") {
      return this.prisma.waitlistSettings.upsert({
        where: { teamId: scope.teamId },
        create: {
          teamId: scope.teamId,
          ...data,
        },
        update: data,
        select: SETTINGS_SELECT,
      });
    }

    return this.prisma.waitlistSettings.upsert({
      where: { ownerUserId: scope.userId },
      create: {
        ownerUserId: scope.userId,
        ...data,
      },
      update: data,
      select: SETTINGS_SELECT,
    });
  }

  async countActiveEntriesForCustomer(scope: WaitlistScope, normalizedPhone: string): Promise<number> {
    return this.prisma.waitlistEntry.count({
      where: {
        ...(scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId, teamId: null }),
        customerPhone: normalizedPhone,
        status: {
          in: [WaitlistEntryStatus.ACTIVE, WaitlistEntryStatus.OFFERED],
        },
      },
    });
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
    timeRanges: WaitlistTimeRange[];
    preferredChannel: WaitlistChannel;
    whatsappConsentAt: Date | null;
    phoneVerifiedAt: Date | null;
    notes: string | null;
    expiresAt: Date;
  }): Promise<WaitlistEntryRow> {
    return this.prisma.waitlistEntry.create({
      data: {
        publicToken: data.publicToken,
        ownerUserId: data.ownerUserId,
        teamId: data.teamId,
        eventTypeId: data.eventTypeId,
        preferredStaffUserId: data.preferredStaffUserId,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        customerTimeZone: data.customerTimeZone,
        customerLocale: data.customerLocale,
        dateFrom: data.dateFrom,
        dateTo: data.dateTo,
        daysOfWeek: data.daysOfWeek,
        timeRanges: data.timeRanges as unknown as Prisma.InputJsonValue,
        preferredChannel: data.preferredChannel,
        whatsappConsentAt: data.whatsappConsentAt,
        phoneVerifiedAt: data.phoneVerifiedAt,
        notes: data.notes,
        expiresAt: data.expiresAt,
      },
      select: ENTRY_SELECT,
    });
  }

  async findEntryByToken(publicToken: string): Promise<WaitlistEntryRow | null> {
    return this.prisma.waitlistEntry.findUnique({
      where: { publicToken },
      select: ENTRY_SELECT,
    });
  }

  async findEntryById(entryId: number): Promise<WaitlistEntryRow | null> {
    return this.prisma.waitlistEntry.findUnique({
      where: { id: entryId },
      select: ENTRY_SELECT,
    });
  }

  async updateEntryStatus(entryId: number, status: WaitlistEntryStatus): Promise<WaitlistEntryRow> {
    return this.prisma.waitlistEntry.update({
      where: { id: entryId },
      data: { status },
      select: ENTRY_SELECT,
    });
  }

  async listEntriesForScope(
    scope: WaitlistScope,
    options?: {
      status?: WaitlistEntryStatus;
      eventTypeId?: number;
      limit?: number;
    }
  ): Promise<WaitlistEntryRow[]> {
    return this.prisma.waitlistEntry.findMany({
      where: {
        ...(scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId, teamId: null }),
        ...(options?.status ? { status: options.status } : {}),
        ...(options?.eventTypeId ? { eventTypeId: options.eventTypeId } : {}),
      },
      select: ENTRY_SELECT,
      orderBy: [{ priorityBoost: "desc" }, { createdAt: "asc" }],
      take: options?.limit ?? 100,
    });
  }

  async findActiveCandidateEntriesForSlot(params: {
    scope: WaitlistScope;
    eventTypeId: number;
    slotStartTime: Date;
    now: Date;
  }): Promise<WaitlistEntryRow[]> {
    return this.prisma.waitlistEntry.findMany({
      where: {
        ...(params.scope.type === "team"
          ? { teamId: params.scope.teamId }
          : { ownerUserId: params.scope.userId, teamId: null }),
        status: WaitlistEntryStatus.ACTIVE,
        dateFrom: { lte: params.slotStartTime },
        dateTo: { gte: params.slotStartTime },
        OR: [{ expiresAt: null }, { expiresAt: { gt: params.now } }],
        AND: [
          {
            OR: [{ eventTypeId: null }, { eventTypeId: params.eventTypeId }],
          },
        ],
      },
      select: ENTRY_SELECT,
      orderBy: { createdAt: "asc" },
      take: 250,
    });
  }

  async findCustomerStandingsForScope(
    scope: WaitlistScope,
    phones: string[],
    emails: string[]
  ): Promise<CustomerStandingLookupRow[]> {
    if (phones.length === 0 && emails.length === 0) return [];
    const orConditions: Prisma.CustomerNoShowStandingWhereInput[] = [];
    if (phones.length > 0) {
      orConditions.push({ customerPhone: { in: phones } });
    }
    if (emails.length > 0) {
      orConditions.push({ customerEmail: { in: emails } });
    }

    return this.prisma.customerNoShowStanding.findMany({
      where: {
        ...(scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId, teamId: null }),
        OR: orConditions,
      },
      select: {
        customerPhone: true,
        customerEmail: true,
        consecutiveAttendedCount: true,
        loyaltyEligible: true,
        noShowCount: true,
        restrictedUntil: true,
      },
    });
  }

  async findExistingActiveSlot(params: {
    eventTypeId: number;
    staffUserId: number | null;
    startTime: Date;
  }): Promise<WaitlistSlotRow | null> {
    return this.prisma.waitlistSlot.findFirst({
      where: {
        eventTypeId: params.eventTypeId,
        staffUserId: params.staffUserId,
        startTime: params.startTime,
        status: {
          in: [
            WaitlistSlotStatus.OPEN,
            WaitlistSlotStatus.OFFERING,
            WaitlistSlotStatus.LOCKED,
            WaitlistSlotStatus.ANNOUNCED,
          ],
        },
      },
      select: SLOT_SELECT,
    });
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
    return this.prisma.waitlistSlot.create({
      data: {
        publicToken: data.publicToken,
        ownerUserId: data.ownerUserId,
        teamId: data.teamId,
        eventTypeId: data.eventTypeId,
        staffUserId: data.staffUserId,
        source: data.source,
        sourceBookingId: data.sourceBookingId,
        startTime: data.startTime,
        endTime: data.endTime,
        timeZone: data.timeZone,
        announcementNote: data.announcementNote ?? null,
      },
      select: SLOT_SELECT,
    });
  }

  async findSlotById(slotId: number): Promise<WaitlistSlotRow | null> {
    return this.prisma.waitlistSlot.findUnique({
      where: { id: slotId },
      select: SLOT_SELECT,
    });
  }

  async hasConflictingBooking(params: {
    hostUserId: number;
    startTime: Date;
    endTime: Date;
  }): Promise<boolean> {
    const conflict = await this.prisma.booking.findFirst({
      where: {
        userId: params.hostUserId,
        status: {
          in: [BookingStatus.ACCEPTED, BookingStatus.PENDING],
        },
        startTime: { lt: params.endTime },
        endTime: { gt: params.startTime },
      },
      select: { id: true },
    });
    return Boolean(conflict);
  }

  async findSlotByPublicToken(publicToken: string): Promise<WaitlistSlotRow | null> {
    return this.prisma.waitlistSlot.findUnique({
      where: { publicToken },
      select: SLOT_SELECT,
    });
  }

  async listSlotsForScope(
    scope: WaitlistScope,
    options?: {
      status?: WaitlistSlotStatus;
      limit?: number;
    }
  ): Promise<WaitlistSlotRow[]> {
    return this.prisma.waitlistSlot.findMany({
      where: {
        ...(scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId, teamId: null }),
        ...(options?.status ? { status: options.status } : {}),
      },
      select: SLOT_SELECT,
      orderBy: [{ startTime: "asc" }],
      take: options?.limit ?? 100,
    });
  }

  async listPublicAnnouncements(params: {
    scope: WaitlistScope;
    eventTypeId?: number;
    now: Date;
  }): Promise<WaitlistSlotRow[]> {
    return this.prisma.waitlistSlot.findMany({
      where: {
        ...(params.scope.type === "team"
          ? { teamId: params.scope.teamId }
          : { ownerUserId: params.scope.userId, teamId: null }),
        ...(params.eventTypeId ? { eventTypeId: params.eventTypeId } : {}),
        isPublicAnnouncement: true,
        status: WaitlistSlotStatus.ANNOUNCED,
        activeOfferId: null,
        startTime: { gt: params.now },
      },
      select: SLOT_SELECT,
      orderBy: { startTime: "asc" },
      take: 50,
    });
  }

  async markSlotAnnounced(params: {
    slotId: number;
    announcementNote?: string | null;
    now: Date;
  }): Promise<WaitlistSlotRow> {
    return this.prisma.waitlistSlot.update({
      where: { id: params.slotId },
      data: {
        status: WaitlistSlotStatus.ANNOUNCED,
        isPublicAnnouncement: true,
        announcedAt: params.now,
        ...(params.announcementNote !== undefined ? { announcementNote: params.announcementNote } : {}),
      },
      select: SLOT_SELECT,
    });
  }

  async cancelSlot(slotId: number, now: Date): Promise<WaitlistSlotRow> {
    return this.prisma.$transaction(async (tx) => {
      const pendingOffers = await tx.waitlistOffer.findMany({
        where: { slotId, status: WaitlistOfferStatus.PENDING },
        select: { id: true, entryId: true },
      });

      if (pendingOffers.length > 0) {
        await tx.waitlistOffer.updateMany({
          where: { id: { in: pendingOffers.map((o) => o.id) } },
          data: { status: WaitlistOfferStatus.CANCELLED, respondedAt: now },
        });
        await tx.waitlistEntry.updateMany({
          where: {
            id: { in: pendingOffers.map((o) => o.entryId) },
            status: WaitlistEntryStatus.OFFERED,
          },
          data: { status: WaitlistEntryStatus.ACTIVE },
        });
      }

      return tx.waitlistSlot.update({
        where: { id: slotId },
        data: {
          status: WaitlistSlotStatus.CANCELLED,
          activeOfferId: null,
          lockedUntil: null,
          isPublicAnnouncement: false,
          lockVersion: { increment: 1 },
        },
        select: SLOT_SELECT,
      });
    });
  }

  /**
   * Atomically locks a WaitlistSlot and creates a PENDING WaitlistOffer for the chosen candidate.
   * Uses optimistic concurrency (`lockVersion`) + unique `activeOfferId` inside a DB transaction
   * so concurrent cascade workers or triggers can NEVER double-lock the same slot.
   */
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
    return this.prisma.$transaction(async (tx) => {
      // Reserve entry first (must still be ACTIVE)
      const entryReserved = await tx.waitlistEntry.updateMany({
        where: {
          id: params.entryId,
          status: WaitlistEntryStatus.ACTIVE,
        },
        data: {
          status: WaitlistEntryStatus.OFFERED,
          lastOfferedAt: params.now,
        },
      });
      if (entryReserved.count === 0) {
        return null;
      }

      // Reserve slot atomically (must be unlocked and match expectedLockVersion)
      const slotClaimed = await tx.waitlistSlot.updateMany({
        where: {
          id: params.slotId,
          lockVersion: params.expectedLockVersion,
          activeOfferId: null,
          status: {
            in: [WaitlistSlotStatus.OPEN, WaitlistSlotStatus.ANNOUNCED],
          },
        },
        data: {
          status: WaitlistSlotStatus.LOCKED,
          lockedUntil: params.expiresAt,
          cascadeAttemptCount: { increment: 1 },
          lockVersion: { increment: 1 },
        },
      });

      if (slotClaimed.count === 0) {
        // Revert entry back to ACTIVE because another worker claimed this slot
        await tx.waitlistEntry.update({
          where: { id: params.entryId },
          data: { status: WaitlistEntryStatus.ACTIVE },
        });
        return null;
      }

      const offer = await tx.waitlistOffer.create({
        data: {
          slotId: params.slotId,
          entryId: params.entryId,
          token: params.token,
          cascadeOrder: params.cascadeOrder,
          matchScore: params.matchScore,
          channel: params.channel,
          status: WaitlistOfferStatus.PENDING,
          expiresAt: params.expiresAt,
          sentAt: params.now,
        },
        select: OFFER_SELECT,
      });

      await tx.waitlistSlot.update({
        where: { id: params.slotId },
        data: {
          activeOfferId: offer.id,
        },
      });

      return offer;
    });
  }

  async updateOfferDeliveryMetadata(
    offerId: number,
    data: {
      whatsappMessageId?: string | null;
      whatsappSentAt?: Date | null;
      whatsappError?: string | null;
      voiceCallSid?: string | null;
      voiceCalledAt?: Date | null;
      voiceDigitPressed?: string | null;
      voiceError?: string | null;
    }
  ): Promise<void> {
    await this.prisma.waitlistOffer.update({
      where: { id: offerId },
      data,
    });
  }

  async findOfferWithContextByToken(token: string): Promise<OfferWithSlotContext | null> {
    return this.prisma.waitlistOffer.findUnique({
      where: { token },
      select: OFFER_WITH_SLOT_CONTEXT_SELECT,
    });
  }

  async findOfferWithContextById(offerId: number): Promise<OfferWithSlotContext | null> {
    return this.prisma.waitlistOffer.findUnique({
      where: { id: offerId },
      select: OFFER_WITH_SLOT_CONTEXT_SELECT,
    });
  }

  async findOfferWithContextByVoiceCallSid(voiceCallSid: string): Promise<OfferWithSlotContext | null> {
    return this.prisma.waitlistOffer.findUnique({
      where: { voiceCallSid },
      select: OFFER_WITH_SLOT_CONTEXT_SELECT,
    });
  }

  /**
   * Atomically transitions a PENDING offer to DECLINED/EXPIRED/FAILED and releases the slot lock
   * so the cascade engine can immediately promote the next candidate.
   */
  async releaseOfferAndUnlockSlot(params: {
    offerId: number;
    slotId: number;
    entryId: number;
    targetOfferStatus: WaitlistOfferStatus;
    responseChannel?: string | null;
    voiceDigitPressed?: string | null;
    restoreEntryToActive?: boolean;
    now: Date;
  }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updatedOffer = await tx.waitlistOffer.updateMany({
        where: {
          id: params.offerId,
          status: WaitlistOfferStatus.PENDING,
        },
        data: {
          status: params.targetOfferStatus,
          respondedAt: params.now,
          ...(params.responseChannel !== undefined ? { responseChannel: params.responseChannel } : {}),
          ...(params.voiceDigitPressed !== undefined ? { voiceDigitPressed: params.voiceDigitPressed } : {}),
        },
      });

      if (updatedOffer.count === 0) {
        return false;
      }

      if (params.restoreEntryToActive) {
        await tx.waitlistEntry.updateMany({
          where: {
            id: params.entryId,
            status: WaitlistEntryStatus.OFFERED,
          },
          data: {
            status: WaitlistEntryStatus.ACTIVE,
          },
        });
      }

      await tx.waitlistSlot.updateMany({
        where: {
          id: params.slotId,
          activeOfferId: params.offerId,
        },
        data: {
          status: WaitlistSlotStatus.OPEN,
          activeOfferId: null,
          lockedUntil: null,
          lockVersion: { increment: 1 },
        },
      });

      return true;
    });
  }

  /**
   * Atomically confirms a PENDING offer, verifies no conflicting active Booking exists for that host/slot,
   * creates the real Booking + Attendee, closes the WaitlistEntry, and marks the WaitlistSlot FILLED.
   */
  async confirmOfferAndCreateBookingAtomically(params: {
    offerId: number;
    responseChannel: string;
    voiceDigitPressed?: string | null;
    now: Date;
  }): Promise<{
    confirmed: boolean;
    reason?: "already_processed" | "expired" | "slot_conflict";
    bookingId?: number;
    bookingUid?: string;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const offer = await tx.waitlistOffer.findUnique({
        where: { id: params.offerId },
        select: OFFER_WITH_SLOT_CONTEXT_SELECT,
      });

      if (!offer) {
        return { confirmed: false, reason: "already_processed" };
      }

      if (offer.status !== WaitlistOfferStatus.PENDING) {
        return {
          confirmed: false,
          reason: offer.status === WaitlistOfferStatus.EXPIRED ? "expired" : "already_processed",
        };
      }

      if (offer.expiresAt.getTime() <= params.now.getTime()) {
        return { confirmed: false, reason: "expired" };
      }

      // Atomically lock offer transition PENDING -> CONFIRMED
      const offerTransition = await tx.waitlistOffer.updateMany({
        where: {
          id: offer.id,
          status: WaitlistOfferStatus.PENDING,
          expiresAt: { gt: params.now },
        },
        data: {
          status: WaitlistOfferStatus.CONFIRMED,
          respondedAt: params.now,
          responseChannel: params.responseChannel,
          ...(params.voiceDigitPressed ? { voiceDigitPressed: params.voiceDigitPressed } : {}),
        },
      });

      if (offerTransition.count === 0) {
        return { confirmed: false, reason: "already_processed" };
      }

      const hostUserId = offer.slot.staffUserId ?? offer.slot.eventType.userId ?? offer.slot.ownerUserId;

      // Double-booking guard inside the same transaction
      if (hostUserId) {
        const conflictingBooking = await tx.booking.findFirst({
          where: {
            userId: hostUserId,
            status: {
              in: [BookingStatus.ACCEPTED, BookingStatus.PENDING],
            },
            startTime: { lt: offer.slot.endTime },
            endTime: { gt: offer.slot.startTime },
          },
          select: { id: true },
        });

        if (conflictingBooking) {
          throw new ErrorWithCode(
            ErrorCode.BookingConflict,
            "Bu randevu saati başka bir randevu ile çakışıyor."
          );
        }
      }

      const bookingUid = `wl_${crypto.randomBytes(10).toString("hex")}`;
      const attendeeEmail =
        offer.entry.customerEmail?.trim() || contructEmailFromPhoneNumber(offer.entry.customerPhone);
      const title = `${offer.slot.eventType.title} - ${offer.entry.customerName}`;

      const booking = await tx.booking.create({
        data: {
          uid: bookingUid,
          title,
          startTime: offer.slot.startTime,
          endTime: offer.slot.endTime,
          status: BookingStatus.ACCEPTED,
          eventTypeId: offer.slot.eventTypeId,
          userId: hostUserId ?? undefined,
          smsReminderNumber: offer.entry.customerPhone,
          creationSource: CreationSource.WEBAPP,
          metadata: {
            createdFromWaitlist: true,
            waitlistSlotId: offer.slot.id,
            waitlistOfferId: offer.id,
            waitlistEntryId: offer.entry.id,
            responseChannel: params.responseChannel,
          },
          attendees: {
            create: {
              name: offer.entry.customerName,
              email: attendeeEmail,
              phoneNumber: offer.entry.customerPhone,
              timeZone: offer.entry.customerTimeZone || offer.slot.timeZone || "Europe/Istanbul",
              locale: offer.entry.customerLocale || "tr",
            },
          },
        },
        select: {
          id: true,
          uid: true,
        },
      });

      await tx.waitlistOffer.update({
        where: { id: offer.id },
        data: { bookingId: booking.id },
      });

      const slotUpdated = await tx.waitlistSlot.updateMany({
        where: {
          id: offer.slot.id,
          activeOfferId: offer.id,
        },
        data: {
          status: WaitlistSlotStatus.FILLED,
          filledBookingId: booking.id,
          activeOfferId: null,
          lockedUntil: null,
          isPublicAnnouncement: false,
          lockVersion: { increment: 1 },
        },
      });

      if (slotUpdated.count === 0) {
        throw new ErrorWithCode(ErrorCode.BookingConflict, "Randevu slotu artık müsait değil.");
      }

      await tx.waitlistEntry.update({
        where: { id: offer.entry.id },
        data: {
          status: WaitlistEntryStatus.CONFIRMED,
          fulfilledBookingId: booking.id,
        },
      });

      return {
        confirmed: true,
        bookingId: booking.id,
        bookingUid: booking.uid,
      };
    });
  }

  /**
   * Atomically claims an ANNOUNCED public slot for a direct customer ("ilk gelen kapar").
   */
  async claimPublicAnnouncementAtomically(params: {
    publicToken: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    customerTimeZone: string;
    customerLocale: string;
    now: Date;
  }): Promise<{ bookingId: number; bookingUid: string; slotId: number }> {
    return this.prisma.$transaction(async (tx) => {
      const slot = await tx.waitlistSlot.findUnique({
        where: { publicToken: params.publicToken },
        select: {
          id: true,
          ownerUserId: true,
          teamId: true,
          eventTypeId: true,
          staffUserId: true,
          startTime: true,
          endTime: true,
          timeZone: true,
          status: true,
          isPublicAnnouncement: true,
          activeOfferId: true,
          lockVersion: true,
          eventType: {
            select: {
              id: true,
              title: true,
              userId: true,
            },
          },
        },
      });

      if (!slot || !slot.isPublicAnnouncement || slot.status !== WaitlistSlotStatus.ANNOUNCED) {
        throw new ErrorWithCode(ErrorCode.BookingConflict, "Bu boş randevu duyurusu artık müsait değil.");
      }

      if (slot.startTime.getTime() <= params.now.getTime()) {
        throw new ErrorWithCode(ErrorCode.BadRequest, "Bu randevu saati geçmiş.");
      }

      const claimed = await tx.waitlistSlot.updateMany({
        where: {
          id: slot.id,
          lockVersion: slot.lockVersion,
          status: WaitlistSlotStatus.ANNOUNCED,
          activeOfferId: null,
        },
        data: {
          status: WaitlistSlotStatus.LOCKED,
          lockVersion: { increment: 1 },
        },
      });

      if (claimed.count === 0) {
        throw new ErrorWithCode(
          ErrorCode.BookingConflict,
          "Bu randevu az önce başka bir müşteri tarafından alındı."
        );
      }

      const hostUserId = slot.staffUserId ?? slot.eventType.userId ?? slot.ownerUserId;
      if (hostUserId) {
        const conflictingBooking = await tx.booking.findFirst({
          where: {
            userId: hostUserId,
            status: { in: [BookingStatus.ACCEPTED, BookingStatus.PENDING] },
            startTime: { lt: slot.endTime },
            endTime: { gt: slot.startTime },
          },
          select: { id: true },
        });
        if (conflictingBooking) {
          throw new ErrorWithCode(ErrorCode.BookingConflict, "Bu randevu saati artık dolu.");
        }
      }

      const bookingUid = `wla_${crypto.randomBytes(10).toString("hex")}`;
      const attendeeEmail =
        params.customerEmail?.trim() || contructEmailFromPhoneNumber(params.customerPhone);

      const booking = await tx.booking.create({
        data: {
          uid: bookingUid,
          title: `${slot.eventType.title} - ${params.customerName}`,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: BookingStatus.ACCEPTED,
          eventTypeId: slot.eventTypeId,
          userId: hostUserId ?? undefined,
          smsReminderNumber: params.customerPhone,
          creationSource: CreationSource.WEBAPP,
          metadata: {
            createdFromWaitlistAnnouncement: true,
            waitlistSlotId: slot.id,
          },
          attendees: {
            create: {
              name: params.customerName,
              email: attendeeEmail,
              phoneNumber: params.customerPhone,
              timeZone: params.customerTimeZone || slot.timeZone || "Europe/Istanbul",
              locale: params.customerLocale || "tr",
            },
          },
        },
        select: { id: true, uid: true },
      });

      await tx.waitlistSlot.update({
        where: { id: slot.id },
        data: {
          status: WaitlistSlotStatus.FILLED,
          filledBookingId: booking.id,
          isPublicAnnouncement: false,
          lockedUntil: null,
        },
      });

      return { bookingId: booking.id, bookingUid: booking.uid, slotId: slot.id };
    });
  }

  async findExpiredPendingOffers(
    now: Date,
    limit = 100
  ): Promise<
    Array<{
      id: number;
      slotId: number;
      entryId: number;
      expiresAt: Date;
    }>
  > {
    return this.prisma.waitlistOffer.findMany({
      where: {
        status: WaitlistOfferStatus.PENDING,
        expiresAt: { lte: now },
      },
      select: {
        id: true,
        slotId: true,
        entryId: true,
        expiresAt: true,
      },
      orderBy: { expiresAt: "asc" },
      take: limit,
    });
  }

  async expirePastEntriesAndSlots(now: Date): Promise<{ expiredEntries: number; expiredSlots: number }> {
    const [entriesRes, slotsRes] = await Promise.all([
      this.prisma.waitlistEntry.updateMany({
        where: {
          status: WaitlistEntryStatus.ACTIVE,
          OR: [{ expiresAt: { lte: now } }, { dateTo: { lte: now } }],
        },
        data: { status: WaitlistEntryStatus.EXPIRED },
      }),
      this.prisma.waitlistSlot.updateMany({
        where: {
          status: { in: [WaitlistSlotStatus.OPEN, WaitlistSlotStatus.ANNOUNCED] },
          startTime: { lte: now },
        },
        data: {
          status: WaitlistSlotStatus.EXPIRED,
          isPublicAnnouncement: false,
        },
      }),
    ]);

    return {
      expiredEntries: entriesRes.count,
      expiredSlots: slotsRes.count,
    };
  }

  async getStatsForScope(scope: WaitlistScope): Promise<{
    entryCounts: Array<{ status: WaitlistEntryStatus; _count: { id: number } }>;
    slotCounts: Array<{ status: WaitlistSlotStatus; _count: { id: number } }>;
    offers: Array<{
      status: WaitlistOfferStatus;
      sentAt: Date;
      respondedAt: Date | null;
    }>;
  }> {
    const scopeWhere =
      scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId, teamId: null };

    const [entryCounts, slotCounts, offers] = await Promise.all([
      this.prisma.waitlistEntry.groupBy({
        by: ["status"],
        where: scopeWhere,
        _count: { id: true },
      }),
      this.prisma.waitlistSlot.groupBy({
        by: ["status"],
        where: scopeWhere,
        _count: { id: true },
      }),
      this.prisma.waitlistOffer.findMany({
        where: {
          slot: scopeWhere,
        },
        select: {
          status: true,
          sentAt: true,
          respondedAt: true,
        },
        take: 2000,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return { entryCounts, slotCounts, offers };
  }
}

const OFFER_WITH_SLOT_CONTEXT_SELECT = {
  id: true,
  slotId: true,
  entryId: true,
  token: true,
  cascadeOrder: true,
  matchScore: true,
  channel: true,
  status: true,
  expiresAt: true,
  sentAt: true,
  respondedAt: true,
  responseChannel: true,
  voiceCallSid: true,
  voiceDigitPressed: true,
  bookingId: true,
  booking: {
    select: {
      id: true,
      uid: true,
    },
  },
  entry: {
    select: {
      id: true,
      publicToken: true,
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      customerTimeZone: true,
      customerLocale: true,
      status: true,
    },
  },
  slot: {
    select: {
      id: true,
      publicToken: true,
      ownerUserId: true,
      teamId: true,
      eventTypeId: true,
      staffUserId: true,
      startTime: true,
      endTime: true,
      timeZone: true,
      status: true,
      activeOfferId: true,
      lockVersion: true,
      eventType: {
        select: {
          id: true,
          title: true,
          length: true,
          userId: true,
          teamId: true,
          team: { select: { id: true, name: true, timeZone: true } },
          owner: { select: { id: true, name: true, username: true, timeZone: true } },
        },
      },
      staffUser: { select: { id: true, name: true, username: true } },
    },
  },
} satisfies Prisma.WaitlistOfferSelect;
