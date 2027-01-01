"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { Card } from "@coss/ui/components/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@coss/ui/components/collapsible";
import { Input } from "@coss/ui/components/input";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  LoaderIcon,
  PhoneIcon,
  PlayIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { VoiceProviderId } from "@rondevu/lib/voice";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";
import { SectionCard, Segmented } from "~/dashboard/components/primitives";

type IvrPreviewTab = "outbound" | "digit1" | "digit2" | "invalidDigit";
type PendingCallMode = "simulation" | "live" | null;

function isValidTurkishMobile(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("5")) return true;
  if (digits.length === 11 && digits.startsWith("05")) return true;
  if (digits.length === 12 && digits.startsWith("905")) return true;
  return false;
}

function StatusDot({ tone }: { tone: "emerald" | "amber" | "destructive" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        tone === "emerald" && "bg-emerald-500/90",
        tone === "amber" && "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset",
        tone === "destructive" && "bg-destructive"
      )}
    />
  );
}

export default function VoiceConfirmationAdminView() {
  const { t } = useLocale();

  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [businessName, setBusinessName] = useState("rOndevu Test İşletmesi");
  const [customerName, setCustomerName] = useState("Ahmet Yılmaz");
  const [timeLabel, setTimeLabel] = useState("saat 14:30");

  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const [showRawXml, setShowRawXml] = useState(false);
  const [copiedXml, setCopiedXml] = useState(false);

  const [activeTab, setActiveTab] = useState<IvrPreviewTab>("outbound");
  const [inspectProvider, setInspectProvider] = useState<VoiceProviderId | null>(null);
  const [pendingMode, setPendingMode] = useState<PendingCallMode>(null);
  const [verifyingProvider, setVerifyingProvider] = useState<VoiceProviderId | null>(null);

  const {
    data: voiceConfig,
    isLoading: isConfigLoading,
    isError: isConfigError,
    isFetching: isConfigFetching,
    refetch: refetchConfig,
  } = trpc.viewer.admin.getVoiceConfig.useQuery();

  const { data: flowPreview } = trpc.viewer.admin.previewVoiceTwiml.useQuery(
    {
      businessName: businessName.trim() || "rOndevu Test İşletmesi",
      customerName: customerName.trim() || undefined,
      timeLabel: timeLabel.trim() || "saat 14:30",
    }
  );

  useEffect(() => {
    if (voiceConfig?.provider && !inspectProvider) {
      setInspectProvider(voiceConfig.provider);
    }
  }, [voiceConfig?.provider, inspectProvider]);

  const verifyMutation = trpc.viewer.admin.verifyVoiceConfig.useMutation({
    onSuccess: (data) => {
      if (data.ok) {
        triggerHaptic("success");
        showToast(t("admin_voice_verify_ok"), "success");
      } else {
        triggerHaptic("error");
        showToast(`${t("admin_voice_verify_failed")}: ${data.error ?? ""}`, "error");
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(`${t("admin_voice_verify_failed")}: ${err.message}`, "error");
    },
    onSettled: () => {
      setVerifyingProvider(null);
    },
  });

  const testCallMutation = trpc.viewer.admin.sendTestVoiceCall.useMutation({
    onSuccess: (data) => {
      if (data.success) {
        triggerHaptic("success");
        showToast(
          data.mode === "simulation" ? t("admin_voice_result_sim_ok") : t("admin_voice_result_live_ok"),
          "success"
        );
      } else {
        triggerHaptic("error");
        showToast(`${t("admin_voice_result_failed")}: ${data.error ?? ""}`, "error");
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(`${t("admin_voice_result_failed")}: ${err.message}`, "error");
    },
    onSettled: () => {
      setPendingMode(null);
    },
  });

  if (isConfigLoading) {
    return (
      <div className="mx-auto grid max-w-3xl gap-5 pb-16">
        <div className="h-28 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-48 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-14 animate-pulse rounded-xl bg-muted/40" />
      </div>
    );
  }

  if (isConfigError || !voiceConfig) {
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("something_went_wrong")}
        primaryAction={
          <Button variant="outline" size="sm" onClick={() => void refetchConfig()}>
            <RefreshCwIcon className="size-3.5" />
            {t("try_again")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  const verification = verifyMutation.data;
  const activeVerification =
    verification && verification.provider === voiceConfig.provider ? verification : undefined;
  const callResult = testCallMutation.data;

  const canPlaceLiveCall = Boolean(voiceConfig.configured && !voiceConfig.forcedSimulation);
  const phoneTrimmed = phoneNumber.trim();
  const phoneValid = isValidTurkishMobile(phoneTrimmed);
  const showPhoneError = phoneTouched && phoneTrimmed.length > 0 && !phoneValid;

  const inspectedId: VoiceProviderId = inspectProvider ?? voiceConfig.provider;
  const inspectedSummary = voiceConfig.providers?.[inspectedId] ?? voiceConfig;

  const statusTone: "emerald" | "amber" | "destructive" =
    activeVerification && !activeVerification.ok
      ? "destructive"
      : voiceConfig.mode === "live"
        ? "emerald"
        : "amber";

  const statusLabel =
    activeVerification && !activeVerification.ok
      ? t("admin_voice_mode_error")
      : voiceConfig.mode === "live"
        ? t("admin_voice_mode_live")
        : t("admin_voice_mode_simulation");

  const matchLabel = (match: NonNullable<typeof verification>["fromNumberMatch"]): string | null => {
    switch (match) {
      case "incoming_voice":
        return t("admin_voice_match_incoming_voice");
      case "incoming_no_voice":
        return t("admin_voice_match_incoming_no_voice");
      case "outgoing_caller_id":
        return t("admin_voice_match_outgoing_caller_id");
      case "not_found":
        return t("admin_voice_match_not_found");
      default:
        return null;
    }
  };

  const handleVerify = (provider: VoiceProviderId) => {
    setVerifyingProvider(provider);
    verifyMutation.mutate({ provider });
  };

  const handleTestCall = (dryRun: boolean) => {
    setPhoneTouched(true);
    if (!phoneValid) {
      triggerHaptic("error");
      return;
    }
    setPendingMode(dryRun ? "simulation" : "live");
    testCallMutation.mutate({
      phoneNumber: phoneTrimmed,
      businessName: businessName.trim() || "rOndevu Test İşletmesi",
      customerName: customerName.trim() || undefined,
      timeLabel: timeLabel.trim() || "saat 14:30",
      dryRun,
    });
  };

  const currentStep = flowPreview?.steps?.[activeTab];
  const currentXml = currentStep?.rawXml ?? null;

  const handleCopyXml = async () => {
    if (!currentXml || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(currentXml);
      setCopiedXml(true);
      triggerHaptic("selection");
      setTimeout(() => setCopiedXml(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="mx-auto grid max-w-3xl gap-5 pb-16">
      {/* 1. PROVIDER & READINESS SUMMARY */}
      <SectionCard
        title={t("admin_voice_provider_title")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 sm:min-h-0"
              aria-label={t("admin_voice_refresh_aria")}
              disabled={isConfigFetching}
              onClick={() => void refetchConfig()}>
              <RefreshCwIcon className={cn("size-3.5", isConfigFetching && "animate-spin")} />
              <span className="hidden sm:inline">{t("admin_voice_refresh")}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 sm:min-h-0"
              disabled={verifyMutation.isPending}
              onClick={() => handleVerify(voiceConfig.provider)}>
              {verifyMutation.isPending && verifyingProvider === voiceConfig.provider ? (
                <LoaderIcon className="size-3.5 animate-spin" />
              ) : (
                <ShieldCheckIcon className="size-3.5" />
              )}
              {t("admin_voice_verify_account")}
            </Button>
          </div>
        }>
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-medium text-foreground text-sm">{voiceConfig.providerLabel}</span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
              <StatusDot tone={statusTone} />
              <span className={cn(statusTone === "destructive" && "text-destructive")}>{statusLabel}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
            {voiceConfig.fromNumberMasked && (
              <span>
                {t("admin_voice_caller_number")}:{" "}
                <span className="font-mono text-foreground tabular-nums">{voiceConfig.fromNumberMasked}</span>
              </span>
            )}
            {voiceConfig.missingCount > 0 && (
              <span>{t("admin_voice_missing_count", { count: voiceConfig.missingCount })}</span>
            )}
            {voiceConfig.forcedSimulation && <span>{t("admin_voice_forced_simulation")}</span>}
          </div>
        </div>

        {verification && (
          <div className="mt-3 border-t border-border/60 pt-3">
            {verification.ok ? (
              <div className="grid gap-1 text-xs" aria-live="polite">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <StatusDot tone="emerald" />
                    {t("admin_voice_verify_ok")}
                    {verification.provider !== voiceConfig.provider && (
                      <span className="text-muted-foreground">
                        ({verification.provider === "netgsm" ? "NetGSM" : "Twilio"})
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground">
                    {[
                      verification.accountStatus
                        ? `${t("admin_voice_verify_account_status")}: ${verification.accountStatus}`
                        : null,
                      matchLabel(verification.fromNumberMatch)
                        ? `${t("admin_voice_verify_from_match")}: ${matchLabel(verification.fromNumberMatch)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                {verification.accountType === "Trial" && (
                  <p className="text-muted-foreground">{t("admin_voice_trial_notice")}</p>
                )}
              </div>
            ) : (
              <div role="alert" className="flex items-center gap-1.5 text-destructive text-xs">
                <StatusDot tone="destructive" />
                <span>
                  {t("admin_voice_verify_failed")}: {verification.error}
                </span>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* 2. TEST CALL */}
      <SectionCard title={t("admin_voice_test_call_title")} description={t("admin_voice_test_call_subtitle")}>
        <div className="grid gap-4">
          <div className="grid max-w-sm gap-1.5">
            <label htmlFor="admin-voice-phone" className="font-medium text-foreground text-xs">
              {t("admin_voice_field_phone")}
            </label>
            <Input
              id="admin-voice-phone"
              name="voiceTestPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("admin_voice_field_phone_placeholder")}
              value={phoneNumber}
              aria-invalid={showPhoneError}
              className="tabular-nums"
              onBlur={() => setPhoneTouched(true)}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
            {showPhoneError && (
              <p role="alert" className="text-destructive text-xs">
                {t("admin_voice_phone_invalid")}
              </p>
            )}
          </div>

          <Collapsible open={scenarioOpen} onOpenChange={setScenarioOpen}>
            <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground sm:min-h-8">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ChevronDownIcon
                  className={cn("size-3.5 transition-transform duration-200", scenarioOpen && "rotate-180")}
                />
                {t("admin_voice_customize_scenario")}
              </span>
              <span className="truncate font-mono text-[11px] text-muted-foreground/80">
                {businessName.trim() || "rOndevu Test İşletmesi"} · {timeLabel.trim() || "saat 14:30"}
              </span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <label htmlFor="admin-voice-business" className="text-muted-foreground text-xs">
                    {t("admin_voice_field_business")}
                  </label>
                  <Input
                    id="admin-voice-business"
                    name="voiceTestBusiness"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="admin-voice-customer" className="text-muted-foreground text-xs">
                    {t("admin_voice_field_customer")}
                  </label>
                  <Input
                    id="admin-voice-customer"
                    name="voiceTestCustomer"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="admin-voice-time" className="text-muted-foreground text-xs">
                    {t("admin_voice_field_time")}
                  </label>
                  <Input
                    id="admin-voice-time"
                    name="voiceTestTime"
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                  />
                </div>
              </div>
            </CollapsiblePanel>
          </Collapsible>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              className="min-h-11 w-full sm:min-h-0 sm:w-auto"
              disabled={!phoneValid || pendingMode !== null}
              onClick={() => handleTestCall(true)}>
              {pendingMode === "simulation" ? (
                <LoaderIcon className="size-4 animate-spin" />
              ) : (
                <PlayIcon className="size-4" />
              )}
              {t("admin_voice_btn_simulate")}
            </Button>
            <Button
              variant="default"
              className="min-h-11 w-full sm:min-h-0 sm:w-auto"
              disabled={!phoneValid || !canPlaceLiveCall || pendingMode !== null}
              onClick={() => handleTestCall(false)}>
              {pendingMode === "live" ? (
                <LoaderIcon className="size-4 animate-spin" />
              ) : (
                <PhoneIcon className="size-4" />
              )}
              {t("admin_voice_btn_live_call")}
            </Button>
          </div>

          {!canPlaceLiveCall && (
            <p className="text-muted-foreground text-xs">{t("admin_voice_live_disabled_hint")}</p>
          )}

          {callResult && (
            <div
              aria-live="polite"
              role={callResult.success ? undefined : "alert"}
              className={cn(
                "rounded-xl border p-3.5 text-xs",
                callResult.success
                  ? "border-border/60 bg-muted/30 text-foreground"
                  : "border-destructive/40 bg-destructive/5 text-destructive"
              )}>
              {callResult.success ? (
                <div className="grid gap-1.5">
                  <div className="inline-flex items-center gap-1.5 font-medium">
                    <StatusDot tone="emerald" />
                    {callResult.mode === "simulation"
                      ? t("admin_voice_result_sim_ok")
                      : t("admin_voice_result_live_ok")}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                    <span>
                      {t("admin_voice_result_provider")}:{" "}
                      <span className="text-foreground">{callResult.providerLabel}</span>
                    </span>
                    <span>
                      {t("admin_voice_result_target")}:{" "}
                      <span className="font-mono text-foreground tabular-nums">
                        {callResult.normalizedTo ?? phoneTrimmed}
                      </span>
                    </span>
                    {callResult.callSid && (
                      <span className="truncate">
                        {t("admin_voice_result_record_id")}:{" "}
                        <span className="font-mono text-muted-foreground">{callResult.callSid}</span>
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <StatusDot tone="destructive" />
                  <span>
                    {t("admin_voice_result_failed")}: {callResult.error}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </SectionCard>

      {/* 3. TECHNICAL DETAILS & VOICE PROMPT (COLLAPSED BY DEFAULT) */}
      <Card className="min-w-0 gap-0 overflow-hidden">
        <Collapsible open={technicalOpen} onOpenChange={setTechnicalOpen}>
          <CollapsibleTrigger className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/30">
            <div className="grid min-w-0 gap-0.5">
              <span className="font-medium text-foreground text-sm">{t("admin_voice_technical_title")}</span>
              <span className="text-muted-foreground text-xs">{t("admin_voice_technical_subtitle")}</span>
            </div>
            <ChevronDownIcon
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                technicalOpen && "rotate-180"
              )}
            />
          </CollapsibleTrigger>

          <CollapsiblePanel>
            <div className="divide-y divide-border/60 border-t border-border/60">
              {/* 3a. Configuration Checklist (Twilio & NetGSM) */}
              <div className="grid gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground text-xs">
                      {t("admin_voice_checks_heading")}
                    </span>
                    <Segmented<VoiceProviderId>
                      value={inspectedId}
                      onChange={setInspectProvider}
                      label={t("admin_voice_provider_title")}
                      layoutId="admin-voice-provider-inspect"
                      options={[
                        {
                          value: "twilio",
                          label:
                            voiceConfig.provider === "twilio"
                              ? `Twilio · ${t("admin_voice_provider_active_tag")}`
                              : "Twilio",
                        },
                        {
                          value: "netgsm",
                          label:
                            voiceConfig.provider === "netgsm"
                              ? `NetGSM · ${t("admin_voice_provider_active_tag")}`
                              : "NetGSM",
                        },
                      ]}
                    />
                  </div>

                  {inspectedId !== voiceConfig.provider && (
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={verifyMutation.isPending}
                      onClick={() => handleVerify(inspectedId)}>
                      {verifyMutation.isPending && verifyingProvider === inspectedId ? (
                        <LoaderIcon className="size-3 animate-spin" />
                      ) : (
                        <ShieldCheckIcon className="size-3" />
                      )}
                      {t("admin_voice_verify_account")}
                    </Button>
                  )}
                </div>

                <ul className="divide-y divide-border/50 rounded-xl border border-border/60 bg-muted/20">
                  {inspectedSummary.checks.map((item) => (
                    <li
                      key={`${inspectedId}-${item.key}`}
                      className="flex flex-col justify-between gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0">
                        <span className="font-medium text-foreground">{item.label}</span>
                        {item.envHint && (
                          <span className="ml-2 font-mono text-[11px] text-muted-foreground/80">
                            {item.envHint}
                          </span>
                        )}
                      </div>
                      <div className="flex min-w-0 items-center gap-2 sm:justify-end">
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                          <StatusDot tone={item.ok ? "emerald" : "amber"} />
                          {item.ok ? t("admin_voice_status_set") : t("admin_voice_status_missing")}
                        </span>
                        {item.value && item.value !== t("admin_voice_status_set") && (
                          <span className="max-w-[240px] truncate font-mono text-[11px] text-muted-foreground">
                            {item.value}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 3b. Voice Flow: 3-Node Vertical Timeline (Arama → Tuşlama 1/2 → Sonuç) + Collapsible Raw XML Dev Drawer */}
              <div className="grid gap-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground text-xs">{t("admin_voice_ivr_heading")}</span>
                  <div className="max-w-full overflow-x-auto">
                    <Segmented<IvrPreviewTab>
                      value={activeTab}
                      onChange={setActiveTab}
                      label={t("admin_voice_ivr_heading")}
                      layoutId="admin-voice-ivr-tab"
                      options={[
                        { value: "outbound", label: "Arama" },
                        { value: "digit1", label: "Tuşlama 1" },
                        { value: "digit2", label: "Tuşlama 2" },
                        { value: "invalidDigit", label: "Geçersiz" },
                      ]}
                    />
                  </div>
                </div>

                {/* 3-Node Vertical Flow Timeline */}
                <ol className="relative grid gap-3 pl-7">
                  <span
                    aria-hidden="true"
                    className="absolute top-3 bottom-3 left-[11px] w-px bg-border"
                  />

                  {/* Node 1: Arama */}
                  <li className="relative">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "tnum absolute -left-7 top-0.5 grid size-[22px] place-items-center rounded-full border text-[10px] font-semibold",
                        activeTab === "outbound"
                          ? "border-foreground bg-foreground text-background"
                          : "border-foreground/40 bg-card text-foreground"
                      )}>
                      1
                    </span>
                    <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
                      <p className="text-xs font-medium text-foreground">Arama başlatılır</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {flowPreview?.steps?.outbound?.text ??
                          `${customerName || "Müşteri"} aranır ve ${businessName || "işletme"} için ${timeLabel || "saat 14:30"} randevusu okunur.`}
                      </p>
                    </div>
                  </li>

                  {/* Node 2: Tuşlama 1/2 */}
                  <li className="relative">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "tnum absolute -left-7 top-0.5 grid size-[22px] place-items-center rounded-full border text-[10px] font-semibold",
                        activeTab === "digit1" || activeTab === "digit2" || activeTab === "invalidDigit"
                          ? "border-foreground bg-foreground text-background"
                          : "border-foreground/40 bg-card text-foreground"
                      )}>
                      2
                    </span>
                    <div className="rounded-xl border border-border/70 bg-muted/25 p-3">
                      <p className="text-xs font-medium text-foreground">Müşteri tuşlaması (1 / 2)</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic("selection");
                            setActiveTab("digit1");
                          }}
                          className={cn(
                            "tactile rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                            activeTab === "digit1"
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-foreground hover:border-foreground/40"
                          )}>
                          1 · Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic("selection");
                            setActiveTab("digit2");
                          }}
                          className={cn(
                            "tactile rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                            activeTab === "digit2"
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-foreground hover:border-foreground/40"
                          )}>
                          2 · İptal / Ertele
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic("selection");
                            setActiveTab("invalidDigit");
                          }}
                          className={cn(
                            "tactile rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                            activeTab === "invalidDigit"
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}>
                          Geçersiz tuş
                        </button>
                      </div>
                    </div>
                  </li>

                  {/* Node 3: Sonuç */}
                  <li className="relative">
                    <span
                      aria-hidden="true"
                      className="tnum absolute -left-7 top-0.5 grid size-[22px] place-items-center rounded-full border border-foreground/40 bg-card text-[10px] font-semibold text-foreground">
                      3
                    </span>
                    <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                      <p className="text-xs font-medium text-foreground">
                        Sonuç ·{" "}
                        <span className="font-normal text-muted-foreground">
                          {activeTab === "digit1"
                            ? "Randevu onaylandı"
                            : activeTab === "digit2"
                              ? "İptal / yeniden planlama"
                              : activeTab === "invalidDigit"
                                ? "Tekrar sorulur"
                                : "Karşılama anonsu"}
                        </span>
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-foreground">
                        {currentStep?.text ?? "…"}
                      </p>
                    </div>
                  </li>
                </ol>

                {/* Collapsible Developer Drawer for Raw XML */}
                {flowPreview?.supportsRawTwiml && currentXml && (
                  <Collapsible
                    open={showRawXml}
                    onOpenChange={setShowRawXml}
                    className="rounded-xl border border-border/60 bg-muted/15">
                    <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <ChevronDownIcon
                          className={cn("size-3.5 transition-transform duration-200", showRawXml && "rotate-180")}
                        />
                        Geliştirici çekmecesi (Ham XML)
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground/80">TwiML</span>
                    </CollapsibleTrigger>
                    <CollapsiblePanel>
                      <div className="grid gap-2 border-t border-border/60 p-3">
                        <div className="flex justify-end">
                          <Button variant="ghost" size="xs" onClick={() => void handleCopyXml()}>
                            {copiedXml ? <CheckIcon className="size-3" /> : <CopyIcon className="size-3" />}
                            {copiedXml ? t("admin_voice_copied") : t("admin_voice_copy")}
                          </Button>
                        </div>
                        <pre className="max-h-56 overflow-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-foreground text-xs leading-relaxed">
                          {currentXml}
                        </pre>
                      </div>
                    </CollapsiblePanel>
                  </Collapsible>
                )}
              </div>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </Card>
    </div>
  );
}
