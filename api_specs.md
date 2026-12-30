# CostRide API specifications

Complete HTTP + Socket.IO surface for `costride-api` as implemented today.

- **Base URL (local):** `http://127.0.0.1:4000`
- **Contract version:** `CONTRACT_VERSION` in `src/contracts/index.ts` (currently `1.0.0`)
- **Auth model:** phone OTP → opaque Bearer session (HMAC’d in Postgres, ~1 hour)
- **Not present:** Telegram Mini App auth, bot webhook, or `tg_id`

Schemas below mirror Zod contracts in `src/contracts/` and route validation in `src/routes/`.

---

## Conventions

### Headers

| Header | When | Notes |
| --- | --- | --- |
| `Authorization: Bearer <token>` | All authenticated routes | Token from OTP verify; ~43 URL-safe chars |
| `Idempotency-Key` | All mutating commands that require it | 8–128 chars: letters, digits, `_`, `-` |
| `Origin` | Browser requests | Must be listed in `CORS_ORIGINS` |
| `Content-Type` | JSON bodies | `application/json` |

Successful authenticated responses set `Cache-Control: no-store`.

### Idempotency

Replaying the same key + same input returns the stored success result. Same key + different input → `409 IDEMPOTENCY_CONFLICT`.

### Error envelope

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable message",
    "requestId": "fastify-request-id",
    "retryable": false
  }
}
```

`retryable` is `true` for HTTP `>= 500` or `429`.

Common codes: `UNAUTHENTICATED`, `ORIGIN_FORBIDDEN`, `NOT_FOUND`, `OTP_INVALID`, `PHONE_NOT_ALLOWED`, `PLACES_UNAVAILABLE`, `DISCOVERY_UNAVAILABLE`, `REALTIME_UNAVAILABLE`, `RECEIPTS_UNAVAILABLE`, `SERVICE_AREA_UNCONFIGURED`, Zod validation failures (typically `400`).

### Shared types

```ts
type Point = { lat: number; lng: number } // lat [-90,90], lng [-180,180]
type GeoPoint = Point & { label: string }  // label 1–200 chars
type DepartureWindow = { start: string; end: string } // ISO-8601 datetimes, end >= start
type MoneyPaise = number // int 0..10_000_000
type PoolStatus =
  | "OPEN" | "LOCKED" | "BOOKING_IN_PROGRESS" | "CAB_CONFIRMED"
  | "IN_TRANSIT" | "COMPLETED" | "SETTLED" | "CANCELLED" | "EXPIRED"

type TripRequest = {
  pickup: GeoPoint
  drop: GeoPoint
  departureWindow: DepartureWindow
  seatsNeeded: 1 | 2
  luggageUnits: number // 0..20
  womenOnly: boolean
  verifiedOnly: boolean
}
```

**Live trip windows:** departure start within ~45 minutes; window length ≤ 30 minutes.

**Scheduled trip windows:** departure 30 minutes–12 hours ahead; window length ≤ 30 minutes.

---

## 1. Health & metrics

### `GET /health/live`

Unauthenticated. Process liveness.

**Response `200`**

```json
{ "status": "ok", "phase": 2 }
```

### `GET /health/ready`

Unauthenticated. Dependency readiness for the implemented backend.

**Response `200` / `503`**

```json
{
  "status": "ready" | "not_ready",
  "scope": "implemented_backend",
  "checks": {
    "configuration": "ok" | "unavailable",
    "postgres": "ok" | "unavailable",
    "migrations": "ok" | "unavailable",
    "discovery": "ok" | "unavailable",
    "osrm": "ok" | "unavailable",
    "workers": "ok" | "unavailable"
  }
}
```

Exact check keys depend on configuration. Labels are ok/unavailable only (no secrets).

### `GET /metrics`

Unauthenticated. In-process metrics snapshot (implementation-defined object).

---

## 2. Authentication

### `POST /api/auth/otp/request`

Unauthenticated. Rate limit: **6 / minute**.

**Body**

```json
{ "phone": "+919876543210" }
```

- E.164 (`^\+[1-9]\d{6,14}$`)
- With `OTP_ALLOW_COUNTRY=IN`, only `+91…` accepted

**Response `200`**

```json
{ "ok": true }
```

With `SMS_PROVIDER=dev`, the OTP is logged to the server console. With `msg91`, SMS is sent via configured Flow API.

### `POST /api/auth/otp/verify`

Unauthenticated. Rate limit: **12 / minute**.

**Body**

```json
{ "phone": "+919876543210", "code": "123456" }
```

**Response `200`**

```json
{
  "token": "<opaque-bearer>",
  "expiresAt": "2026-05-06T05:00:00.000Z"
}
```

Creates or reuses the user by `phone_e164`. Default display name: `Rider <last4>`. Restricted users cannot create sessions.

**Errors:** `401 OTP_INVALID`, `400 PHONE_NOT_ALLOWED`

### `POST /api/auth/logout`

Auth required. Revokes the current session.

**Response `204`** (empty body)

---

## 3. Profile, drafts, route preview, location check

### `GET /api/me`

Auth required.

**Response `200`**

```json
{
  "id": "<uuid>",
  "display_name": "Rider 3210",
  "contact_shared": false,
  "gender": "UNDISCLOSED",
  "profile_version": 1,
  "upi_vpa": null,
  "pool_id": null
}
```

`gender`: `WOMAN` | `MAN` | `OTHER` | `UNDISCLOSED`.  
`pool_id`: active membership pool, else `null`.

### `PATCH /api/me`

Auth + **Idempotency-Key**. Rate limit: **10 / minute**.

**Body** (at least one editable field)

```json
{
  "expectedVersion": 1,
  "displayName": "Hemanth",
  "gender": "MAN",
  "upiVpa": "hemanth@upi",
  "clearUpiVpa": true
}
```

- Cannot set both `upiVpa` and `clearUpiVpa`
- Stale version → `409 PROFILE_VERSION_CONFLICT`
- Gender change away from `WOMAN` while on women-only commitment → `409 PROFILE_COMMITMENT_CONFLICT`

**Response `200`:** profile fields (`id`, `display_name`, `gender`, `contact_shared`, `profile_version`, `upi_vpa`)

### `GET /api/me/trip-draft`

Auth required. Returns private 24-hour draft envelope.

**Response `200`**

```json
{
  "draft": {
    "version": "<uuid>",
    "data": {
      "pickup": { /* LocationDraft */ },
      "drop": { /* LocationDraft */ },
      "settings": { /* TripSettings optional */ }
    },
    "expiresAt": "2026-05-07T04:00:00.000Z"
  }
}
```

`draft` may be `null`.

### `PUT /api/me/trip-draft`

Auth required. Body limit 16 KiB. Rate limit: **60 / minute**.

**Body**

```json
{
  "expectedVersion": "<uuid-or-null>",
  "mutationId": "<uuid>",
  "data": {
    "pickup": {
      "query": "",
      "latitude": "12.97",
      "longitude": "77.59",
      "point": { "lat": 12.97, "lng": 77.59 },
      "source": "MAP",
      "accuracyM": null,
      "observedAt": "2026-05-06T04:00:00.000Z",
      "landmark": "Gate 3",
      "confirmedAt": "2026-05-06T04:00:01.000Z"
    },
    "drop": { /* same shape */ },
    "settings": {
      "kind": "LIVE",
      "departureStart": "2026-05-06T10:30",
      "departureEnd": "2026-05-06T10:45",
      "timeZone": "Asia/Kolkata",
      "seatsNeeded": 1,
      "luggageUnits": "0",
      "womenOnly": false,
      "verifiedOnly": false
    }
  }
}
```

UUID revision + `mutationId` protect concurrent edits. Place provider IDs are never persisted in drafts.

### `POST /api/routes/preview`

Auth required. Rate limit: **20 / minute**.

**Body:** `TripRequest` (same as pool create).

**Response `200`**

```json
{
  "route": {
    "distanceM": 18500,
    "durationS": 2100,
    "mapVersion": "…",
    "geometry": [[77.59, 12.97], [77.70, 13.19]],
    "waypoints": [
      { "requested": { "lat": 12.97, "lng": 77.59 }, "snapped": { "lat": 12.9701, "lng": 77.5901 }, "distanceM": 12 },
      { "requested": { "lat": 13.19, "lng": 77.70 }, "snapped": { "lat": 13.1901, "lng": 77.7001 }, "distanceM": 8 }
    ]
  },
  "checkedAt": "2026-05-06T04:00:00.000Z",
  "trafficModel": "STATIC_ROAD_ESTIMATE",
  "accessVerified": false,
  "snapWarningM": 20
}
```

Creates no commitment. Geometry is `[lng, lat]` pairs.

### `POST /api/locations/check`

Auth required. Rate limit: **30 / minute**.

**Body**

```json
{ "point": { "lat": 12.97, "lng": 77.59 } }
```

**Response `200`**

```json
{
  "point": { "lat": 12.97, "lng": 77.59 },
  "inServiceArea": true
}
```

Uses global validity or configured operating polygon (`SERVICE_AREA_MODE`). Independent of place provider.

---

## 4. Places

Require auth. Rate limit: **30 / minute** each. Return `503 PLACES_UNAVAILABLE` when `PLACE_PROVIDER=disabled`.

Provider: `ola` | `photon`. Always `cachePolicy: "NO_STORE"`, `requiresPinConfirmation: true`.

### `POST /api/places/search`

**Body**

```json
{ "query": "Kempegowda", "bias": { "lat": 12.97, "lng": 77.59 } }
```

`query` 2–200 chars; `bias` optional.

**Response `200`**

```json
{
  "provider": "photon",
  "cachePolicy": "NO_STORE",
  "requiresPinConfirmation": true,
  "results": [
    { "placeId": "…", "label": "…", "point": { "lat": 13.19, "lng": 77.70 } }
  ],
  "attributionHtml": ["…"]
}
```

Max 10 results. Suggestions do not confirm a road side or reserve a route.

### `POST /api/places/details`

**Body**

```json
{ "placeId": "…" }
```

**Response `200`**

```json
{
  "provider": "photon",
  "cachePolicy": "NO_STORE",
  "requiresPinConfirmation": true,
  "placeId": "…",
  "label": "…",
  "point": { "lat": 13.19, "lng": 77.70 },
  "inServiceArea": true,
  "attributionHtml": ["…"]
}
```

Photon `placeId` is a signed, provider-bound ~10-minute selection. Expiry → `PLACE_SELECTION_EXPIRED` (422); tamper → `INVALID_PLACE_SELECTION` (422).

### `POST /api/places/reverse`

**Body**

```json
{ "point": { "lat": 12.97, "lng": 77.59 } }
```

**Response `200`**

```json
{
  "provider": "ola",
  "cachePolicy": "NO_STORE",
  "requiresPinConfirmation": true,
  "point": { "lat": 12.97, "lng": 77.59 },
  "inServiceArea": true,
  "results": [{ "placeId": "…", "label": "…" }],
  "attributionHtml": ["…"]
}
```

Returned `point` is the **original selected pin**; suggestions never move it.

---

## 5. Blocks

### `GET /api/blocks`

Auth required. Query: optional `?before=<subjectUuid>` cursor.

**Response `200`**

```json
{
  "items": [
    { "id": "<uuid>", "display_name": "…", "created_at": "…" }
  ],
  "nextCursor": "<uuid-or-null>"
}
```

Up to 100 outgoing blocks. No contact data.

### `POST /api/blocks`

Auth + **Idempotency-Key**. Rate limit: **10 / minute**.

**Body**

```json
{ "subjectId": "<uuid>" }
```

Requires a recorded shared pool or join-request relationship. Self-block rejected. Unknown/unrelated → `NOT_FOUND`.

**Response `200`:** includes `currentPoolRequiresReview` when the pair still shares a live commitment.

### `DELETE /api/blocks/:subjectId`

Auth + **Idempotency-Key**. Rate limit: **10 / minute**. Removes only the caller’s block.

---

## 6. Pools (live)

Mutations below require **Idempotency-Key** unless noted.

### `POST /api/pools`

Auth + Idempotency-Key. Rate limit: **5 / minute**. Status **201**.

**Body:** `TripRequest`

**Response**

```json
{
  "poolId": "<uuid>",
  "version": 1,
  "status": "OPEN"
}
```

Server routes via OSRM; clients cannot supply baseline distance/duration. Creates membership, discovery deadline, audit, outbox atomically. The discovery deadline is 30 minutes after creation or the departure start, whichever is later.

### `GET /api/pools/:id`

Auth required. Member-only snapshot; others get `404`.

**Response `200`:** `MemberPool`

```json
{
  "id": "<uuid>",
  "version": 1,
  "status": "OPEN",
  "plan_state": "CURRENT",
  "host_id": "<uuid>",
  "booker_id": null,
  "departure_start": "…",
  "departure_end": "…",
  "discovery_expires_at": "…",
  "max_seats": 3,
  "max_luggage_units": 4,
  "riders": [ /* RiderLeg[] 1..3 */ ],
  "route_version": 1,
  "route": {
    "stops": [{ "riderId": "…", "kind": "PICKUP", "point": { "lat": 0, "lng": 0, "label": "…" } }],
    "distanceM": 0,
    "durationS": 0
  }
}
```

`plan_state`: `CURRENT` | `NEEDS_REPLAN` | `AWAITING_CONSENT`. When `NEEDS_REPLAN`, `route` may be `null`.

### `GET /api/pools/:id/invite`

Auth required. Privacy-filtered invite preview (no names, pins, geometry, or fares).

**Response `200`**

```json
{
  "poolId": "<uuid>",
  "version": 1,
  "participants": 1,
  "departureWindow": { "start": "…", "end": "…" },
  "preferences": { "womenOnly": false, "verifiedContactOnly": false },
  "requiresRouteCheck": true,
  "quoteType": "UNAVAILABLE"
}
```

Ineligible / full / booked pools → `404`.

### `POST /api/pools/:id/cancel`

Auth + Idempotency-Key. Host-only; unmatched `OPEN` pool.

**Body**

```json
{ "expectedVersion": 1 }
```

### `POST /api/pools/:id/leave`

Auth + Idempotency-Key.

**Body**

```json
{ "expectedVersion": 1, "reason": "optional ≤300 chars" }
```

Releases membership; may hand off host; empty pool → `CANCELLED`; nonempty → `LOCKED` + `NEEDS_REPLAN`. Not available after booker assignment without booking release.

### `POST /api/pools/:id/replan`

Auth + Idempotency-Key. Host-only.

**Body**

```json
{ "expectedVersion": 1, "rematch": false }
```

Solo remaining rider requires `rematch: true`.

### `POST /api/pools/:id/plan-consents`

Auth + Idempotency-Key.

**Body**

```json
{
  "expectedVersion": 1,
  "routeVersion": 2,
  "decision": "ACCEPT" | "DECLINE"
}
```

---

## 7. Pool chat & live locations (REST)

Require Redis-backed realtime services; otherwise `503 REALTIME_UNAVAILABLE`.

### `GET /api/pools/:id/chat`

Auth + active membership.

**Response `200`**

```json
{
  "poolId": "<uuid>",
  "messages": [
    {
      "poolId": "<uuid>",
      "messageId": "<uuid>",
      "clientMessageId": "<uuid>",
      "senderId": "<uuid>",
      "senderName": "…",
      "text": "…",
      "sentAt": "…"
    }
  ]
}
```

Buffer capped by policy (`chatBuffer`, default 50). Max message length default 500 chars.

### `POST /api/pools/:id/chat`

Auth + Idempotency via `clientMessageId`. Rate limit: **30 / minute**. Status **201**.

**Body**

```json
{
  "clientMessageId": "<uuid>",
  "text": "On my way"
}
```

Also fans out Socket.IO `chat.message`.

### `GET /api/pools/:id/locations`

Auth + membership.

**Response `200`**

```json
{
  "poolId": "<uuid>",
  "peers": [
    {
      "poolId": "<uuid>",
      "riderId": "<uuid>",
      "point": { "lat": 12.97, "lng": 77.59 },
      "accuracyM": 12,
      "observedAt": "…",
      "sequence": 3
    }
  ]
}
```

### `POST /api/pools/:id/locations`

Auth required. Rate limit: **30 / minute**.

**Body**

```json
{
  "point": { "lat": 12.97, "lng": 77.59 },
  "accuracyM": 12,
  "observedAt": "2026-05-06T04:00:00.000Z",
  "sequence": 3
}
```

Throttled by GPS interval policy; may emit Socket.IO `location.peer`.

---

## 8. Join requests

### `POST /api/pools/:id/join-requests`

Auth + Idempotency-Key. Rate limit: **5 / minute**. Status **201**.

**Body**

```json
{
  "expectedVersion": 1,
  "trip": { /* TripRequest */ }
}
```

Pending requests expire with the target ride’s open window (`discovery_expires_at` for `OPEN` pools, otherwise `departure_end`).

### `GET /api/join-requests/:id`

Auth required. Requester sees own preview; members may see proposed plan; others `404`.

### `GET /api/me/join-requests`

Auth required.

**Response `200`**

```json
{
  "requests": [
    {
      "requestId": "<uuid>",
      "poolId": "<uuid>",
      "poolVersion": 1,
      "status": "PENDING",
      "expiresAt": "…",
      "preview": {
        "departureMs": 0,
        "rider": { "riderId": "…", "distanceM": 0, "durationS": 0 }
      }
    }
  ],
  "truncated": false
}
```

Status: `PENDING` | `ACCEPTED` | `DECLINED` | `EXPIRED` | `SUPERSEDED`.

### `GET /api/pools/:id/join-requests`

Auth required. Host inbox (privacy-filtered pending requests).

### `GET /api/join-requests/:id/review`

Auth required. Full-route review for host/members (`JoinReview`).

### `POST /api/join-requests/:id/respond`

Auth + Idempotency-Key. Host-only.

**Body**

```json
{ "expectedVersion": 1, "decision": "ACCEPT" | "DECLINE" }
```

Third-rider accept may return `AWAITING_CONSENT` until existing non-host members consent; host then accepts again with a **new** idempotency key.

### `POST /api/join-requests/:id/consents`

Auth + Idempotency-Key. Existing member route consent.

**Body**

```json
{ "expectedVersion": 1, "decision": "ACCEPT" | "DECLINE" }
```

---

## 9. Booking & cab (manual)

No external cab vendor API. Cab details are rider-reported.

### `GET /api/pools/:id/booking`

Auth + membership. Returns `BookingView`: booker, suggested booker, ordered stops, transfer state, cab, capability flags.

### `POST /api/pools/:id/booking`

Auth + Idempotency-Key.

**Body** (discriminated by `action`)

| Action | Fields |
| --- | --- |
| `CLAIM` | `expectedVersion` |
| `RELEASE` | `expectedVersion`, `resolution`: `NOT_BOOKED` \| `CANCELLED`, `reason`, `confirmed: true` |
| `REQUEST_TRANSFER` | `expectedVersion`, `recipientId`, `handoverConfirmed: true` |
| `ACCEPT_TRANSFER` | `expectedVersion`, `transferId`, `responsibilityAccepted: true` |
| `DECLINE_TRANSFER` | `expectedVersion`, `transferId` |
| `CANCEL_TRANSFER` | `expectedVersion`, `transferId` |

**Response:** `{ poolId, version, status, bookerId, transferId?, transferExpiresAt? }`

### `POST /api/pools/:id/cab`

Auth + Idempotency-Key. Booker confirms external booking details.

**Body**

```json
{
  "expectedVersion": 1,
  "plate": "KA01AB1234",
  "model": "Swift Dzire",
  "provider": "Uber",
  "etaAt": "2026-05-06T05:15:00+05:30",
  "bookingConfirmed": true
}
```

Stored with `verification: "RIDER_REPORTED"`. Does not call a booking provider.

---

## 10. Travel progress

### `GET /api/pools/:id/travel`

Auth + membership. Returns `TravelView`: stops, members, pickup deadline, capability flags.

### `POST /api/pools/:id/travel`

Auth + Idempotency-Key.

**Body** (discriminated by `action`)

| Action | Required fields |
| --- | --- |
| `ARRIVE` | `expectedVersion`, `arrivedConfirmed: true` |
| `EXTEND_DEADLINE` | `expectedVersion`, `deadlineGeneration`, `extendConfirmed: true` |
| `NO_SHOW_REMOVE` | `expectedVersion`, `subjectId`, `deadlineGeneration`, `removalConfirmed: true` |
| `BOARD` | `expectedVersion` |
| `START_TRANSIT` | `expectedVersion`, `startConfirmed: true` |
| `MARK_DROP` | `expectedVersion` |
| `COMPLETE` | `expectedVersion`, `completeConfirmed: true` |
| `INTERRUPT` | `expectedVersion`, `reason` (1–300), `interruptConfirmed: true` |

**Response:** `{ poolId, version, status, action, pickupDeadline }`

---

## 11. Fares, payments, UPI, receipts

Currency: **INR**. Payment method: **UPI** peer attestation (not bank confirmation).

### `GET /api/pools/:id/fares`

Auth + membership. Returns `FareLedgerView` (revisions, allocations, capability flags).

### `POST /api/pools/:id/fares`

Auth + Idempotency-Key. Create fare revision.

**Body**

```json
{
  "expectedVersion": 1,
  "routeVersion": 1,
  "quoteType": "ESTIMATE" | "FINAL",
  "totalFarePaise": 45000,
  "charges": [
    {
      "kind": "TOLL",
      "amountPaise": 5000,
      "includedInTotal": true,
      "eligibleParticipants": [{ "id": "<uuid>", "passengers": 1 }],
      "reason": "Airport toll"
    }
  ],
  "receiptId": "<uuid-optional>"
}
```

### `POST /api/pools/:id/fare-decisions`

Auth + Idempotency-Key.

**Body**

```json
{ "action": "ACKNOWLEDGE", "revisionId": "<uuid>" }
```

or

```json
{ "action": "DISPUTE", "revisionId": "<uuid>", "note": "…" }
```

### `GET /api/pools/:id/payments`

Auth + membership. Returns `SettlementView` (obligations + events).

### `POST /api/pools/:id/payments`

Auth + Idempotency-Key.

| Action | Fields |
| --- | --- |
| `CREATE_OBLIGATIONS` | `revisionId` |
| `MARK_SENT` | `obligationId`, optional `note` |
| `CONFIRM` | `obligationId` |
| `DISPUTE` | `obligationId`, `note` |

Obligation statuses: `OPEN` | `SENT` | `CONFIRMED` | `DISPUTED` | `CANCELLED`.

### `GET /api/pools/:id/payments/:obligationId/upi`

Auth + membership. Builds `upi://pay?…` deep link from payee VPA.

**Response `200`:** `{ uri, vpa, payeeName, amountRupees, transactionNote, transactionRef, amountPaise, obligationId, poolId }`

### `POST /api/pools/:id/receipts`

Auth required. Rate limit: **10 / minute**. Status **201**. Needs `RECEIPT_STORAGE_PATH`.

**Body**

```json
{
  "contentBase64": "…",
  "contentType": "image/jpeg" | "image/png" | "application/pdf"
}
```

Max size: policy `receiptMaxBytes` (default 5 MiB).

**Response:** `{ id, poolId, uploadedBy, contentType, byteSize, createdAt }`

### `GET /api/pools/:id/receipts/:receiptId`

Auth + membership. Binary download with `Content-Type`, `Content-Length`, `ETag`, `Cache-Control: private, no-store`.

---

## 12. Scheduled pools & discovery

### `POST /api/scheduled-pools`

Auth + Idempotency-Key. Rate limit: **5 / minute**. Status **201**.

**Body**

```json
{
  "trip": { /* TripRequest */ },
  "flightNumber": "6E123" 
}
```

`flightNumber` optional context (not flight verification). Overlap checks prevent conflicting schedules/live trips.

**Response:** `{ listingId, version, status }` — status starts `OPEN`.

### `GET /api/scheduled-pools`

Auth required. Caller’s latest ≤100 listings (`truncated` flag).

### `POST /api/scheduled-pools/preview`

Auth required. Rate limit: **20 / minute**. Scheduled route preview (no commitment). Same preview shape as live route preview.

### `PATCH /api/scheduled-pools/:id`

Auth + Idempotency-Key.

| Action | Body |
| --- | --- |
| `EDIT` | `{ action, expectedVersion, details: { trip, flightNumber? } }` |
| `CANCEL` | `{ action, expectedVersion }` |
| `RECONFIRM` | `{ action, expectedVersion }` — opens ~30 min before departure |
| `ACTIVATE` | `{ action, expectedVersion }` — creates linked live `OPEN` pool |

### `GET /api/scheduled-pools/:id/matches`

Auth required (owner). Rate limit: **20 / minute**. Advisory scheduled match cards (`quoteType: "UNAVAILABLE"`). No reservation created.

### `POST /api/scheduled-pools/:id/activation-proposals`

Auth + Idempotency-Key. Rate limit: **5 / minute**. Status **201**.

**Body**

```json
{
  "otherListingId": "<uuid>",
  "expectedVersion": 1,
  "otherExpectedVersion": 1
}
```

Both listings must be `RECONFIRMED` and within activation window. Proposals expire ≤2 minutes.

### `GET /api/scheduled-pools/:id/activation-proposals`

Auth (owner). Latest ≤50 proposals + `truncated`.

### `GET /api/activation-proposals/:id`

Auth (participant). Private review: own pins, relative stop order, distance/duration, consent counts. Other rider identity/geometry remain private until shared membership.

### `POST /api/activation-proposals/:id/respond`

Auth + Idempotency-Key.

**Body**

```json
{ "decision": "ACCEPT" | "DECLINE" }
```

Second ACCEPT atomically creates one shared live pool + memberships. No cab booking is performed.

### `POST /api/routes/search`

Auth required. Rate limit: **20 / minute**. Requires discovery index (`REDIS_URL` + worker); else `503 DISCOVERY_UNAVAILABLE`.

**Body:** `TripRequest` (does **not** publish a listing).

**Response `200`:** `LiveSearchResult`

```json
{
  "solo": { /* SoloRoute */ },
  "matches": [ /* PublicMatchCard ≤5 */ ],
  "indexedAt": "…",
  "checkedAt": "…",
  "validUntil": "…",
  "truncated": false,
  "trafficModel": "STATIC_ROAD_ESTIMATE",
  "accessVerified": false
}
```

Match cards exclude exact pins, names, geometry, and payments. `quoteType` is always `UNAVAILABLE`. Search is advisory; join acceptance is authoritative.

---

## 13. Safety, trust, family share, deletion

### `POST /api/reports`

Auth + Idempotency-Key. Rate limit: **10 / minute**. Status **201**.

**Body**

```json
{
  "poolId": "<uuid>",
  "subjectId": "<uuid>",
  "category": "HARASSMENT" | "SAFETY" | "PAYMENT" | "NO_SHOW" | "OTHER",
  "note": "optional ≤500",
  "preserveEvidence": false
}
```

**Response:** `{ reportId, status: "OPEN", evidenceRef }`

### `POST /api/pools/:id/feedback`

Auth + Idempotency-Key. Rate limit: **10 / minute**. Status **201**.

**Body**

```json
{
  "subjectId": "<uuid>",
  "rating": "SMOOTH" | "LATE" | "REPORT" | "BLOCK",
  "note": "optional ≤300"
}
```

**Response:** `{ feedbackId, rating, blockSuggested }`

### `GET /api/me/trust`

Auth required.

**Response `200`**

```json
{
  "completedTrips": 0,
  "trustScore": 0,
  "label": "NEW_RIDER" | "ESTABLISHED",
  "historyStatus": "AVAILABLE" | "UNAVAILABLE"
}
```

### `POST /api/pools/:id/family-links`

Auth + Idempotency-Key. Rate limit: **5 / minute**. Status **201**.

**Body**

```json
{ "scope": "PROGRESS" | "STATUS_ONLY" }
```

Default scope `PROGRESS`. TTL default 6 hours.

**Response:** `{ linkId, token, expiresAt, scope }`

### `DELETE /api/family-links/:id`

Auth + Idempotency-Key. Rate limit: **10 / minute**. Revokes the link.

### `GET /api/share/:token`

**Unauthenticated** public family view. Token 16–128 chars.

**Response `200`:** may be stale (`EXPIRED` / `REVOKED` / `UNAVAILABLE`) or active status + approximate pickup/drop H3 areas (resolution 6). Never exact pins.

### `POST /api/me/deletion-request`

Auth + Idempotency-Key. Rate limit: **3 / minute**. Status **201**.

**Body**

```json
{ "rationale": "optional ≤500" }
```

**Response:** `{ requestId, status: "PENDING" }`

Queues operator review; does not immediately erase the account via this API.

---

## 14. Realtime (Socket.IO)

| Setting | Value |
| --- | --- |
| Path | `/socket.io` |
| Auth | `auth.token` **or** `Authorization: Bearer …` (same session) |
| CORS | Same `CORS_ORIGINS` as HTTP |
| Adapter | Redis (`@socket.io/redis-adapter`) |

### Client → server

| Event | Payload | Behavior |
| --- | --- | --- |
| `room.subscribe` | `{ poolId }` | Membership check; join `pool:{id}`; receive snapshot |
| `chat.send` | `{ poolId, clientMessageId, text }` | Persist + broadcast |
| `location.update` | `{ poolId, point, accuracyM, observedAt, sequence }` | Throttled GPS broadcast |

### Server → client

| Event | Payload |
| --- | --- |
| `Pools.snapshot` | `{ poolId, snapshot: MemberPool }` |
| `chat.message` | `ChatMessage` |
| `location.peer` | `LocationPeer` |
| `room.error` | `{ code, message, poolId? }` |

REST chat/location endpoints mirror recovery without a socket. Redis room data is ephemeral; PostgreSQL remains authoritative for pool state.

---

## 15. Endpoint index

| Method | Path | Auth | Idempotency-Key | Notes |
| --- | --- | --- | --- | --- |
| GET | `/health/live` | | | Liveness |
| GET | `/health/ready` | | | Readiness |
| GET | `/metrics` | | | Metrics |
| POST | `/api/auth/otp/request` | | | OTP issue |
| POST | `/api/auth/otp/verify` | | | Session create |
| POST | `/api/auth/logout` | ✓ | | Revoke |
| GET | `/api/me` | ✓ | | Profile |
| PATCH | `/api/me` | ✓ | ✓ | Profile update |
| GET | `/api/me/trip-draft` | ✓ | | Draft read |
| PUT | `/api/me/trip-draft` | ✓ | | Draft write (`mutationId`) |
| POST | `/api/routes/preview` | ✓ | | Solo preview |
| POST | `/api/locations/check` | ✓ | | Service area |
| POST | `/api/places/search` | ✓ | | Places |
| POST | `/api/places/details` | ✓ | | Places |
| POST | `/api/places/reverse` | ✓ | | Places |
| GET | `/api/blocks` | ✓ | | List |
| POST | `/api/blocks` | ✓ | ✓ | Block |
| DELETE | `/api/blocks/:subjectId` | ✓ | ✓ | Unblock |
| POST | `/api/pools` | ✓ | ✓ | Create |
| GET | `/api/pools/:id` | ✓ | | Snapshot |
| GET | `/api/pools/:id/invite` | ✓ | | Invite preview |
| POST | `/api/pools/:id/cancel` | ✓ | ✓ | Cancel |
| POST | `/api/pools/:id/leave` | ✓ | ✓ | Leave |
| POST | `/api/pools/:id/replan` | ✓ | ✓ | Replan |
| POST | `/api/pools/:id/plan-consents` | ✓ | ✓ | Plan consent |
| GET/POST | `/api/pools/:id/chat` | ✓ | | Chat |
| GET/POST | `/api/pools/:id/locations` | ✓ | | GPS |
| GET/POST | `/api/pools/:id/booking` | ✓ | POST ✓ | Booking |
| POST | `/api/pools/:id/cab` | ✓ | ✓ | Cab confirm |
| GET/POST | `/api/pools/:id/travel` | ✓ | POST ✓ | Travel |
| GET/POST | `/api/pools/:id/fares` | ✓ | POST ✓ | Fares |
| POST | `/api/pools/:id/fare-decisions` | ✓ | ✓ | Fare decision |
| GET/POST | `/api/pools/:id/payments` | ✓ | POST ✓ | Payments |
| GET | `/api/pools/:id/payments/:obligationId/upi` | ✓ | | UPI URI |
| POST/GET | `/api/pools/:id/receipts[/:receiptId]` | ✓ | | Receipts |
| POST | `/api/pools/:id/join-requests` | ✓ | ✓ | Join |
| GET | `/api/join-requests/:id` | ✓ | | View |
| GET | `/api/me/join-requests` | ✓ | | Mine |
| GET | `/api/pools/:id/join-requests` | ✓ | | Inbox |
| GET | `/api/join-requests/:id/review` | ✓ | | Review |
| POST | `/api/join-requests/:id/respond` | ✓ | ✓ | Host decide |
| POST | `/api/join-requests/:id/consents` | ✓ | ✓ | Member consent |
| POST | `/api/scheduled-pools` | ✓ | ✓ | Create listing |
| GET | `/api/scheduled-pools` | ✓ | | List |
| POST | `/api/scheduled-pools/preview` | ✓ | | Preview |
| PATCH | `/api/scheduled-pools/:id` | ✓ | ✓ | EDIT/CANCEL/RECONFIRM/ACTIVATE |
| GET | `/api/scheduled-pools/:id/matches` | ✓ | | Matches |
| GET/POST | `/api/scheduled-pools/:id/activation-proposals` | ✓ | POST ✓ | Proposals |
| GET | `/api/activation-proposals/:id` | ✓ | | Proposal view |
| POST | `/api/activation-proposals/:id/respond` | ✓ | ✓ | Respond |
| POST | `/api/routes/search` | ✓ | | Live discovery |
| POST | `/api/reports` | ✓ | ✓ | Report |
| POST | `/api/pools/:id/feedback` | ✓ | ✓ | Feedback |
| GET | `/api/me/trust` | ✓ | | Trust |
| POST | `/api/pools/:id/family-links` | ✓ | ✓ | Family link |
| DELETE | `/api/family-links/:id` | ✓ | ✓ | Revoke |
| GET | `/api/share/:token` | | | Public share |
| POST | `/api/me/deletion-request` | ✓ | ✓ | Deletion queue |

---

## 16. Operational dependencies (for clients)

| Capability | Requirement | Failure if missing |
| --- | --- | --- |
| Sessions / OTP | Postgres + Redis | Auth fails |
| Real SMS | `SMS_PROVIDER=msg91` + MSG91_* | Dev mode logs OTP |
| Places | `PLACE_PROVIDER=ola\|photon` + keys/URL | `503 PLACES_UNAVAILABLE` |
| Routing / pools | Prepared OSRM + map version | Create/search/preview fail closed |
| Discovery search | Redis + `pnpm worker` | `503 DISCOVERY_UNAVAILABLE` |
| Chat / GPS | Redis | `503 REALTIME_UNAVAILABLE` |
| Receipts | `RECEIPT_STORAGE_PATH` | `503 RECEIPTS_UNAVAILABLE` |
| Notifications | Outbox + BullMQ prepare exist; **delivery consumer not shipped** | No push delivery yet |

---

## 17. Related docs

| Doc | Role |
| --- | --- |
| `CONTRACTS.md` | Zod contract sync with `costride-web` |
| `AGENTS.md` | Agent/product constraints (OTP, no Telegram) |
| `docs/realtime.md` | Socket.IO overview |
| `docs/api.md` | **Stale** Phase-2 / Telegram narrative — prefer this file |
| `.env.example` | Runtime configuration |

When contracts change, bump `CONTRACT_VERSION` in both `costride-api` and `costride-web` together.
