"use client";
import { useEffect, useState } from "react";
import type { MapConfig } from "../../map-config.mjs";
import { cn } from "@/lib/utils";
import { useRiderSession } from "../lib/use-rider-session";
import { Button, Status } from "./ui";
import { ProfileForm } from "./profile-form";
import { TripPlanner } from "./trip-planner";
import { MyRides } from "./my-rides";
import { SignIn } from "./sign-in";
import { PwaInstallHint } from "./pwa-install-hint";
import { Icon } from "./workspace-ui";
import {
  BrandMark,
  BRAND_NAME,
  BRAND_TAGLINE,
} from "./brand";
import {
  InviteRecovery,
  hasRideDeepLink,
  readJoinRequestDeepLink,
  readPoolDeepLink,
} from "./invite-recovery";

const tabButton =
  "!flex !min-h-12 !w-full !flex-col !items-center !justify-center !gap-0.5 !rounded-xl !border-0 !px-2 !py-1.5 !text-[0.7rem] !font-semibold !text-[var(--color-muted)] aria-[current=page]:!bg-[color-mix(in_srgb,var(--color-primary)_12%,var(--color-surface))] aria-[current=page]:!text-[var(--color-primary)] [&_.button-label]:!flex [&_.button-label]:!flex-col [&_.button-label]:!items-center [&_.button-label]:!justify-center [&_.button-label]:!gap-0.5 [&_.icon]:!size-5";

export function RiderApp({ mapConfig }: { mapConfig: MapConfig | null }) {
  const session = useRiderSession();
  const [screen, setScreen] = useState<"profile" | "trip" | "rides">("trip"),
    [tripOpened, setTripOpened] = useState(true),
    [planFocus, setPlanFocus] = useState(0),
    [ridesOpened, setRidesOpened] = useState(false),
    [deepLinkNote, setDeepLinkNote] = useState("");
  const activeProfile =
    session.state === "ready" ? session.profile : null;
  const signedIn = !!activeProfile;
  const showSignIn =
    session.state === "signed_out" ||
    session.state === "otp_sent" ||
    session.state === "expired";

  const openRides = () => {
    setRidesOpened(true);
    setScreen("rides");
  };
  const openTrip = () => {
    setTripOpened(true);
    setScreen("trip");
    setPlanFocus((value) => value + 1);
  };
  useEffect(() => {
    if (!session.profile || !hasRideDeepLink()) return;
    setRidesOpened(true);
    setScreen("rides");
    const pool = readPoolDeepLink();
    const request = readJoinRequestDeepLink();
    if (pool)
      setDeepLinkNote(
        `Opened from pool link ${pool.slice(0, 8)}… Review My rides for current membership actions.`,
      );
    else if (request)
      setDeepLinkNote(
        `Opened from join request ${request.slice(0, 8)}… Review pending joins in My rides.`,
      );
  }, [session.profile]);
  useEffect(() => {
    document.title = session.profile
      ? screen === "rides"
        ? `My rides · ${BRAND_NAME}`
        : screen === "trip"
          ? `Plan a ride · ${BRAND_NAME}`
          : `Your profile · ${BRAND_NAME}`
      : showSignIn
        ? `Sign in · ${BRAND_NAME}`
        : BRAND_NAME;
  }, [session.profile, screen, showSignIn]);

  return (
    <div
      className={cn(
        !signedIn && "sparo-auth-root flex min-h-[100dvh] flex-col bg-background",
      )}
    >
      <a className="sparo-skip-link" href="#main">
        Skip to main content
      </a>
      <header
        className={cn(
          "z-10 border-b border-border bg-surface/88",
          signedIn
            ? "mx-auto flex min-h-[86px] w-full max-w-page-max items-center justify-between gap-6 px-8 py-5 max-md:min-h-14 max-md:gap-4 max-md:px-5 max-md:py-2"
            : "flex min-h-14 w-full shrink-0 items-center px-5 py-3 sm:min-h-[4.5rem] sm:px-8 sm:py-4",
        )}
      >
        <div
          className={cn(
            "flex w-full items-center justify-between gap-4",
            !signedIn && "mx-auto max-w-md",
          )}
        >
          <span className="flex items-center gap-3 font-display text-[1.35rem] font-bold tracking-tight text-primary sm:text-[1.5rem]">
            <BrandMark />
            {BRAND_NAME}
          </span>
          {signedIn ? (
            <>
              <span className="me-auto max-w-[34ch] border-s border-border ps-7 text-[0.78rem] leading-snug text-muted max-md:hidden">
                {BRAND_TAGLINE}
              </span>
              {activeProfile && (
                <span
                  className="ms-auto flex items-center"
                  aria-label={activeProfile.display_name}
                  title={activeProfile.display_name}
                >
                  <span className="avatar" aria-hidden="true">
                    {activeProfile.display_name.slice(0, 1).toUpperCase()}
                  </span>
                </span>
              )}
            </>
          ) : null}
        </div>
      </header>

      {signedIn ? (
        <>
          <main
            id="main"
            data-screen={screen}
            className={cn(
              "mx-auto grid max-w-[var(--spacing-page-max)] grid-cols-1 items-start gap-[clamp(1.5rem,4vw,4rem)] px-8 pt-10 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] max-[1199px]:gap-7 max-[1199px]:px-6 max-md:block max-md:px-4 max-md:py-0 max-md:pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] max-[380px]:px-3",
              screen === "trip" &&
                "max-md:!px-0 max-md:!pb-[calc(8.5rem+env(safe-area-inset-bottom,0px))]",
            )}
            tabIndex={-1}
          >
            <section className="min-w-0 w-full" aria-label={BRAND_NAME}>
              {session.message && session.state !== "ready" && (
                <div className="reconnect mb-4">
                  <Status error>{session.message}</Status>
                </div>
              )}
              {session.state === "ready" && session.message && (
                <Status error>{session.message}</Status>
              )}
              <div hidden={screen !== "profile"}>
                <ProfileForm
                  key={activeProfile!.id}
                  profile={activeProfile!}
                  session={session}
                  onPlan={openTrip}
                />
              </div>
              {tripOpened && (
                <div hidden={screen !== "trip"}>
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
                    onPlan={openTrip}
                    config={mapConfig}
                  />
                </div>
              )}
              {screen !== "trip" ? (
                <div className="mt-8 max-md:px-4 max-[380px]:px-3">
                  <PwaInstallHint />
                </div>
              ) : null}
            </section>
          </main>
          <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_94%,transparent)] shadow-[0_-8px_24px_rgb(15_61_76/0.08)] backdrop-blur-sm">
            <div className="mx-auto max-w-[var(--spacing-page-max)] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] max-md:px-2">
              <nav
                className="grid grid-cols-3 gap-1"
                aria-label={`${BRAND_NAME} sections`}
              >
                <Button
                  className={tabButton}
                  emphasis="ghost"
                  aria-current={screen === "rides" ? "page" : undefined}
                  onClick={openRides}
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
                  onClick={() => setScreen("profile")}
                >
                  <Icon name="person" />
                  <span>Your profile</span>
                </Button>
              </nav>
            </div>
          </footer>
        </>
      ) : (
        <main
          id="main"
          className="sparo-auth-shell relative flex flex-1 flex-col justify-center px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom,0px))] max-md:px-4 max-md:py-6"
          tabIndex={-1}
        >
          <div className="relative z-10 mx-auto w-full max-w-md">
            <section aria-label="Sign in">
              {showSignIn || session.state === "error" ? (
                <SignIn session={session} />
              ) : null}
            </section>
          </div>
        </main>
      )}
    </div>
  );
}
