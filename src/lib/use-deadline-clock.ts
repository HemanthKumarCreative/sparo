"use client"

import { useEffect, useReducer } from "react"

/** These screens show statuses, not a running countdown. Repaint on a boundary. */
export function useDeadlineClock(active: boolean, deadlines: readonly number[]) {
  const [, refresh] = useReducer((value: number) => value + 1, 0)
  const now = Date.now()
  let next = Infinity
  for (const deadline of deadlines) {
    if (deadline > now && deadline < next) next = deadline
  }

  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout> | undefined
    function schedule() {
      if (!Number.isFinite(next)) return
      const remaining = next - Date.now()
      if (remaining <= 0) refresh()
      else timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647))
    }
    function resume() {
      if (!document.hidden) refresh()
    }
    schedule()
    document.addEventListener("visibilitychange", resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", resume)
    }
  }, [active, next])
  return now
}
