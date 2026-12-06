import { useBookerStore } from "@rondevu/features/bookings/Booker/store";
import { useDebounce } from "@rondevu/lib/hooks/useDebounce";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { trpc } from "@rondevu/trpc/react";
import { showToast } from "@rondevu/ui/components/toast";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { resolveOtpErrorMessage } from "../lib/resolveOtpErrorMessage";

export interface IUseVerifyEmailProps {
  email: string;
  onVerifyEmail?: () => void;
  name?: string | { firstName: string; lastname?: string };
  requiresBookerEmailVerification?: boolean;
  isPhoneConfirmation?: boolean;
  eventTypeId?: number;
}
export type UseVerifyEmailReturnType = ReturnType<typeof useVerifyEmail>;
export const useVerifyEmail = ({
  email,
  name,
  requiresBookerEmailVerification,
  isPhoneConfirmation,
  onVerifyEmail,
  eventTypeId,
}: IUseVerifyEmailProps) => {
  const [isEmailVerificationModalVisible, setEmailVerificationModalVisible] = useState(false);
  const [verificationChannel, setVerificationChannel] = useState<"whatsapp" | "sms" | "email" | null>(null);
  const verifiedEmail = useBookerStore((state) => state.verifiedEmail);
  const setVerifiedEmail = useBookerStore((state) => state.setVerifiedEmail);
  const isRescheduling = useBookerStore((state) => Boolean(state.rescheduleUid && state.bookingData));
  const debouncedEmail = useDebounce(email, 600);
  const { data: session } = useSession();

  const { t, i18n } = useLocale();
  const sendEmailVerificationByCodeMutation = trpc.viewer.auth.sendVerifyEmailCode.useMutation({
    onSuccess: (data) => {
      if (data && "ok" in data && data.ok === false) {
        if (email && isSmsCalEmail(email)) {
          showToast(t("sms_verification_code_not_sent"), "error");
        } else {
          showToast(t("email_not_sent"), "error");
        }
        return;
      }
      const channel =
        data &&
        "channel" in data &&
        (data.channel === "whatsapp" || data.channel === "sms" || data.channel === "email")
          ? data.channel
          : null;
      setVerificationChannel(channel);
      setEmailVerificationModalVisible(true);
      if (email && isSmsCalEmail(email)) {
        showToast(
          t(channel === "whatsapp" ? "whatsapp_verification_code_sent" : "sms_verification_code_sent"),
          "success"
        );
      } else {
        showToast(t("email_sent"), "success");
      }
    },
    onError: (err) => {
      if (email && isSmsCalEmail(email)) {
        showToast(resolveOtpErrorMessage(err, t, "sms_verification_code_not_sent"), "error");
      } else {
        showToast(resolveOtpErrorMessage(err, t, "email_not_sent"), "error");
      }
    },
  });

  const { data: isEmailVerificationRequired } =
    trpc.viewer.public.checkIfUserEmailVerificationRequired.useQuery(
      {
        userSessionEmail: session?.user.email || "",
        email: debouncedEmail,
      },
      {
        enabled: !!debouncedEmail && !isRescheduling,
      }
    );

  const handleVerifyEmail = () => {
    onVerifyEmail?.();

    sendEmailVerificationByCodeMutation.mutate({
      email,
      username: typeof name === "string" ? name : name?.firstName,
      language: i18n.language || "en",
      eventTypeId,
    });
  };

  const isVerificationCodeSending = sendEmailVerificationByCodeMutation.isPending;

  const isSms = Boolean((email && isSmsCalEmail(email)) || isPhoneConfirmation);
  const isVerificationRequired = Boolean(
    isPhoneConfirmation || requiresBookerEmailVerification || isEmailVerificationRequired || isSms
  );

  const isVerified = Boolean(email && verifiedEmail && verifiedEmail === email);

  const renderConfirmNotVerifyEmailButtonCond = isPhoneConfirmation
    ? isVerified
    : Boolean(isRescheduling || !isVerificationRequired || isVerified);

  return {
    handleVerifyEmail,
    isEmailVerificationModalVisible,
    setEmailVerificationModalVisible,
    setVerifiedEmail,
    renderConfirmNotVerifyEmailButtonCond: Boolean(renderConfirmNotVerifyEmailButtonCond),
    isVerificationCodeSending,
    isPhoneConfirmation: Boolean(isPhoneConfirmation),
    verificationChannel,
  };
};
