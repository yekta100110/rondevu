"use client";

import { trpc } from "@rondevu/trpc/react";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import { FluidSegmentedControl, triggerHaptic } from "@rondevu/ui/components/fluid";
import { TextField } from "@rondevu/ui/components/form";
import { Icon } from "@rondevu/ui/components/icon";
import { showToast } from "@rondevu/ui/components/toast";
import { useState } from "react";
import UsersTable from "./components/UsersTable";

type SmsTemplateCategory = "confirmation" | "changes" | "cancellations";

function computeSmsSegments(text: string): { chars: number; segments: number; limit: number } {
  const chars = text.length;
  if (chars === 0) return { chars: 0, segments: 1, limit: 160 };
  if (chars <= 160) return { chars, segments: 1, limit: 160 };
  return { chars, segments: Math.ceil(chars / 153), limit: 160 };
}

export default function SMSAdminView() {
  const [testPhone, setTestPhone] = useState("+905521191987");
  const [testMessage, setTestMessage] = useState(
    "rOndevu SMS Test Bildirimi: SMS servisiniz başarıyla çalışmaktadır."
  );
  const [templateCategory, setTemplateCategory] = useState<SmsTemplateCategory>("confirmation");
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    provider?: string;
    messageId?: string;
    error?: string;
  } | null>(null);

  const [username, setUsername] = useState("");
  const [teamSlug, setTeamSlug] = useState("");

  const utils = trpc.useContext();

  const {
    data: smsConfig,
    isLoading: isConfigLoading,
    refetch: refetchConfig,
  } = trpc.viewer.admin.getSMSConfig.useQuery();

  const sendTestMutation = trpc.viewer.admin.sendTestSMS.useMutation({
    onSuccess: (data) => {
      setTestResult(data);
      if (data.success) {
        showToast(
          `Test SMS başarıyla gönderildi (${data.provider.toUpperCase()} - ID: ${data.messageId})`,
          "success"
        );
      } else {
        showToast(`SMS gönderilemedi: ${data.error}`, "error");
      }
    },
    onError: (error) => {
      setTestResult({ success: false, error: error.message });
      showToast(`Hata: ${error.message}`, "error");
    },
  });

  const lockMutation = trpc.viewer.admin.setSMSLockState.useMutation({
    onSuccess: (data) => {
      if (data) {
        showToast(
          `${data.name} kullanıcısının SMS durumu: ${data.locked ? "Kilitlendi" : "Kilit Açıldı"}`,
          "success"
        );
      }
      utils.viewer.admin.getSMSLockStateTeamsUsers.invalidate();
    },
    onError: (error) => {
      showToast(`${error}`, "error");
      utils.viewer.admin.getSMSLockStateTeamsUsers.invalidate();
    },
  });

  function setSMSLockState({ userId, teamId, lock }: { userId?: number; teamId?: number; lock: boolean }) {
    lockMutation.mutate({ userId, teamId, lock });
  }

  const templates: {
    name: string;
    category: SmsTemplateCategory;
    file: string;
    trigger: string;
  }[] = [
    {
      name: "Randevu Onayı",
      category: "confirmation",
      file: "event-scheduled-sms.ts",
      trigger: "Randevu oluşturulduğunda müşteriye anında onay SMS'i gider.",
    },
    {
      name: "Onay Bekleyen Talep",
      category: "confirmation",
      file: "event-request-sms.ts",
      trigger: "Manuel onay gerektiren randevu oluşturulduğunda gider.",
    },
    {
      name: "Ödeme Bekleniyor",
      category: "confirmation",
      file: "awaiting-payment-sms.ts",
      trigger: "Ücretli randevularda ödeme bağlantısı müşteriye iletilir.",
    },
    {
      name: "Yeniden Planlama",
      category: "changes",
      file: "event-rescheduled-sms.ts",
      trigger: "Randevu saati veya günü değiştiğinde güncel saat iletilir.",
    },
    {
      name: "Yeniden Planlama Talebi",
      category: "changes",
      file: "event-request-to-reschedule-sms.ts",
      trigger: "Müşteriden randevusunu yeni bir saate taşıması istendiğinde gider.",
    },
    {
      name: "Konum Değişikliği",
      category: "changes",
      file: "event-location-changed-sms.ts",
      trigger: "Adres veya çevrimiçi bağlantı güncellendiğinde gider.",
    },
    {
      name: "Randevu İptali",
      category: "cancellations",
      file: "event-cancelled-sms.ts",
      trigger: "Randevu iptal edildiğinde iptal bilgisiyle birlikte iletilir.",
    },
    {
      name: "Randevu Reddi",
      category: "cancellations",
      file: "event-declined-sms.ts",
      trigger: "Uzman randevu talebini geri çevirdiğinde gönderilir.",
    },
    {
      name: "Koltuk İptali",
      category: "cancellations",
      file: "cancelled-seat-sms.ts",
      trigger: "Grup randevularında tekil katılımcı iptalinde gider.",
    },
  ];

  const visibleTemplates = templates.filter((tpl) => tpl.category === templateCategory);
  const smsMetrics = computeSmsSegments(testMessage);
  const providerLive = smsConfig?.mode === "production";
  const senderHeader = smsConfig?.providerDetails.netgsm.header || "rOndevu";

  return (
    <div className="space-y-8">
      {/* 1. SAĞLAYICI DURUM KARTI */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-semibold text-emphasis">SMS Servis ve Sağlayıcı Durumu</h3>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-subtle/40 px-2.5 py-0.5 text-xs font-medium text-emphasis">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${
                    isConfigLoading
                      ? "bg-muted-foreground/40"
                      : providerLive
                        ? "bg-foreground"
                        : "border-[1.5px] border-foreground bg-transparent"
                  }`}
                />
                {isConfigLoading
                  ? "Kontrol ediliyor..."
                  : providerLive
                    ? "Canlı Mod"
                    : "Simülasyon Modu"}
              </span>
            </div>
            <p className="mt-1 text-sm text-subtle">
              Randevu onayları, hatırlatmalar ve iptal bildirimleri için kullanılan SMS taşıyıcı motoru.
            </p>
          </div>
          <Button color="secondary" size="sm" StartIcon="refresh-cw" onClick={() => refetchConfig()}>
            Yenile
          </Button>
        </div>

        {/* Sağlayıcı Detay Izgarası */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Netgsm */}
          <div
            className={`rounded-lg border p-4 transition-all ${
              smsConfig?.activeProvider === "netgsm"
                ? "border-primary bg-subtle/50 ring-1 ring-primary"
                : "border-subtle bg-default opacity-80"
            }`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emphasis">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${
                    smsConfig?.providerDetails.netgsm.configured
                      ? "bg-foreground"
                      : "border border-muted-foreground/60 bg-transparent"
                  }`}
                />
                Netgsm
              </span>
              {smsConfig?.providerDetails.netgsm.configured ? (
                <Badge variant="gray">Bağlı</Badge>
              ) : (
                <Badge variant="gray">Yapılandırılmadı</Badge>
              )}
            </div>
            <p className="mt-2 text-xs text-subtle">
              Türkiye içi resmi başlıklı SMS gönderimleri için kullanılır.
            </p>
            <div className="mt-3 space-y-1 text-xs text-subtle">
              <div>
                SMS Başlığı:{" "}
                <span className="font-mono text-emphasis">
                  {smsConfig?.providerDetails.netgsm.header || "Tanımlanmadı"}
                </span>
              </div>
              <div>
                Kullanıcı Kodu:{" "}
                <span className="font-mono text-emphasis">
                  {smsConfig?.providerDetails.netgsm.usercode || "Tanımlanmadı"}
                </span>
              </div>
            </div>
          </div>

          {/* Twilio */}
          <div
            className={`rounded-lg border p-4 transition-all ${
              smsConfig?.activeProvider === "twilio"
                ? "border-primary bg-subtle/50 ring-1 ring-primary"
                : "border-subtle bg-default opacity-80"
            }`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emphasis">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${
                    smsConfig?.providerDetails.twilio.configured
                      ? "bg-foreground"
                      : "border border-muted-foreground/60 bg-transparent"
                  }`}
                />
                Twilio
              </span>
              {smsConfig?.providerDetails.twilio.configured ? (
                <Badge variant="gray">Bağlı</Badge>
              ) : (
                <Badge variant="gray">Yapılandırılmadı</Badge>
              )}
            </div>
            <p className="mt-2 text-xs text-subtle">
              Uluslararası SMS gönderimleri için yedek taşıyıcı.
            </p>
            <div className="mt-3 space-y-1 text-xs text-subtle">
              <div>
                Telefon No:{" "}
                <span className="font-mono text-emphasis">
                  {smsConfig?.providerDetails.twilio.phoneNumber || "Tanımlanmadı"}
                </span>
              </div>
              <div>
                Servis Kimliği:{" "}
                <span className="font-mono text-emphasis">
                  {smsConfig?.providerDetails.twilio.messagingSid || "Yok"}
                </span>
              </div>
            </div>
          </div>

          {/* Webhook / Simülasyon */}
          <div
            className={`rounded-lg border p-4 transition-all ${
              smsConfig?.activeProvider === "simulation" || smsConfig?.activeProvider === "webhook"
                ? "border-primary bg-subtle/50 ring-1 ring-primary"
                : "border-subtle bg-default opacity-80"
            }`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emphasis">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full border border-foreground/70 bg-transparent"
                />
                {smsConfig?.activeProvider === "webhook" ? "Özel Bağlantı" : "Simülasyon Modu"}
              </span>
              <Badge variant="gray">Geliştirici</Badge>
            </div>
            <p className="mt-2 text-xs text-subtle">
              {smsConfig?.activeProvider === "webhook"
                ? "Harici SMS geçidine istek gönderilir."
                : "Gerçek SMS gönderilmez, sunucu kayıtlarına yazılır."}
            </p>
            <div className="mt-3 text-xs text-subtle">
              Durum:{" "}
              <span className="font-medium text-emphasis">
                {smsConfig?.activeProvider === "simulation"
                  ? "Kayıt Çıktısı Aktif"
                  : "Harici Geçit Aktif"}
              </span>
            </div>
          </div>
        </div>

        {/* Kurulum Yardım Kutusu */}
        {!smsConfig?.isConfigured && (
          <div className="mt-6 rounded-lg border border-emphasis/20 bg-emphasis/5 p-4 text-xs text-default dark:text-subtle">
            <div className="flex items-center gap-2 font-semibold">
              <Icon name="info" className="h-4 w-4" />
              SMS Gönderimini Aktifleştirmek İçin:
            </div>
            <p className="mt-1">
              Sunucu yapılandırmasında Netgsm veya Twilio erişim bilgilerini tanımlamanız yeterlidir.
            </p>
          </div>
        )}
      </div>

      {/* 2. ANLIK TEST SMS GÖNDERİM FORMU + CANLI SMS BALONU ÖNİZLEMESİ */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-emphasis">Anlık Test SMS Gönderimi</h3>
            <p className="mt-1 text-sm text-subtle">
              Belirlediğiniz telefon numarasına hemen test mesajı göndererek bağlantıyı ve SMS başlığınızı
              doğrulayın.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-subtle">Hedef Telefon Numarası</label>
                <TextField
                  name="testPhone"
                  placeholder="+905521191987 veya 05521191987"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-subtle">Test Mesajı</label>
                <TextField
                  name="testMessage"
                  placeholder="Test bildirim metni"
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Button
                color="primary"
                loading={sendTestMutation.isPending}
                onClick={() => sendTestMutation.mutate({ phoneNumber: testPhone, message: testMessage })}>
                Test SMS Gönder
              </Button>

              {testResult && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-medium ${
                    testResult.success
                      ? "bg-emphasis/10 text-default dark:text-subtle"
                      : "bg-destructive/10 text-error dark:text-error"
                  }`}>
                  {testResult.success
                    ? `Başarılı! Taşıyıcı: ${testResult.provider} (ID: ${testResult.messageId})`
                    : `Başarısız: ${testResult.error}`}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Monochrome SMS Bubble Preview */}
          <div className="flex flex-col justify-between rounded-xl border border-subtle bg-subtle/40 p-4">
            <div className="flex items-center justify-between gap-2 border-b border-subtle pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rounded-full ${
                    providerLive ? "bg-foreground" : "border-[1.5px] border-foreground bg-transparent"
                  }`}
                />
                <span className="truncate font-mono text-xs font-semibold text-emphasis">
                  {senderHeader}
                </span>
              </div>
              <span className="tnum shrink-0 font-mono text-[11px] text-subtle">
                {testPhone || "Hedef numara"}
              </span>
            </div>

            <div className="my-4">
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-subtle bg-default px-3.5 py-2.5 text-xs leading-relaxed text-emphasis shadow-xs">
                {testMessage.trim() || "Önizleme için bir test mesajı yazın..."}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-subtle pt-2.5 text-[11px] text-subtle">
              <span className="tnum font-mono">
                {smsMetrics.chars} / {smsMetrics.limit} karakter · {smsMetrics.segments} SMS
              </span>
              <span>{providerLive ? "Canlı hat" : "Simülasyon"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. AKTİF SMS ŞABLONLARI — 3 KATEGORİ SEKMESİ + TEKNİK DETAY TOGGLE */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-semibold text-emphasis">Aktif SMS Şablonları</h3>
            <p className="mt-1 text-sm text-subtle">
              Müşterinin telefon numarası bulunduğunda ilgili randevu adımında otomatik gönderilir.
            </p>
          </div>
          <button
            type="button"
            aria-pressed={showTechDetails}
            onClick={() => {
              triggerHaptic("selection");
              setShowTechDetails((prev) => !prev);
            }}
            className={`tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
              showTechDetails
                ? "border-foreground bg-foreground text-background"
                : "border-subtle bg-default text-subtle hover:text-emphasis"
            }`}>
            Teknik detay
          </button>
        </div>

        <div className="mt-4">
          <FluidSegmentedControl<SmsTemplateCategory>
            id="admin-sms-template-category"
            size="sm"
            value={templateCategory}
            onChange={(next) => {
              triggerHaptic("selection");
              setTemplateCategory(next);
            }}
            options={[
              { value: "confirmation", label: "Onay ve Akış (3)" },
              { value: "changes", label: "Değişiklik (3)" },
              { value: "cancellations", label: "İptal ve Red (3)" },
            ]}
          />
        </div>

        <div className="mt-4 divide-y divide-subtle overflow-hidden rounded-lg border border-subtle text-sm">
          {visibleTemplates.map((tpl) => (
            <div
              key={tpl.file}
              className="flex flex-col justify-between gap-2 p-3.5 hover:bg-muted/40 sm:flex-row sm:items-center">
              <div>
                <div className="font-medium text-emphasis">{tpl.name}</div>
                <div className="text-xs text-subtle">{tpl.trigger}</div>
              </div>
              <div className="flex items-center gap-2">
                {showTechDetails && (
                  <span className="rounded bg-subtle/60 px-2 py-0.5 font-mono text-[11px] text-subtle">
                    {tpl.file}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-xs text-subtle">
                  <span className="size-1.5 rounded-full bg-foreground" aria-hidden="true" />
                  Otomatik
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. HIZ SINIRI & KİLİTLİ HESAP YÖNETİMİ */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-emphasis">Hız Sınırı ve Kilitli Hesaplar</h3>
          <p className="mt-1 text-sm text-subtle">
            Aşırı SMS gönderimi nedeniyle spam koruması tarafından kilitlenen kullanıcı ve ekipleri yönetin.
          </p>
        </div>

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <TextField
              name="Lock User"
              placeholder="kullanıcı adı"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <Button
              color="secondary"
              onClick={() => {
                if (username) {
                  lockMutation.mutate({ username, lock: true });
                }
              }}>
              Kullanıcıyı Kilitle
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <TextField
              name="Lock Team"
              placeholder="takım slug'ı"
              value={teamSlug}
              onChange={(e) => setTeamSlug(e.target.value)}
            />
            <Button
              color="secondary"
              onClick={() => {
                if (teamSlug) {
                  lockMutation.mutate({ teamSlug, lock: true });
                }
              }}>
              Takımı Kilitle
            </Button>
          </div>
        </div>

        <UsersTable setSMSLockState={setSMSLockState} />
      </div>
    </div>
  );
}
