"use client"
import { PlannerSkeleton, ProfileSkeleton, RidesSkeleton, SessionSkeleton, SkeletonMapProvider } from "./screen-skeletons"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import type { MapConfig } from "../../map-config.mjs"
import { cn } from "@/lib/utils"
import { useRiderSession } from "../lib/use-rider-session"
import { Button, Status } from "./ui"
import { hasCityOverview, overviewUrl } from "../lib/map-overview"
import dynamic from "next/dynamic"
import { Onboarding } from "./onboarding"
import { PwaInstallHint } from "./pwa-install-hint"
import { NetworkNotice } from "./network-notice"
import { ScreenLoading } from "./screen-loading"
import { Icon } from "./workspace-ui"
import { BrandMark, BRAND_NAME } from "./brand"
import { needsOnboarding } from "../lib/onboarding"
import { isDemoMode } from "../lib/demo/mode"
import { RouteIllustration } from "./route-illustration"
import {
  hasRideDeepLink,
  readJoinRequestDeepLink,
  readPoolDeepLink,
} from "../lib/ride-links"

// Select the matching app skeleton before hydration. The flag is only a
// rendering hint. Do not expose session data, fetch a profile here or skip
// validation in useRiderSession.
const sessionHint = `try {
  const saved = JSON.parse(document.currentScript.dataset.demo ? sessionStorage.getItem("sparo.demo.session") : localStorage.getItem("costride.auth.session"))
  if (saved?.v === 1 && saved.expiresAt > Date.now() && typeof saved.token === "string") {
    const script = document.currentScript
    const link = /[?&](invite|pool|request)=[0-9a-f-]{36}(?:&|$)/i.test(location.search)
    const rides = link || !!saved.profile?.pool_id
    script.dataset.restoring = rides ? "rides" : "trip"
    if (script.dataset.overview && !rides && innerWidth <= 488) {
      const image = document.createElement("link")
      image.rel = "preload"
      image.as = "image"
      image.fetchPriority = "high"
      image.href = script.dataset.overview
      document.head.appendChild(image)
    }
  }
} catch {}`

const ProfileForm = dynamic(() => import("./profile-form").then(m => m.ProfileForm), {
  loading: () => <ScreenLoading><ProfileSkeleton /></ScreenLoading>,
})
const loadPlanner = () => import("./trip-planner").then(m => m.TripPlanner)
const loadRides = () => import("./my-rides").then(m => m.MyRides)
const TripPlanner = dynamic(loadPlanner, { loading: () => <ScreenLoading><PlannerSkeleton /></ScreenLoading> })
const MyRides = dynamic(loadRides, { loading: () => <ScreenLoading><RidesSkeleton /></ScreenLoading> })
// Its own boundary keeps the first load from suspending the planner beside it,
// which would rerun the planner's effects and reload the saved draft.
const InviteRecovery = dynamic(() => import("./invite-recovery").then(m => m.InviteRecovery), { loading: () => null })

const tabButton = "rider-nav-button";
const noSubscription = () => () => {}

export function RiderApp({ mapConfig }: { mapConfig: MapConfig | null }) {
  const session = useRiderSession();
  useEffect(() => {
    if (!session.booting) return
    // Fetch code alongside the session refresh. Private data and controls
    // still require the validated profile below.
    const load = hasRideDeepLink() ? loadRides : loadPlanner
    void load().catch(() => { /* The route loader handles a retry. */ })
  }, [session.booting])
  const [screen, setScreen] = useState<"profile" | "trip" | "rides">("trip"),
    [tripOpened, setTripOpened] = useState(false),
    [profileOpened, setProfileOpened] = useState(false),
    [planFocus, setPlanFocus] = useState(0),
    [ridesOpened, setRidesOpened] = useState(false),
    [focusRideId, setFocusRideId] = useState<string | null>(null),
    [deepLinkNote, setDeepLinkNote] = useState(""),
    [rideDetailOpen, setRideDetailOpen] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Inline scripts only run from server HTML.
  const hydrating = useSyncExternalStore(noSubscription, () => false, () => true)
  const [serverRendered] = useState(hydrating)
  const entryRouted = useRef(false)
  const openProfile = () => {
    setProfileOpened(true)
    setScreen("profile")
  }
  const hideAppTabs = screen === "rides" && rideDetailOpen
  const activeProfile =
    session.state === "ready" ? session.profile : null
  const setupNeeded = !!activeProfile && needsOnboarding(activeProfile)
  const inApp = !!activeProfile && !setupNeeded
  const showOnboarding =
    !session.booting &&
    (session.state === "signed_out" ||
      session.state === "otp_sent" ||
      session.state === "expired" ||
      session.state === "error" ||
      setupNeeded)

  useEffect(() => {
    if (!inApp) return
    const main = document.getElementById("main")
    main?.scrollTo({ top: 0, behavior: "instant" })
  }, [screen, inApp])

  const openRides = useCallback((poolId?: string) => {
    setRidesOpened(true)
    setScreen("rides")
    setFocusRideId(poolId ?? null)
  }, [])
  const openTrip = useCallback(() => {
    setTripOpened(true)
    setScreen("trip")
    setPlanFocus((value) => value + 1)
  }, [])
  const handleFocusRideConsumed = useCallback(() => {
    setFocusRideId(null)
  }, [])
  const handleRideDetailOpenChange = useCallback((open: boolean) => {
    setRideDetailOpen(open)
  }, [])
  useLayoutEffect(() => {
    if (screen !== "rides") setRideDetailOpen(false)
  }, [screen])
  // Route before paint so the first frame already shows the entry screen.
  useLayoutEffect(() => {
    if (!session.profile || needsOnboarding(session.profile)) {
      if (entryRouted.current) {
        setProfileOpened(false)
        setTripOpened(false)
        setRidesOpened(false)
        setFocusRideId(null)
        setDeepLinkNote("")
        setRideDetailOpen(false)
        setScreen("trip")
      }
      entryRouted.current = false
      return
    }
    if (entryRouted.current) return
    entryRouted.current = true
    if (hasRideDeepLink()) {
      setRidesOpened(true)
      setScreen("rides")
      const pool = readPoolDeepLink()
      const request = readJoinRequestDeepLink()
      if (pool)
        setDeepLinkNote(
          `Opened from pool link ${pool.slice(0, 8)}… Review My rides for current membership actions.`,
        )
      else if (request)
        setDeepLinkNote(
          `Opened from join request ${request.slice(0, 8)}… Review pending joins in My rides.`,
        )
      return
    }
    if (session.profile.pool_id) openRides()
    else {
      setScreen("trip")
      setTripOpened(true)
    }
  }, [session.profile, openRides])
  useEffect(() => {
    document.title = inApp
      ? screen === "rides"
        ? hideAppTabs
          ? `Ride · ${BRAND_NAME}`
          : `My rides · ${BRAND_NAME}`
        : screen === "trip"
          ? `Plan a ride · ${BRAND_NAME}`
          : `Your profile · ${BRAND_NAME}`
      : showOnboarding
        ? `Get started · ${BRAND_NAME}`
        : BRAND_NAME
  }, [inApp, session.profile?.id, screen, showOnboarding, hideAppTabs])

  const awaitingProfile = !!session.booting || (session.state === "ready" && !session.profile)
  const recoveryFailed = awaitingProfile && !!session.message && !retrying
  const restoring = !inApp && !recoveryFailed && (session.booting === null || awaitingProfile)

  return (
    <SkeletonMapProvider value={mapConfig}>
    <div
      className={cn(
        "rider-app flex min-h-0 flex-1 flex-col bg-background",
        !inApp && "sparo-auth-root",
      )}
    >
      <a className="sparo-skip-link" href="#main">
        Skip to main content
      </a>
      {restoring && (
        <>
          {session.booting === null ? serverRendered && (
            <script
              suppressHydrationWarning
              data-demo={isDemoMode() || undefined}
              data-overview={hasCityOverview(mapConfig) ? overviewUrl : undefined}
              dangerouslySetInnerHTML={{ __html: sessionHint }}
            />
          ) : (
            <span hidden data-restoring={hasRideDeepLink() ? "rides" : "trip"} />
          )}
          <SessionSkeleton />
        </>
      )}
      <header
        className={cn(
          "rider-app-header relative z-20 shrink-0 border-b border-border bg-surface",
          inApp
            ? "mx-auto flex min-h-12 w-full items-center justify-between gap-3 px-3 py-1"
            : "flex min-h-14 w-full items-center px-4 py-3",
        )}
      >
        <div
          className={cn(
            "flex w-full items-center justify-between gap-4",
            !inApp && "mx-auto max-w-md",
          )}
        >
          <span className="flex items-center gap-2 font-display text-[1.125rem] font-bold tracking-tight text-primary">
            <BrandMark />
            {BRAND_NAME}
          </span>
          {isDemoMode() && <span className="demo-label">Demo</span>}
          {inApp && activeProfile ? (
            <button
              type="button"
              className="rider-account ms-auto"
              aria-label={`Open profile for ${activeProfile.display_name}`}
              onClick={openProfile}
            >
              <span className="avatar" aria-hidden="true">
                {activeProfile.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="rider-account-name">{activeProfile.display_name}</span>
            </button>
          ) : null}
        </div>
      </header>

      {inApp && session.api ? (
        <>
          <main
            id="main"
            data-screen={screen}
            className={cn(
              "rider-app-main mx-auto min-h-0 w-full flex-1 overflow-y-auto overscroll-y-contain px-4 pt-3 pb-3 max-[380px]:px-3",
              screen === "trip" && "rider-main--trip",
              /* 16 gutter / 16 top / 8 bottom — same 8dp steps as ride cards */
              screen === "rides" && "px-4 pt-4 pb-2 max-[380px]:px-3",
              hideAppTabs && "pb-0",
            )}
            data-ride-detail={hideAppTabs ? "open" : undefined}
            tabIndex={-1}
          >
            <section className={cn("min-w-0 w-full", screen === "trip" && "flex min-h-0 flex-1 flex-col")} aria-label={BRAND_NAME}>
              <NetworkNotice />
              {session.message && session.state !== "ready" && (
                <div className="reconnect mb-4">
                  <Status error>{session.message}</Status>
                </div>
              )}
              {session.state === "ready" && session.message && (
                <Status error>{session.message}</Status>
              )}
              {profileOpened && (
                <div hidden={screen !== "profile"}>
                  <ProfileForm
                    active={screen === "profile"}
                    key={activeProfile!.id}
                    profile={activeProfile!}
                    session={session}
                  />
                </div>
              )}
              {tripOpened && (
                <div hidden={screen !== "trip"} className="trip-planner-mount">
                  <TripPlanner
                    key={activeProfile!.id}
                    session={session}
                    config={mapConfig}
                    active={screen === "trip"}
                    focusToken={planFocus}
                    onOpenRides={openRides}
                  />
                </div>
              )}
              {ridesOpened && (
                <div hidden={screen !== "rides"}>
                  {deepLinkNote && <Status>{deepLinkNote}</Status>}
                  <InviteRecovery session={session} onOpenRides={openRides} />
                  <MyRides
                    key={activeProfile!.id}
                    session={session}
                    active={screen === "rides"}
                    config={mapConfig}
                    focusRideId={focusRideId}
                    onFocusRideConsumed={handleFocusRideConsumed}
                    onPlanRide={openTrip}
                    onDetailOpenChange={handleRideDetailOpenChange}
                  />
                </div>
              )}
              {screen !== "trip" && !hideAppTabs ? (
                <div className="mt-8 px-0 max-[380px]:px-0">
                  <PwaInstallHint />
                </div>
              ) : null}
            </section>
          </main>
          {!hideAppTabs ? (
            <footer className="rider-app-footer relative z-40 shrink-0 border-t border-border bg-surface">
              <div className="mx-auto w-full px-2 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom,0px))]">
                <p className="rider-nav-label">Workspace</p>
                <nav
                  className="grid grid-cols-3 gap-1"
                  aria-label={`${BRAND_NAME} sections`}
                >
                  <Button
                    className={tabButton}
                    emphasis="ghost"
                    aria-current={screen === "rides" ? "page" : undefined}
                    onClick={() => openRides()}
                  >
                    <Icon name="rides" />
                    <span className="inline-flex items-center gap-1">
                      My rides
                      {activeProfile?.pool_id ? (
                        <span
                          className="size-1.5 rounded-full bg-current"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                  </Button>
                  <Button
                    className={tabButton}
                    emphasis="ghost"
                    aria-current={screen === "trip" ? "page" : undefined}
                    onClick={openTrip}
                  >
                    <Icon name="route" />
                    <span>Plan a ride</span>
                  </Button>
                  <Button
                    className={tabButton}
                    emphasis="ghost"
                    aria-current={screen === "profile" ? "page" : undefined}
                    onClick={openProfile}
                  >
                    <Icon name="person" />
                    <span>Your profile</span>
                  </Button>
                </nav>
              </div>
            </footer>
          ) : null}
        </>
      ) : (
        <main
          id="main"
          className="sparo-auth-shell relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom,0px))]"
          tabIndex={-1}
        >
          <div className="auth-layout relative z-10 m-auto w-full">
            <aside className="auth-story" aria-label="About Savari">
              <p className="site-kicker"><span aria-hidden="true" /> Shared travel coordination</p>
              <h2>One route. More ways to share.</h2>
              <p>Plan your journey and review compatible rides before you decide to join.</p>
              <RouteIllustration />
            </aside>
            <div className="auth-form">
            <section
              aria-label="Get started"
              aria-busy={session.booting || undefined}
            >
              {awaitingProfile ? recoveryFailed && (
                <div className="session-recovery">
                  <h1>We couldn’t load your profile</h1>
                  <Status error>{session.message}</Status>
                  <Button type="button" onClick={async () => {
                    setRetrying(true)
                    try { await (session.api ? session.refresh(true) : session.bootstrap()) } catch { /* The session supplies the error. */ }
                    finally { setRetrying(false) }
                  }}>Retry loading profile</Button>
                </div>
              ) : showOnboarding ? (
                <Onboarding session={session} />
              ) : null}
            </section>
            </div>
          </div>
        </main>
      )}
    </div>
    </SkeletonMapProvider>
  );
}
