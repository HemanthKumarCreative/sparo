import type { MyProfile } from "@costride/shared"
import { DEMO_TOKEN, isDemoMode } from "./mode"

const STORAGE_KEY = "sparo.demo.session"

type DemoSessionSnapshot = {
  v: 1
  phone: string
  token: string
  expiresAt: number
  profile: MyProfile
}

const canUseStorage = () =>
  typeof window !== "undefined" && typeof sessionStorage !== "undefined"

export const readDemoSession = (): DemoSessionSnapshot | null => {
  if (!isDemoMode() || !canUseStorage()) return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DemoSessionSnapshot
    if (
      parsed?.v !== 1 ||
      parsed.token !== DEMO_TOKEN ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now() ||
      !parsed.profile?.id
    ) {
      sessionStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    sessionStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export const writeDemoSession = (input: {
  phone: string
  token: string
  expiresAt: number
  profile: MyProfile
}) => {
  if (!isDemoMode() || !canUseStorage()) return
  const snapshot: DemoSessionSnapshot = {
    v: 1,
    phone: input.phone,
    token: input.token,
    expiresAt: input.expiresAt,
    profile: input.profile,
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    /* Quota / private mode — demo still works for this tab session. */
  }
}

export const clearDemoSession = () => {
  if (!canUseStorage()) return
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
