"use client"
import type { MemberPool } from "@costride/shared"
import { Button } from "./ui"
import { EmptyState } from "./workspace-ui"

type FareGateProps = {
  pool: MemberPool
  actorId: string | undefined
  onOpenOverview: () => void
}

/**
 * Next-step guidance on the Fare tab before cab confirmation unlocks money UI.
 */
export function FareGate({ pool, actorId, onOpenOverview }: FareGateProps) {
  const isHost = !!actorId && pool.host_id === actorId
  const solo = pool.riders.length === 1
  const status = pool.status

  if (status === "OPEN" && solo && isHost) {
    return (
      <EmptyState
        icon="wallet"
        title="Claim booking first"
        action={
          <Button type="button" onClick={onOpenOverview}>
            Go to Overview
          </Button>
        }
      >
        Claim booking and enter cab details, then come back to record the fare.
      </EmptyState>
    )
  }

  if (status === "OPEN") {
    return (
      <EmptyState icon="wallet" title="Waiting for co-riders">
        Fare opens after someone joins and the group locks in.
      </EmptyState>
    )
  }

  if (status === "LOCKED") {
    return (
      <EmptyState
        icon="wallet"
        title="Claim booking first"
        action={
          <Button type="button" onClick={onOpenOverview}>
            Go to Overview
          </Button>
        }
      >
        Someone must claim booking and confirm the cab before fare entry.
      </EmptyState>
    )
  }

  if (status === "BOOKING_IN_PROGRESS") {
    return (
      <EmptyState
        icon="wallet"
        title="Confirm the cab first"
        action={
          <Button type="button" onClick={onOpenOverview}>
            Go to Overview
          </Button>
        }
      >
        Add plate, model, and provider on Overview, then return here.
      </EmptyState>
    )
  }

  return (
    <EmptyState icon="wallet" title="Fare not open yet">
      Cab confirmation unlocks fare entry.
    </EmptyState>
  )
}
