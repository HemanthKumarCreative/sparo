import { createId } from "../id"
import { riderLabel } from "../rider-label"
import { fareRevisionCreateSchema, publicArea, splitFare, type ScheduledListing } from "@costride/shared"
import { ApiError } from "../api/client"
import { activityRealtime } from "../activity-realtime"
import { DEMO_OTP_CODE, DEMO_TOKEN } from "./mode"
import { DEMO_IDS, demoStore } from "./store"

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms))

const requireAuth = () => {
  const s = demoStore.get()
  if (!s.signedIn || !s.token) throw new ApiError("UNAUTHORIZED", 401)
}


const searchResult = (now = Date.now()) => {
  const checkedAt = demoStore.iso(now)
  return {
    solo: demoStore.buildSoloRoute(),
    matches: demoStore.get().matchCards,
    indexedAt: checkedAt,
    checkedAt,
    validUntil: demoStore.iso(now + 25_000),
    truncated: false,
    trafficModel: "STATIC_ROAD_ESTIMATE" as const,
    accessVerified: false as const,
  }
}

const routePreview = () => ({
  route: demoStore.buildSoloRoute(),
  checkedAt: demoStore.iso(Date.now()),
  trafficModel: "STATIC_ROAD_ESTIMATE" as const,
  accessVerified: false as const,
  snapWarningM: 8,
})

const placeCommon = {
  provider: "photon" as const,
  cachePolicy: "NO_STORE" as const,
  requiresPinConfirmation: true as const,
}

const matchPoolAsMember = () => {
  const card = demoStore.get().matchCards[0]
  const now = Date.now()
  const pickup = demoStore.geo(
    "Peer pickup · Hebbal",
    13.0358,
    77.597,
  )
  const drop = demoStore.geo(demoStore.drop.label, demoStore.drop.point.lat, demoStore.drop.point.lng)
  return {
    id: card?.poolId ?? DEMO_IDS.matchPool,
    version: card?.version ?? 1,
    status: "OPEN" as const,
    plan_state: "CURRENT" as const,
    host_id: DEMO_IDS.peer,
    booker_id: null,
    departure_start: card?.departureWindow.start ?? demoStore.iso(now + 12 * 60_000),
    departure_end: card?.departureWindow.end ?? demoStore.iso(now + 27 * 60_000),
    discovery_expires_at: demoStore.iso(now + 25 * 60_000),
    max_seats: 3,
    max_luggage_units: 4,
    riders: [
      {
        riderId: DEMO_IDS.peer,
        pickup,
        drop,
        seatsNeeded: 1 as const,
        luggageUnits: 1,
        soloDistanceM: 29_000,
        soloDurationS: 2_400,
        baselineMapVersion: demoStore.mapVersion,
        baselineRoad: {
          pickup: demoStore.road(pickup.lat, pickup.lng),
          drop: demoStore.road(drop.lat, drop.lng),
        },
        departureWindow: {
          start: card?.departureWindow.start ?? demoStore.iso(now + 12 * 60_000),
          end: card?.departureWindow.end ?? demoStore.iso(now + 27 * 60_000),
        },
      },
    ],
    route_version: 1,
    route: {
      stops: [
        { riderId: DEMO_IDS.peer, kind: "PICKUP" as const, point: pickup },
        { riderId: DEMO_IDS.peer, kind: "DROP" as const, point: drop },
      ],
      distanceM: 29_000,
      durationS: 2_400,
      geometry: [
        [pickup.lng, pickup.lat],
        [(pickup.lng + drop.lng) / 2, (pickup.lat + drop.lat) / 2],
        [drop.lng, drop.lat],
      ],
    },
  }
}

export const handleDemoRequest = async (
  path: string,
  options: {
    method?: string
    body?: unknown
    signal?: AbortSignal
  } = {},
): Promise<unknown> => {
  if (options.signal?.aborted) throw new ApiError("ABORTED", 0)
  await delay()
  if (options.signal?.aborted) throw new ApiError("ABORTED", 0)

  const method = (options.method ?? "GET").toUpperCase()
  const body = (options.body ?? {}) as Record<string, unknown>
  const segments = path.replace(/^\//, "").split("/")

  // Auth
  if (path === "auth/otp/request" && method === "POST") {
    demoStore.set({ lastPhone: String(body.phone ?? "") })
    return { ok: true }
  }
  if (path === "auth/otp/verify" && method === "POST") {
    const code = String(body.code ?? "").replace(/\D/g, "")
    if (!/^\d{4,8}$/.test(code)) throw new ApiError("INVALID_OTP", 401)
    // Accept any well-formed code in demo; preferred is DEMO_OTP_CODE
    void DEMO_OTP_CODE
    demoStore.signIn(String(body.phone ?? ""))
    return {
      token: DEMO_TOKEN,
      expiresAt: demoStore.iso(demoStore.get().expiresAt),
    }
  }
  if (path === "auth/logout" && method === "POST") {
    demoStore.signOut()
    return undefined
  }

  // Public share (also used from server)
  if (segments[0] === "share" && segments[1] && method === "GET") {
    const s = demoStore.get()
    const pool = s.pool
    return {
      stale: false,
      reason: "ACTIVE" as const,
      status: pool?.status ?? "OPEN",
      departureWindow: pool
        ? { start: pool.departure_start, end: pool.departure_end }
        : {
            start: demoStore.iso(Date.now() + 12 * 60_000),
            end: demoStore.iso(Date.now() + 27 * 60_000),
          },
      participantCount: pool?.riders.length ?? 1,
      issuerLabel: s.profile.display_name,
      pickupArea: publicArea(demoStore.pickup.point),
      dropArea: publicArea(demoStore.drop.point),
      serverTime: demoStore.iso(Date.now()),
    }
  }

  // Profile
  if (path === "me" && method === "GET") {
    requireAuth()
    return demoStore.get().profile
  }
  if (path === "me" && method === "PATCH") {
    requireAuth()
    const s = demoStore.get()
    const expected = Number(body.expectedVersion)
    if (expected !== s.profile.profile_version)
      throw new ApiError("PROFILE_VERSION_CONFLICT", 409)
    const next = {
      ...s.profile,
      profile_version: s.profile.profile_version + 1,
      ...(typeof body.displayName === "string"
        ? { display_name: body.displayName }
        : {}),
      ...(typeof body.gender === "string"
        ? { gender: body.gender as MyProfileGender }
        : {}),
      ...(typeof body.upiVpa === "string" ? { upi_vpa: body.upiVpa } : {}),
      ...(body.clearUpiVpa === true ? { upi_vpa: null } : {}),
    }
    demoStore.set({ profile: next })
    const { pool_id: _pool, ...profile } = next
    return profile
  }
  if (path === "me/trip-draft" && method === "GET") {
    requireAuth()
    return { draft: demoStore.get().tripDraft }
  }
  if (path === "me/trip-draft" && method === "PUT") {
    requireAuth()
    const s = demoStore.get()
    const expected = body.expectedVersion as string | null
    if ((expected ?? null) !== (s.tripDraft?.version ?? null))
      throw new ApiError("PROFILE_VERSION_CONFLICT", 409)
    const draft = {
      version: createId(),
      data: body.data as NonNullable<ReturnType<typeof demoStore.get>["tripDraft"]>["data"],
      expiresAt: demoStore.iso(Date.now() + 24 * 60 * 60_000),
    }
    demoStore.set({ tripDraft: draft })
    return { draft }
  }
  if (path === "me/deletion-request" && method === "POST") {
    requireAuth()
    return { requestId: createId(), status: "PENDING" as const }
  }

  // Places / locations
  if (path === "places/search" && method === "POST") {
    requireAuth()
    const q = String(body.query ?? "")
      .trim()
      .toLowerCase()
    const results = demoStore.places
      .filter((p) => p.label.toLowerCase().includes(q) || q.length < 2)
      .slice(0, 8)
      .map((p) => ({
        placeId: p.placeId,
        label: p.label,
        point: p.point,
      }))
    return {
      ...placeCommon,
      results: results.length
        ? results
        : demoStore.places.slice(0, 3).map((p) => ({
            placeId: p.placeId,
            label: p.label,
            point: p.point,
          })),
      attributionHtml: ["© Demo places · Photon-style results"],
    }
  }
  if (path === "places/details" && method === "POST") {
    requireAuth()
    const place =
      demoStore.places.find((p) => p.placeId === body.placeId) ??
      demoStore.places[0]!
    return {
      ...placeCommon,
      placeId: place.placeId,
      label: place.label,
      point: place.point,
      inServiceArea: true,
      attributionHtml: ["© Demo places"],
    }
  }
  if (path === "places/reverse" && method === "POST") {
    requireAuth()
    const point = body.point as { lat: number; lng: number }
    const nearest = demoStore.places.reduce((best, place) => {
      const d =
        (place.point.lat - point.lat) ** 2 + (place.point.lng - point.lng) ** 2
      const b =
        (best.point.lat - point.lat) ** 2 + (best.point.lng - point.lng) ** 2
      return d < b ? place : best
    }, demoStore.places[0]!)
    const closeEnough =
      (nearest.point.lat - point.lat) ** 2 +
        (nearest.point.lng - point.lng) ** 2 <
      0.0004 // ~2 km² box
    return {
      ...placeCommon,
      point,
      inServiceArea: true,
      results: [
        {
          placeId: nearest.placeId,
          label: closeEnough ? nearest.label : `Near ${nearest.label}`,
        },
      ],
      attributionHtml: ["© Demo reverse geocode"],
    }
  }
  if (path === "locations/check" && method === "POST") {
    requireAuth()
    return { point: body.point, inServiceArea: true }
  }

  // Routes
  if (path === "routes/preview" && method === "POST") {
    requireAuth()
    const trip = body as {
      pickup?: { lat?: number; lng?: number }
      drop?: { lat?: number; lng?: number }
    }
    const from = trip.pickup
    const to = trip.drop
    if (
      typeof from?.lat === "number" &&
      typeof from?.lng === "number" &&
      typeof to?.lat === "number" &&
      typeof to?.lng === "number"
    ) {
      const midLng = (from.lng + to.lng) / 2
      const midLat = (from.lat + to.lat) / 2
      const bendLng = midLng + (to.lat - from.lat) * 0.12
      const bendLat = midLat - (to.lng - from.lng) * 0.12
      return {
        route: {
          distanceM: Math.max(
            800,
            Math.round(
              Math.hypot(to.lat - from.lat, to.lng - from.lng) * 111_000 * 1.35,
            ),
          ),
          durationS: Math.max(
            180,
            Math.round(
              Math.hypot(to.lat - from.lat, to.lng - from.lng) * 111_000 * 0.12,
            ),
          ),
          mapVersion: demoStore.mapVersion,
          geometry: [
            [from.lng, from.lat] as [number, number],
            [bendLng, bendLat] as [number, number],
            [to.lng, to.lat] as [number, number],
          ],
          waypoints: [
            demoStore.road(from.lat, from.lng),
            demoStore.road(to.lat, to.lng),
          ] as [
            ReturnType<typeof demoStore.road>,
            ReturnType<typeof demoStore.road>,
          ],
        },
        checkedAt: demoStore.iso(Date.now()),
        trafficModel: "STATIC_ROAD_ESTIMATE" as const,
        accessVerified: false as const,
        snapWarningM: 8,
      }
    }
    return routePreview()
  }
  if (path === "routes/search" && method === "POST") {
    requireAuth()
    const now = Date.now()
    demoStore.set({ matchCards: [demoStore.buildMatchCard(now)] })
    return searchResult(now)
  }

  // Pools
  if (path === "me/pools" && method === "GET") {
    requireAuth()
    const s = demoStore.get()
    return {
      pools: [...(s.pool ? [s.pool] : []), ...s.archivedPools].slice(0, 50),
    }
  }
  if (path === "pools" && method === "POST") {
    requireAuth()
    const trip = body as {
      pickup: { lat: number; lng: number; label: string }
      drop: { lat: number; lng: number; label: string }
      departureWindow: { start: string; end: string }
      seatsNeeded: 1 | 2
      luggageUnits: number
    }
    const pool = demoStore.makePoolFromTrip(trip)
    demoStore.set({
      pool,
      booking: null,
      travel: null,
      fares: null,
      settlement: null,
      joinInbox: {
        poolId: pool.id,
        version: pool.version,
        checkedAt: demoStore.iso(Date.now()),
        requests: [
          {
            requestId: DEMO_IDS.joinRequest,
            requesterName: "Co-rider Priya",
            seats: 1,
            luggageUnits: 1,
            poolVersion: pool.version,
            status: "PENDING" as const,
            expiresAt: pool.discovery_expires_at,
            respondedAt: null,
          },
        ],
        truncated: false,
      },
      messages: [
        {
          poolId: pool.id,
          messageId: createId(),
          clientMessageId: createId(),
          senderId: DEMO_IDS.peer,
          senderName: "Co-rider Priya",
          text: "Hi — I can share from Hebbal if that works.",
          sentAt: demoStore.iso(Date.now() - 60_000),
        },
      ],
      peers: [],
    })
    demoStore.updateProfile({ pool_id: pool.id })
    return { poolId: pool.id, version: pool.version, status: pool.status }
  }

  if (path === "me/join-requests" && method === "GET") {
    requireAuth()
    return {
      requests: demoStore.get().ownJoinRequests,
      truncated: false,
    }
  }

  if (segments[0] === "pools" && segments[1] && segments.length === 2) {
    requireAuth()
    const id = segments[1]!
    if (method === "GET") {
      const pool = demoStore.get().pool
      if (pool?.id === id) return pool
      if (id === DEMO_IDS.matchPool) return matchPoolAsMember()
      throw new ApiError("NOT_FOUND", 404)
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "cancel") {
    requireAuth()
    const pool = demoStore.get().pool
    if (!pool) throw new ApiError("NOT_FOUND", 404)
    if (pool.id !== segments[1]) throw new ApiError("NOT_FOUND", 404)
    const poolId = pool.id
    const version = pool.version + 1
    demoStore.archiveCurrentPool({ status: "CANCELLED", version })
    demoStore.set({ joinInbox: null })
    activityRealtime.debugEmit({
      scopes: ["rides", "inbox"],
      poolId,
    })
    return {
      poolId,
      version,
      status: "CANCELLED" as const,
    }
  }

  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "join-requests"
  ) {
    requireAuth()
    const poolId = segments[1]!
    if (method === "GET") {
      return (
        demoStore.get().joinInbox ?? {
          poolId,
          version: demoStore.get().pool?.version ?? 1,
          checkedAt: demoStore.iso(Date.now()),
          requests: [],
          truncated: false,
        }
      )
    }
    if (method === "POST") {
      const s = demoStore.get()
      const requestId = createId()
      const target =
        demoStore.get().pool?.id === poolId
          ? demoStore.get().pool
          : poolId === DEMO_IDS.matchPool
            ? matchPoolAsMember()
            : null
      const expiresAt =
        target?.discovery_expires_at ??
        demoStore.iso(Date.now() + 25 * 60_000)
      const request = {
        requestId,
        poolId,
        poolVersion: Number(body.expectedVersion ?? 1),
        status: "PENDING" as const,
        expiresAt,
        preview: {
          departureMs: Date.now() + 15 * 60_000,
          rider: {
            riderId: DEMO_IDS.me,
            distanceM: 31_000,
            durationS: 2_600,
          },
        },
      }
      demoStore.set({
        ownJoinRequests: [request, ...s.ownJoinRequests],
      })
      activityRealtime.debugEmit({
        scopes: ["inbox", "rides"],
        poolId,
      })
      return request
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "leave") {
    requireAuth()
    const pool = demoStore.get().pool
    if (!pool) throw new ApiError("NOT_FOUND", 404)
    if (pool.id !== segments[1]) throw new ApiError("NOT_FOUND", 404)
    const poolId = pool.id
    const version = pool.version + 1
    demoStore.archiveCurrentPool({ status: "CANCELLED", version })
    activityRealtime.debugEmit({
      scopes: ["rides", "inbox"],
      poolId,
    })
    return {
      poolId,
      version,
      status: "CANCELLED" as const,
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "replan") {
    requireAuth()
    const pool = demoStore.get().pool
    if (!pool || pool.id !== segments[1]) throw new ApiError("NOT_FOUND", 404)
    demoStore.bumpPool({ plan_state: "AWAITING_CONSENT" })
    const next = demoStore.get().pool!
    return {
      poolId: next.id,
      version: next.version,
      status: next.status,
      planState: next.plan_state,
      routeVersion: next.route_version,
    }
  }

  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "plan-consents"
  ) {
    requireAuth()
    const pool = demoStore.get().pool
    if (!pool || pool.id !== segments[1]) throw new ApiError("NOT_FOUND", 404)
    demoStore.bumpPool({ plan_state: "CURRENT" })
    const next = demoStore.get().pool!
    return {
      poolId: next.id,
      version: next.version,
      status: next.status,
      planState: next.plan_state,
      routeVersion: next.route_version,
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "chat") {
    requireAuth()
    const poolId = segments[1]!
    if (method === "GET") {
      return {
        poolId,
        messages: demoStore.get().messages.filter((m) => m.poolId === poolId),
      }
    }
    if (method === "POST") {
      const s = demoStore.get()
      const message = {
        poolId,
        messageId: createId(),
        clientMessageId: String(body.clientMessageId ?? createId()),
        senderId: DEMO_IDS.me,
        senderName: s.profile.display_name,
        text: String(body.text ?? ""),
        sentAt: demoStore.iso(Date.now()),
      }
      demoStore.set({ messages: [...s.messages, message].slice(-50) })
      return message
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "locations") {
    requireAuth()
    const poolId = segments[1]!
    if (method === "GET") {
      return {
        poolId,
        peers: demoStore.get().peers.filter((p) => p.poolId === poolId),
      }
    }
    if (method === "POST") {
      const peer = {
        poolId,
        riderId: DEMO_IDS.me,
        point: body.point as { lat: number; lng: number },
        accuracyM: (body.accuracyM as number | null) ?? null,
        observedAt: String(body.observedAt ?? demoStore.iso(Date.now())),
        sequence: Number(body.sequence ?? 0),
      }
      const rest = demoStore
        .get()
        .peers.filter((p) => !(p.poolId === poolId && p.riderId === DEMO_IDS.me))
      demoStore.set({ peers: [...rest, peer] })
      return { throttled: false, peer }
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "invite") {
    requireAuth()
    const pool = demoStore.get().pool
    return {
      poolId: segments[1],
      version: pool?.version ?? 1,
      participants: pool?.riders.length ?? 1,
      departureWindow: {
        start: pool?.departure_start ?? demoStore.iso(Date.now() + 12 * 60_000),
        end: pool?.departure_end ?? demoStore.iso(Date.now() + 27 * 60_000),
      },
      preferences: {
        womenOnly: false,
        verifiedContactOnly: false,
      },
      requiresRouteCheck: true as const,
      quoteType: "UNAVAILABLE" as const,
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "booking") {
    requireAuth()
    if (method === "GET") return demoStore.ensureBooking()
    if (method === "POST") {
      const action = String(body.action ?? "CLAIM")
      const booking = demoStore.ensureBooking()
      if (action === "CLAIM") {
        demoStore.bumpPool({
          status: "BOOKING_IN_PROGRESS",
          booker_id: DEMO_IDS.me,
        })
        const next = {
          ...booking,
          bookerId: DEMO_IDS.me,
          claimedAt: demoStore.iso(Date.now()),
          status: "BOOKING_IN_PROGRESS" as const,
          canClaim: false,
          canManage: true,
          version: demoStore.get().pool!.version,
        }
        demoStore.set({ booking: next })
        return {
          poolId: next.poolId,
          version: next.version,
          status: next.status,
          bookerId: next.bookerId,
        }
      }
      return {
        poolId: booking.poolId,
        version: booking.version,
        status: booking.status,
        bookerId: booking.bookerId,
      }
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "cab") {
    requireAuth()
    const pool = demoStore.get().pool
    if (!pool) throw new ApiError("NOT_FOUND", 404)
    if (pool.id !== segments[1]) throw new ApiError("NOT_FOUND", 404)
    const poolId = pool.id
    const cab = {
      plate: String(body.plate ?? ""),
      model: String(body.model ?? ""),
      provider: String(body.provider ?? ""),
      etaAt: String(body.etaAt ?? demoStore.iso(Date.now())),
      confirmedBy: DEMO_IDS.me,
      confirmedAt: demoStore.iso(Date.now()),
      verification: "RIDER_REPORTED" as const,
    }
    demoStore.bumpPool({ status: "CAB_CONFIRMED", booker_id: DEMO_IDS.me })
    const booking = {
      ...demoStore.ensureBooking(),
      cab,
      status: "CAB_CONFIRMED" as const,
      bookerId: DEMO_IDS.me,
      version: demoStore.get().pool!.version,
    }
    demoStore.set({ booking })
    return {
      poolId,
      version: booking.version,
      status: "CAB_CONFIRMED" as const,
      bookerId: DEMO_IDS.me,
      cab,
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "travel") {
    requireAuth()
    if (method === "GET") return demoStore.ensureTravel()
    if (method === "POST") {
      const action = String(body.action ?? "")
      const travel = demoStore.ensureTravel()
      if (action === "ARRIVE") {
        demoStore.bumpPool({})
        const next = {
          ...travel,
          version: demoStore.get().pool!.version,
          members: travel.members.map((m) =>
            m.id === DEMO_IDS.me
              ? { ...m, arrivedAt: demoStore.iso(Date.now()) }
              : m,
          ),
          canArrive: false,
          canBoard: true,
          canStartTransit: false,
        }
        demoStore.set({ travel: next })
        return { poolId: next.poolId, version: next.version, status: next.status, action, pickupDeadline: null }
      }
      if (action === "BOARD") {
        demoStore.bumpPool({})
        const next = {
          ...travel,
          version: demoStore.get().pool!.version,
          members: travel.members.map((m) => m.id === DEMO_IDS.me ? { ...m, boardedAt: demoStore.iso(Date.now()) } : m),
          canBoard: false,
          canStartTransit: true,
        }
        demoStore.set({ travel: next })
        return { poolId: next.poolId, version: next.version, status: next.status, action, pickupDeadline: null }
      }
      if (action === "START_TRANSIT") {
        demoStore.bumpPool({ status: "IN_TRANSIT" })
        const next = {
          ...travel,
          status: "IN_TRANSIT" as const,
          version: demoStore.get().pool!.version,
          canStartTransit: false,
          canBoard: false,
          canMarkDrop: true,
          canComplete: false,
        }
        demoStore.set({ travel: next })
        return {
          poolId: next.poolId,
          version: next.version,
          status: next.status,
          action,
          pickupDeadline: null,
        }
      }
      if (action === "MARK_DROP") {
        demoStore.bumpPool({})
        const next = { ...travel, version: demoStore.get().pool!.version, canMarkDrop: false, canComplete: true }
        demoStore.set({ travel: next })
        return { poolId: next.poolId, version: next.version, status: next.status, action, pickupDeadline: null }
      }
      if (action === "COMPLETE") {
        demoStore.bumpPool({ status: "COMPLETED" })
        const next = {
          ...travel,
          status: "COMPLETED" as const,
          version: demoStore.get().archivedPools[0]!.version,
          canComplete: false,
          canMarkDrop: false,
        }
        demoStore.set({ travel: next })
        return {
          poolId: next.poolId,
          version: next.version,
          status: next.status,
          action,
          pickupDeadline: null,
        }
      }
      return {
        poolId: travel.poolId,
        version: travel.version,
        status: travel.status,
      }
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "fares") {
    requireAuth()
    if (method === "GET") return demoStore.ensureFares()
    if (method === "POST") {
      const fares = demoStore.ensureFares()
      const input = fareRevisionCreateSchema.parse(body)
      const { pool, archivedPools, profile } = demoStore.get()
      const ride = [pool, ...archivedPools].find(item => item?.id === fares.poolId)
      if (!ride) throw new ApiError("NOT_FOUND", 404)
      const charges = input.charges.map(charge => ({
        ...charge, id: createId(), reason: charge.reason ?? null,
      }))
      // Use the same distance, passenger and included-charge rules as the preview.
      const shares = splitFare({
        totalPaise: input.totalFarePaise,
        parties: ride.riders.map(rider => ({
          id: rider.riderId,
          passengers: rider.seatsNeeded,
          soloDistanceM: rider.soloDistanceM,
        })),
        charges: charges.filter(charge => charge.includedInTotal).map(charge => ({
          id: charge.id, amountPaise: charge.amountPaise, eligible: charge.eligibleParticipants,
        })),
      })
      const priorTotalPaise = fares.revisions[0]?.totalFarePaise ?? null
      const revision = {
        id: fares.revisions.length ? createId() : DEMO_IDS.revision,
        revision: fares.revisions.length + 1,
        routeVersion: input.routeVersion,
        submittedBy: DEMO_IDS.me,
        quoteType: input.quoteType,
        status: "PENDING" as const,
        totalFarePaise: input.totalFarePaise,
        currency: "INR" as const,
        receiptId: input.receiptId ?? null,
        createdAt: demoStore.iso(Date.now()),
        charges,
        allocations: shares.map(share => ({
          riderId: share.id,
          displayName: share.id === DEMO_IDS.me
            ? profile.display_name
            : riderLabel(share.id, DEMO_IDS.me, ride.riders),
          baseSharePaise: share.basePaise,
          fixedSharePaise: share.fixedPaise,
          totalSharePaise: share.totalPaise,
          decision: share.id === DEMO_IDS.me ? "ACKNOWLEDGED" as const : null,
        })),
        materialIncrease: priorTotalPaise !== null && input.totalFarePaise > priorTotalPaise,
        priorTotalPaise,
      }
      const next = {
        ...fares,
        revisions: [revision, ...fares.revisions],
        canSubmitRevision: true,
        canAcknowledge: false,
        canDispute: false,
        canCreateObligations: false,
        version: fares.version + 1,
      }
      demoStore.set({ fares: next })
      demoStore.bumpPool({})
      return {
        poolId: next.poolId,
        version: next.version,
        revision,
      }
    }
  }

  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "fare-decisions"
  ) {
    requireAuth()
    const fares = demoStore.ensureFares()
    const revision =
      fares.revisions.find((r) => r.id === body.revisionId) ??
      fares.revisions[0]
    if (!revision) throw new ApiError("NOT_FOUND", 404)
    const decision =
      String(body.action ?? "") === "DISPUTE" ? "DISPUTED" : "ACKNOWLEDGED"
    const updated = {
      ...revision,
      status: decision as "ACKNOWLEDGED" | "DISPUTED",
      allocations: revision.allocations.map((a) =>
        a.riderId === DEMO_IDS.me
          ? {
              ...a,
              decision:
                decision === "DISPUTED"
                  ? ("DISPUTED" as const)
                  : ("ACKNOWLEDGED" as const),
            }
          : a,
      ),
    }
    const next = {
      ...fares,
      revisions: fares.revisions.map((r) =>
        r.id === updated.id ? updated : r,
      ),
    }
    demoStore.set({ fares: next })
    return { poolId: next.poolId, version: next.version, revision: updated }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "receipts") {
    requireAuth()
    if (method === "POST") {
      const content = String(body.contentBase64 ?? "")
      return {
        id: DEMO_IDS.receipt,
        poolId: segments[1],
        uploadedBy: DEMO_IDS.me,
        contentType: body.contentType ?? "image/jpeg",
        byteSize: Math.max(1, Math.floor((content.length * 3) / 4)),
        createdAt: demoStore.iso(Date.now()),
      }
    }
  }

  if (segments[0] === "pools" && segments[1] && segments[2] === "payments") {
    requireAuth()
    if (method === "GET") return demoStore.ensureSettlement()
    if (method === "POST") {
      const settlement = demoStore.ensureSettlement()
      const action = String(body.action ?? "")
      if (action === "CREATE_OBLIGATIONS") {
        const fares = demoStore.ensureFares()
        const revision = fares.revisions[0]
        const amount = revision?.allocations.find(
          (a) => a.riderId === DEMO_IDS.peer,
        )?.totalSharePaise ?? 22500
        const obligation = {
          id: DEMO_IDS.obligation,
          revisionId: revision?.id ?? DEMO_IDS.revision,
          payerId: DEMO_IDS.peer,
          payeeId: DEMO_IDS.me,
          payerName: "Co-rider Priya",
          payeeName: demoStore.get().profile.display_name,
          amountPaise: amount,
          kind: "REIMBURSEMENT" as const,
          status: "OPEN" as const,
          events: [],
          canMarkSent: true,
          canConfirm: false,
          canDispute: true,
          payeeVpa: demoStore.get().profile.upi_vpa,
        }
        const next = {
          ...settlement,
          obligations: [obligation],
          version: settlement.version + 1,
        }
        demoStore.set({ settlement: next })
        return {
          poolId: next.poolId,
          version: next.version,
          status: next.status,
          obligations: next.obligations,
        }
      }
      if (action === "MARK_SENT" || action === "CONFIRM") {
        const obligations = settlement.obligations.map((o) =>
          o.id === body.obligationId
            ? {
                ...o,
                status:
                  action === "CONFIRM"
                    ? ("CONFIRMED" as const)
                    : ("SENT" as const),
                canMarkSent: false,
                canConfirm: action === "MARK_SENT",
                events: [
                  ...o.events,
                  {
                    id: createId(),
                    actorId: DEMO_IDS.me,
                    kind:
                      action === "CONFIRM"
                        ? ("CONFIRMED" as const)
                        : ("SENT" as const),
                    note: null,
                    createdAt: demoStore.iso(Date.now()),
                  },
                ],
              }
            : o,
        )
        const allConfirmed = obligations.every((o) => o.status === "CONFIRMED")
        if (allConfirmed) demoStore.bumpPool({ status: "SETTLED" })
        const next = {
          ...settlement,
          obligations,
          allConfirmed,
          status: allConfirmed
            ? ("SETTLED" as const)
            : settlement.status,
          version: settlement.version + 1,
        }
        demoStore.set({ settlement: next })
        return {
          poolId: next.poolId,
          version: next.version,
          status: next.status,
          obligation: obligations[0],
        }
      }
      return {
        poolId: settlement.poolId,
        version: settlement.version,
        status: settlement.status,
      }
    }
  }

  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "payments" &&
    segments[3] &&
    segments[4] === "upi"
  ) {
    requireAuth()
    const settlement = demoStore.ensureSettlement()
    const obligation =
      settlement.obligations.find((o) => o.id === segments[3]) ??
      settlement.obligations[0]
    if (!obligation) throw new ApiError("NOT_FOUND", 404)
    const amountRupees = (obligation.amountPaise / 100).toFixed(2)
    const vpa = obligation.payeeVpa ?? "demo@okaxis"
    return {
      vpa,
      payeeName: obligation.payeeName,
      amountRupees,
      transactionNote: "Savari demo fare share",
      transactionRef: `DEMO${obligation.id.slice(0, 8)}`,
      uri: `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(obligation.payeeName)}&am=${amountRupees}&cu=INR`,
      amountPaise: obligation.amountPaise,
      obligationId: obligation.id,
      poolId: settlement.poolId,
    }
  }

  // Join request review / decide
  if (segments[0] === "join-requests" && segments[1]) {
    requireAuth()
    const requestId = segments[1]!
    if (method === "GET" && !segments[2]) {
      const own = demoStore
        .get()
        .ownJoinRequests.find((r) => r.requestId === requestId)
      if (own) return own
      const inbox = demoStore.get().joinInbox
      const item = inbox?.requests.find((r) => r.requestId === requestId)
      return {
        requestId,
        poolId: inbox?.poolId ?? DEMO_IDS.matchPool,
        poolVersion: item?.poolVersion ?? 1,
        status: "PENDING" as const,
        expiresAt: item?.expiresAt ?? demoStore.iso(Date.now() + 10 * 60_000),
        preview: null,
      }
    }
    if (segments[2] === "review") {
      const inbox = demoStore.get().joinInbox
      const item = inbox?.requests.find((r) => r.requestId === requestId)
      const pool = demoStore.get().pool
      if (!pool) throw new ApiError("NOT_FOUND", 404)
      return {
        requestId,
        poolId: pool!.id,
        poolVersion: item?.poolVersion ?? pool!.version,
        currentVersion: pool!.version,
        role: "HOST" as const,
        status: "PENDING" as const,
        expiresAt: item?.expiresAt ?? demoStore.iso(Date.now() + 10 * 60_000),
        checkedAt: demoStore.iso(Date.now()),
        accepting: true,
        requesterId: DEMO_IDS.peer,
        preferences: { womenOnly: false, verifiedOnly: false },
        capacity: { seats: 1, luggageUnits: 1 },
        riders: [
          {
            id: DEMO_IDS.me,
            displayName: demoStore.get().profile.display_name,
            contactShared: false,
            seats: 1,
            luggageUnits: 0,
            soloDistanceM: 34_200,
            soloDurationS: 2_880,
            currentDistanceM: 34_200,
            currentDurationS: 2_880,
            proposedDistanceM: 36_000,
            proposedDurationS: 3_100,
            consent: null,
            needsConsent: false,
          },
          {
            id: DEMO_IDS.peer,
            displayName: "Co-rider Priya",
            contactShared: false,
            seats: 1,
            luggageUnits: 1,
            soloDistanceM: 29_000,
            soloDurationS: 2_400,
            currentDistanceM: null,
            currentDurationS: null,
            proposedDistanceM: 36_000,
            proposedDurationS: 3_100,
            consent: null,
            needsConsent: false,
          },
        ],
        plan: {
          stops: [
            {
              id: "1",
              riderId: DEMO_IDS.me,
              kind: "PICKUP" as const,
              point: pool!.riders[0]!.pickup,
            },
            {
              id: "2",
              riderId: DEMO_IDS.peer,
              kind: "PICKUP" as const,
              point: demoStore.geo("Hebbal", 13.0358, 77.597),
            },
            {
              id: "3",
              riderId: DEMO_IDS.peer,
              kind: "DROP" as const,
              point: pool!.riders[0]!.drop,
            },
            {
              id: "4",
              riderId: DEMO_IDS.me,
              kind: "DROP" as const,
              point: pool!.riders[0]!.drop,
            },
          ],
          departureMs: Date.parse(pool!.departure_start),
          distanceM: 36_000,
          durationS: 3_100,
        },
      }
    }
    if (
      (segments[2] === "respond" || segments[2] === "consents") &&
      method === "POST"
    ) {
      const decision = String(body.decision ?? "ACCEPT")
      const current = demoStore.get().pool
      if (!current) throw new ApiError("NOT_FOUND", 404)
      if (decision === "ACCEPT") {
        const peerPickup = demoStore.geo("Hebbal", 13.0358, 77.597)
        const peerDrop = current.riders[0]!.drop
        demoStore.bumpPool({
          status: "LOCKED",
          riders: [
            current.riders[0]!,
            {
              riderId: DEMO_IDS.peer,
              pickup: peerPickup,
              drop: peerDrop,
              seatsNeeded: 1,
              luggageUnits: 1,
              soloDistanceM: 29_000,
              soloDurationS: 2_400,
              baselineMapVersion: demoStore.mapVersion,
              baselineRoad: {
                pickup: demoStore.road(peerPickup.lat, peerPickup.lng),
                drop: demoStore.road(peerDrop.lat, peerDrop.lng),
              },
              departureWindow: {
                start: current.departure_start,
                end: current.departure_end,
              },
            },
          ],
          route: {
            stops: [
              {
                riderId: DEMO_IDS.me,
                kind: "PICKUP",
                point: current.riders[0]!.pickup,
              },
              {
                riderId: DEMO_IDS.peer,
                kind: "PICKUP",
                point: peerPickup,
              },
              {
                riderId: DEMO_IDS.peer,
                kind: "DROP",
                point: peerDrop,
              },
              {
                riderId: DEMO_IDS.me,
                kind: "DROP",
                point: current.riders[0]!.drop,
              },
            ],
            distanceM: 36_000,
            durationS: 3_100,
            geometry: [
              [current.riders[0]!.pickup.lng, current.riders[0]!.pickup.lat],
              [peerPickup.lng, peerPickup.lat],
              [peerDrop.lng, peerDrop.lat],
              [current.riders[0]!.drop.lng, current.riders[0]!.drop.lat],
            ],
          },
        })
        const locked = demoStore.get().pool!
        demoStore.set({
          joinInbox: {
            poolId: locked.id,
            version: locked.version,
            checkedAt: demoStore.iso(Date.now()),
            requests: [
              {
                requestId,
                requesterName: "Co-rider Priya",
                seats: 1,
                luggageUnits: 1,
                poolVersion: locked.version,
                status: "ACCEPTED" as const,
                expiresAt: locked.discovery_expires_at,
                respondedAt: demoStore.iso(Date.now()),
              },
            ],
            truncated: false,
          },
          booking: null,
          travel: null,
        })
        return {
          requestId,
          poolVersion: locked.version,
          status: "ACCEPTED" as const,
        }
      }
      demoStore.set({
        joinInbox: {
          poolId: current.id,
          version: current.version,
          checkedAt: demoStore.iso(Date.now()),
          requests: [],
          truncated: false,
        },
      })
      return {
        requestId,
        poolVersion: current.version,
        status: "DECLINED" as const,
      }
    }
  }

  // Schedules
  if (path === "scheduled-pools/preview" && method === "POST") {
    requireAuth()
    return routePreview()
  }
  if (path === "scheduled-pools" && method === "GET") {
    requireAuth()
    return {
      listings: demoStore.get().schedules,
      truncated: false,
    }
  }
  if (path === "scheduled-pools" && method === "POST") {
    requireAuth()
    const trip = (body.trip ?? body) as {
      pickup: { lat: number; lng: number; label: string }
      drop: { lat: number; lng: number; label: string }
      departureWindow: { start: string; end: string }
      seatsNeeded: 1 | 2
      luggageUnits: number
      womenOnly: boolean
      verifiedOnly: boolean
    }
    const listing = {
      id: createId(),
      version: 1,
      status: "OPEN" as const,
      trip: {
        pickup: trip.pickup,
        drop: trip.drop,
        departureWindow: trip.departureWindow,
        seatsNeeded: trip.seatsNeeded,
        luggageUnits: trip.luggageUnits,
        womenOnly: trip.womenOnly,
        verifiedOnly: trip.verifiedOnly,
      },
      flight_number:
        typeof body.flightNumber === "string" && body.flightNumber
          ? body.flightNumber
          : null,
      departure_start: trip.departureWindow.start,
      departure_end: trip.departureWindow.end,
      activated_pool_id: null,
    }
    demoStore.set({
      schedules: [listing, ...demoStore.get().schedules],
    })
    activityRealtime.debugEmit({ scopes: ["schedules"] })
    return {
      listingId: listing.id,
      version: 1,
      status: "OPEN" as const,
    }
  }
  if (segments[0] === "scheduled-pools" && segments[1]) {
    requireAuth()
    const id = segments[1]!
    const listing = demoStore.get().schedules.find((l) => l.id === id)
    if (segments[2] === "matches") {
      // A scheduled match uses a listing ID. A live pool ID fails the strict response schema.
      const { poolId: _poolId, ...card } = demoStore.buildMatchCard(Date.now())
      return {
        listingId: id,
        version: listing?.version ?? 1,
        matches: [
          {
            ...card,
            departureWindow: listing?.trip.departureWindow ?? card.departureWindow,
            estimatedPickupAt: listing?.departure_start ?? card.estimatedPickupAt,
            listingId: DEMO_IDS.peerListing,
            version: 1,
          },
        ],
        truncated: false,
        requiresReconfirmation: false,
      }
    }
    if (segments[2] === "activation-proposals") {
      if (method === "GET") {
        return { proposals: [], truncated: false }
      }
      if (method === "POST") {
        const proposal = {
          proposalId: DEMO_IDS.proposal,
          version: 1,
          status: "PENDING",
          expiresAt: demoStore.iso(Date.now() + 20 * 60_000),
          poolId: null,
        }
        return proposal
      }
    }
    if (method === "PATCH") {
      const action = String(body.action ?? "")
      if (!listing) throw new ApiError("NOT_FOUND", 404)
      if (action === "CANCEL") {
        demoStore.set({
          schedules: demoStore
            .get()
            .schedules.map((l) =>
              l.id === id
                ? { ...l, status: "CANCELLED" as const, version: l.version + 1 }
                : l,
            ),
        })
        activityRealtime.debugEmit({ scopes: ["schedules"] })
        return {
          listingId: id,
          version: listing!.version + 1,
          status: "CANCELLED" as const,
        }
      }
      if (action === "RECONFIRM") {
        demoStore.set({
          schedules: demoStore
            .get()
            .schedules.map((l) =>
              l.id === id
                ? {
                    ...l,
                    status: "RECONFIRMED" as const,
                    version: l.version + 1,
                  }
                : l,
            ),
        })
        return {
          listingId: id,
          version: listing!.version + 1,
          status: "RECONFIRMED" as const,
        }
      }
      if (action === "ACTIVATE") {
        const pool = demoStore.makePoolFromTrip(listing!.trip)
        demoStore.set({
          pool,
          schedules: demoStore
            .get()
            .schedules.map((l) =>
              l.id === id
                ? {
                    ...l,
                    status: "ACTIVATED" as const,
                    version: l.version + 1,
                    activated_pool_id: pool.id,
                  }
                : l,
            ),
        })
        demoStore.updateProfile({ pool_id: pool.id })
        return {
          listingId: id,
          version: listing!.version + 1,
          status: "ACTIVATED" as const,
          poolId: pool.id,
        }
      }
      if (action === "EDIT" && body.details) {
        if (!listing) throw new ApiError("NOT_FOUND", 404)
        const details = body.details as {
          trip: ScheduledListing["trip"]
          flightNumber?: string | null
        }
        const next: ScheduledListing = {
          id: listing.id,
          version: listing.version + 1,
          status: listing.status,
          trip: details.trip,
          flight_number: details.flightNumber ?? listing.flight_number,
          departure_start: details.trip.departureWindow.start,
          departure_end: details.trip.departureWindow.end,
          activated_pool_id: listing.activated_pool_id,
        }
        demoStore.set({
          schedules: demoStore
            .get()
            .schedules.map((l) => (l.id === id ? next : l)),
        })
        return {
          listingId: id,
          version: next.version,
          status: next.status,
        }
      }
    }
  }

  if (segments[0] === "activation-proposals" && segments[1]) {
    requireAuth()
    const listing = demoStore.get().schedules[0]
    if (segments[2] === "respond") {
      return {
        proposalId: segments[1],
        version: 2,
        status: String(body.decision ?? "ACCEPT") === "DECLINE"
          ? "DECLINED"
          : "ACCEPTED",
        expiresAt: demoStore.iso(Date.now() + 10 * 60_000),
      }
    }
    return {
      proposalId: segments[1],
      version: 1,
      status: "PENDING",
      expiresAt: demoStore.iso(Date.now() + 20 * 60_000),
      listingId: listing?.id ?? DEMO_IDS.listing,
      otherListingId: DEMO_IDS.peerListing,
      hostIsYou: true,
      acceptedByYou: false,
      acceptedCount: 0,
      pickup: listing?.trip.pickup ?? demoStore.geo(demoStore.pickup.label, demoStore.pickup.point.lat, demoStore.pickup.point.lng),
      drop: listing?.trip.drop ?? demoStore.geo(demoStore.drop.label, demoStore.drop.point.lat, demoStore.drop.point.lng),
      stops: [
        { kind: "PICKUP" as const, rider: "YOU" as const },
        { kind: "PICKUP" as const, rider: "OTHER_RIDER" as const },
        { kind: "DROP" as const, rider: "OTHER_RIDER" as const },
        { kind: "DROP" as const, rider: "YOU" as const },
      ],
      pickupWindow: {
        start:
          listing?.departure_start ??
          demoStore.iso(Date.now() + 60 * 60_000),
        end:
          listing?.departure_end ?? demoStore.iso(Date.now() + 75 * 60_000),
      },
      distanceM: 36_000,
      durationS: 3_100,
      addedSeconds: 180,
      quoteType: "UNAVAILABLE" as const,
      participantCount: 2 as const,
    }
  }

  // Safety / trust / blocks
  if (path === "blocks" && method === "GET") {
    requireAuth()
    return {
      items: demoStore.get().blocks.map((b) => ({
        ...b,
        created_at: new Date(b.created_at),
      })),
      nextCursor: null,
    }
  }
  if (path === "blocks" && method === "POST") {
    requireAuth()
    const subjectId = String(body.subjectId)
    const item = {
      id: subjectId,
      display_name: "Blocked rider",
      created_at: demoStore.iso(Date.now()),
    }
    demoStore.set({
      blocks: [item, ...demoStore.get().blocks.filter((b) => b.id !== subjectId)],
    })
    return {
      subjectId,
      blocked: true,
      currentPoolRequiresReview: false,
    }
  }
  if (segments[0] === "blocks" && segments[1] && method === "DELETE") {
    requireAuth()
    demoStore.set({
      blocks: demoStore.get().blocks.filter((b) => b.id !== segments[1]),
    })
    return {
      subjectId: segments[1],
      blocked: false,
    }
  }
  if (path === "reports" && method === "POST") {
    requireAuth()
    return {
      reportId: createId(),
      status: "OPEN" as const,
      evidenceRef: null,
    }
  }
  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "feedback" &&
    method === "POST"
  ) {
    requireAuth()
    return {
      feedbackId: createId(),
      rating: body.rating ?? "SMOOTH",
      blockSuggested: body.rating === "BLOCK",
    }
  }
  if (path === "me/trust") {
    requireAuth()
    return {
      completedTrips: 3,
      trustScore: 72,
      label: "ESTABLISHED" as const,
      historyStatus: "AVAILABLE" as const,
    }
  }
  if (
    segments[0] === "pools" &&
    segments[1] &&
    segments[2] === "family-links" &&
    method === "POST"
  ) {
    requireAuth()
    const link = {
      linkId: DEMO_IDS.familyLink,
      token: DEMO_IDS.shareToken,
      expiresAt: demoStore.iso(Date.now() + 6 * 60 * 60_000),
      scope: (body.scope as "PROGRESS" | "STATUS_ONLY") ?? "PROGRESS",
    }
    demoStore.set({ familyLink: link })
    return link
  }
  if (segments[0] === "family-links" && segments[1] && method === "DELETE") {
    requireAuth()
    demoStore.set({ familyLink: null })
    return undefined
  }

  throw new ApiError("NOT_FOUND", 404)
}

type MyProfileGender = "WOMAN" | "MAN" | "OTHER" | "UNDISCLOSED"
