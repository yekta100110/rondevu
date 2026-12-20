export interface BuildVoicePromptInput {
  businessName: string;
  customerName?: string | null;
  timeLabel: string;
}

export interface BuildGatherPromptInput {
  digit: string | null | undefined;
  businessName?: string;
  hasRetry?: boolean;
}

export function buildVoiceConfirmationPromptText({
  businessName,
  customerName,
  timeLabel,
}: BuildVoicePromptInput): string {
  const greeting = customerName ? `Merhaba ${customerName}. ` : "Merhaba. ";
  return `${greeting}${businessName} işletmesindeki ${timeLabel} randevunuzu teyit etmek için arıyoruz. Onaylıyorsanız 1'e, iptal etmek için 2'ye basın.`;
}

export function buildVoiceNoInputPromptText(): string {
  return "Herhangi bir tuşa basılmadı. Randevu durumunuz için işletme ile iletişime geçebilirsiniz. İyi günler.";
}

export function buildGatherResponsePromptText({
  digit,
  businessName,
  hasRetry = false,
}: BuildGatherPromptInput): string {
  const cleanDigit = digit?.trim();

  if (cleanDigit === "1") {
    return businessName
      ? `Teşekkür ederiz. ${businessName} randevunuz onaylandı. Görüşmek üzere.`
      : "Teşekkür ederiz. Randevunuz onaylandı. Görüşmek üzere.";
  }

  if (cleanDigit === "2") {
    return businessName
      ? `${businessName} randevunuz iptal edildi. Yeni randevu oluşturmak için tekrar ulaşabilirsiniz. İyi günler.`
      : "Randevunuz iptal edildi. İyi günler.";
  }

  if (hasRetry) {
    return "Geçersiz bir tuşa bastınız. Onaylıyorsanız 1'e, iptal etmek için 2'ye basın.";
  }

  return "Geçersiz seçim yapıldı. İyi günler.";
}
