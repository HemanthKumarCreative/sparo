import Image from "next/image"
import type { ReactNode } from "react"
import type { steps as marketingSteps } from "./marketing-content"

type PreviewStep = Omit<(typeof marketingSteps)[number], "icon"> & { icon: ReactNode }

export function ProductPreview({ steps }: { steps: readonly PreviewStep[] }) {
  return (
    <div className="preview-panel">
      <ol className="journey-steps">
        {steps.map((step, index) => (
          <li key={step.title} className="journey-step">
            <div className="preview-copy">
              <span className="journey-step-index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="preview-icon" aria-hidden="true">
                {step.icon}
              </span>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </div>
            <figure className="preview-screen">
              <div className="preview-phone">
                <span className="preview-phone-btn preview-phone-btn-action" aria-hidden="true" />
                <span className="preview-phone-btn preview-phone-btn-vol-up" aria-hidden="true" />
                <span className="preview-phone-btn preview-phone-btn-vol-down" aria-hidden="true" />
                <span className="preview-phone-btn preview-phone-btn-side" aria-hidden="true" />
                <span className="preview-phone-btn preview-phone-btn-camera" aria-hidden="true" />
                <div className="preview-phone-frame">
                  <div className="preview-slide">
                    <Image
                      src={step.image}
                      alt={step.alt}
                      width={390}
                      height={844}
                      sizes="(max-width: 650px) 9rem, (max-width: 849px) 8.5rem, 12rem"
                      loading="lazy"
                    />
                  </div>
                  <span className="preview-island" aria-hidden="true" />
                  <span className="preview-home" aria-hidden="true" />
                </div>
              </div>
            </figure>
          </li>
        ))}
      </ol>
    </div>
  )
}
