import type {
  WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistOfferStatus,
  WaitlistRankingStrategy,
  WaitlistSlotSource,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";

export type WaitlistScope = { type: "user"; userId: number } | { type: "team"; teamId: number };

export interface WaitlistTimeRange {
  /** Minutes from midnight in business timezone (0..1439) */
  startMinute: number;
  /** Minutes from midnight in business timezone (1..1440), strictly greater than startMinute */
  endMinute: number;
}

export interface WaitlistSettingsDto {
  id: number | null;
  ownerUserId: number | null;
  teamId: number | null;
  enabled: boolean;
  autoCascadeOnCancel: boolean;
  autoCascadeOnReschedule: boolean;
  allowPublicAnnouncement: boolean;
  autoAnnounceWhenQueueEmpty: boolean;
  defaultChannel: WaitlistChannel;
  offerTimeoutMinutes: number;
  maxCascadeAttempts: number;
  maxActiveEntriesPerCustomer: number;
  requirePhoneOtp: boolean;
  rankingStrategy: WaitlistRankingStrategy;
}

export interface UpdateWaitlistSettingsInput {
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

export interface CreateWaitlistEntryInput {
  ownerUserId?: number | null;
  teamId?: number | null;
  eventTypeId?: number | null;
  preferredStaffUserId?: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerTimeZone?: string;
  customerLocale?: string;
  dateFrom: Date | string;
  dateTo: Date | string;
  daysOfWeek?: number[];
  timeRanges?: WaitlistTimeRange[];
  preferredChannel?: WaitlistChannel;
  whatsappConsent?: boolean;
  verificationCode?: string | null;
  notes?: string | null;
}

export interface WaitlistEntryDto {
  id: number;
  publicToken: string;
  ownerUserId: number | null;
  teamId: number | null;
  eventTypeId: number | null;
  eventTypeTitle: string | null;
  preferredStaffUserId: number | null;
  preferredStaffName: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerTimeZone: string;
  customerLocale: string;
  dateFrom: string;
  dateTo: string;
  daysOfWeek: number[];
  timeRanges: WaitlistTimeRange[];
  preferredChannel: WaitlistChannel;
  whatsappConsentAt: string | null;
  phoneVerifiedAt: string | null;
  status: WaitlistEntryStatus;
  notes: string | null;
  priorityBoost: number;
  lastOfferedAt: string | null;
  fulfilledBookingId: number | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface WaitlistOfferDto {
  id: number;
  slotId: number;
  entryId: number;
  token: string;
  cascadeOrder: number;
  matchScore: number;
  channel: WaitlistChannel;
  status: WaitlistOfferStatus;
  expiresAt: string;
  sentAt: string;
  respondedAt: string | null;
  responseChannel: string | null;
  whatsappMessageId: string | null;
  whatsappSentAt: string | null;
  whatsappError: string | null;
  voiceCallSid: string | null;
  voiceCalledAt: string | null;
  voiceDigitPressed: string | null;
  voiceError: string | null;
  bookingId: number | null;
  customerName?: string;
  customerPhone?: string;
}

export interface WaitlistSlotDto {
  id: number;
  publicToken: string;
  ownerUserId: number | null;
  teamId: number | null;
  eventTypeId: number;
  eventTypeTitle: string;
  staffUserId: number | null;
  staffName: string | null;
  source: WaitlistSlotSource;
  sourceBookingId: number | null;
  startTime: string;
  endTime: string;
  timeZone: string;
  status: WaitlistSlotStatus;
  activeOfferId: number | null;
  lockedUntil: string | null;
  isPublicAnnouncement: boolean;
  announcedAt: string | null;
  announcementNote: string | null;
  cascadeAttemptCount: number;
  filledBookingId: number | null;
  createdAt: string;
  offers: WaitlistOfferDto[];
}

export interface PublicWaitlistOfferDetailsDto {
  token: string;
  entryPublicToken?: string;
  status: WaitlistOfferStatus;
  sentAt?: string;
  expiresAt: string;
  isExpired: boolean;
  canRespond: boolean;
  businessName: string;
  serviceTitle: string;
  staffName: string | null;
  startTime: string;
  endTime: string;
  timeZone: string;
  customerName: string;
  bookingUid: string | null;
}

export interface PublicWaitlistConfigDto {
  enabled: boolean;
  offerTimeoutMinutes: number;
  requirePhoneOtp: boolean;
  allowPublicAnnouncement: boolean;
}

export interface PublicWaitlistAnnouncementDto {
  publicToken: string;
  eventTypeId: number;
  serviceTitle: string;
  businessName: string;
  staffUserId: number | null;
  staffName: string | null;
  startTime: string;
  endTime: string;
  timeZone: string;
  announcementNote: string | null;
  announcedAt: string | null;
}

export interface PublicWaitlistAnnouncementDetailDto {
  status: "ANNOUNCED" | "FILLED" | "EXPIRED" | "CANCELLED" | "NOT_FOUND";
  announcement: PublicWaitlistAnnouncementDto | null;
  ownerUserId: number | null;
  teamId: number | null;
  requirePhoneOtp: boolean;
}

export interface OpenManualWaitlistSlotInput {
  teamId?: number | null;
  eventTypeId: number;
  staffUserId?: number | null;
  startTime: Date | string;
  endTime?: Date | string | null;
  announcementNote?: string | null;
  publishDirectly?: boolean;
  appBaseUrl?: string;
}

export interface WaitlistCascadeOutcome {
  slotId: number;
  status:
    | "OFFERED"
    | "ANNOUNCED"
    | "NO_MATCH"
    | "MAX_ATTEMPTS_REACHED"
    | "ALREADY_LOCKED"
    | "SLOT_UNAVAILABLE"
    | "DISABLED";
  offerId?: number;
  offerToken?: string;
  entryId?: number;
  channel?: WaitlistChannel;
  matchScore?: number;
}

export interface WaitlistOfferResponseResult {
  offerId: number;
  status: WaitlistOfferStatus;
  bookingId?: number | null;
  bookingUid?: string | null;
  cascadedToNext?: WaitlistCascadeOutcome | null;
  message: string;
}

export interface WaitlistCronProcessSummary {
  expiredOffersProcessed: number;
  cascadedCount: number;
  announcedCount: number;
  exhaustedCount: number;
  expiredEntriesMarked: number;
  expiredSlotsMarked: number;
  errors: number;
}

export interface WaitlistStatsDto {
  activeEntries: number;
  offeredEntries: number;
  confirmedEntries: number;
  openSlots: number;
  announcedSlots: number;
  filledSlots: number;
  totalOffersSent: number;
  confirmedOffers: number;
  declinedOffers: number;
  expiredOffers: number;
  conversionRate: number | null;
  averageResponseMinutes: number | null;
}
