"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { phoneE164Schema } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
import { DEMO_OTP_CODE, isDemoMode } from "../lib/demo/mode"
import { Button, FormField, Status } from "./ui"

type Session = ReturnType<typeof useRiderSession>

const COUNTRY_CODE = "+91"
const NATIONAL_LEN = 10

const toNationalDigits = (value: string) => {
  const digits = value.replace(/\D/g, "")
  if (value.trim().startsWith("+91")) return digits.slice(-NATIONAL_LEN)
  if (digits.length > NATIONAL_LEN) return digits.slice(-NATIONAL_LEN)
  return digits.slice(0, NATIONAL_LEN)
}

const toE164 = (national: string) =>
  `${COUNTRY_CODE}${toNationalDigits(national)}`

const maskPhone = (e164: string) => {
  const digits = e164.replace(/\D/g, "")
  if (digits.length < 4) return e164
  return `${COUNTRY_CODE} •••• ${digits.slice(-4)}`
}

export const SignIn = ({ session }: { session: Session }) => {
  const [national, setNational] = useState(() =>
    toNationalDigits(session.otpPhone || ""),
  )
  const [code, setCode] = useState("")
  const [fieldError, setFieldError] = useState("")
  const [busy, setBusy] = useState<"phone" | "code" | null>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const otpStep = session.state === "otp_sent"
  const activeE164 = session.otpPhone || toE164(national)

  useEffect(() => {
    if (!otpStep) return
    codeRef.current?.focus()
  }, [otpStep])

  const handlePhoneChange = (raw: string) => {
    setNational(toNationalDigits(raw))
    setFieldError("")
  }

  const handlePhoneSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const e164 = toE164(national)
    if (national.length !== NATIONAL_LEN) {
      setFieldError("Enter your 10-digit mobile number.")
      phoneRef.current?.focus()
      return
    }
    const parsed = phoneE164Schema.safeParse(e164)
    if (!parsed.success) {
      setFieldError(
        parsed.error.issues[0]?.message ?? "Enter a valid phone number.",
      )
      phoneRef.current?.focus()
      return
    }
    setFieldError("")
    setBusy("phone")
    try {
      await session.requestOtp(parsed.data)
    } finally {
      setBusy(null)
    }
  }

  const handleCodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const digits = code.trim().replace(/[\s-]/g, "")
    if (!/^\d{4,8}$/.test(digits)) {
      setFieldError("Enter the SMS code.")
      codeRef.current?.focus()
      return
    }
    setFieldError("")
    setBusy("code")
    try {
      await session.verifyOtp(activeE164, digits)
    } finally {
      setBusy(null)
    }
  }

  const handleUseDifferentNumber = () => {
    setCode("")
    setFieldError("")
    setNational(toNationalDigits(session.otpPhone || national))
    session.resetSignIn()
  }

  return (
    <div className="sparo-sign-in relative overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[0_12px_40px_color-mix(in_srgb,var(--color-ink)_8%,transparent)] sm:p-8">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[radial-gradient(120%_80%_at_0%_0%,color-mix(in_srgb,var(--color-accent)_85%,transparent),transparent_70%)]"
        aria-hidden="true"
      />
      <div className="relative grid gap-6">
        <div className="grid gap-1.5">
          <h1 className="m-0 font-display text-[1.65rem] font-bold tracking-tight text-ink sm:text-[1.85rem]">
            {otpStep ? "Enter your code" : "Sign in with your phone"}
          </h1>
          {otpStep ? (
            <p className="m-0 text-[0.95rem] leading-relaxed text-muted">
              Sent to {maskPhone(activeE164)}
              {isDemoMode() ? ` · demo code ${DEMO_OTP_CODE}` : ""}
            </p>
          ) : (
            <p className="m-0 text-[0.95rem] leading-relaxed text-muted">
              {isDemoMode()
                ? "Demo mode — any Indian mobile works; use code 000000."
                : "We’ll text you a one-time code."}
            </p>
          )}
        </div>

        {session.message ? (
          <div className="connect-status">
            <Status
              error={session.state === "error" || session.state === "expired"}
            >
              {session.message}
            </Status>
          </div>
        ) : null}

        {!otpStep ? (
          <form
            noValidate
            onSubmit={(e) => void handlePhoneSubmit(e)}
            className="grid gap-5"
          >
            <FormField
              id="sign-in-phone"
              label="Phone number"
              hint="10-digit Indian mobile number"
              error={fieldError}
            >
              <div
                className="phone-field"
                data-invalid={fieldError ? "true" : undefined}
                data-disabled={busy !== null ? "true" : undefined}
              >
                <span className="phone-field-prefix" aria-hidden="true">
                  {COUNTRY_CODE}
                </span>
                <input
                  ref={phoneRef}
                  id="sign-in-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  enterKeyHint="send"
                  maxLength={NATIONAL_LEN}
                  placeholder="9876543210"
                  value={national}
                  disabled={busy !== null}
                  aria-invalid={!!fieldError}
                  aria-describedby="sign-in-phone-help"
                  aria-label={`Phone number, country code ${COUNTRY_CODE}`}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                />
              </div>
            </FormField>
            <Button
              type="submit"
              className="!w-full !min-h-12"
              busy={busy === "phone"}
              disabled={busy !== null}
            >
              {busy === "phone" ? "Sending…" : "Send code"}
            </Button>
          </form>
        ) : (
          <form
            noValidate
            onSubmit={(e) => void handleCodeSubmit(e)}
            className="grid gap-5"
          >
            <FormField
              id="sign-in-code"
              label="SMS code"
              hint="Digits from your text message"
              error={fieldError}
            >
              <input
                ref={codeRef}
                id="sign-in-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                enterKeyHint="done"
                maxLength={8}
                className="sparo-field-input tracking-[0.35em]"
                value={code}
                disabled={busy !== null}
                aria-invalid={!!fieldError}
                aria-describedby="sign-in-code-help"
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 8))
                  setFieldError("")
                }}
              />
            </FormField>
            <div className="grid gap-3">
              <Button
                type="submit"
                className="!w-full !min-h-12"
                busy={busy === "code"}
                disabled={busy !== null}
              >
                {busy === "code" ? "Verifying…" : "Verify"}
              </Button>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="!w-full !min-h-12"
                disabled={busy !== null}
                onClick={handleUseDifferentNumber}
              >
                Use a different number
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
