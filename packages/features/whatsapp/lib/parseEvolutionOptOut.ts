export interface EvolutionOptOutParseResult {
  shouldOptOut: boolean;
  phoneNumber?: string;
  command?: string;
}

const OPT_OUT_COMMANDS = new Set(["STOP", "DUR", "İPTAL", "IPTAL"]);
const WHATSAPP_USER_JID_SUFFIX = "@s.whatsapp.net";
const WHATSAPP_LID_JID_SUFFIX = "@lid";
const E164_DIGITS_REGEX = /^[1-9]\d{7,14}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractDigitsFromJidOrPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Ignore group or broadcast JIDs
  if (
    trimmed.endsWith("@g.us") ||
    trimmed.endsWith("@broadcast") ||
    trimmed.endsWith(WHATSAPP_LID_JID_SUFFIX)
  ) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.endsWith(WHATSAPP_USER_JID_SUFFIX)) {
    candidate = candidate.slice(0, -WHATSAPP_USER_JID_SUFFIX.length);
  }
  // Strip WhatsApp multi-device suffix (e.g. 905521191987:12)
  const colonIdx = candidate.indexOf(":");
  if (colonIdx !== -1) {
    candidate = candidate.slice(0, colonIdx);
  }

  const digits = candidate.replace(/\D/g, "");
  return E164_DIGITS_REGEX.test(digits) ? digits : null;
}

function extractIndividualSenderDigits(
  key: Record<string, unknown>,
  item: Record<string, unknown>
): string | null {
  const remoteJid = typeof key.remoteJid === "string" ? key.remoteJid.trim() : "";
  if (!remoteJid) return null;

  // Never trigger opt-out from group or broadcast chats
  if (remoteJid.endsWith("@g.us") || remoteJid.endsWith("@broadcast")) {
    return null;
  }

  if (remoteJid.endsWith(WHATSAPP_USER_JID_SUFFIX)) {
    return extractDigitsFromJidOrPhone(remoteJid);
  }

  // Evolution API v2 may emit @lid JIDs accompanied by senderPn or remoteJidAlt
  if (remoteJid.endsWith(WHATSAPP_LID_JID_SUFFIX)) {
    const fallbackCandidates = [key.senderPn, key.remoteJidAlt, item.senderPn, item.remoteJidAlt];
    for (const candidate of fallbackCandidates) {
      const digits = extractDigitsFromJidOrPhone(candidate);
      if (digits) return digits;
    }
  }

  return null;
}

function extractMessageText(message: unknown): string {
  if (!isRecord(message)) return "";

  if (typeof message.conversation === "string") {
    return message.conversation;
  }

  if (isRecord(message.extendedTextMessage) && typeof message.extendedTextMessage.text === "string") {
    return message.extendedTextMessage.text;
  }

  if (isRecord(message.ephemeralMessage) && isRecord(message.ephemeralMessage.message)) {
    return extractMessageText(message.ephemeralMessage.message);
  }

  if (isRecord(message.viewOnceMessage) && isRecord(message.viewOnceMessage.message)) {
    return extractMessageText(message.viewOnceMessage.message);
  }

  if (isRecord(message.viewOnceMessageV2) && isRecord(message.viewOnceMessageV2.message)) {
    return extractMessageText(message.viewOnceMessageV2.message);
  }

  return "";
}

function parseSingleOptOutItem(item: unknown): EvolutionOptOutParseResult {
  if (!isRecord(item)) {
    return { shouldOptOut: false };
  }

  const messageObj = isRecord(item.message) ? item.message : null;
  const key = isRecord(item.key) ? item.key : messageObj && isRecord(messageObj.key) ? messageObj.key : null;

  if (!key || key.fromMe === true) {
    return { shouldOptOut: false };
  }

  const digits = extractIndividualSenderDigits(key, item);
  if (!digits) {
    return { shouldOptOut: false };
  }

  const rawText = extractMessageText(messageObj);
  const command = rawText.trim().toLocaleUpperCase("tr-TR");
  if (!OPT_OUT_COMMANDS.has(command)) {
    return { shouldOptOut: false };
  }

  return {
    shouldOptOut: true,
    phoneNumber: `+${digits}`,
    command,
  };
}

/**
 * Parses an inbound Evolution API webhook payload and determines whether
 * an individual WhatsApp user sent an opt-out keyword (STOP / DUR / İPTAL).
 * Supports single-object, array `data`, `data.messages`, and `@lid` (`senderPn`/`remoteJidAlt`) formats.
 * Ignores group messages, self-sent messages, and non-MESSAGES_UPSERT events.
 */
export function parseEvolutionOptOut(payload: unknown): EvolutionOptOutParseResult {
  if (!isRecord(payload)) {
    return { shouldOptOut: false };
  }

  const rawEvent = typeof payload.event === "string" ? payload.event.trim().toLowerCase() : "";
  if (rawEvent !== "messages.upsert" && rawEvent !== "messages_upsert") {
    return { shouldOptOut: false };
  }

  const items: unknown[] = Array.isArray(payload.data)
    ? payload.data
    : isRecord(payload.data) && Array.isArray(payload.data.messages)
      ? payload.data.messages
      : isRecord(payload.data)
        ? [payload.data]
        : [];

  for (const item of items) {
    const parsed = parseSingleOptOutItem(item);
    if (parsed.shouldOptOut) {
      return parsed;
    }
  }

  return { shouldOptOut: false };
}
