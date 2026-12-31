"use client"

import { useEffect, useRef } from "react"
import { bindHero } from "../lib/site-controls.js"
import { HeroEcosystemScene } from "./hero-ecosystem-scene"

/** Right-side shared-travel ecosystem that replaces the looping phone demo. */
export function HeroVisual() {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (panel.current) return bindHero(panel.current)
  }, [])
  return (
    <figure
      className="hero-visual"
      ref={panel}
      data-hero-ecosystem
      data-hero-phase="complete"
    >
      <div className="hero-eco">
        <HeroEcosystemScene />
        <article className="hero-eco-card hero-eco-card-match">
          <p className="hero-eco-card-kicker">It's a match!</p>
          <p>Compatible times · example</p>
        </article>
        <article className="hero-eco-card hero-eco-card-meet">
          <p className="hero-eco-card-kicker">Meeting point agreed</p>
          <p>Riders coordinate together</p>
        </article>
        <article className="hero-eco-card hero-eco-card-fare">
          <p className="hero-eco-card-kicker">Illustrative fare split</p>
          <p>
            Example only · ₹<span data-hero-fare>420</span> fare, ₹
            <span data-hero-share>210</span> each
          </p>
        </article>
        <button
          className="hero-eco-pause"
          type="button"
          data-hero-pause
          aria-pressed="false"
        >
          Pause motion
        </button>
      </div>
      <figcaption className="hero-eco-caption">
        Example journey: two travellers with compatible routes meet, share a cab
        they arrange, and split an illustrative fare.
      </figcaption>
    </figure>
  )
}
