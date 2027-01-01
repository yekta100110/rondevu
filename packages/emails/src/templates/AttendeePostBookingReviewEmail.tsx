import type { TFunction } from "i18next";
import { BaseEmailHtml, CallToAction, CallToActionTable } from "../components";

export interface AttendeePostBookingReviewEmailProps {
  t: TFunction;
  businessName: string;
  serviceTitle: string;
  reviewUrl: string;
}

export const AttendeePostBookingReviewEmail = ({
  t,
  businessName,
  serviceTitle,
  reviewUrl,
}: AttendeePostBookingReviewEmailProps) => {
  const subject = t("post_booking_review_subject", {
    businessName,
    interpolation: { escapeValue: false },
  });

  return (
    <BaseEmailHtml
      headerType="checkCircle"
      subject={subject}
      title={t("post_booking_review_title")}
      subtitle={
        <>
          {t("post_booking_review_subtitle", {
            businessName,
            serviceTitle,
            interpolation: { escapeValue: false },
          })}
        </>
      }
      callToAction={
        <CallToActionTable>
          <CallToAction label={t("email_leave_review_cta")} href={reviewUrl} />
        </CallToActionTable>
      }>
      <p
        style={{
          fontFamily: "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
          fontSize: "14px",
          lineHeight: "22px",
          color: "#a1a1aa",
          margin: 0,
        }}>
        {t("post_booking_review_body")}
      </p>
    </BaseEmailHtml>
  );
};
