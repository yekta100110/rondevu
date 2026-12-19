"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import { TextField } from "@rondevu/ui/components/form";
import { Icon } from "@rondevu/ui/components/icon";
import { showToast } from "@rondevu/ui/components/toast";
import { useState } from "react";

type TwimlPreviewTab = "outbound" | "digit1" | "digit2" | "invalidDigit";

export default function VoiceConfirmationAdminView() {
  const { t } = useLocale();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [businessName, setBusinessName] = useState("rOndevu Test İşletmesi");
  const [customerName, setCustomerName] = useState("Ahmet Yılmaz");
  const [timeLabel, setTimeLabel] = useState("saat 14:30");
  const [activeTab, setActiveTab] = useState<TwimlPreviewTab>("outbound");

  const {
    data: voiceConfig,
    isLoading: isConfigLoading,
    refetch: refetchConfig,
  } = trpc.viewer.admin.getVoiceConfig.useQuery();

  const { data: twimlPreview } = trpc.viewer.admin.previewVoiceTwiml.useQuery({
    businessName: businessName.trim() || "rOndevu Test İşletmesi",
    customerName: customerName.trim() || undefined,
    timeLabel: timeLabel.trim() || "saat 14:30",
  });

  const verifyMutation = trpc.viewer.admin.verifyVoiceConfig.useMutation({
    onSuccess: (data) => {
      if (data.ok) {
        showToast(t("admin_voice_verify_ok"), "success");
      } else {
        showToast(`${t("admin_voice_verify_failed")}: ${data.error ?? ""}`, "error");
      }
    },
    onError: (err) => {
      showToast(`${t("admin_voice_verify_failed")}: ${err.message}`, "error");
    },
  });

  const testCallMutation = trpc.viewer.admin.sendTestVoiceCall.useMutation({
    onSuccess: (data) => {
      if (data.success) {
        showToast(`${t("admin_voice_result_success")} (${data.callSid ?? data.mode})`, "success");
      } else {
        showToast(`${t("admin_voice_result_failed")}: ${data.error ?? ""}`, "error");
      }
    },
    onError: (err) => {
      showToast(`${t("admin_voice_result_failed")}: ${err.message}`, "error");
    },
  });

  const verification = verifyMutation.data;
  const callResult = testCallMutation.data;
  const canPlaceLiveCall = Boolean(voiceConfig?.configured && !voiceConfig.forcedSimulation);

  const matchLabel = (match: NonNullable<typeof verification>["fromNumberMatch"]): string => {
    switch (match) {
      case "incoming_voice":
        return t("admin_voice_match_incoming_voice");
      case "incoming_no_voice":
        return t("admin_voice_match_incoming_no_voice");
      case "outgoing_caller_id":
        return t("admin_voice_match_outgoing_caller_id");
      default:
        return t("admin_voice_match_not_found");
    }
  };

  const handleTestCall = (dryRun: boolean) => {
    testCallMutation.mutate({
      phoneNumber: phoneNumber.trim(),
      businessName: businessName.trim() || "rOndevu Test İşletmesi",
      customerName: customerName.trim() || undefined,
      timeLabel: timeLabel.trim() || "saat 14:30",
      dryRun,
    });
  };

  const activeTwiml = twimlPreview?.[activeTab] ?? "";

  return (
    <div className="space-y-8">
      {/* 1. TWILIO CONFIGURATION & ACCOUNT VERIFICATION */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-emphasis">{t("admin_voice_config_title")}</h3>
              {isConfigLoading ? (
                <Badge variant="gray">{t("admin_voice_checking")}</Badge>
              ) : voiceConfig?.mode === "twilio" ? (
                <Badge variant="green">{t("admin_voice_mode_live")}</Badge>
              ) : (
                <Badge variant="orange">{t("admin_voice_mode_simulation")}</Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-subtle">{t("admin_voice_config_subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button color="secondary" size="sm" StartIcon="refresh-cw" onClick={() => refetchConfig()}>
              {t("admin_voice_refresh")}
            </Button>
            <Button
              color="primary"
              size="sm"
              StartIcon="shield-check"
              loading={verifyMutation.isPending}
              onClick={() => verifyMutation.mutate()}>
              {t("admin_voice_verify_account")}
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-subtle">{t("admin_voice_env_sid")}</span>
              <Badge variant={voiceConfig?.hasAccountSid ? "green" : "red"}>
                {voiceConfig?.hasAccountSid ? t("admin_voice_status_set") : t("admin_voice_status_missing")}
              </Badge>
            </div>
            <div className="mt-2 font-mono text-emphasis">
              {voiceConfig?.accountSidSource ?? "TWILIO_SID / TWILIO_ACCOUNT_SID"}
            </div>
          </div>

          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-subtle">{t("admin_voice_env_token")}</span>
              <Badge variant={voiceConfig?.hasAuthToken ? "green" : "red"}>
                {voiceConfig?.hasAuthToken ? t("admin_voice_status_set") : t("admin_voice_status_missing")}
              </Badge>
            </div>
            <div className="mt-2 font-mono text-emphasis">
              {voiceConfig?.authTokenSource ?? "TWILIO_TOKEN / TWILIO_AUTH_TOKEN"}
            </div>
          </div>

          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-subtle">{t("admin_voice_env_from")}</span>
              <Badge variant={voiceConfig?.fromNumberMasked ? "green" : "red"}>
                {voiceConfig?.fromNumberMasked
                  ? t("admin_voice_status_set")
                  : t("admin_voice_status_missing")}
              </Badge>
            </div>
            <div className="mt-2 font-mono text-emphasis">{voiceConfig?.fromNumberMasked ?? "—"}</div>
            {voiceConfig?.fromNumberSource && (
              <div className="mt-1 font-mono text-[11px] text-subtle">{voiceConfig.fromNumberSource}</div>
            )}
          </div>

          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <span className="font-medium text-subtle">{t("admin_voice_env_voice_from")}</span>
            <div className="mt-2 font-mono text-emphasis">{voiceConfig?.voiceFromNumberMasked ?? "—"}</div>
            <div className="mt-1 font-mono text-[11px] text-subtle">TWILIO_VOICE_FROM_NUMBER</div>
          </div>

          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <span className="font-medium text-subtle">{t("admin_voice_env_sms_from")}</span>
            <div className="mt-2 font-mono text-emphasis">{voiceConfig?.smsFromNumberMasked ?? "—"}</div>
            <div className="mt-1 font-mono text-[11px] text-subtle">TWILIO_PHONE_NUMBER</div>
          </div>

          <div className="rounded-lg border border-subtle bg-subtle/40 p-3.5 text-xs">
            <span className="font-medium text-subtle">{t("admin_voice_env_webhook_url")}</span>
            <div className="mt-2 truncate font-mono text-emphasis">{voiceConfig?.webhookBaseUrl ?? "—"}</div>
            <div className="mt-1 font-mono text-[11px] text-subtle">NEXT_PUBLIC_WEBAPP_URL</div>
          </div>
        </div>

        {verification && (
          <div
            className={`mt-5 rounded-lg border p-4 text-xs ${
              verification.ok
                ? "border-subtle bg-subtle/50 text-emphasis"
                : "border-error/40 bg-destructive/10 text-error"
            }`}>
            {verification.ok ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <Icon name="check" className="h-4 w-4" />
                  <span>{t("admin_voice_verify_ok")}</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <span className="text-subtle">{t("admin_voice_verify_account_status")}: </span>
                    <span className="font-mono font-medium">{verification.accountStatus ?? "—"}</span>
                  </div>
                  <div>
                    <span className="text-subtle">{t("admin_voice_verify_account_type")}: </span>
                    <span className="font-mono font-medium">{verification.accountType ?? "—"}</span>
                  </div>
                  <div>
                    <span className="text-subtle">{t("admin_voice_verify_from_match")}: </span>
                    <span className="font-medium">{matchLabel(verification.fromNumberMatch)}</span>
                  </div>
                </div>
                {verification.accountType === "Trial" && (
                  <p className="pt-1 text-subtle">{t("admin_voice_trial_notice")}</p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 font-medium">
                <Icon name="circle-alert" className="h-4 w-4 shrink-0" />
                <span>
                  {t("admin_voice_verify_failed")}: {verification.error}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. TEST CALL FORM */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-emphasis">{t("admin_voice_test_call_title")}</h3>
        <p className="mt-1 text-sm text-subtle">{t("admin_voice_test_call_subtitle")}</p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle">
              {t("admin_voice_field_phone")}
            </label>
            <TextField
              name="voiceTestPhone"
              placeholder={t("admin_voice_field_phone_placeholder")}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-subtle">
              {t("admin_voice_field_business")}
            </label>
            <TextField
              name="voiceTestBusiness"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-subtle">
              {t("admin_voice_field_customer")}
            </label>
            <TextField
              name="voiceTestCustomer"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-subtle">
              {t("admin_voice_field_time")}
            </label>
            <TextField
              name="voiceTestTime"
              value={timeLabel}
              onChange={(e) => setTimeLabel(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            color="secondary"
            StartIcon="play"
            disabled={!phoneNumber.trim()}
            loading={testCallMutation.isPending}
            onClick={() => handleTestCall(true)}>
            {t("admin_voice_btn_simulate")}
          </Button>
          <Button
            color="primary"
            StartIcon="phone"
            disabled={!phoneNumber.trim() || !canPlaceLiveCall}
            loading={testCallMutation.isPending}
            onClick={() => handleTestCall(false)}>
            {t("admin_voice_btn_live_call")}
          </Button>
        </div>

        {!canPlaceLiveCall && !isConfigLoading && (
          <p className="mt-3 text-xs text-subtle">{t("admin_voice_live_disabled_hint")}</p>
        )}

        {callResult && (
          <div
            className={`mt-5 rounded-lg border p-4 text-xs ${
              callResult.success
                ? "border-subtle bg-subtle/50 text-emphasis"
                : "border-error/40 bg-destructive/10 text-error"
            }`}>
            {callResult.success ? (
              <div className="space-y-1.5">
                <div className="font-semibold">{t("admin_voice_result_success")}</div>
                <div>
                  <span className="text-subtle">{t("admin_voice_result_mode")}: </span>
                  <span className="font-mono">{callResult.mode}</span>
                </div>
                <div>
                  <span className="text-subtle">{t("admin_voice_result_call_sid")}: </span>
                  <span className="font-mono">{callResult.callSid ?? "—"}</span>
                </div>
                <div>
                  <span className="text-subtle">{t("admin_voice_result_target")}: </span>
                  <span className="font-mono">{callResult.normalizedTo ?? phoneNumber}</span>
                </div>
                <div className="truncate">
                  <span className="text-subtle">{t("admin_voice_result_gather_url")}: </span>
                  <span className="font-mono">{callResult.gatherActionUrl}</span>
                </div>
              </div>
            ) : (
              <div>
                <span className="font-semibold">{t("admin_voice_result_failed")}: </span>
                <span>{callResult.error}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. TWIML PREVIEW & IVR SIMULATOR */}
      <div className="rounded-xl border border-subtle bg-default p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-emphasis">{t("admin_voice_twiml_title")}</h3>
        <p className="mt-1 text-sm text-subtle">{t("admin_voice_twiml_subtitle")}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["outbound", t("admin_voice_tab_outbound")],
              ["digit1", t("admin_voice_tab_digit_1")],
              ["digit2", t("admin_voice_tab_digit_2")],
              ["invalidDigit", t("admin_voice_tab_invalid")],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              color={activeTab === key ? "primary" : "secondary"}
              onClick={() => setActiveTab(key)}>
              {label}
            </Button>
          ))}
        </div>

        <pre className="mt-4 overflow-x-auto rounded-lg border border-subtle bg-subtle/60 p-4 font-mono text-xs leading-relaxed text-emphasis">
          {activeTwiml}
        </pre>
      </div>
    </div>
  );
}
