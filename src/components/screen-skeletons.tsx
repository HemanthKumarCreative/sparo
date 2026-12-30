"use client"
import { createContext, useContext, type ReactNode } from "react"
import type { MemberPool } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import { cn } from "@/lib/utils"
import { hasCityOverview } from "../lib/map-overview"
import { isDemoMode } from "../lib/demo/mode"
import { BrandMark, BRAND_NAME } from "./brand"
import { Icon, type IconName } from "./icon"
import { ShadcnButton } from "./ui/button"
import {
  Loading,
  MapSkeleton,
  SkeletonButton,
  SkeletonCopy,
  SkeletonField,
  SkeletonFill,
  SkeletonIconButton,
  SkeletonText,
} from "./ui/skeleton"

/* Each skeleton reuses the markup and classes of the screen it stands in for. */

const MapConfigContext = createContext<MapConfig | null>(null)
/** Lets lazily loaded fallbacks, which take no props, match the map layout. */
export const SkeletonMapProvider = MapConfigContext.Provider

type RideLayout = { pool: MemberPool; riderId: string | undefined }
const RideLayoutContext = createContext<RideLayout | null>(null)
export const SkeletonRideProvider = RideLayoutContext.Provider

const samplePickup = "MG Road Metro Station, Bengaluru"
const sampleDrop = "Kempegowda International Airport"
const sampleCredit = "© OpenStreetMap contributors"

const Chip = ({ className, children }: { className: string; children: string }) => (
  <span className={cn(className, "skeleton-solid")}><SkeletonFill>{children}</SkeletonFill></span>
)

const DisclosureSkeleton = ({ title, className }: { title: string; className?: string }) => (
  <details className={cn("disclosure", className)}>
    <summary tabIndex={-1}>
      <span className="disclosure-title"><SkeletonText>{title}</SkeletonText></span>
      <Icon name="chevronDown" size="sm" className="disclosure-chevron" />
    </summary>
  </details>
)

const SectionHead = ({ title, meta, chip }: { title: string; meta?: string; chip?: ReactNode }) => (
  <header className="overview-section-head">
    <div className="overview-section-copy">
      <h3><SkeletonText>{title}</SkeletonText></h3>
      {meta && <p className="overview-section-meta"><SkeletonText>{meta}</SkeletonText></p>}
    </div>
    {chip}
  </header>
)

const RouteSkeleton = ({ from = samplePickup, to = sampleDrop }: { from?: string; to?: string }) => (
  <div className="ride-pin-route ride-pin-route--compact">
    {([["pickup", "From", from], ["drop", "To", to]] as const).map(([kind, label, value]) => (
      <div key={kind} className="ride-pin-row">
        <span className={`ride-pin ride-pin--${kind}`} />
        <p className="ride-pin-text">
          <span className="ride-pin-label"><SkeletonCopy>{label}</SkeletonCopy></span>
          <span className="ride-pin-value"><SkeletonText>{value}</SkeletonText></span>
        </p>
      </div>
    ))}
  </div>
)

/* ---------- Plan a ride ---------- */

export const AddressLinesSkeleton = () => (
  <>
    <p className="location-pin-title"><SkeletonText>MG Road Metro Station</SkeletonText></p>
    <p className="location-pin-meta"><SkeletonText>Ashok Nagar, Bengaluru, Karnataka</SkeletonText></p>
  </>
)

export const CreditSkeleton = () => (
  <div className="map-credit" aria-hidden="true"><p><SkeletonText>{sampleCredit}</SkeletonText></p></div>
)

export const LocationSkeleton = ({ config }: { config: MapConfig | null }) => (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="order-2 flex min-h-0 flex-1 flex-col">
      <div className="location-sheet" data-without-map={!config || undefined}>
        <div className="location-compose">
          <div className="location-search-region">
            <div className="place-combobox field" data-kind="drop">
              <div className="place-input-group" data-kind="drop">
                <span className="place-leading"><Icon name="search" size="md" /></span>
                <span className="skeleton-search"><SkeletonText>Where do you want to go?</SkeletonText></span>
              </div>
            </div>
            <p className="stop-hint"><SkeletonText>Search a place, or move the map.</SkeletonText></p>
          </div>
          <div className="location-map-region">
            <div className="location-map-shell">
              {config ? (
                <div className="map-section">
                  <div className="map-frame">
                    <MapSkeleton />
                    {hasCityOverview(config) && <div className="skeleton-overview" />}
                    <div className="centre-pin" data-kind="drop" data-unset>
                      <span className="centre-pin-label"><SkeletonCopy>Set destination</SkeletonCopy></span>
                      <span className="centre-pin-stem" />
                      <span className="centre-pin-head"><span className="centre-pin-dot" /></span>
                    </div>
                    <div className="map-controls map-controls-zoom">
                      <SkeletonIconButton className="map-control-btn"><Icon name="plus" size="md" /></SkeletonIconButton>
                      <SkeletonIconButton className="map-control-btn"><Icon name="minus" size="md" /></SkeletonIconButton>
                    </div>
                    <div className="map-controls map-controls-actions">
                      <SkeletonIconButton className="map-control-btn map-control-centre"><Icon name="pin" size="md" /></SkeletonIconButton>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="map-fallback"><SkeletonText>The map is unavailable. Search for a place.</SkeletonText></p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
)

const plannerShell = "trip-locating-shell flex min-h-0 flex-1 flex-col"

export const PlannerSkeleton = ({ label = "Loading your private trip draft…" }: { label?: string }) => (
  <Loading label={label} className={plannerShell} data-step="drop">
    <LocationSkeleton config={useContext(MapConfigContext)} />
  </Loading>
)

export const RouteEstimateSkeleton = () => (
  <p role="status">
    <span className="sr-only">Checking the driving route…</span>
    <SkeletonText>12.4 km · about 32 min without traffic</SkeletonText>
  </p>
)

export const RouteStepSkeleton = () => {
  const config = useContext(MapConfigContext)
  const chips = (
    <div className="route-place-chips">
      {([["pickup", "Pickup", samplePickup], ["drop", "Destination", sampleDrop]] as const).map(([kind, title, label]) => (
        <SkeletonIconButton key={kind} className="route-place-chip" data-kind={kind}>
          <span className="route-place-mark" data-kind={kind} />
          <span className="route-place-copy">
            <span className="route-place-title"><SkeletonCopy>{title}</SkeletonCopy></span>
            <span className="route-place-label"><SkeletonText>{label}</SkeletonText></span>
          </span>
          <Icon name="pencil" size="sm" />
        </SkeletonIconButton>
      ))}
    </div>
  )
  return (
    <Loading label="Loading ride details…" className="trip-review trip-review--asks">
      {config ? (
        <div className="trip-review-map">
          {chips}
          <div className="map-frame"><MapSkeleton /></div>
        </div>
      ) : (
        <section className="route-no-map">
          {chips}
          <p className="field-help"><SkeletonText>Map unavailable. Select either stop to change it.</SkeletonText></p>
        </section>
      )}
      <CreditSkeleton />
      <div className="ride-summary">
        <div className="route-estimate"><RouteEstimateSkeleton /></div>
        <ul className="ride-summary-list">
          {[["Leaving", "In 10 min"], ["Seats", "Just me"], ["Luggage", "No bags"], ["Co-riders", "Anyone"]].map(([name, value]) => (
            <li key={name}>
              <div className="ride-summary-row">
                <span><SkeletonCopy>{name}</SkeletonCopy></span>
                <strong><SkeletonText>{value}</SkeletonText></strong>
                <Icon name="pencil" size="sm" />
              </div>
            </li>
          ))}
        </ul>
        <SkeletonButton className="ride-summary-action" label="Continue planning" />
      </div>
    </Loading>
  )
}

export const MatchesSkeleton = ({ label }: { label: string }) => (
  <Loading label={label} className="live-matches-summary">
    <p className="live-matches-count max-md:sr-only"><SkeletonText>1 compatible ride</SkeletonText></p>
    <ul className="match-card-list">
      <li className="match-result-card">
        <div className="match-result-top">
          <Chip className="match-fit-badge">90% fit</Chip>
          <span className="match-result-rank" />
        </div>
        <p className="match-result-when">
          <SkeletonText>Pickup Today, 10:30 am</SkeletonText>
          <span><SkeletonText>Asia/Kolkata · Same departure time</SkeletonText></span>
        </p>
        <dl className="match-result-stats">
          {[["Added drive", "+5 min"], ["Your distance", "12.4 km"], ["Seats free", "2"]].map(([term, value]) => (
            <div key={term}>
              <dt><SkeletonCopy>{term}</SkeletonCopy></dt>
              <dd><SkeletonText>{value}</SkeletonText></dd>
            </div>
          ))}
        </dl>
        <p className="field-help"><SkeletonText>1 co-rider account · 2 luggage units free</SkeletonText></p>
        <div className="match-result-actions">
          <SkeletonButton emphasis="outline" label="View details" />
          <SkeletonButton label="Request to join" />
        </div>
      </li>
      <li className="match-result-card match-result-card--create">
        <h4><SkeletonText>Prefer to host?</SkeletonText></h4>
        <p className="field-help"><SkeletonText>Invite requests for up to 30 minutes. You decide who joins.</SkeletonText></p>
        <SkeletonButton emphasis="outline" label="Create your own ride" />
      </li>
    </ul>
    <DisclosureSkeleton title="How ride fit works" className="fit-help" />
  </Loading>
)

/* ---------- My rides ---------- */

const RidesListBody = () => (
  <section className="my-rides-section">
    <div className="my-rides-section-head">
      <h2 className="my-rides-section-title">
        <SkeletonText>Active rides</SkeletonText>
        <Chip className="my-rides-count">2</Chip>
      </h2>
    </div>
    <ul className="ride-card-list">
      {[[samplePickup, sampleDrop], ["Indiranagar, Bengaluru", "Electronic City Phase 1"]].map(([from, to]) => (
        <li key={from}>
          <div className="ride-card">
            <div className="ride-card-top">
              <Chip className="ride-card-status">Waiting for co-riders</Chip>
              <span className="ride-card-affordance" />
            </div>
            <RouteSkeleton from={from} to={to} />
            <div className="ride-card-facts">
              <span className="ride-card-fact ride-card-fact--when"><SkeletonText>Leaves Today, 10:30 am</SkeletonText></span>
              <span className="ride-card-fact"><SkeletonText>2 riders</SkeletonText></span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  </section>
)

export const RidesListSkeleton = () => (
  <Loading label="Checking your rides…"><RidesListBody /></Loading>
)

const RidesBody = () => (
  <div className="my-rides my-rides--list">
    <div className="my-rides-heading">
      <div className="rider-page-title"><SkeletonCopy>My rides</SkeletonCopy></div>
      <SkeletonIconButton emphasis="ghost" className="ride-detail-icon-btn"><Icon name="refresh" /></SkeletonIconButton>
    </div>
    <div className="my-rides-scroll">
      <div className="my-rides-stack"><RidesListBody /></div>
    </div>
  </div>
)

export const RidesSkeleton = () => <Loading label="Checking your rides…"><RidesBody /></Loading>

export const ScheduleMatchesSkeleton = () => (
  <Loading as="ul" label="Loading scheduled matches…" className="request-list">
    <li className="match-card">
      <strong><SkeletonText>90% fit · 5 min extra</SkeletonText></strong>
      <p><SkeletonText>Pickup 30 Dec 2026, 10:30 am</SkeletonText></p>
      <details className="schedule-match-details">
        <summary tabIndex={-1}><SkeletonText>Route and availability</SkeletonText></summary>
      </details>
      <SkeletonButton label="Reconfirm before proposing" />
    </li>
  </Loading>
)

export const ScheduleReviewSkeleton = () => (
  <Loading label="Loading proposal…" className="activation-review">
    <h4><SkeletonText>Shared activation review</SkeletonText></h4>
    {["Your pins: MG Road → Airport", "Stops: PICKUP (you) → DROP (you)", "Added about 5 minutes. Quote: unavailable.", "Acceptances 1/2"].map(line => (
      <p key={line}><SkeletonText>{line}</SkeletonText></p>
    ))}
  </Loading>
)

export const ScheduleSkeleton = () => (
  <Loading as="section" label="Loading schedule…" className="schedule-manage">
    <div className="panel-header-row">
      <h2><SkeletonCopy>Manage scheduled trip</SkeletonCopy></h2>
      <SkeletonButton emphasis="outline" label="Close" />
    </div>
    <div className="schedule-overview">
      <Chip className="ride-card-status">Open</Chip>
      <strong><SkeletonText>{`${samplePickup} → ${sampleDrop}`}</SkeletonText></strong>
      <span><SkeletonText>30 Dec, 10:30 am – 11:00 am</SkeletonText></span>
    </div>
    <div className="schedule-options">
      <div className="action-row">
        <SkeletonButton emphasis="outline" label="Edit schedule" />
        <SkeletonButton label="Reconfirm readiness" />
        <SkeletonButton emphasis="outline" label="Refresh matches" />
      </div>
      <h3><SkeletonText>Compatible scheduled matches</SkeletonText></h3>
      <ScheduleMatchesSkeleton />
    </div>
  </Loading>
)

export const InviteSkeleton = ({ request }: { request: boolean }) => (
  <Loading label="Loading link details…">
    <p><SkeletonText>{request ? "Status: pending." : "About 2 riders · coarse departure window only."}</SkeletonText></p>
    <p><SkeletonText>{request
      ? "Open My rides to follow this request or respond if you are hosting."
      : "Plan your own trip with matching pins, then search or open My rides to continue membership."}</SkeletonText></p>
  </Loading>
)

/* ---------- Ride detail ---------- */

export type BookingShape = "claim" | "form" | "waiting" | "cab"

export const bookingShape = (pool: MemberPool, riderId: string | undefined): BookingShape => {
  if (pool.status === "CAB_CONFIRMED") return "cab"
  if (pool.status === "BOOKING_IN_PROGRESS") return pool.booker_id === riderId ? "form" : "waiting"
  return "claim"
}

const BookingBody = ({ shape }: { shape: BookingShape }) => {
  if (shape === "cab") return (
    <>
      <SectionHead title="Your cab" chip={<Chip className="overview-chip booking-lead-chip">Booked by you</Chip>} />
      <dl className="booking-cab-summary">
        {[["Number plate", "KA01AB1234"], ["Vehicle model", "Swift Dzire"], ["Provider", "Uber"]].map(([term, value]) => (
          <div key={term}>
            <dt><SkeletonCopy>{term}</SkeletonCopy></dt>
            <dd><SkeletonText>{value}</SkeletonText></dd>
          </div>
        ))}
      </dl>
    </>
  )
  if (shape === "form") return (
    <>
      <SectionHead title="Enter cab details" meta="Book outside Savari, then share the cab details here." />
      <div className="cab-form">
        {["Number plate", "Vehicle model", "Provider / service"].map(label => <SkeletonField key={label} label={label} />)}
        <SkeletonButton className="booking-panel-cta" label="Confirm cab booked" />
      </div>
    </>
  )
  if (shape === "waiting") return (
    <SectionHead title="Cab booking" meta="Waiting for the booking lead" chip={<Chip className="overview-chip booking-lead-chip">Lead · Co-rider</Chip>} />
  )
  return (
    <>
      <SectionHead title="Cab booking" meta="Choose who will book the cab outside Savari." />
      <SkeletonButton className="booking-panel-cta" label="I’ll book the cab" />
    </>
  )
}

export const BookingSkeleton = ({ shape }: { shape: BookingShape }) => (
  <Loading as="section" label="Loading booking details…" className="overview-section booking-panel">
    <BookingBody shape={shape} />
  </Loading>
)

const InboxBody = ({ history }: { history: boolean }) => history
  ? <DisclosureSkeleton className="join-history" title="Accepted requests (1)" />
  : (
    <div className="empty-state">
      <span className="empty-symbol skeleton-solid" />
      <h3><SkeletonText>No join requests yet</SkeletonText></h3>
      <p><SkeletonText>When someone asks to join, review their route impact here before you accept.</SkeletonText></p>
      <SkeletonButton emphasis="outline" label="Check again" />
    </div>
  )

export const InboxSkeleton = ({ history }: { history: boolean }) => (
  <Loading as="section" label="Loading join requests…" className="join-inbox overview-section" data-history-only={history || undefined}>
    <InboxBody history={history} />
  </Loading>
)

export const FareSkeleton = ({ entering, riders }: { entering: boolean; riders: number }) => (
  <Loading as="section" label="Loading fare details…" className="fare-panel">
    {entering ? (
      <section className="overview-section fare-submit">
        <SectionHead title="Enter the total fare" meta="Co-riders will review their shares." />
        <div className="fare-submit-fields">
          <SkeletonField label="Cab fare (₹)" />
          <SkeletonField label="Quote type" />
          <p className="field-help"><SkeletonText>Use Final when ready to settle.</SkeletonText></p>
        </div>
        <DisclosureSkeleton className="fare-extras" title="Optional charges & receipt" />
        <SkeletonButton label="Submit fare" />
      </section>
    ) : (
      <section className="overview-section fare-current">
        <SectionHead title="Current fare" meta="Estimate · Revision 1" chip={<Chip className="overview-status-badge">Pending</Chip>} />
        <div className="fare-summary">
          <div className="fare-total-row">
            <p className="fare-total">
              <span><SkeletonCopy>Total</SkeletonCopy></span>
              <strong><SkeletonText>₹600.00</SkeletonText></strong>
            </p>
          </div>
        </div>
        <div className="fare-block">
          <h4><SkeletonCopy>Split</SkeletonCopy></h4>
          <ul className="fare-allocations">
            {Array.from({ length: Math.max(1, riders) }, (_, index) => (
              <li key={index}>
                <span><SkeletonText>Co-rider</SkeletonText><small><SkeletonText>Waiting</SkeletonText></small></span>
                <b><SkeletonText>₹300.00</SkeletonText></b>
              </li>
            ))}
          </ul>
        </div>
      </section>
    )}
  </Loading>
)

export const SettlementSkeleton = () => (
  <Loading as="section" label="Loading settlement details…" className="overview-section settlement-panel">
    <SectionHead title="Settle up" meta="UPI attestations between riders — not bank verification." />
    <p className="field-help"><SkeletonText>No reimbursements to review yet.</SkeletonText></p>
  </Loading>
)

export const TravelSkeleton = () => (
  <Loading as="section" label="Loading journey progress…" className="travel-controls">
    <h3><SkeletonText>Journey progress</SkeletonText></h3>
    <p className="field-help">
      <SkeletonText>Required check-ins open as a bottom sheet. Answer Yes or Not yet to continue — the ride status only updates after you confirm.</SkeletonText>
    </p>
    <SkeletonButton label="Answer: cab arrived?" />
  </Loading>
)

export const ChatSkeleton = () => (
  <Loading as="ul" label="Loading room…" className="live-room-feed skeleton-chat">
    {[[false, "Are you near the pickup?"], [true, "Yes, two minutes away"], [false, "I’ll wait by the main gate"], [true, "See you there"]].map(([own, text]) => (
      <li key={String(text)} className="live-room-bubble" data-own={own}>
        <p className="live-room-bubble-text"><SkeletonText>{String(text)}</SkeletonText></p>
        <time className="live-room-bubble-time"><SkeletonText>10:30 am</SkeletonText></time>
      </li>
    ))}
  </Loading>
)

export const RideSkeleton = () => {
  const layout = useContext(RideLayoutContext)
  const pool = layout?.pool
  const riderId = layout?.riderId
  const status = pool?.status ?? "OPEN"
  const riders = pool?.riders.length ?? 1
  const current = !pool || pool.plan_state === "CURRENT"
  const soloHost = status === "OPEN" && riders === 1 && (!pool || pool.host_id === riderId)
  const hasRequests = status === "OPEN" || status === "LOCKED"
  const hasBooking = current && (soloHost || ["LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED"].includes(status))
  const hasChat = ["OPEN", "LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED", "IN_TRANSIT"].includes(status)
  const leg = pool?.riders.find(rider => rider.riderId === riderId) ?? pool?.riders[0]
  const tabs: [string, IconName][] = [["Overview", "rides"], ["Route", "route"], ...(hasChat ? [["Chat", "chat"] as [string, IconName]] : []), ["Fare", "wallet"]]
  const summary = (
    <section className="overview-section overview-section--status">
      <RouteSkeleton from={leg?.pickup.label} to={leg?.drop.label} />
      {status === "OPEN" && <p className="overview-section-meta"><SkeletonText>Listing closes Today, 10:30 am</SkeletonText></p>}
      <DisclosureSkeleton className="ride-breakdown" title="Trip details · 1 rider" />
    </section>
  )
  return (
    <Loading as="section" label="Loading ride…" className="ride-detail">
      <div className="ride-detail-scroll">
        <div className="ride-detail-top">
          <header className="ride-detail-toolbar">
            <SkeletonIconButton emphasis="ghost" className="ride-detail-icon-btn"><Icon name="arrowLeft" /></SkeletonIconButton>
            <div className="ride-detail-toolbar-copy">
              <h2 className="ride-detail-status"><SkeletonText>Waiting for co-riders</SkeletonText></h2>
              <p className="ride-detail-meta"><SkeletonText>Pickup Today, 10:30 am</SkeletonText></p>
            </div>
            <SkeletonIconButton emphasis="ghost" className="ride-detail-icon-btn"><Icon name="refresh" /></SkeletonIconButton>
          </header>
        </div>
        <div className="ride-workspace" data-active-panel="overview">
          <footer className="ride-detail-footer">
            <div className="ride-workspace-nav">
              {tabs.map(([label, icon], index) => (
                <button key={label} type="button" tabIndex={-1} className="ride-workspace-tab" aria-selected={index === 0}>
                  <Icon name={icon} />
                  <span><SkeletonCopy>{label}</SkeletonCopy></span>
                </button>
              ))}
            </div>
          </footer>
          <div className="ride-workspace-panels">
            <section className="ride-workspace-panel">
              <div className="ride-overview-view">
                {hasRequests && (
                  <section className="join-inbox overview-section" data-history-only={riders > 1 || undefined}>
                    <InboxBody history={riders > 1} />
                  </section>
                )}
                {soloHost && summary}
                {hasBooking && (
                  <section className="overview-section booking-panel">
                    <BookingBody shape={pool ? bookingShape(pool, riderId) : "claim"} />
                  </section>
                )}
                {!soloHost && summary}
                {riders > 1 && <DisclosureSkeleton className="ride-help" title="Safety and reporting" />}
              </div>
            </section>
          </div>
        </div>
      </div>
    </Loading>
  )
}

/* ---------- Profile ---------- */

export const ProfileSkeleton = () => (
  <Loading label="Loading profile…" className="profile-page">
    <header className="rider-page-heading">
      <p className="eyebrow"><SkeletonCopy>Account</SkeletonCopy></p>
      <div className="rider-page-title"><SkeletonCopy>Your profile</SkeletonCopy></div>
    </header>
    <div className="profile-layout">
      <section className="profile-editor surface">
        <div className="profile-identity">
          <span className="avatar avatar-large skeleton-solid" />
          <div>
            <h2><SkeletonCopy>Personal details</SkeletonCopy></h2>
            <p><SkeletonCopy>How co-riders see you</SkeletonCopy></p>
          </div>
        </div>
        <SkeletonField label="Display name" />
        <SkeletonField label="Gender" />
        <div className="actions save-actions"><SkeletonButton label="Save profile" /></div>
      </section>
      <div className="profile-settings">
        {["Trust summary", "Blocked riders", "Privacy & account deletion"].map(title => <DisclosureSkeleton key={title} title={title} />)}
      </div>
    </div>
    <div className="session-actions"><SkeletonButton emphasis="ghost" label="Sign out" /></div>
  </Loading>
)

export const OnboardingProfileSkeleton = () => (
  <Loading label="Loading profile…" className="grid gap-5">
    <SkeletonField label="Display name" className="sparo-field-input" />
    <SkeletonButton className="!min-h-12 !w-full !font-medium" />
  </Loading>
)

export const TrustSkeleton = () => (
  <Loading as="dl" label="Loading trust summary…" className="trust-stats">
    {[["Rider status", "New rider"], ["Completed trips", "00"], ["Trust score", "100"], ["History", "Available"]].map(([term, value]) => (
      <div key={term}>
        <dt><SkeletonCopy>{term}</SkeletonCopy></dt>
        <dd><SkeletonText>{value}</SkeletonText></dd>
      </div>
    ))}
  </Loading>
)

/* ---------- App chrome ---------- */

const navItems: [string, string, IconName][] = [["rides", "My rides", "rides"], ["trip", "Plan a ride", "route"], ["profile", "Your profile", "person"]]

const ShellSkeleton = ({ screen }: { screen: "trip" | "rides" }) => {
  const config = useContext(MapConfigContext)
  const trip = screen === "trip"
  return (
    <div className={`rider-app session-preflight resume-${screen} min-h-0 flex-1 flex-col bg-background`} data-locating={trip ? "drop" : undefined}>
      <div className="skeleton-scope skeleton-contents" aria-hidden="true" inert>
        <div className="rider-app-header relative z-20 mx-auto flex min-h-12 w-full shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 py-1">
          <div className="flex w-full items-center justify-between gap-4">
            <span className="flex items-center gap-2 font-display text-[1.125rem] font-bold tracking-tight text-primary">
              <BrandMark />
              <SkeletonCopy>{BRAND_NAME}</SkeletonCopy>
            </span>
            {isDemoMode() && <span className="demo-label"><SkeletonCopy>Demo</SkeletonCopy></span>}
            <span className="rider-account ms-auto">
              <span className="avatar skeleton-solid" />
              <span className="rider-account-name"><SkeletonText>Your name</SkeletonText></span>
            </span>
          </div>
        </div>
        <div className={cn(
          "rider-app-main mx-auto min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain px-4 pt-3 pb-3 max-[380px]:px-3",
          trip ? "rider-main--trip" : "px-4 pt-4 pb-2 max-[380px]:px-3",
        )}>
          <section className={cn("min-w-0 w-full", trip && "flex min-h-0 flex-1 flex-col")}>
            {trip ? (
              <div className="trip-planner-mount">
                <div className={plannerShell} data-step="drop"><LocationSkeleton config={config} /></div>
              </div>
            ) : <div><RidesBody /></div>}
          </section>
        </div>
        <div className="rider-app-footer relative z-40 shrink-0 border-t border-border bg-surface">
          <div className="mx-auto w-full px-2 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom,0px))]">
            <p className="rider-nav-label"><SkeletonCopy>Workspace</SkeletonCopy></p>
            <nav className="grid grid-cols-3 gap-1">
              {navItems.map(([id, label, icon]) => (
                <ShadcnButton key={id} type="button" tabIndex={-1} emphasis="ghost" data-emphasis="ghost" data-intent="brand"
                  className="button relative min-h-12 rider-nav-button" aria-current={id === screen ? "page" : undefined}>
                  <span className="button-label">
                    <Icon name={icon} />
                    <span><SkeletonCopy>{label}</SkeletonCopy></span>
                  </span>
                </ShadcnButton>
              ))}
            </nav>
          </div>
        </div>
      </div>
      <span className="sr-only" role="status">
        {trip ? "Checking your session…" : "Checking your session before opening this link."}
      </span>
    </div>
  )
}

/** Both entry screens. CSS reveals the one chosen before hydration. */
export const SessionSkeleton = () => (
  <>
    <ShellSkeleton screen="trip" />
    <ShellSkeleton screen="rides" />
  </>
)
