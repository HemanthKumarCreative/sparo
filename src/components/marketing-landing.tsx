"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import {
  Check,
  ChevronDown,
  Copy,
  Fuel,
  MapPin,
  Share2,
  Smartphone,
  UsersRound,
} from "lucide-react"
import { ICON_STROKE } from "../lib/icons"
import {
  BrandMark,
  BRAND_NAME,
  BRAND_PITCH,
  BRAND_TAGLINE,
} from "./brand"
import { Button } from "./ui"

const valueProps = [
  {
    icon: MapPin,
    title: "Same starting point",
    body: "Match people leaving from where you already begin.",
  },
  {
    icon: UsersRound,
    title: "Spare seats shared",
    body: "Fill an open seat on a ride heading toward your drop-off.",
  },
  {
    icon: Fuel,
    title: "Save every mile",
    body: "Cut fuel waste, traffic, and daily travel cost together.",
  },
] as const

const installSteps = [
  {
    id: "android",
    title: "Android · Chrome",
    body: (
      <>
        Menu →{" "}
        <strong className="font-semibold text-ink">Install app</strong> or{" "}
        <strong className="font-semibold text-ink">Add to Home screen</strong>.
        Open Sparo from your home screen to sign in.
      </>
    ),
  },
  {
    id: "ios",
    title: "iPhone / iPad · Safari",
    body: (
      <>
        Tap{" "}
        <Share2
          className="mx-0.5 inline size-4 align-[-0.15em] text-primary"
          strokeWidth={ICON_STROKE}
          aria-hidden="true"
        />{" "}
        Share →{" "}
        <strong className="font-semibold text-ink">Add to Home Screen</strong>.
        Open Sparo from your home screen to sign in.
      </>
    ),
  },
] as const

export const MarketingLanding = () => {
  const [appUrl, setAppUrl] = useState("")
  const [copied, setCopied] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    setAppUrl(window.location.origin)
  }, [])

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 16)
    }
    handleScroll()
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const handleCopyLink = async () => {
    if (!appUrl) return
    try {
      await navigator.clipboard.writeText(appUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const scrollToId = (id: string) => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" })
  }

  return (
    <div className="sparo-marketing min-h-[100dvh] bg-background text-ink">
      <a className="sparo-skip-link" href="#main">
        Skip to main content
      </a>

      <header
        className={
          scrolled
            ? "fixed inset-x-0 top-0 z-50 border-b border-border bg-surface/92 shadow-sm backdrop-blur-md"
            : "fixed inset-x-0 top-0 z-50 border-b border-transparent bg-transparent"
        }
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8 sm:py-4">
          <div className="flex items-center gap-3">
            <BrandMark
              className={
                scrolled
                  ? undefined
                  : "!bg-on-primary !text-primary shadow-sm"
              }
            />
            {scrolled ? (
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                {BRAND_NAME}
              </span>
            ) : (
              <span className="sr-only">{BRAND_NAME}</span>
            )}
          </div>
          <Button
            type="button"
            className={
              scrolled
                ? "!min-h-12 !px-4 sm:!px-5"
                : "!min-h-12 !border-0 !bg-on-primary !px-4 !text-primary hover:!bg-accent sm:!px-5"
            }
            onClick={() => scrollToId("install")}
            aria-label="Install Sparo on your phone"
          >
            Install
          </Button>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none">
        {/*
          Sticky photo in a tall wrapper with hero + value strip so it stays
          full-frame while the sheet scrolls over. Brand wordmark once as h1.
        */}
        <div className="relative isolate">
          <div
            className="sticky top-0 -z-10 h-[100dvh] w-full"
            aria-hidden="true"
          >
            <div className="relative h-full w-full">
              <Image
                src="/images/sparo-hero.jpg"
                alt=""
                fill
                priority
                sizes="100vw"
                className="object-cover object-[center_40%]"
              />
              <div className="absolute inset-0 bg-[linear-gradient(115deg,color-mix(in_srgb,var(--color-primary)_90%,#000)_0%,color-mix(in_srgb,var(--color-primary)_68%,transparent)_48%,color-mix(in_srgb,var(--color-ink)_22%,transparent)_100%)]" />
            </div>
          </div>

          <div className="relative -mt-[100dvh]">
            <section
              className="relative mx-auto flex min-h-[100dvh] w-full max-w-6xl items-end px-5 pb-14 pt-28 text-on-primary sm:px-8 sm:pb-16"
              aria-labelledby="hero-heading"
            >
              <div className="sparo-marketing-hero-copy grid max-w-xl gap-3 sm:gap-4">
                <h1
                  id="hero-heading"
                  className="m-0 font-display text-[clamp(3.25rem,8vw,5.75rem)] font-bold leading-[0.9] tracking-[-0.055em]"
                >
                  {BRAND_NAME}
                </h1>
                <p className="m-0 max-w-[22ch] font-display text-[clamp(1.3rem,2.8vw,1.95rem)] font-semibold leading-snug">
                  {BRAND_TAGLINE}
                </p>
                <p className="m-0 max-w-[34ch] text-[0.98rem] leading-relaxed text-on-primary sm:text-[1.05rem]">
                  Match spare seats from the same starting point—on your phone.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    type="button"
                    className="!min-h-12 !bg-on-primary !px-6 !text-primary hover:!bg-accent"
                    onClick={() => scrollToId("install")}
                  >
                    Install on your phone
                  </Button>
                  {/* Next-section cue beside primary CTA (fits short viewports) */}
                  <button
                    type="button"
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-[var(--radius-control)] bg-on-primary/15 px-3 text-sm font-semibold text-on-primary transition-colors duration-[var(--motion-fast)] hover:bg-on-primary/25 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[var(--color-focus)]"
                    onClick={() => scrollToId("how-it-works")}
                  >
                    How it works
                    <ChevronDown
                      className="size-4"
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            </section>

            <section
              id="how-it-works"
              className="scroll-mt-20 rounded-t-[1.5rem] border-b border-border bg-background shadow-[0_-12px_40px_color-mix(in_srgb,var(--color-ink)_14%,transparent)]"
              aria-labelledby="how-heading"
            >
              <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:gap-12 sm:px-8 sm:py-20">
                <div className="max-w-2xl grid gap-3">
                  <h2
                    id="how-heading"
                    className="font-display text-[clamp(1.85rem,3.5vw,2.75rem)] font-bold tracking-tight text-ink"
                  >
                    Built for the empty seat beside you
                  </h2>
                  <p className="max-w-[48ch] text-[1.02rem] leading-relaxed text-muted">
                    {BRAND_PITCH}
                  </p>
                </div>

                <ul
                  className="grid list-none gap-8 p-0 sm:grid-cols-3 sm:gap-10"
                  role="list"
                >
                  {valueProps.map(({ icon: Icon, title, body }) => (
                    <li key={title} role="listitem" className="grid gap-3">
                      <span className="grid size-12 place-items-center rounded-[var(--radius-control)] bg-accent text-primary">
                        <Icon
                          className="size-5"
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      </span>
                      <h3 className="font-display text-xl font-semibold tracking-tight text-ink">
                        {title}
                      </h3>
                      <p className="max-w-[28ch] text-[0.98rem] leading-relaxed text-muted">
                        {body}
                      </p>
                    </li>
                  ))}
                </ul>

                <div>
                  <Button
                    type="button"
                    className="!min-h-12 !px-6"
                    onClick={() => scrollToId("install")}
                  >
                    Install on your phone
                  </Button>
                </div>
              </div>
            </section>
          </div>
        </div>

        <section
          id="install"
          className="scroll-mt-20 bg-surface"
          aria-labelledby="install-heading"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-16">
            <div className="grid content-start gap-5">
              <p className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-primary">
                Step 1
              </p>
              <h2
                id="install-heading"
                className="font-display text-[clamp(1.85rem,3.5vw,2.75rem)] font-bold tracking-tight text-ink"
              >
                Send yourself the link
              </h2>
              <p className="max-w-[42ch] text-[1.02rem] leading-relaxed text-muted">
                Sparo runs on your phone. On this computer you can learn about
                it and copy the install link. Sign-in and rides open after you
                add Sparo to your home screen.
              </p>

              <div className="grid gap-3 rounded-[var(--radius-panel)] border border-border bg-background p-4 sm:p-5">
                <label
                  htmlFor="sparo-app-url"
                  className="text-sm font-semibold text-ink"
                >
                  Sparo link
                </label>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-3 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]">
                    <Smartphone
                      className="size-5 shrink-0 text-primary"
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <input
                      id="sparo-app-url"
                      readOnly
                      value={appUrl || "Loading…"}
                      className="min-w-0 flex-1 border-0 bg-transparent text-sm font-semibold text-ink outline-none"
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </div>
                  <Button
                    type="button"
                    className="!min-h-12 !w-full sm:!w-auto !px-5"
                    onClick={() => void handleCopyLink()}
                    aria-label={copied ? "Link copied" : "Copy Sparo link"}
                  >
                    {copied ? (
                      <>
                        <Check className="size-4" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-4" aria-hidden="true" />
                        Copy link
                      </>
                    )}
                  </Button>
                </div>
                <p className="text-sm text-muted" role="status" aria-live="polite">
                  {copied
                    ? "Copied. Open it in Chrome or Safari on your phone."
                    : "Copy, text it to yourself, then open it on your phone."}
                </p>
              </div>
            </div>

            <div className="grid gap-8 content-start">
              <p className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-primary">
                Step 2
              </p>
              <ol className="m-0 grid list-none gap-6 p-0" role="list">
                {installSteps.map((step, index) => (
                  <li
                    key={step.id}
                    role="listitem"
                    className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-s-2 border-primary ps-4"
                  >
                    <span className="font-display text-sm font-bold tabular-nums text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-ink">
                      {step.title}
                    </h3>
                    <p className="col-start-2 m-0 text-[0.98rem] leading-relaxed text-muted">
                      {step.body}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="m-0">
            {BRAND_NAME} <span aria-hidden="true">·</span> {BRAND_TAGLINE}
          </p>
          <p className="m-0">
            Photo via{" "}
            <a
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-2"
              href="https://unsplash.com/photos/m_HRfLhgABo"
              rel="noopener noreferrer"
              target="_blank"
            >
              Unsplash
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </div>
      </footer>
    </div>
  )
}
