"use client"

import Image from "next/image"
import { useEffect, useRef } from "react"
import { bindHero } from "../lib/site-controls.js"
import { heroBeats } from "./marketing-content"

/** Looping Savari demo in an iPhone 18 Pro Max frame. */
export function HeroVisual() {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (panel.current) return bindHero(panel.current)
  }, [])
  return (
    <figure className="hero-visual" ref={panel}>
      <div className="hero-phone">
        <span className="hero-phone-btn hero-phone-btn-action" aria-hidden="true" />
        <span className="hero-phone-btn hero-phone-btn-vol-up" aria-hidden="true" />
        <span className="hero-phone-btn hero-phone-btn-vol-down" aria-hidden="true" />
        <span className="hero-phone-btn hero-phone-btn-side" aria-hidden="true" />
        <span className="hero-phone-btn hero-phone-btn-camera" aria-hidden="true" />
        <div className="hero-visual-frame">
          {heroBeats.map((beat, index) => (
            <div
              key={beat.caption}
              className="hero-slide"
              data-hero-slide
              data-hero-index={index}
              data-caption={beat.caption}
              data-active={index === 0 ? "true" : undefined}
              aria-hidden={index !== 0}
            >
              <Image
                className="hero-visual-phone"
                src={beat.image}
                alt={beat.alt}
                width={390}
                height={844}
                sizes="(max-width: 650px) 70vw, 16.5rem"
                loading="eager"
              />
            </div>
          ))}
          <span className="hero-island" aria-hidden="true" />
          <span className="hero-home" aria-hidden="true" />
        </div>
      </div>
      <figcaption data-hero-caption aria-live="polite">{heroBeats[0].caption}</figcaption>
    </figure>
  )
}
