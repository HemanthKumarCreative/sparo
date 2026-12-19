"use client"

import { useEffect, useRef, useState } from "react"
import {
  detectInstallGuide,
  installGuides,
  type GuideFocus,
  type GuideId,
} from "../lib/pwa-guide"
import { copyText } from "../lib/clipboard"
import { BrandMark } from "./brand"
import { usePwaInstall } from "./pwa-install-provider"
import { Icon } from "./icon"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"

const guideStorageKey = "sparo.install-guide"

function BrowserIllustration({
  browser,
  device,
  focus,
  index,
}: {
  index: number
  browser: string
  device: string
  focus: GuideFocus
}) {
  const ios = ["iPhone", "iPad", "iOS"].includes(device)
  const share = ios || (device === "Desktop" && browser === "Safari")
  const desktop = device === "Desktop"
  const option = ios
    ? index === 3
      ? "Open as Web App"
      : index === 4
        ? "Add"
        : "Add to Home Screen"
    : desktop && browser === "Safari"
      ? "Add to Dock"
      : device === "Browser"
        ? "Open in browser"
        : "Install or add"
  return (
    <figure className="browser-illustration">
      <div
        className={
          device === "Desktop"
            ? "browser-diagram browser-diagram-desktop"
            : "browser-diagram"
        }
        data-device={device}
        aria-hidden="true"
      >
        <div className="diagram-toolbar">
          {device === "Desktop" && browser === "Safari" && (
            <span className="diagram-control">File</span>
          )}
          <span className="diagram-address" data-active={focus === "address"}>
            Sparo
          </span>
          {share ? (
            <span className="diagram-control" data-active={focus === "share"}>
              <Icon name="share" size="sm" /> <span>Share</span>
            </span>
          ) : (
            <span className="diagram-control" data-active={focus === "menu"}>
              <Icon name="menu" size="sm" /> <span>Menu</span>
            </span>
          )}
        </div>
        <div className="diagram-content">
          <span className="diagram-app">
            <BrandMark /> Sparo
          </span>
          <span className="diagram-option" data-active={focus === "option"}>
            {option}
            {ios && index === 3 && <span className="diagram-switch" />}
          </span>
          <span className="diagram-home" data-active={focus === "home"}>
            <Icon name="home" size="md" />{" "}
            {desktop
              ? browser === "Safari"
                ? "Dock"
                : "App list"
              : "Home screen"}
          </span>
        </div>
      </div>
      <figcaption>{browser} controls · illustration, labels may vary</figcaption>
    </figure>
  )
}

export function InstallGuide({ initialGuide }: { initialGuide: GuideId }) {
  const install = usePwaInstall()
  const [detected, setDetected] = useState(initialGuide)
  const [restored, setRestored] = useState(false)
  const [choice, setChoice] = useState<GuideId | "auto">("auto")
  const [index, setIndex] = useState(0)
  const [link, setLink] = useState("")
  const [qr, setQr] = useState("")
  const [feedback, setFeedback] = useState("")
  const progress = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const device = detectInstallGuide(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    )
    setDetected(device)
    try {
      const saved = JSON.parse(sessionStorage.getItem(guideStorageKey) ?? "null")
      if (
        saved &&
        (saved.choice === "auto" || Object.hasOwn(installGuides, saved.choice)) &&
        typeof saved.choice === "string" &&
        Number.isSafeInteger(saved.index)
      ) {
        const selected: GuideId =
          saved.choice === "auto" ? device : saved.choice
        setChoice(saved.choice)
        setIndex(
          Math.max(
            0,
            Math.min(saved.index, installGuides[selected].steps.length - 1),
          ),
        )
      }
    } catch {
      /* Private browsing or a stale entry can start at step one. */
    }
    setLink(window.location.origin + "/install")
    setRestored(true)
  }, [])
  useEffect(() => {
    if (!restored) return
    try {
      sessionStorage.setItem(guideStorageKey, JSON.stringify({ choice, index }))
    } catch {
      /* Optional. */
    }
  }, [restored, choice, index])
  const automaticLabel = installGuides[detected].label
  const id = choice === "auto" ? detected : choice
  const guide = installGuides[id]
  const step = guide.steps[index]
  const move = (next: number) => {
    setIndex(Math.max(0, Math.min(next, guide.steps.length - 1)))
    const bar = progress.current
    if (bar && bar.getBoundingClientRect().top < 0)
      bar.scrollIntoView({ block: "start" })
  }
  const copy = async () => {
    try {
      await copyText(link)
      setFeedback("Guide link copied.")
    } catch {
      document.querySelector<HTMLInputElement>("#guide-link")?.select()
      setFeedback("Copy is unavailable. Copy the selected guide link manually.")
    }
  }
  const showQr = async () => {
    try {
      const { toDataURL } = await import("qrcode")
      setQr(
        await toDataURL(link, {
          width: 220,
          margin: 2,
          errorCorrectionLevel: "M",
        }),
      )
      setFeedback("")
    } catch {
      setFeedback("The QR code couldn’t be generated. Copy the link instead.")
    }
  }
  const autoOptionLabel = detected
    ? `Auto · ${automaticLabel.length > 19 ? installGuides[detected].browser : automaticLabel}`
    : "Detect automatically"

  return (
    <div className="install-page">
      <a className="sparo-skip-link" href="#main">Skip to main content</a>
      <header className="site-header-public">
        <div className="site-shell public-header-inner">
          <a className="public-brand" href="/welcome">
            <BrandMark /> Sparo
          </a>
          <a className="site-button site-button-outline" href="/app">
            Continue in browser <Icon name="arrow" size="sm" />
          </a>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="site-shell install-main">
        <div className="section-intro">
          <p className="section-label">Installation guide</p>
          <h1>Keep Sparo close.</h1>
          <p>Add Sparo to your device or keep using it in your browser.</p>
        </div>
        {install.standalone || install.status === "installed" ? (
          <div className="install-notice" role="status">
            {install.standalone
              ? "Sparo is running as an installed app."
              : "Your browser reported that Sparo was installed."}{" "}
            <a href="/app">Open Sparo</a>
          </div>
        ) : (
          <>
            {install.promptAvailable && (
              <div className="install-notice">
                <span>Your browser offers an installation prompt.</span>
                <button
                  type="button"
                  className="site-button site-button-primary"
                  onClick={() => void install.requestInstall()}
                >
                  Install app
                </button>
              </div>
            )}
            {install.status !== "idle" && (
              <p className="install-notice" role="status">
                {install.status === "accepted"
                  ? "Installation was requested. Check your device for the Sparo icon."
                  : install.status === "dismissed"
                    ? "Installation was dismissed. You can continue in the browser or follow the steps below."
                    : "The browser prompt is unavailable. Follow the steps below."}
              </p>
            )}
            <section className="install-workspace" aria-labelledby="guide-title">
              <h2 id="guide-title" className="sr-only">
                Choose your browser
              </h2>
              <label htmlFor="guide-device">Device and browser</label>
              <Select
                value={choice}
                onValueChange={(value) => {
                  setChoice(value as GuideId | "auto")
                  setIndex(0)
                }}
              >
                <SelectTrigger id="guide-device" className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">{autoOptionLabel}</SelectItem>
                  {Object.entries(installGuides).map(([key, item]) => (
                    <SelectItem key={key} value={key}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {guide && step && (
                <>
                  <div
                    ref={progress}
                    className="guide-progress"
                    role="progressbar"
                    aria-label="Installation steps"
                    aria-valuemin={1}
                    aria-valuemax={guide.steps.length}
                    aria-valuenow={index + 1}
                  >
                    {guide.steps.map((_, n) => (
                      <span key={n} data-active={n <= index} />
                    ))}
                  </div>
                  <div className="guide-step" aria-live="polite">
                    <p className="section-label">
                      Step {index + 1} of {guide.steps.length}
                    </p>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                    {step.focus === "address" && (
                      <a
                        className="guide-app-link"
                        href="/app"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Sparo app{" "}
                        <span className="sr-only">(new tab)</span>{" "}
                        <Icon name="arrow" size="sm" />
                      </a>
                    )}
                  </div>
                  <div
                    className="guide-visual"
                    onTouchCancel={() => {
                      touch.current = null
                    }}
                    onTouchStart={(event) => {
                      const t = event.touches[0]
                      if (t) touch.current = { x: t.clientX, y: t.clientY }
                    }}
                    onTouchEnd={(event) => {
                      const t = event.changedTouches[0]
                      const start = touch.current
                      if (
                        t &&
                        start &&
                        Math.abs(t.clientX - start.x) > 60 &&
                        Math.abs(t.clientY - start.y) < 45
                      )
                        move(index + (t.clientX < start.x ? 1 : -1))
                      touch.current = null
                    }}
                  >
                    <BrowserIllustration
                      browser={guide.browser}
                      device={guide.device}
                      focus={step.focus}
                      index={index}
                    />
                  </div>
                  <div className="guide-controls">
                    <button
                      type="button"
                      className="site-button site-button-outline"
                      disabled={index === 0}
                      onClick={() => move(index - 1)}
                    >
                      <Icon name="arrowLeft" size="sm" /> Previous
                    </button>
                    {index < guide.steps.length - 1 ? (
                      <button
                        type="button"
                        className="site-button site-button-primary"
                        onClick={() => move(index + 1)}
                      >
                        Next step <Icon name="arrow" size="sm" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="site-button site-button-primary"
                        onClick={() => move(0)}
                      >
                        Replay guide
                      </button>
                    )}
                  </div>
                  <details className="guide-overview">
                    <summary>View all steps</summary>
                    <ol>
                      {guide.steps.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}</strong> — {item.body}
                        </li>
                      ))}
                    </ol>
                  </details>
                </>
              )}
            </section>
          </>
        )}
        <section className="install-share" aria-labelledby="share-guide-title">
          <div>
            <p className="section-label">Use another device</p>
            <h2 id="share-guide-title">Open this guide on your phone.</h2>
            <p>
              Scan a locally generated QR code or copy the guide link. The link
              contains no account details.
            </p>
          </div>
          <div className="share-guide-actions">
            <label htmlFor="guide-link">Guide link</label>
            <input
              id="guide-link"
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <a
              className="guide-app-link"
              href="/app"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Sparo app <span className="sr-only">(new tab)</span>{" "}
              <Icon name="arrow" size="sm" />
            </a>
            <div className="guide-controls">
              <button
                type="button"
                className="site-button site-button-outline"
                disabled={!link}
                onClick={() => void copy()}
              >
                <Icon name="copy" size="sm" /> Copy link
              </button>
              <button
                type="button"
                className="site-button site-button-outline"
                disabled={!link}
                onClick={() => (qr ? setQr("") : void showQr())}
              >
                {qr ? "Hide QR code" : "Show QR code"}
              </button>
            </div>
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="guide-qr"
                src={qr}
                alt="QR code for the Sparo installation guide"
                width={220}
                height={220}
              />
            )}
            {feedback && <p role="status">{feedback}</p>}
          </div>
        </section>
        <section className="guide-help" aria-labelledby="help-title">
          <h2 id="help-title">Having trouble?</h2>
          <details>
            <summary>There’s no install option</summary>
            <p>
              Use a current browser on a secure HTTPS connection. Try Chrome on
              Android or Safari on iPhone and iPad. Some browsers only create a
              shortcut.
            </p>
          </details>
          <details>
            <summary>I’m inside another app</summary>
            <p>
              Open the link in your full browser using the app’s menu, or copy
              the guide link above.
            </p>
          </details>
          <details>
            <summary>Can I use Sparo without installing?</summary>
            <p>
              Yes. <a href="/app">Continue in the browser</a> whenever you like.
              Ride data and actions need a connection.
            </p>
          </details>
        </section>
      </main>
    </div>
  )
}
