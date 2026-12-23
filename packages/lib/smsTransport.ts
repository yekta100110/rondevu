import process from "node:process";
import type { ISmsProvider, SMSPayload, SMSResponse } from "./sms/types";

export * from "./sms/types";

import { normalizePhoneNumber } from "./normalizePhoneNumber";
import { sanitizeSmsText } from "./sanitizeSmsText";

export { normalizePhoneNumber, sanitizeSmsText };

/**
 * Twilio Programmable Messaging Provider
 */
export class TwilioSmsProvider implements ISmsProvider {
  readonly name = "twilio" as const;

  isConfigured(): boolean {
    const accountSid = process.env.TWILIO_SID || process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_TOKEN || process.env.TWILIO_AUTH_TOKEN;
    const fromPhone = process.env.TWILIO_PHONE_NUMBER;
    const messagingSid = process.env.TWILIO_MESSAGING_SID;
    return Boolean(accountSid && authToken && (fromPhone || messagingSid));
  }

  async send({ to, body }: SMSPayload): Promise<SMSResponse> {
    const accountSid = (process.env.TWILIO_SID || process.env.TWILIO_ACCOUNT_SID) as string;
    const authToken = (process.env.TWILIO_TOKEN || process.env.TWILIO_AUTH_TOKEN) as string;
    const fromPhone = process.env.TWILIO_PHONE_NUMBER;
    const messagingSid = process.env.TWILIO_MESSAGING_SID;

    if (!accountSid || !authToken || (!fromPhone && !messagingSid)) {
      return {
        success: false,
        provider: "twilio",
        error: "Twilio credentials or sender configuration missing.",
      };
    }

    const normalizedTo = normalizePhoneNumber(to, "twilio");
    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const params = new URLSearchParams();
    params.append("To", normalizedTo);
    params.append("Body", body);

    if (messagingSid) {
      params.append("MessagingServiceSid", messagingSid);
    } else if (fromPhone) {
      params.append("From", fromPhone);
    }

    try {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
        signal: AbortSignal.timeout(15_000),
      });

      const data = await res.json();
      if (!res.ok) {
        const error = data.message || `Twilio HTTP Error ${res.status}`;
        console.error("[sms-transport:twilio] SMS send failed", { status: res.status, error });
        return {
          success: false,
          provider: "twilio",
          error,
        };
      }

      return {
        success: true,
        provider: "twilio",
        messageId: data.sid,
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error("[sms-transport:twilio] SMS send threw", { error });
      return {
        success: false,
        provider: "twilio",
        error,
      };
    }
  }
}

/**
 * Netgsm Provider
 */
export class NetgsmSmsProvider implements ISmsProvider {
  readonly name = "netgsm" as const;

  isConfigured(): boolean {
    return Boolean(process.env.NETGSM_USERCODE && process.env.NETGSM_PASSWORD && process.env.NETGSM_HEADER);
  }

  async send({ to, body }: SMSPayload): Promise<SMSResponse> {
    const usercode = process.env.NETGSM_USERCODE as string;
    const password = process.env.NETGSM_PASSWORD as string;
    const header = process.env.NETGSM_HEADER || "RONDEVU";

    if (!usercode || !password) {
      return {
        success: false,
        provider: "netgsm",
        error: "Netgsm credentials missing.",
      };
    }

    const normalizedTo = normalizePhoneNumber(to, "netgsm");

    try {
      const url = new URL("https://api.netgsm.com.tr/sms/send/get/");
      url.searchParams.append("usercode", usercode);
      url.searchParams.append("password", password);
      url.searchParams.append("gsmno", normalizedTo);
      url.searchParams.append("message", body);
      url.searchParams.append("msgheader", header);
      url.searchParams.append("dil", "TR");

      const res = await fetch(url.toString(), {
        method: "GET",
        signal: AbortSignal.timeout(15_000),
      });
      const responseText = (await res.text()).trim();

      if (responseText.startsWith("00") || responseText.startsWith("01") || responseText.startsWith("02")) {
        const parts = responseText.split(" ");
        return {
          success: true,
          provider: "netgsm",
          messageId: parts[1] || responseText,
        };
      }

      const errorMap: Record<string, string> = {
        "20": "Mesaj metni çok uzun veya Türkçe karakter kodlaması hatası.",
        "30": "Geçersiz kullanıcı adı veya şifre (Netgsm).",
        "40": "Mesaj başlığı (Originator) sistemde tanımlı değil veya onaylanmamış.",
        "50": "Abone hesabında SMS gönderim kredisi yetersiz.",
        "51": "Abonelik hesabı pasif veya kapalı.",
        "70": "Hatalı parametre veya eksik telefon numarası.",
        "80": "Gönderim sınır aşımı veya hız limiti.",
      };

      const error = errorMap[responseText] || `Netgsm Hata Kodu: ${responseText}`;
      console.error("[sms-transport:netgsm] SMS send failed", { responseText, error });
      return {
        success: false,
        provider: "netgsm",
        error,
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error("[sms-transport:netgsm] SMS send threw", { error });
      return {
        success: false,
        provider: "netgsm",
        error,
      };
    }
  }
}

/**
 * Custom Webhook Provider
 */
export class WebhookSmsProvider implements ISmsProvider {
  readonly name = "webhook" as const;

  isConfigured(): boolean {
    return Boolean(process.env.SMS_WEBHOOK_URL);
  }

  async send({ to, body }: SMSPayload): Promise<SMSResponse> {
    const webhookUrl = process.env.SMS_WEBHOOK_URL as string;
    const token = process.env.SMS_WEBHOOK_TOKEN;

    if (!webhookUrl) {
      return {
        success: false,
        provider: "webhook",
        error: "SMS_WEBHOOK_URL is not defined.",
      };
    }

    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          to,
          body,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        const error = `Webhook HTTP ${res.status}: ${await res.text()}`;
        console.error("[sms-transport:webhook] SMS send failed", { status: res.status });
        return {
          success: false,
          provider: "webhook",
          error,
        };
      }

      return {
        success: true,
        provider: "webhook",
        messageId: `webhook-${Date.now()}`,
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error("[sms-transport:webhook] SMS send threw", { error });
      return {
        success: false,
        provider: "webhook",
        error,
      };
    }
  }
}

/**
 * Simulation Provider (Fallback for local dev/test only — fails closed in production)
 */
export class SimulationSmsProvider implements ISmsProvider {
  readonly name = "simulation" as const;

  isConfigured(): boolean {
    return true;
  }

  async send({ to, body }: SMSPayload): Promise<SMSResponse> {
    if (process.env.NODE_ENV === "production") {
      const error = "SMS provider is not configured in production.";
      console.error(`[sms-transport:simulation] ${error}`);
      return {
        success: false,
        provider: "simulation",
        error,
      };
    }
    console.info(`[rOndevu SMS Simülasyonu] Alıcı: ${to} | Mesaj: ${body}`);
    return {
      success: true,
      provider: "simulation",
      messageId: `sim-${Date.now()}`,
    };
  }
}

/**
 * SMS Provider Factory
 */
export class SmsProviderFactory {
  private static twilioProvider = new TwilioSmsProvider();
  private static netgsmProvider = new NetgsmSmsProvider();
  private static webhookProvider = new WebhookSmsProvider();
  private static simulationProvider = new SimulationSmsProvider();

  static getActiveProvider(): ISmsProvider {
    const explicitProvider = process.env.SMS_PROVIDER?.toLowerCase();

    if (explicitProvider === "netgsm" && SmsProviderFactory.netgsmProvider.isConfigured()) {
      return SmsProviderFactory.netgsmProvider;
    }
    if (explicitProvider === "twilio" && SmsProviderFactory.twilioProvider.isConfigured()) {
      return SmsProviderFactory.twilioProvider;
    }
    if (explicitProvider === "webhook" && SmsProviderFactory.webhookProvider.isConfigured()) {
      return SmsProviderFactory.webhookProvider;
    }

    // Auto-detect priority
    if (SmsProviderFactory.twilioProvider.isConfigured()) {
      return SmsProviderFactory.twilioProvider;
    }
    if (SmsProviderFactory.netgsmProvider.isConfigured()) {
      return SmsProviderFactory.netgsmProvider;
    }
    if (SmsProviderFactory.webhookProvider.isConfigured()) {
      return SmsProviderFactory.webhookProvider;
    }

    return SmsProviderFactory.simulationProvider;
  }
}

export function getSMSConfig() {
  const twilioProvider = new TwilioSmsProvider();
  const netgsmProvider = new NetgsmSmsProvider();
  const webhookProvider = new WebhookSmsProvider();

  const twilioConfigured = twilioProvider.isConfigured();
  const netgsmConfigured = netgsmProvider.isConfigured();
  const webhookConfigured = webhookProvider.isConfigured();

  const activeProvider = SmsProviderFactory.getActiveProvider().name;

  const enabled =
    process.env.NEXT_PUBLIC_SMS_ENABLED === "true" ||
    process.env.SMS_ENABLED === "true" ||
    activeProvider !== "simulation";

  return {
    enabled,
    activeProvider,
    isConfigured: twilioConfigured || netgsmConfigured || webhookConfigured,
    providerDetails: {
      twilio: {
        configured: twilioConfigured,
        phoneNumber: process.env.TWILIO_PHONE_NUMBER
          ? process.env.TWILIO_PHONE_NUMBER.replace(/.(?=.{4})/g, "*")
          : undefined,
        messagingSid: process.env.TWILIO_MESSAGING_SID
          ? `${process.env.TWILIO_MESSAGING_SID.substring(0, 6)}...`
          : undefined,
        verifySid: process.env.TWILIO_VERIFY_SID
          ? `${process.env.TWILIO_VERIFY_SID.substring(0, 6)}...`
          : undefined,
      },
      netgsm: {
        configured: netgsmConfigured,
        usercode: process.env.NETGSM_USERCODE
          ? process.env.NETGSM_USERCODE.replace(/.(?=.{3})/g, "*")
          : undefined,
        header: process.env.NETGSM_HEADER,
      },
      webhook: {
        configured: webhookConfigured,
        url: process.env.SMS_WEBHOOK_URL ? "Mevcut / Yapılandırıldı" : undefined,
      },
    },
    mode: twilioConfigured || netgsmConfigured || webhookConfigured ? "production" : "simulation",
  };
}

/**
 * Universal SMS send entry point
 */
export async function sendSMS(payload: SMSPayload): Promise<SMSResponse> {
  const sanitizedBody = sanitizeSmsText(payload.body);
  const provider = SmsProviderFactory.getActiveProvider();
  return provider.send({ ...payload, body: sanitizedBody });
}
