"use client"

import { useState } from "react"
import { steps } from "./marketing-content"
import { Icon } from "./workspace-ui"

export function ProductPreview() {
  const [selected, setSelected] = useState(0)
  const step = steps[selected]!
  return (
    <div className="preview-panel">
      <div className="preview-topline">
        <span className="preview-dot" aria-hidden="true" />
        <span>Interactive walkthrough</span>
        <span className="preview-count">
          {String(selected + 1).padStart(2, "0")} / 03
        </span>
      </div>
      <div className="preview-content" aria-live="polite">
        <div>
          <span className="preview-icon" aria-hidden="true">
            <Icon name={step.icon} size="lg" />
          </span>
          <h3>{step.title}</h3>
          <p>{step.detail}</p>
        </div>
        <figure className="preview-screen">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={step.image}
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
      <div className="preview-controls" aria-label="Walkthrough steps">
        {steps.map((item, index) => (
          <button
            key={item.title}
            type="button"
            aria-label={`${index + 1}: ${item.title}`}
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </div>
  )
}
