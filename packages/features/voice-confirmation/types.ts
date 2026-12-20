import type { VoiceConfirmationStatus, VoiceConfirmScheduleMode } from "@rondevu/prisma/enums";

export interface VoiceConfirmationSettingsDto {
  id: number | null;
  ownerUserId: number | null;
  teamId: number | null;
  enabled: boolean;
  scheduleMode: VoiceConfirmScheduleMode;
  hoursBefore: number;
  fixedTimeHHMM: string;
  skipTrustedPhones: boolean;
  maxRetries: number;
  simulationMode: boolean;
}

export interface UpdateVoiceConfirmationSettingsInput {
  enabled?: boolean;
  scheduleMode?: VoiceConfirmScheduleMode;
  hoursBefore?: number;
  fixedTimeHHMM?: string;
  skipTrustedPhones?: boolean;
  maxRetries?: number;
}

export interface TrustedPhoneDto {
  id: number;
  userId: number | null;
  teamId: number | null;
  phone: string;
  label: string | null;
  note: string | null;
  createdAt: string;
}

export interface VoiceConfirmationCallDto {
  id: number;
  bookingId: number;
  phone: string;
  status: VoiceConfirmationStatus;
  twilioCallSid: string | null;
  digitPressed: string | null;
  attempts: number;
  scheduledFor: string;
  calledAt: string | null;
  respondedAt: string | null;
  lastError: string | null;
}

export interface VoiceConfirmationStatsDto {
  total: number;
  confirmed: number;
  cancelled: number;
  noAnswer: number;
  failed: number;
  skippedTrusted: number;
  pending: number;
  calling: number;
  confirmRate: number | null;
}

export interface TeamDailyScheduleBookingDto {
  bookingId: number;
  bookingUid: string;
  start: string;
  end: string;
  startMinute: number;
  durationMinutes: number;
  bookingStatus: string;
  serviceTitle: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  normalizedPhone: string | null;
  isTrustedPhone: boolean;
  voiceCall: VoiceConfirmationCallDto | null;
}

export interface TeamDailyScheduleStaffDto {
  userId: number;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  role: string;
  bookings: TeamDailyScheduleBookingDto[];
}

export interface TeamDailyScheduleDto {
  teamId: number;
  teamName: string;
  dateKey: string;
  timeZone: string;
  voiceSettings: VoiceConfirmationSettingsDto;
  staff: TeamDailyScheduleStaffDto[];
  summary: {
    totalBookings: number;
    confirmedCount: number;
    cancelledCount: number;
    pendingCount: number;
    noAnswerCount: number;
    skippedTrustedCount: number;
  };
}

export interface VoiceCronProcessSummary {
  settingsChecked: number;
  bookingsEvaluated: number;
  callsTriggered: number;
  skippedTrusted: number;
  failedCalls: number;
  mode: "twilio" | "netgsm" | "simulation";
}
