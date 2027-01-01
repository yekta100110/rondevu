import { buildBookingReviewUrl } from "@rondevu/lib/reviews/reviewToken";
import type { CalendarEvent, Person } from "@rondevu/types/Calendar";

export function ReviewLink(props: { calEvent: CalendarEvent; attendee: Person }) {
  const uid = props.calEvent.uid;
  if (!uid) return null;

  const isOriginalAttendee = props.attendee.email === props.calEvent.attendees[0]?.email;
  const isOrganizer = props.calEvent.organizer.email === props.attendee.email;
  if (!isOriginalAttendee || isOrganizer) return null;

  const t = props.attendee.language.translate;
  const reviewUrl = buildBookingReviewUrl(uid, {
    baseUrl: props.calEvent.bookerUrl,
    bookingEndTime: props.calEvent.endTime,
  });

  return (
    <div
      style={{
        fontFamily: "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
        fontSize: "14px",
        fontWeight: 400,
        lineHeight: "22px",
        textAlign: "center",
        color: "#a1a1aa",
        marginTop: "12px",
      }}>
      <p style={{ margin: 0, textAlign: "center", color: "#a1a1aa" }}>
        {t("email_leave_review_prompt")}{" "}
        <a
          href={reviewUrl}
          style={{
            color: "#171717",
            fontWeight: 500,
            textDecoration: "underline",
          }}>
          {t("email_leave_review_cta")}
        </a>
      </p>
    </div>
  );
}
