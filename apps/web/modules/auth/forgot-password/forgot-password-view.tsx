"use client";

// eslint-disable-next-line no-restricted-imports
import { debounce } from "lodash";
import Link from "next/link";
import type { SyntheticEvent } from "react";
import React from "react";

import { emailRegex } from "@rondevu/lib/emailSchema";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Button } from "@rondevu/ui/components/button";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { EmailField } from "@rondevu/ui/components/form";

import { AuthShell } from "@rondevu/web/modules/auth/components/AuthShell";

export type PageProps = {
  csrfToken?: string;
};

export default function ForgotPassword(props: PageProps) {
  const csrfToken = "csrfToken" in props ? (props.csrfToken as string) : undefined;
  const { t } = useLocale();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<{ message: string } | null>(null);
  const [success, setSuccess] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [emailTouched, setEmailTouched] = React.useState(false);
  const inlineEmailError =
    emailTouched && email.trim().length > 0 && !emailRegex.test(email.trim())
      ? t("auth_email_error_example")
      : null;

  const handleChange = (e: SyntheticEvent) => {
    const target = e.target as typeof e.target & { value: string };
    setEmail(target.value);
    if (error) setError(null);
  };

  const submitForgotPasswordRequest = async ({ email }: { email: string }) => {
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const json = await res.json();
      if (!res.ok) {
        triggerHaptic("error");
        setError(json);
      } else {
        triggerHaptic("success");
        setSuccess(true);
      }

      return json;
    } catch (reason) {
      setError({ message: t("unexpected_error_try_again") });
    } finally {
      setLoading(false);
    }
  };

  const submitRef = React.useRef(submitForgotPasswordRequest);
  submitRef.current = submitForgotPasswordRequest;

  const debouncedHandleSubmitPasswordRequest = React.useRef(
    debounce((args: { email: string }) => submitRef.current(args), 250)
  ).current;

  React.useEffect(() => {
    return () => debouncedHandleSubmitPasswordRequest.cancel();
  }, []);

  const handleSubmit = (e: SyntheticEvent) => {
    e.preventDefault();

    if (!email) {
      return;
    }

    if (loading) {
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(false);

    debouncedHandleSubmitPasswordRequest({ email });
  };

  const Success = () => {
    return (
      <div className="stack-y-6 text-sm leading-normal">
        <p>{t("password_reset_email", { email })}</p>
        <p className="text-muted-foreground">{t("password_reset_leading")}</p>
        {error && <p className="text-center text-destructive text-sm">{error.message}</p>}
        <Button color="secondary" className="w-full justify-center" href="/auth/login">
          {t("back_to_signin")}
        </Button>
      </div>
    );
  };

  return (
    <AuthShell
      title={!success ? t("forgot_password") : t("reset_link_sent")}
      description={!success ? t("auth_forgot_password_description") : undefined}
      footer={
        !success && (
          <Link href="/auth/login" className="font-medium text-foreground underline-offset-4 hover:underline">
            {t("back_to_signin")}
          </Link>
        )
      }>
      {success && <Success />}
      {!success && (
        <>
          {error && <p className="mb-4 text-destructive text-sm">{error.message}</p>}
          <form
            className="stack-y-6"
            onSubmit={handleSubmit}
            action="#">
            <input name="csrfToken" type="hidden" defaultValue={csrfToken} hidden />
            <EmailField
              onChange={handleChange}
              onBlur={() => setEmailTouched(true)}
              id="email"
              name="email"
              label={t("email_address")}
              placeholder="ad@alanadi.com"
              required
            />
            {inlineEmailError && (
              <p role="alert" className="type-caption -mt-3 text-destructive">
                {inlineEmailError}
              </p>
            )}
            <div className="stack-y-2">
              <Button
                className="w-full justify-center"
                type="submit"
                color="primary"
                disabled={loading || Boolean(inlineEmailError)}
                aria-label={t("request_password_reset")}
                loading={loading}>
                {t("request_password_reset")}
              </Button>
            </div>
          </form>
        </>
      )}
    </AuthShell>
  );
}
