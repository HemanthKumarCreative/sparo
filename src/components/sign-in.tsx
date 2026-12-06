"use client";
import { useRef, useState, type FormEvent } from "react";
import { phoneE164Schema } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { Button, FormField, Status } from "./ui";

type Session = ReturnType<typeof useRiderSession>;

const normalizePhone = (value: string) => {
  const trimmed = value.trim().replace(/\s+/g, "");
  if (trimmed.startsWith("+")) return trimmed;
  if (/^\d{10}$/.test(trimmed)) return `+91${trimmed}`;
  return trimmed;
};

export function SignIn({ session }: { session: Session }) {
  const [phone, setPhone] = useState(session.otpPhone || "");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState<"phone" | "code" | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const otpStep = session.state === "otp_sent";

  async function handlePhoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizePhone(phone);
    const parsed = phoneE164Schema.safeParse(normalized);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid phone number.");
      return;
    }
    setFieldError("");
    setBusy("phone");
    try {
      await session.requestOtp(parsed.data);
      codeRef.current?.focus();
    } finally {
      setBusy(null);
    }
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizePhone(phone || session.otpPhone);
    const digits = code.trim().replace(/\s/g, "");
    if (!/^\d{4,8}$/.test(digits)) {
      setFieldError("Enter the code from your SMS.");
      codeRef.current?.focus();
      return;
    }
    setFieldError("");
    setBusy("code");
    try {
      await session.verifyOtp(normalized, digits);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-9 max-md:p-6">
      <span className="eyebrow mb-5 block">Welcome aboard</span>
      <h1 className="text-[1.9rem]">
        {otpStep ? "Enter your code" : "Sign in with your phone"}
      </h1>
      <p className="intro mb-4">
        {otpStep
          ? "We sent a one-time code by SMS. It expires shortly."
          : "Use the mobile number you ride with. No separate password."}
      </p>
      {session.message && (
        <div className="connect-status mb-4">
          <Status error={session.state === "error" || session.state === "expired"}>
            {session.message}
          </Status>
        </div>
      )}
      {!otpStep ? (
        <form noValidate onSubmit={(e) => void handlePhoneSubmit(e)} className="grid gap-[var(--spacing-field-gap)]">
          <FormField
            id="sign-in-phone"
            label="Phone number"
            hint="Include country code, e.g. +91 98765 43210"
            error={fieldError}
          >
            <input
              id="sign-in-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+91XXXXXXXXXX"
              className="min-h-[var(--spacing-control-height)] w-full"
              value={phone}
              disabled={busy !== null}
              aria-invalid={!!fieldError}
              aria-describedby="sign-in-phone-help"
              onChange={(e) => {
                setPhone(e.target.value);
                setFieldError("");
              }}
            />
          </FormField>
          <Button type="submit" className="!w-full" busy={busy === "phone"} disabled={busy !== null}>
            Send sign-in code
          </Button>
        </form>
      ) : (
        <form noValidate onSubmit={(e) => void handleCodeSubmit(e)} className="grid gap-[var(--spacing-field-gap)]">
          <FormField
            id="sign-in-code"
            label="Sign-in code"
            hint="Enter the digits from your SMS"
            error={fieldError}
          >
            <input
              ref={codeRef}
              id="sign-in-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              className="min-h-[var(--spacing-control-height)] w-full tracking-widest"
              value={code}
              disabled={busy !== null}
              aria-invalid={!!fieldError}
              aria-describedby="sign-in-code-help"
              onChange={(e) => {
                setCode(e.target.value);
                setFieldError("");
              }}
            />
          </FormField>
          <Button type="submit" className="!w-full" busy={busy === "code"} disabled={busy !== null}>
            Verify and continue
          </Button>
          <Button
            type="button"
            emphasis="ghost"
            intent="neutral"
            className="!w-full"
            disabled={busy !== null}
            onClick={() => {
              setCode("");
              setFieldError("");
              session.resetSignIn();
            }}
          >
            Use a different number
          </Button>
        </form>
      )}
      <p className="mt-6 text-[0.78rem] text-[var(--color-muted)]">
        Sessions stay in this browser tab only until you sign out or the code expires.
      </p>
    </div>
  );
}