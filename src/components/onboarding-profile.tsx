"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import type { Profile } from "@costride/shared"
import { displayNameSchema } from "../contracts/profiles"
import { createId } from "@/lib/id"
import { genderLabels } from "../lib/profile-labels"
import { errorText } from "../lib/api/errors"
import type { RiderSession } from "../lib/use-rider-session"
import { Button, FormField, Status } from "./ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"

type ProfileStep = "name" | "gender"

export function OnboardingProfile({ session, step, setStep }: {
  session: RiderSession
  step: ProfileStep
  setStep: (step: ProfileStep) => void
}) {
  const [displayName, setDisplayName] = useState("")
  const [gender, setGender] = useState<Profile["gender"]>("UNDISCLOSED")
  const [fieldError, setFieldError] = useState("")
  const [saveError, setSaveError] = useState("")
  const [busy, setBusy] = useState<"save" | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const genderTriggerRef = useRef<HTMLButtonElement>(null)
  const nameComposing = useRef(false)

  useEffect(() => {
    if (step === "name") nameRef.current?.focus()
    else genderTriggerRef.current?.focus()
  }, [step])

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
    </>
  )
}
