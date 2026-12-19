"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { bindPreview } from "../lib/site-controls.js"
import type { steps as marketingSteps } from "./marketing-content"

type PreviewStep = Omit<(typeof marketingSteps)[number], "icon"> & { icon: ReactNode }

export function ProductPreview({ steps }: { steps: readonly PreviewStep[] }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel.current) return bindPreview(panel.current)
  }, [])
  return (
    <div className="preview-panel" ref={panel}>
      <div className="preview-controls" role="group" aria-label="Walkthrough steps">
        {steps.map((item, index) => (
          <button
            key={item.title}
            type="button"
            aria-label={`${item.shortLabel} · ${item.title}`}
            aria-pressed={index === 0}
          >
            {item.shortLabel}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {steps.map((step, index) => (
          <div key={step.title} className="preview-content" hidden={index !== 0}>
            <div>
              <span className="preview-icon" aria-hidden="true">
                {step.icon}
              </span>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </div>
            <figure className="preview-screen">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={step.image}
                srcSet={`${step.image.replace(".webp", "-small.webp")} 192w, ${step.image.replace(".webp", "-medium.webp")} 256w, ${step.image} 390w`}
                sizes="(max-width: 480px) 35vw, 185px"
                alt={step.alt}
                width={390}
                height={844}
                loading="lazy"
                decoding="async"
              />
              <figcaption>Demo preview</figcaption>
            </figure>
          </div>
        ))}
      </div>
    </div>
  )
}
