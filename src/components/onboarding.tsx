"use client"
import { OnboardingProfileSkeleton } from "./screen-skeletons"
import { useEffect, useRef, useState, type FormEvent } from "react"
import dynamic from "next/dynamic"
import { ScreenLoading } from "./screen-loading"
import { cn } from "@/lib/utils"
import { needsOnboarding } from "../lib/onboarding"
import { OTP_SENT_MESSAGE, type useRiderSession } from "../lib/use-rider-session"
import { DEMO_OTP_CODE, isDemoMode } from "../lib/demo/mode"
import { BRAND_NAME } from "./brand"
import { OtpInput, OTP_LENGTH } from "./otp-input"
import { Button, FormField, Status } from "./ui"
import { Icon } from "./workspace-ui"
const OnboardingProfile = dynamic(
  () => import("./onboarding-profile").then(m => m.OnboardingProfile),
  { loading: () => <ScreenLoading><OnboardingProfileSkeleton /></ScreenLoading> },
)

type Session = ReturnType<typeof useRiderSession>

type Step = "welcome" | "phone" | "otp" | "name" | "gender"

const COUNTRY_CODE = "+91"
const NATIONAL_LEN = 10
const RESEND_COOLDOWN_MS = 30_000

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

// First-time profile setup only becomes necessary after verification.
function progressFor(step: Step) {
  const profile = step === "name" || step === "gender"
  const steps: Step[] = profile ? ["name", "gender"] : ["welcome", "phone", "otp"]
  return {
    title: profile ? "Set up profile" : "Sign in",
    current: steps.indexOf(step) + 1,
    total: steps.length,
  }
}

export const Onboarding = ({ session }: { session: Session }) => {
  const profileReady =
    session.state === "ready" && session.profile
      ? needsOnboarding(session.profile)
      : false

  const [step, setStep] = useState<Step>(() => {
    if (session.state === "otp_sent") return "otp"
    if (session.state === "ready" && session.profile && needsOnboarding(session.profile))
      return "name"
    return "welcome"
  })

  const [national, setNational] = useState(() =>
    toNationalDigits(session.otpPhone || ""),
  )
  const [code, setCode] = useState("")
  const [fieldError, setFieldError] = useState("")
  const [busy, setBusy] = useState<"phone" | "code" | "resend" | null>(
    null,
  )
  const [resendAt, setResendAt] = useState(0)
  const [resendLeft, setResendLeft] = useState(0)

  const titleRef = useRef<HTMLHeadingElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const activeE164 = session.otpPhone || toE164(national)

  // Sync OTP / restore into the correct step without fighting local welcome→phone navigation.
  useEffect(() => {
    if (session.state === "otp_sent") {
      setStep("otp")
      return
    }
    if (
      session.state === "ready" &&
      session.profile &&
      needsOnboarding(session.profile)
    ) {
      setStep((current) =>
        current === "name" || current === "gender" ? current : "name",
      )
    }
  }, [session.state, session.profile])

  // Start resend cooldown when OTP step is entered after a send.
  useEffect(() => {
    if (step !== "otp") return
    if (session.state === "otp_sent" && resendAt === 0) {
      setResendAt(Date.now() + RESEND_COOLDOWN_MS)
    }
  }, [step, session.state, resendAt])

  useEffect(() => {
    if (step !== "otp" || resendAt <= 0) {
      setResendLeft(0)
      return
    }
    let timer: number | undefined
    const tick = () => {
      const left = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setResendLeft(left)
      if (left > 0) timer = window.setTimeout(tick, 1000)
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [resendAt, step])

  useEffect(() => {
    if (step === "welcome") titleRef.current?.focus()
    else if (step === "otp") codeRef.current?.focus()
    else if (step === "phone") phoneRef.current?.focus()
  }, [step])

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
    // The number is ten digits plus the fixed country code. The API client
    // applies the shared E.164 schema before sending either request.
    setFieldError("")
    setBusy("phone")
    try {
      await session.requestOtp(e164)
      setResendAt(Date.now() + RESEND_COOLDOWN_MS)
    } finally {
      setBusy(null)
    }
  }

  const handleCodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const digits = code.trim().replace(/[\s-]/g, "")
    if (digits.length !== OTP_LENGTH) {
      setFieldError(`Enter the ${OTP_LENGTH}-digit SMS code.`)
      codeRef.current?.focus()
      return
    }
    setFieldError("")
    setBusy("code")
    try {
      await session.verifyOtp(activeE164, digits)
      // Step advances via effect once profile is ready / needs onboarding.
    } finally {
      setBusy(null)
    }
  }

  const handleResendCode = async () => {
    if (busy || resendLeft > 0) return
    setFieldError("")
    setBusy("resend")
    try {
      await session.requestOtp(activeE164)
      setCode("")
      setResendAt(Date.now() + RESEND_COOLDOWN_MS)
      codeRef.current?.focus()
    } finally {
      setBusy(null)
    }
  }

  const handleUseDifferentNumber = () => {
    setCode("")
    setFieldError("")
    setResendAt(0)
    setNational(toNationalDigits(session.otpPhone || national))
    session.resetSignIn()
    setStep("phone")
  }

  const { current: progressCurrent, total: progressTotal, title: progressTitle } = progressFor(step)

  const title =
    step === "welcome"
      ? `Welcome to ${BRAND_NAME}`
      : step === "phone"
        ? "Sign in by phone"
        : step === "otp"
          ? "Enter your code"
          : step === "name"
            ? "What’s your name?"
            : "How do you identify?"

  const subtitle =
    step === "welcome"
      ? "Find co-riders on your route and plan a shared cab."
      : step === "phone"
        ? isDemoMode()
          ? "Use any Indian mobile number for this demo."
          : "We’ll text you a one-time code."
        : step === "otp"
          ? `Sent to ${maskPhone(activeE164)}${isDemoMode() ? ` · demo code ${DEMO_OTP_CODE}` : ""}`
          : step === "name"
            ? "Choose the name your co-riders will see."
            : "This sets which ride preferences you can use."

  return (
    <div data-step={step} className="sparo-sign-in relative overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface p-6 sm:p-8">
      <div className="relative grid gap-6">
        <div className="grid gap-3">
          <div
            className="flex items-center gap-1.5"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={progressTotal}
            aria-valuenow={progressCurrent}
            aria-label={progressTitle}
            aria-valuetext={`Step ${progressCurrent} of ${progressTotal}`}
          >
            {Array.from({ length: progressTotal }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-[var(--motion-fast)]",
                  i < progressCurrent
                    ? "bg-primary"
                    : "bg-[color-mix(in_srgb,var(--color-border)_80%,var(--color-surface))]",
                )}
                aria-hidden="true"
              />
            ))}
          </div>
          <p className="m-0 text-[0.78rem] font-medium text-muted">
            {progressTitle} · Step {progressCurrent} of {progressTotal}
          </p>
        </div>

        {step === "welcome" && (
          <div className="onboarding-route" aria-hidden="true">
            <span className="onboarding-route-end" />
            <span className="onboarding-route-line" />
            <span className="onboarding-route-car">
              <Icon name="car" size="md" />
            </span>
            <span className="onboarding-route-line" />
            <span className="onboarding-route-end onboarding-route-end-last" />
          </div>
        )}
        <div className="grid gap-1.5">
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="m-0 max-w-[20ch] font-display text-[1.65rem] font-bold tracking-tight text-ink [text-wrap:balance] outline-none sm:text-[1.85rem]"
          >
            {title}
          </h1>
          <p className="m-0 text-[0.95rem] font-normal leading-relaxed text-muted" role={step === "otp" ? "status" : undefined}>
            {subtitle}
          </p>
        </div>

        {session.message && session.message !== OTP_SENT_MESSAGE && (step === "phone" || step === "otp") ? (
          <div className="connect-status">
            <Status
              error
            >
              {session.message}
            </Status>
          </div>
        ) : null}

        {step === "welcome" ? (
          <div className="grid gap-3">
            <Button
              type="button"
              className="!min-h-12 !w-full"
              onClick={() => {
                session.prepareSignIn()
                setFieldError("")
                setStep("phone")
              }}
            >
              Continue
            </Button>
            <a className="onboarding-about" href="/welcome#how-it-works">See how Savari works</a>
          </div>
        ) : null}

        {step === "phone" ? (
          <form
            noValidate
            onSubmit={(e) => void handlePhoneSubmit(e)}
            className="grid gap-5"
          >
            <FormField
              id="onboard-phone"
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
                  id="onboard-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  enterKeyHint="send"
                  maxLength={24}
                  placeholder="9876543210"
                  value={national}
                  disabled={busy !== null}
                  aria-invalid={!!fieldError}
                  aria-describedby="onboard-phone-help"
                  aria-label={`Phone number, country code ${COUNTRY_CODE}`}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                />
              </div>
            </FormField>
            <div className="grid gap-3">
              <Button
                type="submit"
                className="!min-h-12 !w-full !font-medium"
                busy={busy === "phone"}
                disabled={busy !== null}
              >
                {busy === "phone" ? "Sending…" : "Send code"}
              </Button>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="!min-h-12 !w-full !font-medium"
                disabled={busy !== null}
                onClick={() => {
                  setFieldError("")
                  setStep("welcome")
                }}
              >
                Back
              </Button>
            </div>
          </form>
        ) : null}

        {step === "otp" ? (
          <form
            noValidate
            onSubmit={(e) => void handleCodeSubmit(e)}
            className="grid gap-5"
          >
            <FormField
              id="onboard-code"
              label="SMS code"
              hint=""
              error={fieldError}
            >
              <OtpInput
                ref={codeRef}
                id="onboard-code"
                value={code}
                disabled={busy !== null}
                invalid={!!fieldError}
                describedBy={fieldError ? "onboard-code-help" : undefined}
                onChange={(next) => {
                  setCode(next)
                  setFieldError("")
                }}
              />
            </FormField>
            <div className="grid gap-3">
              <Button
                type="submit"
                className="!min-h-12 !w-full !font-medium"
                busy={busy === "code"}
                disabled={busy !== null}
              >
                {busy === "code" ? "Verifying…" : "Verify"}
              </Button>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="!min-h-12 !w-full !font-medium"
                busy={busy === "resend"}
                disabled={busy !== null || resendLeft > 0}
                onClick={() => void handleResendCode()}
              >
                {resendLeft > 0
                  ? `Resend code in ${resendLeft}s`
                  : busy === "resend"
                    ? "Sending…"
                    : "Resend code"}
              </Button>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="!min-h-12 !w-full !font-medium"
                disabled={busy !== null}
                onClick={handleUseDifferentNumber}
              >
                Use a different number
              </Button>
            </div>
          </form>
        ) : null}

        {(step === "name" || step === "gender") && profileReady && session.api && (
          <OnboardingProfile session={session} step={step} setStep={setStep} />
        )}
      </div>
    </div>
  )
}
