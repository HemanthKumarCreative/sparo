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
import { BrandMark } from "./brand";

const navButton =
  "!w-full !justify-start !border-0 !min-h-[54px] !rounded-xl !px-3.5 !text-[0.9rem] !text-[var(--color-muted)] aria-[current=page]:!bg-[var(--surface-dark)] aria-[current=page]:!text-[var(--text-on-dark)] aria-[current=page]:hover:!bg-[var(--color-primary)] aria-[current=page]:hover:!text-white [&_.button-label]:!w-full [&_.button-label]:!justify-start [&_.button-label]:!gap-2.5 max-md:!min-h-[54px] max-md:!justify-center max-md:!px-1 max-md:!py-2 max-md:!text-xs max-md:[&_.button-label]:!flex-col max-md:[&_.button-label]:!justify-center max-md:[&_.button-label]:!gap-1";
import {
  InviteRecovery,
  hasRideDeepLink,
  readJoinRequestDeepLink,
  readPoolDeepLink,
} from "./invite-recovery";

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
        ? "My rides · CoStride"
        : screen === "trip"
          ? "Plan a ride · CoStride"
          : "Your profile · CoStride"
      : showSignIn
        ? "Sign in · CoStride"
        : "CoStride";
  }, [session.profile, screen, showSignIn]);

  return (
    <>
      <a
        className="absolute -top-40 left-4 z-50 bg-[var(--color-surface)] p-4 focus:top-4"
        href="#main"
      >
        Skip to main content
      </a>
      <header className="mx-auto flex min-h-[86px] max-w-[var(--spacing-page-max)] items-center justify-between gap-6 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_88%,transparent)] px-8 py-5 max-md:min-h-14 max-md:gap-4 max-md:px-5 max-md:py-2">
        <span className="flex items-center gap-3 text-[1.5rem] font-bold tracking-tight text-[var(--color-primary)] max-md:text-[1.35rem]">
          <BrandMark />
          CoStride
        </span>
        <span className="me-auto inline-flex items-center gap-2 border-s border-[var(--color-border)] ps-7 text-[0.78rem] text-[var(--color-muted)] max-md:hidden [&_.icon]:size-[17px]">
          <Icon name="globe" /> Shared journeys, wherever you go
        </span>
        {activeProfile && (
          <span className="flex max-w-60 items-center gap-2.5 text-sm font-semibold max-md:ms-auto max-[380px]:[&>span:last-child]:hidden">
            <span className="avatar" aria-hidden="true">
              {activeProfile.display_name.slice(0, 1).toUpperCase()}
            </span>
            <span className="truncate">{activeProfile.display_name}</span>
          </span>
        )}
      </header>
      <main
        id="main"
        className={cn(
          "mx-auto grid max-w-[var(--spacing-page-max)] items-start gap-[clamp(1.5rem,4vw,4rem)] px-8 pt-10 pb-16 max-[1199px]:grid-cols-[170px_minmax(0,1fr)] max-[1199px]:gap-7 max-[1199px]:px-6 max-md:block max-md:px-4 max-md:py-0 max-md:pb-8 max-[380px]:px-3",
          signedIn
            ? "grid-cols-[205px_minmax(0,1fr)]"
            : "max-w-[76rem] grid-cols-[1.1fr_1fr] items-center gap-20 py-16 max-[1199px]:grid-cols-2 max-[1199px]:gap-10 max-md:py-6",
        )}
        tabIndex={-1}
      >
        {signedIn ? (
          <aside className="sticky top-8 min-w-0 max-md:static max-md:py-3.5">
            <p className="eyebrow px-3.5 py-1.5 max-md:hidden">Your travel space</p>
            <nav
              className="grid gap-2 max-md:grid-cols-3 max-md:gap-1.5 max-md:rounded-[0.9rem] max-md:border max-md:border-[var(--color-border)] max-md:bg-[var(--color-surface)] max-md:p-1.5"
              aria-label="CoStride sections"
            >
              <Button
                className={navButton}
                emphasis="ghost"
                aria-current={screen === "trip" ? "page" : undefined}
                onClick={openTrip}
              >
                <Icon name="route" />
                <span>Plan a ride</span>
                <span className="ms-auto max-md:hidden" aria-hidden="true">
                  ↗
                </span>
              </Button>
              <Button
                className={navButton}
                emphasis="ghost"
                aria-current={screen === "rides" ? "page" : undefined}
                onClick={openRides}
              >
                <Icon name="rides" />
                <span>My rides</span>
                {activeProfile.pool_id && (
                  <span
                    className="ms-auto size-1.5 rounded-full bg-current max-md:hidden"
                    aria-hidden="true"
                  />
                )}
              </Button>
              <Button
                className={navButton}
                emphasis="ghost"
                aria-current={screen === "profile" ? "page" : undefined}
                onClick={() => setScreen("profile")}
              >
                <Icon name="person" />
                <span>Your profile</span>
              </Button>
            </nav>
            <div className="mt-12 rounded-[var(--radius-panel)] bg-[var(--color-accent)] px-4 py-5 max-md:hidden [&_.icon]:mb-4 [&_.icon]:text-[var(--color-primary)]">
              <Icon name="route" />
              <h2 className="text-base">Going the same way.</h2>
              <p className="text-[0.81rem]">
                Find your co-riders, agree the route, and share the journey.
              </p>
              <p className="field-help border-t border-[var(--color-border)] pt-3">
                Arrange the cab together. CoStride keeps everyone in the loop.
              </p>
            </div>
          </aside>
        ) : (
          <aside className="max-md:px-1 max-md:py-4">
            <p className="eyebrow">A better way to go together</p>
            <h2 className="text-[clamp(2.5rem,5vw,4.5rem)] font-semibold leading-none tracking-tight max-md:text-[2.7rem]">
              A shared route.
              <br />A little company.
            </h2>
            <p className="max-w-[40ch] text-[var(--color-muted)] max-md:hidden">
              Find people heading your way. Plan the ride together, from your
              first pickup to the last stop.
            </p>
            <ol className="my-8 grid list-none gap-5 p-0 max-md:hidden">
              <li className="flex items-center gap-4 text-sm font-semibold">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--color-accent)] text-[var(--color-primary)]">
                  <Icon name="pin" />
                </span>
                <span>
                  Choose your route
                  <small className="mt-1 block text-[0.8rem] font-normal text-[var(--color-muted)]">
                    Start here. Go anywhere.
                  </small>
                </span>
              </li>
              <li className="flex items-center gap-4 text-sm font-semibold">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--color-accent)] text-[var(--color-primary)]">
                  <Icon name="person" />
                </span>
                <span>
                  Meet your co-riders
                  <small className="mt-1 block text-[0.8rem] font-normal text-[var(--color-muted)]">
                    Review the journey before joining.
                  </small>
                </span>
              </li>
              <li className="flex items-center gap-4 text-sm font-semibold">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--color-accent)] text-[var(--color-primary)]">
                  <Icon name="rides" />
                </span>
                <span>
                  Travel together
                  <small className="mt-1 block text-[0.8rem] font-normal text-[var(--color-muted)]">
                    Coordinate your cab, chat and costs.
                  </small>
                </span>
              </li>
            </ol>
            <p className="field-help">
              You and your co-riders arrange the cab independently.
            </p>
          </aside>
        )}
        <section className="min-w-0 max-md:pt-1" aria-label="CoStride">
          {signedIn ? (
            <>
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
                  key={activeProfile.id}
                  profile={activeProfile}
                  session={session}
                  onPlan={openTrip}
                />
              </div>
              {tripOpened && (
                <div hidden={screen !== "trip"}>
                  <TripPlanner
                    key={activeProfile.id}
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
                    key={activeProfile.id}
                    session={session}
                    active={screen === "rides"}
                    onPlan={openTrip}
                    config={mapConfig}
                  />
                </div>
              )}
            </>
          ) : showSignIn || session.state === "error" ? (
            <SignIn session={session} />
          ) : null}
        </section>
      </main>
      <footer className="mx-auto max-w-[var(--spacing-page-max)] border-t border-[var(--color-border)] px-8 py-5 text-xs text-[var(--color-muted)] max-md:px-5">
        <p>
          CoStride <span aria-hidden="true">·</span> Shared journeys, clearly
          coordinated.
        </p>
        {signedIn ? <PwaInstallHint /> : null}
      </footer>
    </>
  );
}