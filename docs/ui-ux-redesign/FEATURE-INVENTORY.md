# Feature inventory

The web app owns presentation and calls `costride-api` using the shared contracts. The API remains authoritative. This inventory describes supported capabilities, including paths whose controls appear only in eligible ride states.

| Journey | Supported actions and boundaries | Main owners |
| --- | --- | --- |
| Identity | Phone OTP, resend, session expiry and sign out; first-time name and optional gender | onboarding, use-rider-session |
| Private planning | Search, enter coordinates, add stop names or select a map or GPS pin, explicit pin confirmation, departure window and time zone, party and preferences, private draft restore, conflict review, retry and clear | trip-planner, location-editor, trip-details, use-trip-draft |
| Discovery | Preview route, inspect advisory matches, review details, request or join where permitted, create a pool | trip-route-step, live-matches |
| Ride management | View active and archived rides, outgoing and incoming requests, accept or decline, cancel or leave when permitted | my-rides, join-inbox, ride-dashboard |
| Coordination | Cab details and booking coordination, ride status, chat, explicit location sharing, last shared positions and time-limited family links in Chat | booking-panel, travel-controls, live-room |
| Fare | Enter or review fare, split, UPI peer payment attestation and receipts | fare-panel, settlement-panel |
| Scheduled travel | Publish and manage scheduled trips, review matches and activation proposals | schedule-publish, schedule-manage, scheduled-listings |
| Profile and privacy | Edit profile, review trust information, manage blocked riders and deletion requests. Report a co-rider from ride details and leave feedback after a terminal ride | profile-form, trust-summary, blocks-panel, report-help, feedback-panel |
| Family view | Status only or progress with approximate areas. Revoked and expired links show an unavailable state | /share/[token] |
| Install | Manifest, app icons and shell service worker; browser capabilities determine installation | manifest, service-worker-register, public/sw.js |

Matching cards do not expose private pins or contact details. Fit measures the extra travel time relative to the solo route. The server breaks ties by departure difference, extra time and pool ID. Seat availability can change before confirmation. Route previews use static road estimates. Cab booking is coordinated by riders; Sparo does not dispatch a vendor. Payment attestation is not bank confirmation. Ticket ingestion, flight verification and push delivery are not shipped.

The shared request contract does not support men-only matching. The planner explains its unavailability and prevents submitting an old draft with that setting. The API currently returns `contact_shared: false` and does not enforce `verifiedOnly` in its eligibility queries. The phone preference remains unavailable when that flag is false. These backend limits require a separate product decision before those controls can be enabled reliably.

Chat evidence is included in a report only when the rider selects the option. The app directs people in immediate danger to device emergency calling; Sparo does not provide staffed emergency response.

## Boundaries confirmed in source

- The existing sign-in flow restores an unexpired session from local storage in `src/lib/auth/persist.ts`. Earlier memory-only wording in `UX-CONTRACT.md` differs from this implementation. The redesign preserves the existing session mechanism. A temporary profile read failure offers a retry.
- Drafts retain rider-entered search text, optional stop names, coordinates, provenance and timing. Provider suggestions, reverse addresses and attribution stay in the rendered session. A saved draft can be restored after a reload. Unacknowledged edits can be lost on forced close.
- The API search contract in `costride-api/src/contracts/live.ts` allows five results. The matcher evaluates up to twenty candidates and passes the sorted list into that schema without an explicit final limit. More than five successful matches could fail validation. This is a source-review finding, unverified against live data. The backend and matching rules remain unchanged.
