import { BrandMark, BRAND_NAME } from "./brand"
import { questions, steps, trustPoints, type FeatureCard } from "./marketing-content"
import { MarketingInstallBinder } from "./marketing-install-binder"
import { Icon } from "./icon"

const FeatureCards = ({ items, ordered = false }: { items: readonly FeatureCard[]; ordered?: boolean }) => {
  const List = ordered ? "ol" : "ul"
  return (
    <List className="feature-grid">
      {items.map((item, index) => (
        <li key={item.title} className="feature-card">
          <span className="feature-card-index" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="feature-icon" aria-hidden="true">
            <Icon name={item.icon} size="lg" />
          </span>
          <h3>{item.title}</h3>
          <p>{item.detail}</p>
        </li>
      ))}
    </List>
  )
}

export function MarketingLanding() {
  return (
    <div className="public-site">
      <a className="sparo-skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header-public">
        <div className="site-shell public-header-inner">
          <a className="public-brand" href="/welcome" aria-label="Savari home">
            <BrandMark />
            {BRAND_NAME}
          </a>
          <nav className="public-nav" aria-label="Website navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#trust">Trust &amp; privacy</a>
            <a href="#install">Install</a>
          </nav>
          <a
            className="site-button site-button-primary public-header-action"
            href="/app"
          >
            Open Savari <Icon name="arrow" size="sm" />
          </a>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="public-hero" aria-labelledby="hero-title">
          <div className="site-shell hero-grid">
            <div className="hero-copy">
              <p className="site-kicker">
                <span aria-hidden="true" /> Shared travel coordination
              </p>
              <h1 id="hero-title">Share a cab with people going your way.</h1>
              <p className="hero-lead">
                Set your route, compare pickup times and agree on a meeting
                point with your co-riders.
              </p>
              <div className="hero-actions">
                <a className="site-button site-button-signal" href="/app">
                  Find co-riders <Icon name="arrow" size="md" />
                </a>
                <a className="hero-text-link" href="#how-it-works">
                  See how it works <span aria-hidden="true">↓</span>
                </a>
              </div>
            </div>
            <figure className="hero-taxi">
              <img
                src="/images/hero-taxi.svg"
                width={720}
                height={420}
                alt="Yellow taxi cab"
              />
            </figure>
          </div>
        </section>
        <section
          id="how-it-works"
          className="public-section public-section-raised"
          aria-labelledby="how-title"
        >
          <div className="site-shell">
            <div className="section-intro">
              <p className="section-label">01 / The journey</p>
              <h2 id="how-title">From route to shared ride.</h2>
              <p>Set your route, compare pickup times and agree on a meeting point with your co-riders.</p>
            </div>
            <FeatureCards items={steps} ordered />
          </div>
        </section>
        <section
          id="trust"
          className="public-section site-shell"
          aria-labelledby="trust-title"
        >
          <div className="section-intro">
            <p className="section-label">02 / Trust &amp; privacy</p>
            <h2 id="trust-title">You control what you share.</h2>
            <p>
              See what stays private, what a match score means, and how riders
              handle the cab.
            </p>
          </div>
          <FeatureCards items={trustPoints} />
        </section>
        <section className="faq-section" aria-labelledby="faq-title">
          <div className="site-shell faq-grid">
            <div className="section-intro">
              <p className="section-label">03 / Questions</p>
              <h2 id="faq-title">Before you ride.</h2>
            </div>
            <div className="faq-list">
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section
          className="install-callout"
          id="install"
          aria-labelledby="install-title"
        >
          <div className="site-shell install-callout-inner">
            <div className="install-callout-copy">
              <p className="section-label">Installation</p>
              <h2 id="install-title">Add Savari to your home screen.</h2>
              <p>Install Savari on this device, or keep using it in the browser.</p>
              <p className="install-callout-status" data-install-status role="status" hidden />
            </div>
            <button className="site-button site-button-signal" type="button" data-install-button>
              Install Savari <Icon name="arrow" size="sm" />
            </button>
            <button className="site-button site-button-signal" type="button" data-install-launch hidden>
              Open app <Icon name="arrow" size="sm" />
            </button>
          </div>
          <dialog
            className="install-sheet"
            data-install-sheet
            aria-labelledby="install-sheet-title"
          >
            <h2 id="install-sheet-title" data-install-sheet-title>
              Add Savari to your home screen
            </h2>
            <ol data-install-sheet-steps />
            <p className="install-sheet-note" data-install-copied role="status" hidden />
            <div className="install-sheet-actions">
              <button className="site-button site-button-primary" type="button" data-install-now hidden>
                Install now
              </button>
              <a className="site-button site-button-primary" href="/app" data-install-chrome hidden>
                Open in Chrome
              </a>
              <button className="site-button site-button-outline" type="button" data-install-copy hidden>
                Copy link
              </button>
              <button className="site-button site-button-outline" type="button" data-install-shortcut hidden>
                Add a shortcut instead
              </button>
              <button
                className="site-button site-button-primary"
                type="button"
                data-install-sheet-close
              >
                Close
              </button>
            </div>
          </dialog>
          <MarketingInstallBinder />
        </section>
      </main>
      <footer className="public-footer">
        <div className="site-shell footer-inner">
          <a className="public-brand" href="/welcome">
            <BrandMark />
            {BRAND_NAME}
          </a>
          <nav aria-label="Footer">
            <a href="#trust">Privacy</a>
            <a href="/app">Open Savari</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
