"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { Button } from "@rondevu/ui/components/button";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

export function WhatsAppPreferences() {
  const { t } = useLocale();
  const [enabled, setEnabled] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [saving, setSaving] = useState(false);

  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");
  const isPhoneValid = E164_REGEX.test(normalizedPhone);
  const showPhoneError = enabled && phoneNumber.trim().length > 0 && !isPhoneValid;

  useEffect(() => {
    fetch("/api/whatsapp/preferences", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { enabled: boolean; phoneNumber: string } | null) => {
        if (!data) return;
        setEnabled(data.enabled);
        setPhoneNumber(data.phoneNumber);
      })
      .catch(() => showToast(t("whatsapp_save_failed"), "error"));
  }, [t]);

  async function save() {
    if (enabled && !isPhoneValid) {
      showToast(t("whatsapp_invalid_phone"), "error");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/whatsapp/preferences", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(enabled ? { enabled, phoneNumber: normalizedPhone } : { enabled }),
      });
      if (!response.ok) throw new Error("Save failed");
      if (enabled) {
        setPhoneNumber(normalizedPhone);
      }
      showToast(t("whatsapp_saved"), "success");
    } catch {
      showToast(t("whatsapp_save_failed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-subtle p-6">
      <h2 className="mb-3 text-base font-semibold">{t("whatsapp_notifications")}</h2>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span>{t("whatsapp_host_notice")}</span>
      </label>
      <input
        className="mt-4 w-full max-w-sm rounded-md border border-[var(--hairline)] bg-card p-2"
        type="tel"
        autoComplete="tel"
        placeholder={t("whatsapp_phone_hint")}
        value={phoneNumber}
        onChange={(event) => setPhoneNumber(event.target.value)}
      />
      {showPhoneError ? <p className="mt-1 text-xs text-red-500">{t("whatsapp_invalid_phone")}</p> : null}
      <div className="mt-4">
        <Button type="button" disabled={saving || (enabled && !isPhoneValid)} onClick={save}>
          {t("whatsapp_save")}
        </Button>
      </div>
    </section>
  );
}
