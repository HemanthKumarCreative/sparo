# Route and journey coverage

| Route | Surface and behavior | Verification |
| --- | --- | --- |
| `/` | Desktop public site; phone, touch, standalone and ride links open the rider workspace. Invite links continue into the rider app. | Browser entry tests at desktop, tablet and phone sizes |
| `/welcome` | Public site on any screen; walkthrough, questions, trust and installation links | Responsive, axe, visual and walkthrough tests |
| `/app` | Sign in, onboarding, private planning, match review, ride management and profile on any screen | Demo journeys, responsive, axe, local HTTP error recovery and visual tests |
| `/install` | Browser selection, step navigation, session progress, QR, native prompt when offered and manual guidance | Guide, prompt event, responsive, axe and visual tests |
| `/share/[token]` | Server rendered read only progress; unavailable, expired and revoked links have a recovery path | Demo share and axe tests; API remains authoritative |
| `/manifest.webmanifest` | PWA identity, scope, start URL and icons | Production browser validation |
| Error and not found | Retry or return to the public site | Source review. Missing route status, recovery link and accessibility checked in browser |

## Workspace states

| Journey | Actions and privacy |
| --- | --- |
| Account | Request and verify an OTP, finish profile setup, edit details or sign out. Session expiry returns to sign in. |
| Plan | Search, type coordinates or choose a map/GPS pin. Confirm destination and pickup. Choose departure, seats, luggage and preferences. Review conflicting drafts before overwriting. |
| Discover | Review ranked compatibility and its meaning, inspect details, request to join or create a pool. Refresh expired results. No seat is reserved by viewing a match. |
| Joiner | Review request status and confirmed ride actions in My rides. Exact member details are only available after authorization. |
| Host | Review incoming proposals, accept or decline, coordinate a cab and manage eligible ride actions. |
| Coordinate | Ride tabs provide route, chat and fare information; sharing location is explicit. Fare and UPI attestations are recorded by participants. |
| Family sharing | In Chat, open attachments and choose Family once the cab is confirmed or the ride is in transit. Choose progress with approximate areas or status only. The creator can revoke the link. |
| Scheduled | Publish and manage a scheduled trip and review proposals when the API permits them. |
| Safety | Profile contains trust, blocks and account deletion. Ride overview exposes reports, optional chat evidence and feedback in eligible terminal states. |

Ticket upload, flight verification and push delivery are not supported in this repository. The site explains manual entry. The API owns validation, authorization, matching and state transitions.
