const Traveller = ({
  className,
  shirt,
}: {
  className: string
  shirt: string
}) => (
  <g className={className}>
    <ellipse cx="0" cy="58" rx="20" ry="5.5" fill="color-mix(in srgb, var(--color-ink) 32%, transparent)" />
    <rect x="-11" y="28" width="8.5" height="26" rx="3.5" fill="var(--color-secondary)" />
    <rect x="2.5" y="28" width="8.5" height="26" rx="3.5" fill="var(--color-secondary)" />
    <path d="M-18 10c0-10 8-18 18-18s18 8 18 18v20H-18V10Z" fill={shirt} />
    <circle cx="0" cy="-16" r="12" fill="color-mix(in srgb, var(--color-signal) 38%, var(--color-surface))" />
    <path d="M-10-21c3-8 17-8 20 0v3H-10v-3Z" fill="var(--color-secondary)" />
    <rect x="16" y="18" width="16" height="20" rx="3" fill="var(--color-signal)" />
    <path d="M20 14h8v5h-8z" fill="var(--color-secondary)" />
    <path d="M14 22h-10" stroke="var(--color-accent)" strokeWidth="3.5" strokeLinecap="round" />
  </g>
)

/** Illustrated shared-travel scene. Decorative; the figure caption carries the meaning. */
export const HeroEcosystemScene = () => (
  <svg
    className="hero-eco-scene"
    viewBox="0 0 640 540"
    fill="none"
    aria-hidden="true"
    focusable="false"
  >
    <g className="hero-eco-city">
      <ellipse cx="312" cy="286" rx="286" ry="208" fill="color-mix(in srgb, var(--color-primary) 38%, var(--color-secondary))" />
      <g stroke="color-mix(in srgb, var(--color-accent) 34%, transparent)" strokeWidth="12" strokeLinecap="round">
        <path d="M42 156c96 20 172-24 276-10 70 10 132 38 248 16" />
        <path d="M30 258c112-10 180 36 298 18 78-12 150-42 250-18" />
        <path d="M46 362c98 24 182-18 298 6 72 14 140 10 228-14" />
        <path d="M112 78c20 90-10 160 12 256 12 54-8 108 10 164" />
        <path d="M246 54c-14 96 20 160 4 254-8 58 18 114 6 178" />
        <path d="M392 48c18 92-12 168 8 258 10 48-10 112 8 178" />
        <path d="M524 70c-16 94 14 164-6 256-10 52 16 108 4 168" />
      </g>
      <g fill="color-mix(in srgb, var(--color-accent) 18%, transparent)">
        <rect x="154" y="124" width="52" height="38" rx="7" />
        <rect x="168" y="400" width="62" height="34" rx="7" />
        <rect x="468" y="392" width="54" height="36" rx="7" />
      </g>
      <g className="hero-eco-trees" fill="color-mix(in srgb, var(--color-signal) 30%, var(--color-primary))">
        <circle cx="136" cy="208" r="13" />
        <circle cx="508" cy="214" r="14" />
        <circle cx="148" cy="468" r="11" />
        <circle cx="500" cy="456" r="12" />
      </g>
    </g>

    <g className="hero-eco-landmark hero-eco-airport" transform="translate(46 62)">
      <rect x="0" y="34" width="112" height="42" rx="10" fill="var(--color-primary)" />
      <rect x="12" y="46" width="22" height="14" rx="3" fill="var(--color-accent)" />
      <rect x="42" y="46" width="22" height="14" rx="3" fill="var(--color-accent)" />
      <rect x="72" y="46" width="22" height="14" rx="3" fill="var(--color-accent)" />
      <rect x="86" y="0" width="14" height="36" rx="4" fill="var(--color-secondary)" />
      <rect x="78" y="0" width="30" height="10" rx="4" fill="var(--color-signal)" />
      <path d="M20 26h48l12 10H14l6-10Z" fill="color-mix(in srgb, var(--color-surface) 80%, var(--color-accent))" />
      <text x="56" y="96" textAnchor="middle" fill="var(--color-accent)" fontSize="13" fontFamily="var(--font-body)" fontWeight="700">Airport</text>
    </g>

    <g className="hero-eco-landmark hero-eco-rail" transform="translate(214 40)">
      <rect x="10" y="32" width="104" height="44" rx="10" fill="var(--color-primary)" />
      <path d="M10 38c22-26 82-26 104 0" fill="var(--color-secondary)" />
      <rect x="24" y="48" width="20" height="16" rx="3" fill="var(--color-accent)" />
      <rect x="52" y="48" width="20" height="16" rx="3" fill="var(--color-accent)" />
      <rect x="80" y="48" width="20" height="16" rx="3" fill="var(--color-accent)" />
      <path d="M0 82h124" stroke="var(--color-signal)" strokeWidth="4" />
      <path d="M10 90h104" stroke="color-mix(in srgb, var(--color-accent) 55%, transparent)" strokeWidth="2.5" />
      <text x="62" y="110" textAnchor="middle" fill="var(--color-accent)" fontSize="13" fontFamily="var(--font-body)" fontWeight="700">Railway</text>
    </g>

    <g className="hero-eco-landmark hero-eco-bus" transform="translate(348 86)">
      <rect x="8" y="36" width="104" height="40" rx="10" fill="var(--color-primary)" />
      <rect x="0" y="20" width="120" height="18" rx="5" fill="var(--color-secondary)" />
      <rect x="22" y="46" width="34" height="16" rx="3" fill="var(--color-signal)" />
      <circle cx="32" cy="80" r="8" fill="var(--color-ink)" />
      <circle cx="90" cy="80" r="8" fill="var(--color-ink)" />
      <circle cx="32" cy="80" r="3" fill="var(--color-accent)" />
      <circle cx="90" cy="80" r="3" fill="var(--color-accent)" />
      <text x="60" y="106" textAnchor="middle" fill="var(--color-accent)" fontSize="13" fontFamily="var(--font-body)" fontWeight="700">Bus stand</text>
    </g>

    <g className="hero-eco-routes">
      <path
        className="hero-eco-route hero-eco-route-a"
        d="M128 392C142 340 176 312 228 292c46-16 66-48 80-90"
        pathLength="1"
        stroke="color-mix(in srgb, var(--color-accent) 78%, var(--color-primary))"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        className="hero-eco-route hero-eco-route-b"
        d="M214 416C248 390 270 356 292 332c20-38 10-70 0-108"
        pathLength="1"
        stroke="color-mix(in srgb, var(--color-surface) 48%, var(--color-primary))"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        id="hero-eco-shared-path"
        className="hero-eco-route hero-eco-route-shared"
        d="M292 308C344 278 404 274 456 250c36-12 64-8 92-52"
        pathLength="1"
        stroke="var(--color-signal)"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <g className="hero-eco-chevrons" fill="var(--color-secondary)">
        <path d="M404 276l12 7-12 7Z" />
        <path d="M468 258l12 7-12 7Z" />
        <path d="M528 236l12 7-12 7Z" />
      </g>
    </g>

    <g className="hero-eco-markers">
      <g className="hero-eco-marker" transform="translate(128 392)">
        <circle className="hero-eco-pulse" r="18" fill="color-mix(in srgb, var(--color-signal) 30%, transparent)" />
        <circle r="9" fill="var(--color-secondary)" />
        <circle r="4" fill="var(--color-signal)" />
      </g>
      <g className="hero-eco-marker" transform="translate(214 416)">
        <circle className="hero-eco-pulse" r="18" fill="color-mix(in srgb, var(--color-accent) 32%, transparent)" />
        <circle r="9" fill="var(--color-secondary)" />
        <circle r="4" fill="var(--color-accent)" />
      </g>
      <g className="hero-eco-marker hero-eco-meeting" transform="translate(292 308)">
        <circle className="hero-eco-pulse" r="22" fill="color-mix(in srgb, var(--color-signal) 34%, transparent)" />
        <circle r="12" fill="var(--color-signal)" />
        <circle r="5" fill="var(--color-secondary)" />
      </g>
      <g className="hero-eco-marker hero-eco-dest" transform="translate(548 198)">
        <g className="hero-eco-dest-pin">
          <path d="M0-26c-14 0-24 11-24 24 0 18 24 40 24 40s24-22 24-40c0-13-10-24-24-24Z" fill="var(--color-signal)" />
          <circle cy="-4" r="7" fill="var(--color-secondary)" />
        </g>
      </g>
    </g>

    <g className="hero-eco-people">
      <g transform="translate(128 328)">
        <Traveller className="hero-eco-traveller hero-eco-traveller-a" shirt="var(--color-primary)" />
      </g>
      <g transform="translate(214 352)">
        <Traveller className="hero-eco-traveller hero-eco-traveller-b" shirt="color-mix(in srgb, var(--color-primary) 70%, var(--color-ink))" />
      </g>
    </g>

    <g className="hero-eco-avatars">
      <g className="hero-eco-avatar" transform="translate(246 278)">
        <g className="hero-eco-avatar-body">
          <circle r="15" fill="var(--color-surface)" />
          <circle r="11.5" fill="color-mix(in srgb, var(--color-signal) 48%, var(--color-surface))" />
        </g>
      </g>
      <g className="hero-eco-avatar" transform="translate(272 270)">
        <g className="hero-eco-avatar-body">
          <circle r="15" fill="var(--color-surface)" />
          <circle r="11.5" fill="color-mix(in srgb, var(--color-accent) 72%, var(--color-primary))" />
        </g>
      </g>
    </g>

    <g className="hero-eco-cab" transform="translate(430 248) rotate(-18)">
      <ellipse cx="0" cy="20" rx="34" ry="6" fill="color-mix(in srgb, var(--color-ink) 32%, transparent)" />
      <rect x="-36" y="-10" width="72" height="24" rx="10" fill="var(--color-signal)" />
      <path d="M-20-10h34l12 12H-28l8-12Z" fill="var(--color-secondary)" />
      <rect x="-12" y="-5" width="14" height="9" rx="2" fill="var(--color-accent)" />
      <rect x="5" y="-5" width="14" height="9" rx="2" fill="var(--color-accent)" />
      <circle cx="-20" cy="14" r="7.5" fill="var(--color-ink)" />
      <circle cx="20" cy="14" r="7.5" fill="var(--color-ink)" />
      <circle cx="-20" cy="14" r="3" fill="var(--color-accent)" />
      <circle cx="20" cy="14" r="3" fill="var(--color-accent)" />
    </g>
  </svg>
)
