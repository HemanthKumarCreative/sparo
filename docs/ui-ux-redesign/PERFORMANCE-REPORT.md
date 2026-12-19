# Performance review

## Final production build on 18 December 2026

The public page at `/welcome` reached **99/100 median performance** on both mobile profiles. All six mobile runs exceeded 95. The production server used demo mode off. Each Lighthouse 13.8.0 audit started a new browser. The mobile profiles used the regular Lighthouse mobile settings with simulated or DevTools throttling, including a 4× CPU slowdown.

| Profile | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Mobile, simulated](evidence/lighthouse-mobile-simulated.json) | 99 | 100 | 100 | 100 | 0.6 s | 0 | 130 ms |
| [Mobile, DevTools](evidence/lighthouse-mobile.json) | 99 | 100 | 100 | 100 | 1.7 s | 0 | 3 ms |
| [Desktop, simulated](evidence/lighthouse-desktop.json) | 100 | 100 | 100 | 100 | 0.2 s | 0.005 | 0 ms |

The [simulated scores](evidence/lighthouse-mobile-simulated-runs.json) were 96, 99 and 100. The [throttled scores](evidence/lighthouse-mobile-runs.json) were 99, 99 and 99. Each mobile row shows the single run selected by median performance score, with its own timings. Total blocking time (TBT) was 2.918 ms in the selected throttled run, rounded to 0 ms in the Lighthouse display. Across all mobile runs, largest contentful paint (LCP) was 0.6–1.7 s and cumulative layout shift (CLS) was zero.

## What changed

- [Earlier diagnostics](evidence/mobile-diagnostics.json) traced the longest repeated task to a 229 KB framework chunk containing React DOM. The earlier production HTML loaded seven modern scripts totaling 467,074 uncompressed bytes. The page now has one embedded module of 2,538 bytes and no external script requests. That removes over 99% of the initial JavaScript by source size. The calculation excludes legacy fallbacks, markup, other resources and transport overhead.
- The welcome page uses the shared CSS and builds only the Tailwind utilities used by its components. Stylesheet source size fell from 51,019 to 27,390 bytes, down 46%. Fonts, artwork, responsive image sizes and motion preferences are unchanged. Lighthouse still flags render-blocking styles.
- Only `/welcome` uses Next’s Pages Router with `unstable_runtimeJS: false`. It renders the existing marketing components at build time. The device switch at `/`, ride links, rider workspace and install guide retain the App Router. Rerun the production tests after framework upgrades because the opt-out is experimental.
- The public page and app share the walkthrough and service worker handlers. A selected preview starts loading immediately and retains its reserved space. The active button keeps its pressed state and keyboard focus. [Production checks](evidence/production-pages.json) cover the three previews, native FAQs, links and a 4 KiB script budget. [PWA checks](evidence/pwa-browser.json) exercise offline retry and dismissal of an update on the static page.

## Visual and interaction checks

[Windows Chrome comparisons](evidence/welcome-comparison.json) cover the full page and the Matches and Ride previews at 320, 375, 390, 768 and 1,440 CSS pixels. All five measured element bounds matched at each width. All ten alternate previews and three of the five full pages matched pixel for pixel on the first capture. At 375 and 768 the only differences were 46 and nine pixels respectively inside the SVG route artwork. Repeating both widths twice on the same build produced an exact match for both, with the 46 pixels varying again on the second 375 capture. All original and repeated comparison counts are included.

[Production browser checks](evidence/production-pages.json) recorded Event Timing with a 16 ms reporting threshold. The longest reported interaction on the public page was 24 ms at desktop size and 16 ms on the phone profile. The install guide reached 64 ms on each. All 59 steps across 12 guide choices passed on both profiles.

## Environment and earlier measurements

Next 16.4.6 served the Windows-built production files locally under Ubuntu on WSL2. Playwright Chromium 160.0.8195.19 ran the final audits. The server response matched the generated HTML byte for byte before measurement. The [comparison record](evidence/welcome-comparison.json) includes the build hash.

The [earlier Windows review](evidence/lighthouse-before-static.json) scored 87 simulated and 88 median with DevTools throttling. During this follow-up, Windows experienced heavy memory paging and browser timeouts. A fresh Windows simulation before the change scored 71 and an intermediate external-module version scored 62. Neither corresponding Windows throttled attempt returned a numeric score. The browser and system conditions changed, so the improvement cannot be attributed entirely to the code.

[Before scoping CSS](evidence/lighthouse-before-scoped-css.json), the same Linux browser produced simulated scores from 61 to 99, with a median of 93 across five attempts. The two DevTools sets scored 97, 98, 47 and 99, 99, 99. The slowest run recorded 5.1 s LCP. Earlier stages are available [before the preview optimization](evidence/lighthouse-pre-preview.json) and [before the combined walkthrough](evidence/lighthouse-before-walkthrough.json).

These are local lab results for the public welcome page. They cannot establish field INP or scores for signed-in trips, live service latency, installed startup or physical phones.

## Reproduction

Start a production build with demo mode disabled on port 3188 as described in the [test report](TEST-REPORT.md). Use `SPARO_BROWSER=chromium` for Playwright’s installed Chromium or omit it for installed Chrome. Run each command separately after the previous one finishes.

```sh
node scripts/validate-production-pages.mjs
node scripts/validate-production-pwa.mjs
node scripts/measure-public-page.mjs
```

The measurement script preserves unscored attempts and selects the median of three numeric scores per mobile profile. It permits up to two additional attempts if scores are missing. Use `--simulate-mobile` for only the simulated mobile profile. Reserve `--resume-mobile` for an interrupted DevTools set on the same build, URL and browser.
