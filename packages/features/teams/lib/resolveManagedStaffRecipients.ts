import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";

import { isManagedStaffEmail } from "./managedStaff";

function extractEmail(recipient: string): string {
  const match = recipient.match(/<([^>]+)>/);
  return (match ? match[1] : recipient).trim();
}

/**
 * Rewrites a comma-separated email `to` header so any placeholder managed-staff address
 * is routed to that staff member's team OWNER instead of bouncing on `.invalid`.
 */
export function resolveManagedStaffRecipients(
  rawTo: string,
  ownerEmailByStaffEmail: ReadonlyMap<string, string>
): { to: string; skipped: boolean } {
  const parts = rawTo
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const resolved: string[] = [];

  for (const part of parts) {
    const address = extractEmail(part);
    const normalized = address.toLowerCase();

    if (isManagedStaffEmail(address)) {
      const ownerEmail = ownerEmailByStaffEmail.get(normalized)?.trim();
      if (!ownerEmail || isManagedStaffEmail(ownerEmail) || isSmsCalEmail(ownerEmail)) continue;
      const ownerKey = ownerEmail.toLowerCase();
      if (seen.has(ownerKey)) continue;
      seen.add(ownerKey);
      resolved.push(ownerEmail);
      continue;
    }

    if (seen.has(normalized)) continue;
    seen.add(normalized);
    resolved.push(part);
  }

  return {
    to: resolved.join(", "),
    skipped: resolved.length === 0,
  };
}
