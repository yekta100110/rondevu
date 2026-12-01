export default function isSmsCalEmail(email: string) {
  const normalized = email
    .trim()
    .replace(/^.*<([^>]+)>$/, "$1")
    .trim()
    .toLowerCase();
  return normalized.endsWith("@sms.rondevu.org");
}
