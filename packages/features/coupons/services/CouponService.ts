import crypto from "node:crypto";
import { finalAmount } from "@rondevu/lib/displayPrice";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import type { PrismaClient } from "@rondevu/prisma";
import { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, MembershipRole } from "@rondevu/prisma/enums";
import { type DiscountCoupon, discountCouponSchema, displayPriceSchema } from "@rondevu/prisma/zod-utils";
import { z } from "zod";
import {
  type CouponValidationResult,
  normalizeCouponCode,
  parseAppliedCouponFromMetadata,
  validateCouponUsage,
} from "../lib/couponMath";

const couponsArraySchema = z.array(discountCouponSchema);

export interface DiscountCouponWithStats extends DiscountCoupon {
  usedCount: number;
}

function normalizePhone10(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : null;
}

function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || isSmsCalEmail(trimmed)) return null;
  return trimmed;
}

function extractCoupons(metadata: unknown): DiscountCoupon[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const parsed = couponsArraySchema.safeParse((metadata as Record<string, unknown>).discountCoupons);
  return parsed.success ? parsed.data : [];
}

function resolveDisplayPriceAmount(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const parsed = displayPriceSchema.safeParse((metadata as Record<string, unknown>).displayPrice);
  if (!parsed.success) return null;
  const amount = finalAmount(parsed.data);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function todayDateKeyInTz(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export class CouponService {
  private static readonly couponLocks = new Map<string, Promise<unknown>>();

  /**
   * Serializes concurrent coupon validation + booking creation for the same coupon key
   * to prevent maxTotalUses / per-customer race conditions.
   */
  static async withCouponLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
    const previous = CouponService.couponLocks.get(lockKey) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    CouponService.couponLocks.set(lockKey, current);
    try {
      return await current;
    } finally {
      if (CouponService.couponLocks.get(lockKey) === current) {
        CouponService.couponLocks.delete(lockKey);
      }
    }
  }

  constructor(private readonly prismaClient: PrismaClient) {}

  private async resolveOwnerEventTypeIds(ownerUserId: number): Promise<number[]> {
    const [personalEvents, ownedMemberships] = await Promise.all([
      this.prismaClient.eventType.findMany({
        where: { userId: ownerUserId },
        select: { id: true },
      }),
      this.prismaClient.membership.findMany({
        where: { userId: ownerUserId, accepted: true, role: MembershipRole.OWNER },
        select: { team: { select: { eventTypes: { select: { id: true } } } } },
      }),
    ]);

    const ids = new Set<number>();
    for (const ev of personalEvents) ids.add(ev.id);
    for (const m of ownedMemberships) {
      for (const ev of m.team.eventTypes) ids.add(ev.id);
    }
    return Array.from(ids);
  }

  private async getCouponUsageMap(ownerUserId: number): Promise<Map<string, number>> {
    const eventTypeIds = await this.resolveOwnerEventTypeIds(ownerUserId);
    const bookings = await this.prismaClient.booking.findMany({
      where: {
        status: { notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
        metadata: { path: ["appliedCoupon"], not: Prisma.AnyNull },
        OR: [
          { userId: ownerUserId },
          ...(eventTypeIds.length > 0 ? [{ eventTypeId: { in: eventTypeIds } }] : []),
        ],
      },
      select: { metadata: true },
      take: 5000,
    });

    const usageMap = new Map<string, number>();
    for (const booking of bookings) {
      const applied = parseAppliedCouponFromMetadata(booking.metadata);
      if (!applied) continue;
      usageMap.set(applied.couponId, (usageMap.get(applied.couponId) ?? 0) + 1);
    }
    return usageMap;
  }

  private async getCouponsRaw(ownerUserId: number): Promise<DiscountCoupon[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: ownerUserId },
      select: { metadata: true },
    });
    return extractCoupons(user?.metadata);
  }

  private async saveCouponsRaw(ownerUserId: number, coupons: DiscountCoupon[]): Promise<void> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: ownerUserId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      discountCoupons: coupons.map((c) => ({ ...c })),
    };

    await this.prismaClient.user.update({
      where: { id: ownerUserId },
      data: { metadata: nextMeta },
      select: { id: true },
    });
  }

  async listCoupons(ownerUserId: number): Promise<DiscountCouponWithStats[]> {
    const [coupons, usageMap] = await Promise.all([
      this.getCouponsRaw(ownerUserId),
      this.getCouponUsageMap(ownerUserId),
    ]);
    return coupons.map((c) => ({
      ...c,
      usedCount: usageMap.get(c.id) ?? 0,
    }));
  }

  async createCoupon(
    ownerUserId: number,
    input: {
      code: string;
      discountType: "percent" | "amount";
      discountValue: number;
      active?: boolean;
      expiresAt?: string | null;
      allowRepeatPerCustomer?: boolean;
      maxTotalUses?: number | null;
    }
  ): Promise<DiscountCoupon> {
    const normalizedCode = normalizeCouponCode(input.code);
    if (normalizedCode.length < 2 || normalizedCode.length > 32) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İndirim kodu 2 ile 32 karakter arasında olmalıdır.");
    }
    if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İndirim değeri 0'dan büyük olmalıdır.");
    }
    if (input.discountType === "percent" && input.discountValue > 100) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Yüzde indirimi %100'den büyük olamaz.");
    }

    const existing = await this.getCouponsRaw(ownerUserId);
    if (existing.some((c) => normalizeCouponCode(c.code) === normalizedCode)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Bu indirim kodu zaten mevcut.");
    }

    const coupon: DiscountCoupon = {
      id: crypto.randomUUID(),
      code: normalizedCode,
      discountType: input.discountType,
      discountValue: Math.round(input.discountValue * 100) / 100,
      active: input.active ?? true,
      expiresAt: input.expiresAt?.trim() || null,
      allowRepeatPerCustomer: input.allowRepeatPerCustomer ?? false,
      maxTotalUses: input.maxTotalUses ?? null,
      createdAt: new Date().toISOString(),
    };

    await this.saveCouponsRaw(ownerUserId, [coupon, ...existing]);
    return coupon;
  }

  async updateCoupon(
    ownerUserId: number,
    input: {
      couponId: string;
      code?: string;
      discountType?: "percent" | "amount";
      discountValue?: number;
      active?: boolean;
      expiresAt?: string | null;
      allowRepeatPerCustomer?: boolean;
      maxTotalUses?: number | null;
    }
  ): Promise<DiscountCoupon> {
    const existing = await this.getCouponsRaw(ownerUserId);
    const idx = existing.findIndex((c) => c.id === input.couponId);
    if (idx === -1) {
      throw new ErrorWithCode(ErrorCode.NotFound, "İndirim kodu bulunamadı.");
    }

    const current = existing[idx];
    const nextCode = input.code !== undefined ? normalizeCouponCode(input.code) : current.code;
    if (nextCode.length < 2 || nextCode.length > 32) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İndirim kodu 2 ile 32 karakter arasında olmalıdır.");
    }
    if (existing.some((c) => c.id !== current.id && normalizeCouponCode(c.code) === nextCode)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Bu indirim kodu zaten mevcut.");
    }

    const nextType = input.discountType ?? current.discountType;
    const nextValue = input.discountValue ?? current.discountValue;
    if (!Number.isFinite(nextValue) || nextValue <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İndirim değeri 0'dan büyük olmalıdır.");
    }
    if (nextType === "percent" && nextValue > 100) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Yüzde indirimi %100'den büyük olamaz.");
    }

    const updated: DiscountCoupon = {
      ...current,
      code: nextCode,
      discountType: nextType,
      discountValue: Math.round(nextValue * 100) / 100,
      active: input.active !== undefined ? input.active : current.active,
      expiresAt: input.expiresAt !== undefined ? input.expiresAt?.trim() || null : current.expiresAt,
      allowRepeatPerCustomer:
        input.allowRepeatPerCustomer !== undefined
          ? input.allowRepeatPerCustomer
          : current.allowRepeatPerCustomer,
      maxTotalUses: input.maxTotalUses !== undefined ? input.maxTotalUses : current.maxTotalUses,
    };

    const next = [...existing];
    next[idx] = updated;
    await this.saveCouponsRaw(ownerUserId, next);
    return updated;
  }

  async deleteCoupon(ownerUserId: number, couponId: string): Promise<{ deleted: true }> {
    const existing = await this.getCouponsRaw(ownerUserId);
    const next = existing.filter((c) => c.id !== couponId);
    if (next.length === existing.length) {
      throw new ErrorWithCode(ErrorCode.NotFound, "İndirim kodu bulunamadı.");
    }
    await this.saveCouponsRaw(ownerUserId, next);
    return { deleted: true };
  }

  async validateCouponForEventType(params: {
    eventTypeId: number;
    code: string;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }): Promise<CouponValidationResult> {
    const normalizedCode = normalizeCouponCode(params.code);
    if (!normalizedCode) {
      return { valid: false, reason: "not_found" };
    }

    const eventType = await this.prismaClient.eventType.findUnique({
      where: { id: params.eventTypeId },
      select: {
        id: true,
        userId: true,
        teamId: true,
        metadata: true,
        owner: { select: { id: true, timeZone: true, metadata: true } },
        team: {
          select: {
            members: {
              where: { role: MembershipRole.OWNER, accepted: true },
              select: { user: { select: { id: true, timeZone: true, metadata: true } } },
              take: 1,
            },
          },
        },
      },
    });

    if (!eventType) {
      return { valid: false, reason: "not_found" };
    }

    const owner = eventType.owner ?? eventType.team?.members[0]?.user ?? null;
    if (!owner) {
      return { valid: false, reason: "not_found" };
    }

    const coupons = extractCoupons(owner.metadata);
    const coupon = coupons.find((c) => normalizeCouponCode(c.code) === normalizedCode);
    if (!coupon) {
      return { valid: false, reason: "not_found" };
    }

    const originalAmount = resolveDisplayPriceAmount(eventType.metadata);
    const todayDateKey = todayDateKeyInTz(owner.timeZone || "Europe/Istanbul");

    // Fast-fail static checks before querying booking usage.
    if (!coupon.active) {
      return { valid: false, reason: "inactive" };
    }
    if (coupon.expiresAt && todayDateKey > coupon.expiresAt) {
      return { valid: false, reason: "expired" };
    }
    if (originalAmount == null || !Number.isFinite(originalAmount) || originalAmount <= 0) {
      return { valid: false, reason: "no_price" };
    }

    const targetEmail = normalizeEmail(params.attendeeEmail);
    const targetPhone =
      normalizePhone10(params.attendeePhone) ??
      (params.attendeeEmail && isSmsCalEmail(params.attendeeEmail)
        ? normalizePhone10(params.attendeeEmail.split("@")[0])
        : null);

    const needsUsageQuery =
      coupon.maxTotalUses != null ||
      (!coupon.allowRepeatPerCustomer && (targetEmail !== null || targetPhone !== null));

    let totalUsedCount = 0;
    let customerUsedCount = 0;

    if (needsUsageQuery) {
      const ownerEventTypeIds = await this.resolveOwnerEventTypeIds(owner.id);
      const bookings = await this.prismaClient.booking.findMany({
        where: {
          status: { notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
          metadata: { path: ["appliedCoupon"], not: Prisma.AnyNull },
          OR: [
            { userId: owner.id },
            ...(ownerEventTypeIds.length > 0 ? [{ eventTypeId: { in: ownerEventTypeIds } }] : []),
          ],
        },
        select: {
          metadata: true,
          attendees: {
            select: { email: true, phoneNumber: true },
            take: 2,
          },
        },
        take: 5000,
      });

      for (const booking of bookings) {
        const applied = parseAppliedCouponFromMetadata(booking.metadata);
        if (!applied || applied.couponId !== coupon.id) continue;
        totalUsedCount += 1;

        if (!coupon.allowRepeatPerCustomer && (targetEmail || targetPhone)) {
          const matchesCustomer = booking.attendees.some((att) => {
            const attEmail = normalizeEmail(att.email);
            const attPhone =
              normalizePhone10(att.phoneNumber) ??
              (att.email && isSmsCalEmail(att.email) ? normalizePhone10(att.email.split("@")[0]) : null);
            return (
              (targetEmail !== null && attEmail === targetEmail) ||
              (targetPhone !== null && attPhone === targetPhone)
            );
          });
          if (matchesCustomer) customerUsedCount += 1;
        }
      }
    }

    return validateCouponUsage({
      coupon,
      originalAmount,
      todayDateKey,
      totalUsedCount,
      customerUsedCount,
    });
  }
}
