import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockCheckFeatureEnabled, mockSendEmailWithResend, mockSetTestEmail } = vi.hoisted(() => ({
  mockCheckFeatureEnabled: vi.fn(),
  mockSendEmailWithResend: vi.fn(),
  mockSetTestEmail: vi.fn(),
}));

vi.mock("@rondevu/features/flags/features.repository", () => ({
  FeaturesRepository: class {
    checkIfFeatureIsEnabledGlobally = mockCheckFeatureEnabled;
  },
}));

vi.mock("@rondevu/prisma", () => ({
  prisma: {},
}));

vi.mock("@rondevu/lib/resendEmailTransport", () => ({
  sendEmailWithResend: mockSendEmailWithResend,
}));

vi.mock("@rondevu/lib/testEmails", () => ({
  setTestEmail: mockSetTestEmail,
}));

import BaseEmail from "./_base-email";

class TestEmail extends BaseEmail {
  private readonly payload: Record<string, unknown>;

  constructor(payload: Record<string, unknown>) {
    super();
    this.name = "TEST_EMAIL";
    this.payload = payload;
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    return this.payload;
  }
}

describe("BaseEmail (Resend integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("INTEGRATION_TEST_MODE", "false");
    mockCheckFeatureEnabled.mockResolvedValue(false);
    mockSendEmailWithResend.mockResolvedValue({ id: "re_123" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends email via Resend with sanitized display names, decoded subject, replyTo and icalEvent", async () => {
    const email = new TestEmail({
      from: 'Dr. "Ayşe" <no-reply@rondevu.org>',
      to: "Ali Yılmaz <ali@example.com>",
      replyTo: "dr@klinik.org",
      subject: "Randevu &amp; Onay",
      html: "<p>Onaylandı</p>",
      text: "Onaylandı",
      headers: { "X-Test": "1" },
      icalEvent: {
        filename: "event.ics",
        content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
        method: "REQUEST",
      },
    });

    await email.sendEmail();

    expect(mockSendEmailWithResend).toHaveBeenCalledOnce();
    expect(mockSendEmailWithResend).toHaveBeenCalledWith({
      from: "Dr. Ayşe  <no-reply@rondevu.org>",
      to: "Ali Yılmaz <ali@example.com>",
      replyTo: "dr@klinik.org",
      cc: undefined,
      bcc: undefined,
      subject: "Randevu & Onay",
      html: "<p>Onaylandı</p>",
      text: "Onaylandı",
      headers: { "X-Test": "1" },
      icalEvent: {
        filename: "event.ics",
        content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
        method: "REQUEST",
      },
      attachments: undefined,
    });
  });

  it("skips sending to synthetic @sms.rondevu.org emails (both bare and display-name formats)", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const bareEmail = new TestEmail({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "905551234567@sms.rondevu.org",
      subject: "Test",
      html: "<p>Test</p>",
    });

    const formattedEmail = new TestEmail({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "Ahmet Yılmaz <905551234567@sms.rondevu.org>",
      subject: "Test",
      html: "<p>Test</p>",
    });

    await bareEmail.sendEmail();
    await formattedEmail.sendEmail();

    expect(mockSendEmailWithResend).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledTimes(2);
    logSpy.mockRestore();
  });

  it("skips sending when global emails kill switch is active", async () => {
    mockCheckFeatureEnabled.mockResolvedValue(true);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const email = new TestEmail({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "ali@example.com",
      subject: "Test",
      html: "<p>Test</p>",
    });

    await email.sendEmail();

    expect(mockSendEmailWithResend).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });

  it("captures email into testEmails instead of calling Resend when INTEGRATION_TEST_MODE=true", async () => {
    vi.stubEnv("INTEGRATION_TEST_MODE", "true");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const payload = {
      from: "rOndevu <no-reply@rondevu.org>",
      to: "ali@example.com",
      subject: "Integration test",
      html: "<p>Test</p>",
    };
    const email = new TestEmail(payload);

    await email.sendEmail();

    expect(mockSetTestEmail).toHaveBeenCalledWith(payload);
    expect(mockSendEmailWithResend).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it("catches and logs Resend transport errors without throwing unhandled rejections", async () => {
    mockSendEmailWithResend.mockRejectedValue(new Error("Resend 500"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const email = new TestEmail({
      from: "rOndevu <no-reply@rondevu.org>",
      to: "ali@example.com",
      subject: "Failing email",
      html: "<p>Test</p>",
    });

    await expect(email.sendEmail()).resolves.toBe("send mail async");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
