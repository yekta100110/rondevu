export type StatsRange = "7" | "30" | "90" | "365";
export type BucketUnit = "day" | "week" | "month";

export type BookingDisplayStatus = "confirmed" | "pending" | "completed" | "no_show" | "cancelled";

export type DashboardScope = { userId: number; eventTypeIds: number[] };

export interface DashboardBookingDto {
  id: number;
  uid: string;
  start: string;
  end: string;
  /** Minutes from local midnight in the viewer's time zone. */
  startMinute: number;
  durationMinutes: number;
  status: string;
  displayStatus: BookingDisplayStatus;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  service: string;
  price: number | null;
  visits: number;
  note: string | null;
  isOwn: boolean;
}

export interface WeekDayOccupancyDto {
  dateKey: string;
  bookedMinutes: number;
  workingMinutes: number;
  percent: number | null;
}

export interface DashboardTodayDto {
  timeZone: string;
  username: string | null;
  hasAnyBooking: boolean;
  now: string;
  nowMinute: number;
  dateKey: string;
  /** Minutes from local midnight, rounded to whole hours. */
  window: { start: number; end: number };
  workingIntervals: { start: number; end: number }[];
  today: {
    count: number;
    completed: number;
    bookedMinutes: number;
    workingMinutes: number;
    percentOfDay: number | null;
  };
  week: {
    days: WeekDayOccupancyDto[];
    percent: number | null;
    previousPercent: number | null;
  };
  month: { revenue: number; count: number };
  bookings: DashboardBookingDto[];
  upcoming: DashboardBookingDto[];
}

export interface TrendPoint {
  key: string;
  booked: number;
  cancelled: number;
  noShow: number;
  completed: number;
  revenue: number;
}

export interface OutcomeTotals {
  completed: number;
  noShow: number;
  cancelled: number;
}

export interface KpiDto {
  value: number | null;
  previous: number | null;
}

export interface DashboardStatsDto {
  range: StatsRange;
  unit: BucketUnit;
  from: string;
  to: string;
  timeZone: string;
  kpis: {
    bookings: KpiDto;
    revenue: KpiDto;
    noShowRate: KpiDto;
    repeatClientRate: KpiDto;
  };
  trend: TrendPoint[];
  outcome: OutcomeTotals;
  /** 7 rows (Monday first) × 24 hours. */
  heatmap: number[][];
  services: { eventTypeId: number | null; title: string | null; booked: number; revenue: number; price: number | null }[];
  staff: { userId: number; name: string; booked: number }[] | null;
}
