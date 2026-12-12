"use client"
import type { MemberPool } from "@costride/shared"
import { Button } from "./ui"
import { EmptyState } from "./workspace-ui"

type FareGateProps = {
  pool: MemberPool
  actorId: string | undefined
  onOpenRoute: () => void
}

/**
 * Next-step guidance on the Fare tab before cab confirmation unlocks money UI.
 */
export function FareGate({ pool, actorId, onOpenRoute }: FareGateProps) {
  const isHost = !!actorId && pool.host_id === actorId
  const solo = pool.riders.length === 1
  const status = pool.status

  if (status === "OPEN" && solo && isHost) {
    return (
      <EmptyState
        icon="wallet"
        title="Ready when you book the cab"
        action={
          <Button type="button" onClick={onOpenRoute}>
            Open Route to claim booking
          </Button>
        }
      >
        Claim booking on the Route tab, enter the cab details, then come back
        here to record the fare.
      </EmptyState>
    )
  }

  if (status === "OPEN") {
    return (
      <EmptyState icon="wallet" title="Waiting for co-riders">
        Fare split opens after someone joins and the group locks in. Your ride
        stays discoverable until then.
      </EmptyState>
    )
  }

  if (status === "LOCKED") {
    return (
      <EmptyState
        icon="wallet"
        title="Claim booking to continue"
        action={
          <Button type="button" onClick={onOpenRoute}>
            Open Route to claim booking
          </Button>
        }
      >
        Someone in the pool must claim booking responsibility, then confirm the
        cab before a fare can be entered.
      </EmptyState>
    )
  }

  if (status === "BOOKING_IN_PROGRESS") {
    return (
      <EmptyState
        icon="wallet"
        title="Confirm the cab first"
        action={
          <Button type="button" onClick={onOpenRoute}>
            Open Route for cab details
          </Button>
        }
      >
        Enter the number plate, vehicle model, and provider on the Route tab,
        then confirm the cab is booked.
      </EmptyState>
    )
  }

  return (
    <EmptyState icon="wallet" title="Fare not open yet">
      Cab confirmation unlocks fare entry for the booking lead.
    </EmptyState>
  )
}
