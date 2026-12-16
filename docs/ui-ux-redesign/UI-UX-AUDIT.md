# Baseline UI and UX audit

Screenshots in screenshots/ use local demo mode. Chrome viewport emulation covers 390 × 844, 768 × 1024 and 1440 × 900. The browser review also covered the share route.

| Observation | Impact | Response |
| --- | --- | --- |
| Full-frame driving photo hides the product’s route and sharing concept | The landing page says little about the actual task above the fold | Use original route artwork, clear positioning and a direct app entry. |
| Desktop app remains a narrow phone column | Large screens waste space and make navigation harder to discover | Provide an explicit desktop app route and responsive navigation. |
| Phone onboarding uses a large centered card and a decorative wash | Progress and privacy context have little visual hierarchy | Use a quiet task surface, readable progress and clear supporting links. |
| Planning can start with a blank map while tiles load | Search and fallback need prominence on slow connections | Keep search first and explain map recovery without changing location logic. |
| Empty rides and profile controls repeat dense card styling | Important next actions compete with secondary settings | Refine shared surfaces, spacing, disclosure and status styles. |
| Demo trust metrics can look like real account history | Test data could be mistaken for production data | Label the demo environment and its sample trust information. |
| Install instructions were static and only covered two browsers | Users cannot reliably choose instructions or recover | Add a device selector, capability based prompt and step guide. |
| Family link has little context on privacy | Readers may overestimate precision | Keep read-only and approximate sharing explicit. |

The existing app already has labeled forms, live status messages, explicit confirmations, keyboard-aware dialogs and reduced motion rules. Retain these behaviors while refining their presentation. No ticket upload or safety verification is implied.

## Follow-up review

| Finding | Revision | How to check |
| --- | --- | --- |
| A draft conflict could silently overwrite a newer version. A failed save could retry repeatedly. | Show the two versions and wait for a choice. Reuse an uncertain command ID and keep subsequent edits queued. | `tests/integration/recovery.spec.ts` |
| A snapped preview could replace a confirmed stop. Unavailable maps also removed the edit buttons. | Keep the original coordinates, surface road distance warnings, allow manual entry and keep both stops editable. | Compare the search request with the selected point. Disable maps and retry a service-area check. |
| A failed profile or rides request could look like a sign-out or an empty account. | Separate loading, retry and genuine empty states. | Inject a temporary server error for each endpoint. |
| The selected pickup marker disappeared under its own label. A fixed review sheet could cover setup on landscape phones. | Place both editable labels above the map and scroll the setup as one document. | [Phone setup](screenshots/after-mobile-setup.png) and hit testing at 568 × 320. |
| Reviewing an interrupted join after changing tabs could send a new command. | Keep the review and command key available, prevent clearing the trip and allow an explicit retry. | Intercept both attempts and compare the payload and key. |
| Labels for the same co-rider differed between panels. Ride details left a vacant sidebar on desktop. | Reuse the rider numbering helper and give the overview the full working width. | [Desktop ride](screenshots/after-desktop-ride.png), [mobile ride](screenshots/after-mobile-ride.png) and coordination tests. |
| The install illustration pushed the controls below the first phone screen. A late browser callback could undo a successful install. | Lead with the step, shorten the diagram, keep progress per tab and let the installed signal win. | [Phone guide](screenshots/production-mobile-install.png) and injected install events. |
| A retry from the offline page always opened the app root. | Reload the requesting URL and leave private data outside the cache. | `scripts/validate-production-pwa.mjs` |
