import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import type { CustomerIdentity } from "../types";

export function normalizeCustomerPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const normalized = normalizePhoneNumber(trimmed, "general");
  return normalized || null;
}

export function extractPhoneFromSyntheticEmail(email?: string | null): string | null {
  if (!email || !isSmsCalEmail(email)) return null;
  const localPart = email.trim().split("@")[0];
  if (!localPart) return null;
  return normalizeCustomerPhone(localPart);
}

export function normalizeCustomerEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@") || isSmsCalEmail(trimmed)) return null;
  return trimmed;
}

/**
 * Resolves a consistent customer identity from any combination of email, phone, and smsReminderNumber.
 * Synthetic `@sms.rondevu.org` addresses are transparently mapped to their E.164 phone identity.
 */
export function resolveCustomerIdentity(input: {
  email?: string | null;
  phone?: string | null;
  smsReminderNumber?: string | null;
  name?: string | null;
}): CustomerIdentity | null {
  const phone =
    normalizeCustomerPhone(input.phone) ??
    normalizeCustomerPhone(input.smsReminderNumber) ??
    extractPhoneFromSyntheticEmail(input.email);

  const email = normalizeCustomerEmail(input.email);

  if (!phone && !email) return null;

  const customerKey = phone ? `phone:${phone}` : `email:${email}`;
  return {
    customerKey,
    phone,
    email,
    name: input.name?.trim() || null,
  };
}

export function doesAttendeeMatchIdentity(
  attendee: {
    email?: string | null;
    phoneNumber?: string | null;
  },
  target: CustomerIdentity,
  bookingSmsReminderNumber?: string | null
): boolean {
  const attIdentity = resolveCustomerIdentity({
    email: attendee.email,
    phone: attendee.phoneNumber,
    smsReminderNumber: bookingSmsReminderNumber,
  });
  if (!attIdentity) return false;

  if (target.phone && attIdentity.phone && target.phone === attIdentity.phone) {
    return true;
  }
  if (target.email && attIdentity.email && target.email === attIdentity.email) {
    return true;
  }
  return false;
}
