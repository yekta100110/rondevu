import { randomUUID } from "node:crypto";

/**
 * Staff the business owner manages without an account get a placeholder address on the reserved
 * `.invalid` TLD (RFC 2606): it can never receive mail, so no reset link or magic link can reach anyone.
 */
export const MANAGED_STAFF_EMAIL_DOMAIN = "staff.rondevu.invalid";

const MANAGED_STAFF_EMAIL_PATTERN = /@staff\.rondevu\.invalid(?![\w.-])/i;

export function createManagedStaffEmail(): string {
  return `staff-${randomUUID()}@${MANAGED_STAFF_EMAIL_DOMAIN}`;
}

/** Also matches inside `Name <addr>` and comma separated recipient lists. */
export function isManagedStaffEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return MANAGED_STAFF_EMAIL_PATTERN.test(email);
}

export function listManagedStaffEmails(recipients: string): string[] {
  return recipients
    .split(",")
    .map((part) => {
      const match = part.match(/<([^>]+)>/);
      return (match ? match[1] : part).trim();
    })
    .filter((address) => isManagedStaffEmail(address));
}

export function isManagedStaffUser(
  user: { email?: string | null; metadata?: unknown } | null | undefined
): boolean {
  if (!user) return false;
  if (isManagedStaffEmail(user.email)) return true;
  if (typeof user.metadata === "object" && user.metadata !== null && !Array.isArray(user.metadata)) {
    return (user.metadata as Record<string, unknown>).managedStaff === true;
  }
  return false;
}
