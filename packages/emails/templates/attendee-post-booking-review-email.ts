import type { TFunction } from "i18next";
import renderEmail from "../src/renderEmail";
import BaseEmail from "./_base-email";

export interface PostBookingReviewEmailInput {
  attendeeName: string;
  attendeeEmail: string;
  businessName: string;
  serviceTitle: string;
  reviewUrl: string;
  t: TFunction;
}

export default class AttendeePostBookingReviewEmail extends BaseEmail {
  private readonly input: PostBookingReviewEmailInput;

  constructor(input: PostBookingReviewEmailInput) {
    super();
    this.name = "SEND_POST_BOOKING_REVIEW";
    this.input = input;
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    const { attendeeName, attendeeEmail, businessName, serviceTitle, reviewUrl, t } = this.input;
    const subject = t("post_booking_review_subject", {
      businessName,
      interpolation: { escapeValue: false },
    });

    return {
      to: `${attendeeName} <${attendeeEmail}>`,
      from: `${businessName} <${this.getMailerOptions().from}>`,
      subject,
      html: await renderEmail("AttendeePostBookingReviewEmail", {
        t,
        businessName,
        serviceTitle,
        reviewUrl,
      }),
      text: `${t("post_booking_review_title")}\n\n${t("post_booking_review_subtitle", {
        businessName,
        serviceTitle,
        interpolation: { escapeValue: false },
      })}\n\n${t("post_booking_review_body")}\n\n${t("email_leave_review_cta")}: ${reviewUrl}`,
    };
  }
}
