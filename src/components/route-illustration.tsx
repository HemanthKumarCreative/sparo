"use client"

import { Icon } from "./workspace-ui"

/** Original schematic artwork. It does not represent a live map or route. */
export function RouteIllustration() {
  return (
    <figure className="route-art">
      <div className="route-art-map" aria-hidden="true">
        <svg
          viewBox="0 0 600 390"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <g stroke="var(--color-border)" strokeWidth="2">
            <path d="M-20 56 104 77 160 39 252 49 308 4 382 17 436-17" />
            <path d="M-12 109 92 125 157 89 231 100 279 67 373 82 421 53 611 83" />
            <path d="M-20 170 78 188 146 149 230 163 292 121 385 134 444 102 610 126" />
            <path d="M-10 237 65 250 130 216 218 226 283 185 382 197 455 154 615 177" />
            <path d="M-10 304 54 317 115 281 210 291 274 248 378 259 456 214 611 239" />
            <path d="M-20 374 45 381 103 348 202 356 265 313 374 323 460 276 610 294" />
            <path d="m38-18 25 83-10 53 14 66-12 63 18 72-9 89" />
            <path d="m111-10 13 54-19 76 13 40-20 59 13 62-16 111" />
            <path d="m178-15 14 57-20 51 8 65-21 64 12 65-18 108" />
            <path d="m243-18 14 72-23 46 10 60-24 66 8 61-19 113" />
            <path d="m317-15 8 38-27 48 11 54-25 61 4 63-18 68-4 80" />
            <path d="m386-8 7 42-28 48 12 52-28 63 5 61-25 70 1 70" />
            <path d="m456-10-4 60-33 54 8 52-30 60 3 58-24 54-2 72" />
            <path d="m526-12-4 75-34 48 7 54-31 58 5 55-30 62-5 59" />
            <path d="m590-10-7 85-31 48 5 55-30 57 1 53-26 62-4 50" />
          </g>
          <path
            d="M-18 267C89 266 129 202 211 194S329 220 401 151 516 71 621 47"
            stroke="var(--color-surface)"
            strokeWidth="22"
          />
          <path
            d="M-18 267C89 266 129 202 211 194S329 220 401 151 516 71 621 47"
            stroke="var(--color-border)"
            strokeWidth="2"
            strokeDasharray="5 8"
          />
          <path
            d="M81 318H155Q174 318 184 301L219 247Q229 231 249 231H303Q323 231 336 216L385 160Q397 146 417 146H467Q486 146 497 130L522 93"
            stroke="var(--color-secondary)"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M81 318H155Q174 318 184 301L219 247Q229 231 249 231H303Q323 231 336 216L385 160Q397 146 417 146H467Q486 146 497 130L522 93"
            className="journey-line"
            pathLength="1"
            stroke="var(--color-signal)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="81" cy="318" r="15" fill="var(--color-secondary)" />
          <circle cx="81" cy="318" r="6" fill="var(--color-signal)" />
          <path
            d="M522 58c-15 0-27 12-27 27 0 20 27 43 27 43s27-23 27-43c0-15-12-27-27-27Z"
            fill="var(--color-secondary)"
          />
          <circle cx="522" cy="85" r="10" fill="var(--color-signal)" />
        </svg>
        <span className="route-art-vehicle">
          <Icon name="car" size="lg" className="text-on-primary" />
        </span>
        <span className="route-art-coordinate">S / 01</span>
      </div>
      <figcaption>
        <span className="route-art-caption-label">Example journey</span>
        <span className="route-art-caption-route">
          Arrival point <span aria-hidden="true">→</span> Destination
        </span>
      </figcaption>
    </figure>
  )
}
