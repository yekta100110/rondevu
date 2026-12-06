export interface EvolutionOptOutParseResult {
  shouldOptOut: boolean;
  phoneNumber?: string;
  command?: string;
}

const OPT_OUT_COMMANDS = new Set(["STOP", "DUR", "İPTAL", "IPTAL"]);
const WHATSAPP_USER_JID_SUFFIX = "@s.whatsapp.net";
const E164_DIGITS_REGEX = /^[1-9]\d{7,14}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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

/**
 * Parses an inbound Evolution API webhook payload and determines whether
 * an individual WhatsApp user sent an opt-out keyword (STOP / DUR / İPTAL).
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

  const data = isRecord(payload.data) ? payload.data : null;
  if (!data) {
    return { shouldOptOut: false };
  }

  const messageObj = isRecord(data.message) ? data.message : null;
  const key = isRecord(data.key) ? data.key : messageObj && isRecord(messageObj.key) ? messageObj.key : null;

  if (!key || key.fromMe === true) {
    return { shouldOptOut: false };
  }

  const remoteJid = typeof key.remoteJid === "string" ? key.remoteJid.trim() : "";
  if (!remoteJid.endsWith(WHATSAPP_USER_JID_SUFFIX)) {
    return { shouldOptOut: false };
  }

  const rawText = extractMessageText(messageObj);
  const command = rawText.trim().toLocaleUpperCase("tr-TR");
  if (!OPT_OUT_COMMANDS.has(command)) {
    return { shouldOptOut: false };
  }

  const digits = remoteJid.slice(0, -WHATSAPP_USER_JID_SUFFIX.length);
  if (!E164_DIGITS_REGEX.test(digits)) {
    return { shouldOptOut: false };
  }

  return {
    shouldOptOut: true,
    phoneNumber: `+${digits}`,
    command,
  };
}
