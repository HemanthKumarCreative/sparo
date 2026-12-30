"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import type { Profile } from "@costride/shared"
import { displayNameSchema } from "../contracts/profiles"
import { createId } from "@/lib/id"
import { genderLabels } from "../lib/profile-labels"
import { errorText } from "../lib/api/errors"
import type { RiderSession } from "../lib/use-rider-session"
import { Button, FormField, Status } from "./ui"

type ProfileStep = "name" | "gender"
type Gender = Profile["gender"]

const genderChoices: { value: Gender; hint?: string }[] = [
  { value: "WOMAN", hint: "Enables women-only rides" },
  { value: "MAN" },
  { value: "OTHER" },
  { value: "UNDISCLOSED" },
]

export function OnboardingProfile({ session, step, setStep }: {
  session: RiderSession
  step: ProfileStep
  setStep: (step: ProfileStep) => void
}) {
  const [displayName, setDisplayName] = useState("")
  const [gender, setGender] = useState<Gender | null>(null)
  const [fieldError, setFieldError] = useState("")
  const [saveError, setSaveError] = useState("")
  const [busy, setBusy] = useState<"save" | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const genderGroupRef = useRef<HTMLDivElement>(null)
  const nameComposing = useRef(false)

  const focusGender = () => {
    const group = genderGroupRef.current
    const target = group?.querySelector<HTMLInputElement>("input:checked") ?? group?.querySelector("input")
    target?.focus()
  }

  useEffect(() => {
    if (step === "name") nameRef.current?.focus()
    else focusGender()
  }, [step])

  const handleGenderChange = (value: Gender) => {
    setGender(value)
    setFieldError("")
    setSaveError("")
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
    if (!gender) {
      setFieldError("Choose an option to continue.")
      focusGender()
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

  return (
    <>
      {saveError && <Status error>{saveError}</Status>}
      {step === "name" ? (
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

      {step === "gender" ? (
        <form
          noValidate
          onSubmit={(e) => void handleGenderSubmit(e)}
          className="grid gap-5"
        >
          <div className="grid gap-2">
            <div
              ref={genderGroupRef}
              className="gender-choices"
              role="radiogroup"
              aria-label="Gender"
              aria-required="true"
              aria-invalid={!!fieldError}
              aria-describedby={fieldError ? "onboard-gender-help" : undefined}
            >
              {genderChoices.map(({ value, hint }) => (
                <label key={value} className="gender-choice">
                  <input
                    type="radio"
                    name="gender"
                    value={value}
                    checked={gender === value}
                    disabled={busy !== null}
                    aria-labelledby={`onboard-gender-${value}`}
                    aria-describedby={hint ? `onboard-gender-${value}-hint` : undefined}
                    onChange={() => handleGenderChange(value)}
                  />
                  <span className="gender-choice-copy">
                    <strong id={`onboard-gender-${value}`}>{genderLabels[value]}</strong>
                    {hint && <span id={`onboard-gender-${value}-hint`}>{hint}</span>}
                  </span>
                </label>
              ))}
            </div>
            {fieldError && (
              <p id="onboard-gender-help" className="field-help" data-error="true" role="alert">
                {fieldError}
              </p>
            )}
          </div>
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
                setFieldError("")
                setSaveError("")
                setStep("name")
              }}
            >
              Back
            </Button>
          </div>
        </form>
      ) : null}
    </>
  )
}
