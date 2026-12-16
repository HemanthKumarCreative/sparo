# Performance review

## Production measurements

Lighthouse 13.8.0 measured `/welcome` from a local optimized production build with demo mode disabled. Scores are out of 100.

| Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile, default simulated throttling | 99 | 100 | 100 | 100 | 0.8 s | 0 | 50 ms |
| Mobile, DevTools throttling | 84 | 100 | 100 | 100 | 2.5 s | 0 | 410 ms |
| Desktop, simulated throttling | 100 | 100 | 100 | 100 | 0.2 s | 0 | 0 ms |

Evidence: [mobile simulation](evidence/lighthouse-mobile-simulated.json), [mobile DevTools](evidence/lighthouse-mobile.json), [desktop](evidence/lighthouse-desktop.json). Each is one lab run. The DevTools mobile result falls short of the 95 performance target; style layout and script evaluation remain the main costs. Run on representative devices and networks before using these results as a release budget. TBT is a lab diagnostic and does not establish INP. Real user Core Web Vitals were not measured.

## Changes

- Static public content renders on the server; the walkthrough is a separate client component. Workspace styles load with the workspace.
- Error and not found pages use the public controls, preventing workspace styles from loading on the public page.
- Public artwork is local SVG. Preview images are compressed WebP and load lazily. Fonts are served as local assets.
- MapLibre loads through dynamic imports; its worker is copied locally during preparation. Maps and live API latency depend on the deployment environment.
- The service worker caches only a small allowlist of static assets. It never caches API responses, private drafts or ride data.
- Motion honors reduced motion. Image dimensions reserve layout space.
