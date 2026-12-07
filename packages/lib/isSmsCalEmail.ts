const SYNTHETIC_SMS_EMAIL_RE = /@sms\.(?:rondevu(?:\.[a-z]{2,})+?|cal\.com)$/i;

export default function isSmsCalEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email
    .trim()
    .replace(/^.*<([^>]+)>$/, "$1")
    .trim()
    .toLowerCase();
  return SYNTHETIC_SMS_EMAIL_RE.test(normalized);
}
