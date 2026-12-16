"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  displayNameSchema,
  phoneE164Schema,
  type Profile,
} from "@costride/shared"
import { createId } from "@/lib/id"
import { cn } from "@/lib/utils"
import { needsOnboarding } from "../lib/onboarding"
import { genderLabels } from "../lib/profile-labels"
import type { useRiderSession } from "../lib/use-rider-session"
import { DEMO_OTP_CODE, isDemoMode } from "../lib/demo/mode"
import { errorText } from "../lib/api"
import { BRAND_NAME } from "./brand"
import { Button, FormField, Status } from "./ui"
import { Icon } from "./workspace-ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"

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

const stepIndex = (step: Step) => {
  switch (step) {
    case "welcome":
      return 0
    case "phone":
      return 1
    case "otp":
      return 2
    case "name":
      return 3
    case "gender":
      return 4
  }
}

/** Auth path is 3 steps; first-time profile path expands to 5. */
const progressFor = (step: Step, profilePhase: boolean) => {
  const index = stepIndex(step)
  if (profilePhase || step === "name" || step === "gender") {
    return { current: index + 1, total: 5 }
  }
  return { current: index + 1, total: 3 }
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
  const [displayName, setDisplayName] = useState("")
  const [gender, setGender] = useState<Profile["gender"]>("UNDISCLOSED")
  const [fieldError, setFieldError] = useState("")
  const [saveError, setSaveError] = useState("")
  const [busy, setBusy] = useState<"phone" | "code" | "save" | "resend" | null>(
    null,
  )
  const [resendAt, setResendAt] = useState(0)
  const [resendLeft, setResendLeft] = useState(0)

  const titleRef = useRef<HTMLHeadingElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const genderTriggerRef = useRef<HTMLButtonElement>(null)
  const nameComposing = useRef(false)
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
    if (resendAt <= 0) {
      setResendLeft(0)
      return
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setResendLeft(left)
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [resendAt])

  useEffect(() => {
    if (step === "welcome") titleRef.current?.focus()
    else if (step === "otp") codeRef.current?.focus()
    else if (step === "phone") phoneRef.current?.focus()
    else if (step === "name") nameRef.current?.focus()
    else if (step === "gender") genderTriggerRef.current?.focus()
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
      setResendAt(Date.now() + RESEND_COOLDOWN_MS)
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
      // Step advances via effect once profile is ready / needs onboarding.
    } finally {
      setBusy(null)
    }
  }

  const handleResendCode = async () => {
    if (busy || resendLeft > 0) return
    const parsed = phoneE164Schema.safeParse(activeE164)
    if (!parsed.success) {
      setFieldError("Enter a valid phone number.")
      return
    }
    setFieldError("")
    setBusy("resend")
    try {
      await session.requestOtp(parsed.data)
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

  const handleNameContinue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (nameComposing.current) return
    const parsed = displayNameSchema.safeParse(displayName)
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a display name.")
      nameRef.current?.focus()
      return
    }
    setDisplayName(parsed.data)
    setFieldError("")
    setSaveError("")
    setStep("gender")
  }

  const handleGenderSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!session.profile || session.state !== "ready" || busy) return
    const parsed = displayNameSchema.safeParse(displayName)
    if (!parsed.success) {
      setStep("name")
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a display name.")
      return
    }
    setSaveError("")
    setBusy("save")
    const controller = new AbortController()
    try {
      const updated = await session.api.save(
        {
          expectedVersion: session.profile.profile_version,
          displayName: parsed.data,
          gender,
        },
        createId(),
        controller.signal,
      )
      session.publish(updated)
    } catch (error) {
      session.fail(error)
      setSaveError(errorText(error))
    } finally {
      setBusy(null)
    }
  }

  const { current: progressCurrent, total: progressTotal } = progressFor(
    step,
    profileReady,
  )

  const title =
    step === "welcome"
      ? `Welcome to ${BRAND_NAME}`
      : step === "phone"
        ? "Your phone number"
        : step === "otp"
          ? "Enter your code"
          : step === "name"
            ? "What should co-riders call you?"
            : "How do you identify?"

  const subtitle =
    step === "welcome"
      ? "Plan a route, review compatible rides and coordinate a shared cab."
      : step === "phone"
        ? isDemoMode()
          ? "Demo mode — any Indian mobile works."
          : "We’ll text you a one-time code."
        : step === "otp"
          ? `Sent to ${maskPhone(activeE164)}${isDemoMode() ? ` · demo code ${DEMO_OTP_CODE}` : ""}`
          : step === "name"
            ? "Shown to people sharing your ride."
            : "Used only for women-only ride preferences."

  return (
    <div className="sparo-sign-in relative overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface p-6 sm:p-8">
      <div className="relative grid gap-6">
        <div className="grid gap-3">
          <div
            className="flex items-center gap-1.5"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={progressTotal}
            aria-valuenow={progressCurrent}
            aria-label={`Step ${progressCurrent} of ${progressTotal}`}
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
            Step {progressCurrent} of {progressTotal}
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
          <p className="m-0 text-[0.95rem] font-normal leading-relaxed text-muted">
            {subtitle}
          </p>
        </div>

        {session.message && (step === "phone" || step === "otp") ? (
          <div className="connect-status">
            <Status
              error={session.state === "error" || session.state === "expired"}
            >
              {session.message}
            </Status>
          </div>
        ) : null}

        {saveError ? (
          <Status error>{saveError}</Status>
        ) : null}

        {step === "welcome" ? (
          <div className="grid gap-3">
            <Button
              type="button"
              className="!min-h-12 !w-full"
              onClick={() => {
                setFieldError("")
                setStep("phone")
              }}
            >
              Continue
            </Button>
            <a className="onboarding-about" href="/welcome#how-it-works">See how Sparo works</a>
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
              hint="Digits from your text message"
              error={fieldError}
            >
              <input
                ref={codeRef}
                id="onboard-code"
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
                aria-describedby="onboard-code-help"
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 8))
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

        {step === "name" && profileReady ? (
          <form
            noValidate
            onSubmit={handleNameContinue}
            className="grid gap-5"
          >
            <FormField
              id="onboard-display-name"
              label="Display name"
              hint=""
              error={fieldError}
            >
              <input
                ref={nameRef}
                id="onboard-display-name"
                name="displayName"
                type="text"
                autoComplete="nickname"
                maxLength={128}
                className="sparo-field-input"
                value={displayName}
                disabled={busy !== null}
                aria-invalid={!!fieldError}
                aria-describedby={
                  fieldError ? "onboard-display-name-help" : undefined
                }
                onCompositionStart={() => {
                  nameComposing.current = true
                }}
                onCompositionEnd={() => {
                  nameComposing.current = false
                }}
                onChange={(e) => {
                  setDisplayName(e.target.value)
                  setFieldError("")
                }}
              />
            </FormField>
            <Button
              type="submit"
              className="!min-h-12 !w-full !font-medium"
              disabled={busy !== null}
            >
              Continue
            </Button>
          </form>
        ) : null}

        {step === "gender" && profileReady ? (
          <form
            noValidate
            onSubmit={(e) => void handleGenderSubmit(e)}
            className="grid gap-5"
          >
            <FormField id="onboard-gender" label="Gender" hint="">
              <Select
                value={gender}
                disabled={busy !== null}
                onValueChange={(value) => {
                  setGender(value as Profile["gender"])
                  setSaveError("")
                }}
              >
                <SelectTrigger id="onboard-gender" ref={genderTriggerRef}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(genderLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <div className="grid gap-3">
              <Button
                type="submit"
                className="!min-h-12 !w-full !font-medium"
                busy={busy === "save"}
                disabled={busy !== null}
              >
                {busy === "save" ? "Saving…" : "Get started"}
              </Button>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="!min-h-12 !w-full !font-medium"
                disabled={busy !== null}
                onClick={() => {
                  setSaveError("")
                  setStep("name")
                }}
              >
                Back
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  )
}
