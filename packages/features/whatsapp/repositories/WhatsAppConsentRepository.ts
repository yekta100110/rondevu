import { prisma } from "@rondevu/prisma";

export const WHATSAPP_NOTICE_VERSION = "whatsapp-booking-v1" as const;

export interface BookingWhatsAppContext {
  uid: string;
  title: string;
  startTime: Date;
  endTime: Date;
  status: string;
  user: {
    name: string | null;
    locale: string | null;
    timeZone: string;
    whatsappPreference: {
      phoneNumber: string;
      optedInAt: Date | null;
      revokedAt: Date | null;
      noticeVersion: string | null;
    } | null;
  } | null;
  attendees: {
    name: string;
    phoneNumber: string | null;
    locale: string | null;
    timeZone: string;
  }[];
  whatsappConsent: {
    phoneNumber: string;
    optedInAt: Date;
    revokedAt: Date | null;
    noticeVersion: string;
  } | null;
}

export interface IWhatsAppConsentRepository {
  findBookingContextByUid(bookingUid: string): Promise<BookingWhatsAppContext | null>;
  revokeConsentByPhoneNumber(
    e164PhoneNumber: string
  ): Promise<{ preferencesRevoked: number; consentsRevoked: number }>;
}

export class WhatsAppConsentRepository implements IWhatsAppConsentRepository {
  async findBookingContextByUid(bookingUid: string): Promise<BookingWhatsAppContext | null> {
    return prisma.booking.findUnique({
      where: { uid: bookingUid },
      select: {
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        user: {
          select: {
            name: true,
            locale: true,
            timeZone: true,
            whatsappPreference: {
              select: {
                phoneNumber: true,
                optedInAt: true,
                revokedAt: true,
                noticeVersion: true,
              },
            },
          },
        },
        attendees: {
          select: {
            name: true,
            phoneNumber: true,
            locale: true,
            timeZone: true,
          },
        },
        whatsappConsent: {
          select: {
            phoneNumber: true,
            optedInAt: true,
            revokedAt: true,
            noticeVersion: true,
          },
        },
      },
    });
  }

  async revokeConsentByPhoneNumber(
    e164PhoneNumber: string
  ): Promise<{ preferencesRevoked: number; consentsRevoked: number }> {
    const now = new Date();
    const [prefResult, consentResult] = await prisma.$transaction([
      prisma.whatsAppPreference.updateMany({
        where: { phoneNumber: e164PhoneNumber, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.whatsAppBookingConsent.updateMany({
        where: { phoneNumber: e164PhoneNumber, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    return {
      preferencesRevoked: prefResult.count,
      consentsRevoked: consentResult.count,
    };
  }
}
