import process from "node:process";
import dayjs from "@rondevu/dayjs";
import { FeaturesRepository } from "@rondevu/features/flags/features.repository";
import { isManagedStaffEmail, listManagedStaffEmails } from "@rondevu/features/teams/lib/managedStaff";
import { resolveManagedStaffRecipients } from "@rondevu/features/teams/lib/resolveManagedStaffRecipients";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import type { EmailAttachment, EmailIcalEvent } from "@rondevu/lib/resendEmailTransport";
import { sendEmailWithResend } from "@rondevu/lib/resendEmailTransport";
import { getServerErrorFromUnknown } from "@rondevu/lib/server/getServerErrorFromUnknown";
import { serverConfig } from "@rondevu/lib/serverConfig";
import { setTestEmail } from "@rondevu/lib/testEmails";
import { prisma } from "@rondevu/prisma";
import { MembershipRole } from "@rondevu/prisma/enums";
import { decodeHTML } from "entities";
import { z } from "zod";
import { sanitizeDisplayName } from "../lib/sanitizeDisplayName";

export default class BaseEmail {
  name = "";

  protected getTimezone() {
    return "";
  }

  protected getLocale(): string {
    return "";
  }

  protected getFormattedRecipientTime({ time, format }: { time: string; format: string }) {
    return dayjs(time).tz(this.getTimezone()).locale(this.getLocale()).format(format);
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    return {};
  }
  public async sendEmail() {
    const featuresRepository = new FeaturesRepository(prisma);
    const emailsDisabled = await featuresRepository.checkIfFeatureIsEnabledGlobally("emails");
    /** If email kill switch exists and is active, we prevent emails being sent. */
    if (emailsDisabled) {
      console.warn("Skipped Sending Email due to active Kill Switch");
      return new Promise((r) => r("Skipped Sending Email due to active Kill Switch"));
    }

    if (process.env.INTEGRATION_TEST_MODE === "true") {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      //@ts-expect-error
      setTestEmail(await this.getNodeMailerPayload());
      console.log(
        "Skipped Sending Email as process.env.NEXT_PUBLIC_UNIT_TESTS is set. Emails are available in globalThis.testEmails"
      );
      return new Promise((r) => r("Skipped sendEmail for Unit Tests"));
    }

    const payload = await this.getNodeMailerPayload();

    const from = "from" in payload ? (payload.from as string) : "";
    let to = "to" in payload ? (payload.to as string) : "";

    if (isManagedStaffEmail(to)) {
      const managedEmails = listManagedStaffEmails(to);
      const ownerMemberships = await prisma.membership.findMany({
        where: {
          role: MembershipRole.OWNER,
          accepted: true,
          team: {
            members: {
              some: {
                user: { email: { in: managedEmails } },
              },
            },
          },
        },
        select: {
          user: { select: { email: true } },
          team: {
            select: {
              members: {
                where: { user: { email: { in: managedEmails } } },
                select: { user: { select: { email: true } } },
              },
            },
          },
        },
      });
      const ownerEmailByStaff = new Map<string, string>();
      for (const owner of ownerMemberships) {
        for (const member of owner.team.members) {
          ownerEmailByStaff.set(member.user.email.toLowerCase(), owner.user.email);
        }
      }
      const resolved = resolveManagedStaffRecipients(to, ownerEmailByStaff);
      if (resolved.skipped) {
        console.log(`Skipped Sending Email to managed staff without owner: ${to}`);
        return new Promise((r) => r(`Skipped Sending Email to managed staff without owner: ${to}`));
      }
      to = resolved.to;
    }

    if (isSmsCalEmail(to)) {
      console.log(`Skipped Sending Email to faux email: ${to}`);
      return new Promise((r) => r(`Skipped Sending Email to faux email: ${to}`));
    }

    const sanitizedFrom = sanitizeDisplayName(from);
    const sanitizedTo = sanitizeDisplayName(to);

    const parseSubject = z.string().safeParse(payload?.subject);
    const decodedSubject = parseSubject.success ? decodeHTML(parseSubject.data) : "";
    const mailerOptions = this.getMailerOptions();
    const payloadHeaders =
      typeof payload.headers === "object" && payload.headers !== null
        ? (payload.headers as Record<string, string>)
        : undefined;
    const mergedHeaders =
      mailerOptions.headers || payloadHeaders
        ? {
            ...mailerOptions.headers,
            ...payloadHeaders,
          }
        : undefined;

    const replyTo =
      typeof payload.replyTo === "string" || Array.isArray(payload.replyTo)
        ? (payload.replyTo as string | string[])
        : undefined;
    const cc =
      typeof payload.cc === "string" || Array.isArray(payload.cc)
        ? (payload.cc as string | string[])
        : undefined;
    const bcc =
      typeof payload.bcc === "string" || Array.isArray(payload.bcc)
        ? (payload.bcc as string | string[])
        : undefined;
    const html = typeof payload.html === "string" ? payload.html : undefined;
    const text = typeof payload.text === "string" ? payload.text : undefined;
    const icalEvent =
      typeof payload.icalEvent === "object" && payload.icalEvent !== null
        ? (payload.icalEvent as EmailIcalEvent)
        : null;
    const attachments = Array.isArray(payload.attachments)
      ? (payload.attachments as EmailAttachment[])
      : undefined;

    await sendEmailWithResend({
      from: sanitizedFrom,
      to: sanitizedTo,
      subject: decodedSubject,
      html,
      text,
      replyTo,
      cc,
      bcc,
      headers: mergedHeaders,
      icalEvent,
      attachments,
    }).catch((_err) => {
      const err = getServerErrorFromUnknown(_err);
      this.printNodeMailerError(err);
      console.error("sendEmail", `from: ${sanitizedFrom}`, `subject: ${decodedSubject}`, err);
    });
    return new Promise((resolve) => resolve("send mail async"));
  }
  protected getMailerOptions() {
    return {
      from: serverConfig.from,
      headers: serverConfig.headers,
    };
  }
  protected printNodeMailerError(error: Error): void {
    /** Don't clog the logs with unsent emails in E2E */
    if (process.env.NEXT_PUBLIC_IS_E2E) return;
    console.error(`${this.name}_ERROR`, error);
  }
}
