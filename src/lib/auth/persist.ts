const STORAGE_KEY = "costride.auth.session"

type AuthSessionSnapshot = {
  v: 1
  token: string
  expiresAt: number
}

const canUseStorage = () =>
  typeof window !== "undefined" && typeof localStorage !== "undefined"

export const readAuthSession = (): AuthSessionSnapshot | null => {
  if (!canUseStorage()) return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSessionSnapshot
    if (
      parsed?.v !== 1 ||
      typeof parsed.token !== "string" ||
      !/^[\w-]{43}$/.test(parsed.token) ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now()
    ) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export const writeAuthSession = (input: {
  token: string
  expiresAt: number
}) => {
  if (!canUseStorage()) return
  const snapshot: AuthSessionSnapshot = {
    v: 1,
    token: input.token,
    expiresAt: input.expiresAt,
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    /* Quota / private mode — session still works for this tab. */
  }
}

export const clearAuthSession = () => {
  if (!canUseStorage()) return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
