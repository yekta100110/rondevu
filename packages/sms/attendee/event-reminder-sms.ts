import { buildBookingReviewUrl } from "@rondevu/lib/reviews/reviewToken";
import type { CalendarEvent, Person } from "@rondevu/types/Calendar";
import SMSManager from "../sms-manager";

export default class EventReminderSMS extends SMSManager {
  constructor(calEvent: CalendarEvent) {
    super(calEvent);
  }

  getMessage(attendee: Person) {
    const title = this.getCleanTitle(30);
    const dateStr = this.getCompactDate(attendee.timeZone);
    const shortUrl = this.getShortBookingUrl();
    const reviewUrl = this.calEvent.uid
      ? buildBookingReviewUrl(this.calEvent.uid, {
          baseUrl: this.calEvent.bookerUrl,
          bookingEndTime: this.calEvent.endTime,
        })
      : null;

    if (attendee.language?.locale && attendee.language.locale.startsWith("en")) {
      const reviewPart = reviewUrl ? ` Review: ${reviewUrl}` : "";
      return `rOndevu Reminder: ${title} is coming up. Date: ${dateStr}. Details: ${shortUrl}${reviewPart}`;
    }

    const reviewPart = reviewUrl ? ` Degerlendirme: ${reviewUrl}` : "";
    return `rOndevu Hatirlatma: ${title} randevunuz yaklasiyor. Tarih: ${dateStr}. Detay: ${shortUrl}${reviewPart}`;
  }
}
