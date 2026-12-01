import { zodResolver } from "@hookform/resolvers/zod";
import type { EventLocationType } from "@rondevu/app-store/locations";
import { useBookerStore } from "@rondevu/features/bookings/Booker/store";
import getBookingResponsesSchema from "@rondevu/features/bookings/lib/getBookingResponsesSchema";
import type { BookerEvent } from "@rondevu/features/bookings/types";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { isPhoneConfirmationEvent } from "@rondevu/lib/isPhoneConfirmationEvent";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useInitialFormValues } from "./useInitialFormValues";

const E164_PHONE_REGEX = /^\+[1-9]\d{7,14}$/;

export interface IUseBookingForm {
  event?: Pick<BookerEvent, "bookingFields" | "team" | "owner" | "metadata"> | null;
  sessionEmail?: string | null;
  sessionName?: string | null;
  sessionUsername?: string | null;
  hasSession: boolean;
  extraOptions: Record<string, string | string[]>;
  prefillFormParams: {
    guests: string[];
    name: string | null;
  };
  clientId?: string;
}

export type UseBookingFormReturnType = ReturnType<typeof useBookingForm>;

export const useBookingForm = ({
  event,
  sessionEmail,
  sessionName,
  sessionUsername,
  hasSession,
  extraOptions,
  prefillFormParams,
  clientId,
}: IUseBookingForm) => {
  const rescheduleUid = useBookerStore((state) => state.rescheduleUid);
  const bookingData = useBookerStore((state) => state.bookingData);
  const { t } = useLocale();
  const bookerFormErrorRef = useRef<HTMLDivElement>(null);

  const isPhoneConfirmation = isPhoneConfirmationEvent(
    event?.bookingFields,
    (event?.metadata ?? null) as Record<string, unknown> | null
  );

  const bookingFormSchema = z
    .object({
      whatsappConsent: z.boolean().optional(),
      whatsappPhoneNumber: z.string().optional(),
      responses: event
        ? getBookingResponsesSchema({
            bookingFields: event.bookingFields,
            view: rescheduleUid ? "reschedule" : "booking",
            translateFn: (key: string, options?: Record<string, unknown>) => t(key, options ?? {}),
          })
        : // Fallback until event is loaded.
          z.object({}),
    })
    .passthrough()
    .superRefine((data, ctx) => {
      if (!data.whatsappConsent || isPhoneConfirmation) return;
      const rawPhone = (data.whatsappPhoneNumber ?? "").trim();
      const normalized = rawPhone ? normalizePhoneNumber(rawPhone, "general") : "";
      if (!normalized || !E164_PHONE_REGEX.test(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["whatsappPhoneNumber"],
          message: t("whatsapp_phone_invalid"),
        });
      }
    });

  type BookingFormValues = {
    locationType?: EventLocationType["type"];
    responses: z.infer<typeof bookingFormSchema>["responses"] | null;
    // Key is not really part of form values, but only used to have a key
    // to set generic error messages on. Needed until RHF has implemented root error keys.
    globalError: undefined;
    cfToken?: string;
    whatsappConsent?: boolean;
    whatsappPhoneNumber?: string;
  };
  const isRescheduling = !!rescheduleUid && !!bookingData;

  const { values: initialValues, key } = useInitialFormValues({
    eventType: event,
    rescheduleUid,
    isRescheduling,
    email: sessionEmail,
    name: sessionName,
    username: sessionUsername,
    hasSession,
    extraOptions,
    prefillFormParams,
    clientId,
  });

  const bookingForm = useForm<BookingFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(
      // Since this isn't set to strict we only validate the fields in the schema
      bookingFormSchema,
      {},
      {
        // bookingFormSchema is an async schema, so inform RHF to do async validation.
        mode: "async",
      }
    ),
  });

  useEffect(() => {
    // initialValues would be null initially as the async schema parsing is happening. Let's show the form in first render without any prefill values
    // But ensure that when initialValues is available, the form is reset and rerendered with the prefill values
    bookingForm.reset(initialValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const email = bookingForm.watch("responses.email");
  const name = bookingForm.watch("responses.name");
  const attendeePhoneNumber = bookingForm.watch("responses.attendeePhoneNumber");
  const phone = bookingForm.watch("responses.phone");
  const effectivePhone = (attendeePhoneNumber || phone || "") as string;
  const effectiveEmail = isPhoneConfirmation
    ? effectivePhone
      ? contructEmailFromPhoneNumber(effectivePhone)
      : ""
    : email || (effectivePhone ? contructEmailFromPhoneNumber(effectivePhone) : "");

  const beforeVerifyEmail = () => {
    bookingForm.clearErrors();

    // It shouldn't be possible that this method is fired without having event data,
    // but since in theory (looking at the types) it is possible, we still handle that case.
    if (!event) {
      bookingForm.setError("globalError", { message: t("error_booking_event") });
      return;
    }
  };

  const errors = {
    hasFormErrors: Boolean(bookingForm.formState.errors["globalError"]),
    formErrors: bookingForm.formState.errors["globalError"],
  };

  return {
    bookingForm,
    bookerFormErrorRef,
    key,
    formEmail: effectiveEmail,
    formName: name,
    beforeVerifyEmail,
    formErrors: errors,
    errors,
    isPhoneConfirmation,
  };
};
