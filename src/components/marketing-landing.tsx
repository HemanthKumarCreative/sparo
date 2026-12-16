"use client"

import { BrandMark, BRAND_NAME } from "./brand"
import { RouteIllustration } from "./route-illustration"
import { questions, steps } from "./marketing-content"
import { ProductPreview } from "./product-preview"
import { Icon } from "./workspace-ui"

export function MarketingLanding() {
  return (
    <div className="public-site">
      <a className="sparo-skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header-public">
        <div className="site-shell public-header-inner">
          <a className="public-brand" href="/welcome" aria-label="Sparo home">
            <BrandMark />
            {BRAND_NAME}
          </a>
          <nav className="public-nav" aria-label="Website navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#trust">Trust &amp; privacy</a>
            <a href="/install">Install guide</a>
          </nav>
          <a
            className="site-button site-button-primary public-header-action"
            href="/app"
          >
            Open Sparo <Icon name="arrow" size="sm" />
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
                Plan a route from your arrival point, explore compatible rides
                and coordinate with co-riders in Sparo.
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
            <RouteIllustration />
          </div>
        </section>
        <section
          id="how-it-works"
          className="public-section site-shell"
          aria-labelledby="how-title"
        >
          <div className="section-intro">
            <p className="section-label">01 / The journey</p>
            <h2 id="how-title">From route to shared ride.</h2>
            <p>
              Start with your own plans. Review the options before deciding what
              to do next.
            </p>
          </div>
          <div className="how-grid">
            {steps.map(({ title, detail, icon }, index) => (
              <article className="how-step" key={title}>
                <div className="how-step-top">
                  <span>0{index + 1}</span>
                  <Icon name={icon} size="lg" />
                </div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="preview-section" aria-labelledby="preview-title">
          <div className="site-shell preview-grid">
            <div className="section-intro">
              <p className="section-label">02 / Explore</p>
              <h2 id="preview-title">See the steps before you start.</h2>
              <p>
                Walk through the decisions in a typical ride. Your actual options
                depend on the route and current ride state.
              </p>
              <a className="site-button site-button-primary" href="/app">
                Open Sparo <Icon name="arrow" size="sm" />
              </a>
            </div>
            <ProductPreview />
          </div>
        </section>
        <section
          id="trust"
          className="public-section site-shell"
          aria-labelledby="trust-title"
        >
          <div className="section-intro">
            <p className="section-label">03 / Trust &amp; privacy</p>
            <h2 id="trust-title">You control what you share.</h2>
          </div>
          <div className="trust-grid">
            <article>
              <Icon name="shield" size="lg" />
              <h3>Private by default</h3>
              <p>
                Planning drafts are private. Share a location or family link only
                when you choose to.
              </p>
            </article>
            <article>
              <Icon name="route" size="lg" />
              <h3>Clear about matches</h3>
              <p>
                Compatibility helps you review options. It does not verify
                identity or guarantee a seat.
              </p>
            </article>
            <article>
              <Icon name="compass" size="lg" />
              <h3>Coordination, explained</h3>
              <p>
                Riders arrange the cab together and review the fare split in the
                ride workspace.
              </p>
            </article>
          </div>
        </section>
        <section className="faq-section" aria-labelledby="faq-title">
          <div className="site-shell faq-grid">
            <div className="section-intro">
              <p className="section-label">04 / Questions</p>
              <h2 id="faq-title">Good to know.</h2>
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
        <section className="install-callout">
          <div className="site-shell install-callout-inner">
            <div>
              <p className="section-label">Keep Sparo close</p>
              <h2>Get the app on your device.</h2>
              <p>Choose your browser for the right installation steps.</p>
            </div>
            <div className="callout-actions">
              <a className="site-button site-button-signal" href="/app">
                Find co-riders <Icon name="arrow" size="sm" />
              </a>
              <a className="hero-text-link" href="/install">
                View install guide
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="public-footer">
        <div className="site-shell footer-inner">
          <a className="public-brand" href="/welcome">
            <BrandMark />
            {BRAND_NAME}
          </a>
          <p>Shared travel coordination</p>
          <nav aria-label="Footer">
            <a href="#trust">Privacy</a>
            <a href="/install">Install guide</a>
            <a href="/app">Open Sparo</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
