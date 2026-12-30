"use client"
import { useEffect, useState, type ReactNode } from "react"
import { Button, Status } from "./ui"

const slowAfterMs = 12_000

const handleReload = () => window.location.reload()

/** Fallback for lazily loaded screens. A late load still replaces it. */
export const ScreenLoading = ({ children }: { children: ReactNode }) => {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfterMs)
    return () => clearTimeout(timer)
  }, [])
  return (
    <>
      {children}
      {slow && (
        <div className="screen-loading-slow">
          <Status>This screen is taking longer than usual to open. Check your connection, then try again.</Status>
          <Button type="button" emphasis="outline" onClick={handleReload}>Reload</Button>
        </div>
      )}
    </>
  )
}
