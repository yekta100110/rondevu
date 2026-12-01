import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorCode } from "./errorCodes";
import { ErrorWithCode } from "./errors";
import { buildResendPayload, parseAddressList, sendEmailWithResend } from "./resendEmailTransport";

describe("parseAddressList", () => {
  it("parses single and comma-separated addresses", () => {
    expect(parseAddressList("user@example.com")).toEqual(["user@example.com"]);
    expect(parseAddressList("a@example.com, b@example.com, c@example.com")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });

  it("preserves commas inside quoted display names", () => {
    expect(parseAddressList('"Doe, Jane" <jane@example.com>, John <john@example.com>')).toEqual([
      '"Doe, Jane" <jane@example.com>',
      "John <john@example.com>",
    ]);
  });

  it("handles arrays and ignores empty values", () => {
    expect(parseAddressList(["a@example.com", "  ", "b@example.com, c@example.com"])).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
    expect(parseAddressList(undefined)).toEqual([]);
  });
});

describe("buildResendPayload", () => {
  it("maps from, to, replyTo, cc, bcc, html, text and headers into Resend format", () => {
    const payload = buildResendPayload({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "Ahmet <ahmet@example.com>",
      replyTo: "organizer@example.com, guest@example.com",
      cc: "cc@example.com",
      bcc: ["bcc1@example.com", "bcc2@example.com"],
      subject: "Randevunuz onaylandı",
      html: "<p>Merhaba</p>",
      text: "Merhaba",
      headers: {
        "X-Custom-Header": "rondevu-123",
      },
    });

    expect(payload).toEqual({
      from: "rOndevu <no-reply@rondevu.org>",
      to: ["Ahmet <ahmet@example.com>"],
      reply_to: ["organizer@example.com", "guest@example.com"],
      cc: ["cc@example.com"],
      bcc: ["bcc1@example.com", "bcc2@example.com"],
      subject: "Randevunuz onaylandı",
      html: "<p>Merhaba</p>",
      text: "Merhaba",
      headers: {
        "X-Custom-Header": "rondevu-123",
      },
    });
  });

  it("converts icalEvent into a base64 text/calendar attachment with REQUEST/CANCEL method", () => {
    const icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR";

    const requestPayload = buildResendPayload({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "user@example.com",
      subject: "Randevu",
      html: "<p>Detay</p>",
      icalEvent: {
        filename: "event.ics",
        content: icsContent,
        method: "REQUEST",
      },
    });

    expect(requestPayload.attachments).toEqual([
      {
        filename: "event.ics",
        content: Buffer.from(icsContent, "utf-8").toString("base64"),
        content_type: "text/calendar; charset=utf-8; method=REQUEST",
      },
    ]);

    const cancelPayload = buildResendPayload({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "user@example.com",
      subject: "İptal",
      html: "<p>İptal</p>",
      icalEvent: {
        content: icsContent,
        method: "CANCEL",
      },
    });

    expect(cancelPayload.attachments).toEqual([
      {
        filename: "event.ics",
        content: Buffer.from(icsContent, "utf-8").toString("base64"),
        content_type: "text/calendar; charset=utf-8; method=CANCEL",
      },
    ]);
  });

  it("combines standard Buffer attachments with icalEvent", () => {
    const payload = buildResendPayload({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "user@example.com",
      subject: "Transkript",
      html: "<p>Ekler</p>",
      attachments: [
        {
          filename: "transcript-1.vtt",
          content: Buffer.from("WEBVTT\n\n00:00.000 --> 00:01.000\nMerhaba", "utf-8"),
          contentType: "text/vtt",
        },
      ],
      icalEvent: {
        filename: "event.ics",
        content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
        method: "REQUEST",
      },
    });

    expect(payload.attachments).toHaveLength(2);
    expect(payload.attachments?.[0]).toEqual({
      filename: "transcript-1.vtt",
      content: Buffer.from("WEBVTT\n\n00:00.000 --> 00:01.000\nMerhaba", "utf-8").toString("base64"),
      content_type: "text/vtt",
    });
    expect(payload.attachments?.[1]).toEqual({
      filename: "event.ics",
      content: Buffer.from("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "utf-8").toString("base64"),
      content_type: "text/calendar; charset=utf-8; method=REQUEST",
    });
  });

  it("throws ErrorWithCode(BadRequest) when from or to is missing", () => {
    expect(() =>
      buildResendPayload({
        from: "   ",
        to: "user@example.com",
        subject: "Test",
      })
    ).toThrowError(ErrorWithCode);

    try {
      buildResendPayload({
        from: "no-reply@rondevu.org",
        to: "",
        subject: "Test",
      });
    } catch (err) {
      expect(err).toBeInstanceOf(ErrorWithCode);
      expect((err as ErrorWithCode).code).toBe(ErrorCode.BadRequest);
    }
  });
});

describe("sendEmailWithResend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("safely mocks and skips HTTP calls in non-production when RESEND_API_KEY is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NODE_ENV", "test");
    const fetchMock = vi.fn();
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const result = await sendEmailWithResend(
      {
        from: "rOndevu <no-reply@rondevu.org>",
        to: "user@example.com",
        subject: "Local dev test",
        html: "<p>Hello</p>",
      },
      { fetchImpl: fetchMock }
    );

    expect(result).toEqual({ id: "mock-resend-email-id", mocked: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledOnce();
  });

  it("throws ErrorWithCode in production when RESEND_API_KEY is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NODE_ENV", "production");

    await expect(
      sendEmailWithResend({
        from: "rOndevu <no-reply@rondevu.org>",
        to: "user@example.com",
        subject: "Prod test",
        html: "<p>Hello</p>",
      })
    ).rejects.toMatchObject({
      code: ErrorCode.InternalServerError,
    });
  });

  it("posts formatted payload to Resend API with Bearer authorization", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123456");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "email_abc123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await sendEmailWithResend(
      {
        from: "rOndevu <no-reply@rondevu.org>",
        to: "Ahmet <ahmet@example.com>",
        replyTo: "doktor@klinik.com",
        subject: "Randevu Onayı",
        html: "<p>Onaylandı</p>",
        text: "Onaylandı",
        icalEvent: {
          filename: "event.ics",
          content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
          method: "REQUEST",
        },
      },
      { fetchImpl: fetchMock }
    );

    expect(result).toEqual({ id: "email_abc123" });
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer re_test_123456",
      "Content-Type": "application/json",
    });

    const parsedBody = JSON.parse(init.body as string);
    expect(parsedBody).toEqual({
      from: "rOndevu <no-reply@rondevu.org>",
      to: ["Ahmet <ahmet@example.com>"],
      reply_to: ["doktor@klinik.com"],
      subject: "Randevu Onayı",
      html: "<p>Onaylandı</p>",
      text: "Onaylandı",
      attachments: [
        {
          filename: "event.ics",
          content: Buffer.from("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "utf-8").toString("base64"),
          content_type: "text/calendar; charset=utf-8; method=REQUEST",
        },
      ],
    });
  });

  it("throws ErrorWithCode(InternalServerError) when Resend API returns an error", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_invalid");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ name: "validation_error", message: "Invalid from domain" }), {
        status: 422,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      sendEmailWithResend(
        {
          from: "rOndevu <no-reply@unverified.example>",
          to: "user@example.com",
          subject: "Test",
          html: "<p>Test</p>",
        },
        { fetchImpl: fetchMock }
      )
    ).rejects.toMatchObject({
      code: ErrorCode.InternalServerError,
      message: expect.stringContaining("validation_error: Invalid from domain"),
      data: { statusCode: 422 },
    });
  });
});
