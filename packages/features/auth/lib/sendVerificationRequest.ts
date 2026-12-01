import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { isManagedStaffEmail } from "@rondevu/features/teams/lib/managedStaff";
import { APP_NAME, EMAIL_FROM_NAME, WEBAPP_URL } from "@rondevu/lib/constants";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { sendEmailWithResend } from "@rondevu/lib/resendEmailTransport";
import Handlebars from "handlebars";
import type { SendVerificationRequestParams } from "next-auth/providers/email";

const sendVerificationRequest = async ({
  identifier,
  url,
}: Pick<SendVerificationRequestParams, "identifier" | "url">) => {
  if (isManagedStaffEmail(identifier) || isSmsCalEmail(identifier)) {
    return;
  }
  const emailsDir = path.resolve(process.cwd(), "..", "..", "packages/emails", "templates");
  const originalUrl = new URL(url);
  const webappUrl = new URL(process.env.NEXTAUTH_URL || WEBAPP_URL);
  if (originalUrl.origin !== webappUrl.origin) {
    url = url.replace(originalUrl.origin, webappUrl.origin);
  }
  const emailFile = readFileSync(path.join(emailsDir, "confirm-email.html"), {
    encoding: "utf8",
  });
  const emailTemplate = Handlebars.compile(emailFile);
  const fromAddress = process.env.EMAIL_FROM ? `${EMAIL_FROM_NAME} <${process.env.EMAIL_FROM}>` : APP_NAME;

  await sendEmailWithResend({
    from: fromAddress,
    to: identifier,
    subject: `Your sign-in link for ${APP_NAME}`,
    html: emailTemplate({
      base_url: WEBAPP_URL,
      signin_url: url,
      email: identifier,
    }),
  });
};

export default sendVerificationRequest;
