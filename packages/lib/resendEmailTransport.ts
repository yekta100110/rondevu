import process from "node:process";
import { ErrorCode } from "./errorCodes";
import { ErrorWithCode } from "./errors";

const RESEND_API_BASE_URL = "https://api.resend.com";

export interface EmailIcalEvent {
  filename?: string;
  content: string;
  method?: string;
}

export interface EmailAttachment {
  filename: string;
  content: string | Buffer | Uint8Array;
  contentType?: string;
}

export interface EmailPayload {
  from: string;
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  headers?: Record<string, string>;
  icalEvent?: EmailIcalEvent | null;
  attachments?: EmailAttachment[];
}

export interface ResendAttachment {
  filename: string;
  content: string;
  content_type?: string;
}

export interface ResendApiPayload {
  from: string;
  to: string[];
  subject: string;
  html?: string;
  text?: string;
  reply_to?: string[];
  cc?: string[];
  bcc?: string[];
  headers?: Record<string, string>;
  attachments?: ResendAttachment[];
}

export interface ResendSendResult {
  id: string;
  mocked?: boolean;
}

export interface SendEmailWithResendOptions {
  apiKey?: string;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Splits a comma-separated recipient string into trimmed addresses while
 * preserving commas inside quoted display names.
 */
export function parseAddressList(value: string | string[] | undefined): string[] {
  if (!value) {
    return [];
  }

  const rawItems = Array.isArray(value) ? value : [value];
  const addresses: string[] = [];

  for (const rawItem of rawItems) {
    if (typeof rawItem !== "string") {
      continue;
    }

    let current = "";
    let inQuotes = false;

    for (let i = 0; i < rawItem.length; i += 1) {
      const char = rawItem[i];
      if (char === '"') {
        inQuotes = !inQuotes;
        current += char;
      } else if (char === "," && !inQuotes) {
        const trimmed = current.trim();
        if (trimmed) {
          addresses.push(trimmed);
        }
        current = "";
      } else {
        current += char;
      }
    }

    const trailing = current.trim();
    if (trailing) {
      addresses.push(trailing);
    }
  }

  return addresses;
}

function encodeContentToBase64(content: string | Buffer | Uint8Array): string {
  if (typeof content === "string") {
    return Buffer.from(content, "utf-8").toString("base64");
  }
  return Buffer.from(content).toString("base64");
}

function normalizeHeaders(headers: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!headers) {
    return undefined;
  }

  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string" && value.length > 0) {
      normalized[key] = value;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export function buildResendPayload(payload: EmailPayload): ResendApiPayload {
  const from = payload.from.trim();
  const to = parseAddressList(payload.to);

  if (!from) {
    throw new ErrorWithCode(ErrorCode.BadRequest, "Email 'from' address is required for Resend transport");
  }

  if (to.length === 0) {
    throw new ErrorWithCode(ErrorCode.BadRequest, "Email 'to' address is required for Resend transport");
  }

  const resendPayload: ResendApiPayload = {
    from,
    to,
    subject: payload.subject,
  };

  if (typeof payload.html === "string" && payload.html.length > 0) {
    resendPayload.html = payload.html;
  }

  if (typeof payload.text === "string" && payload.text.length > 0) {
    resendPayload.text = payload.text;
  }

  const replyTo = parseAddressList(payload.replyTo);
  if (replyTo.length > 0) {
    resendPayload.reply_to = replyTo;
  }

  const cc = parseAddressList(payload.cc);
  if (cc.length > 0) {
    resendPayload.cc = cc;
  }

  const bcc = parseAddressList(payload.bcc);
  if (bcc.length > 0) {
    resendPayload.bcc = bcc;
  }

  const headers = normalizeHeaders(payload.headers);
  if (headers) {
    resendPayload.headers = headers;
  }

  const attachments: ResendAttachment[] = [];

  if (Array.isArray(payload.attachments)) {
    for (const attachment of payload.attachments) {
      if (!attachment?.filename || attachment.content === undefined) {
        continue;
      }
      attachments.push({
        filename: attachment.filename,
        content: encodeContentToBase64(attachment.content),
        ...(attachment.contentType ? { content_type: attachment.contentType } : {}),
      });
    }
  }

  if (
    payload.icalEvent &&
    typeof payload.icalEvent.content === "string" &&
    payload.icalEvent.content.length > 0
  ) {
    const method = payload.icalEvent.method || "REQUEST";
    attachments.push({
      filename: payload.icalEvent.filename || "event.ics",
      content: encodeContentToBase64(payload.icalEvent.content),
      content_type: `text/calendar; charset=utf-8; method=${method}`,
    });
  }

  if (attachments.length > 0) {
    resendPayload.attachments = attachments;
  }

  return resendPayload;
}

export async function sendEmailWithResend(
  payload: EmailPayload,
  options?: SendEmailWithResendOptions
): Promise<ResendSendResult> {
  const resendPayload = buildResendPayload(payload);
  const apiKey = (options?.apiKey ?? process.env.RESEND_API_KEY)?.trim();

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new ErrorWithCode(
        ErrorCode.InternalServerError,
        "RESEND_API_KEY is not configured in production environment"
      );
    }

    if (!process.env.NEXT_PUBLIC_IS_E2E) {
      console.info("[ResendMock] RESEND_API_KEY not set; skipping real email dispatch", {
        from: resendPayload.from,
        to: resendPayload.to,
        subject: resendPayload.subject,
        hasIcalAttachment: Boolean(payload.icalEvent?.content),
      });
    }

    return {
      id: "mock-resend-email-id",
      mocked: true,
    };
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const baseUrl = (options?.apiBaseUrl ?? RESEND_API_BASE_URL).replace(/\/+$/, "");

  const response = await fetchFn(`${baseUrl}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(resendPayload),
  });

  if (!response.ok) {
    let errorDetail = response.statusText || `HTTP ${response.status}`;
    try {
      const errorBody = (await response.json()) as { message?: string; name?: string };
      if (errorBody?.message) {
        errorDetail = errorBody.name ? `${errorBody.name}: ${errorBody.message}` : errorBody.message;
      }
    } catch {
      const textBody = await response.text().catch(() => "");
      if (textBody) {
        errorDetail = textBody;
      }
    }

    throw new ErrorWithCode(
      ErrorCode.InternalServerError,
      `Resend API request failed (${response.status}): ${errorDetail}`,
      {
        statusCode: response.status,
      }
    );
  }

  const result = (await response.json()) as { id?: string };
  return {
    id: result.id ?? "resend-sent",
  };
}
