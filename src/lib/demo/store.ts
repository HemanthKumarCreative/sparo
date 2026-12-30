import { createId } from "../id"
import { liveDiscoveryExpiry, publicArea } from "@costride/shared"
import type {
  BookingView,
  ChatMessage,
  FareLedgerView,
  JoinInboxData,
  JoinReview,
  LocationPeer,
  MemberPool,
  MyProfile,
  OwnJoinRequest,
  PublicMatchCard,
  ScheduledListing,
  SettlementView,
  TravelView,
} from "@costride/shared"
import { DEMO_CURRENT_LOCATION, DEMO_TOKEN } from "./mode"
import {
  clearDemoSession,
  readDemoSession,
  writeDemoSession,
} from "./persist"

export const DEMO_IDS = {
  me: "11111111-1111-4111-8111-111111111111",
  peer: "22222222-2222-4222-8222-222222222222",
  matchPool: "33333333-3333-4333-8333-333333333333",
  listing: "44444444-4444-4444-8444-444444444444",
  peerListing: "55555555-5555-4555-8555-555555555555",
  proposal: "66666666-6666-4666-8666-666666666666",
  joinRequest: "77777777-7777-4777-8777-777777777777",
  revision: "88888888-8888-4888-8888-888888888888",
  obligation: "99999999-9999-4999-8999-999999999999",
  receipt: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  familyLink: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  shareToken: "demo-family-share-token-01",
} as const

const MAP_VERSION = "development-synthetic-v1-NOT-FOR-TRAVEL"

export const DEMO_PLACES = [
  {
    placeId: "demo:blr-airport",
    label: "Kempegowda International Airport",
    point: { lat: 13.1989, lng: 77.7069 },
  },
  {
    placeId: "demo:mg-road",
    label: "MG Road Metro Station",
    point: { lat: 12.9758, lng: 77.6063 },
  },
  {
    placeId: "demo:indiranagar",
    label: "Indiranagar 100 Feet Road",
    point: { lat: 12.9784, lng: 77.6408 },
  },
  {
    placeId: "demo:koramangala",
    label: "Koramangala 5th Block",
    point: { lat: 12.9352, lng: 77.6245 },
  },
  {
    placeId: DEMO_CURRENT_LOCATION.placeId,
    label: DEMO_CURRENT_LOCATION.label,
    point: { ...DEMO_CURRENT_LOCATION.point },
  },
] as const

const geo = (label: string, lat: number, lng: number) => ({
  label,
  lat,
  lng,
})

const road = (lat: number, lng: number) => ({
  requested: { lat, lng },
  snapped: { lat, lng },
  distanceM: 8,
})

const iso = (ms: number) => new Date(ms).toISOString()

const emptyLocation = () => ({
  query: "",
  latitude: "",
  longitude: "",
  point: null as null,
  source: null as null,
  accuracyM: null as null,
  observedAt: null as null,
  landmark: "",
  confirmedAt: null as null,
})

type BlockItem = {
  id: string
  display_name: string
  created_at: string
}

type DemoState = {
  signedIn: boolean
  token: string | null
  expiresAt: number
  profile: MyProfile
  tripDraft: {
    version: string
    data: {
      pickup: ReturnType<typeof emptyLocation>
      drop: ReturnType<typeof emptyLocation>
      settings?: {
        departureStart: string
        departureEnd: string
        timeZone: string
        seatsNeeded: 1 | 2
        luggageUnits: string
        womenOnly: boolean
        menOnly?: boolean
        verifiedOnly: boolean
      }
    }
    expiresAt: string
  } | null
  pool: MemberPool | null
  archivedPools: MemberPool[]
  matchCards: PublicMatchCard[]
  ownJoinRequests: OwnJoinRequest[]
  joinInbox: JoinInboxData | null
  joinReviews: Map<string, JoinReview>
  messages: ChatMessage[]
  peers: LocationPeer[]
  booking: BookingView | null
  travel: TravelView | null
  fares: FareLedgerView | null
  settlement: SettlementView | null
  schedules: ScheduledListing[]
  blocks: BlockItem[]
  familyLink: {
    linkId: string
    token: string
    expiresAt: string
    scope: "PROGRESS" | "STATUS_ONLY"
  } | null
  lastPhone: string
}

const pickup = DEMO_PLACES[0]!
const drop = DEMO_PLACES[1]!

const buildMatchCard = (now: number): PublicMatchCard => {
  const start = iso(now + 12 * 60_000)
  const end = iso(now + 27 * 60_000)
  const pickupArea = publicArea(pickup.point)
  const destinationArea = publicArea(drop.point)
  return {
    poolId: DEMO_IDS.matchPool,
    version: 1,
    participantCount: 1,
    pickupArea,
    destinationArea,
    departureWindow: { start, end },
    pickupCompatibility: "REQUESTED_PIN_ON_CHECKED_ROUTE",
    estimatedPickupAt: start,
    addedSeconds: 240,
    fitPercent: 92,
    inVehicleDistanceM: 28_400,
    quoteType: "UNAVAILABLE",
    requiresMemberConsent: false,
    capacity: {
      requestedSeats: 1,
      requestedLuggageUnits: 1,
      seatsAvailableOnYourLeg: 2,
      luggageUnitsAvailableOnYourLeg: 3,
      seatsRemainingOnYourLeg: 1,
      luggageUnitsRemainingOnYourLeg: 2,
      remainingAccountSlots: 1,
    },
    preferences: { womenOnly: false, verifiedContactOnly: false },
    trust: { verifiedContactCount: 1, historyStatus: "UNAVAILABLE" },
  }
}

const buildSoloRoute = () => ({
  distanceM: 34_200,
  durationS: 2_880,
  mapVersion: MAP_VERSION,
  geometry: [
    [pickup.point.lng, pickup.point.lat] as [number, number],
    [77.65, 13.05] as [number, number],
    [drop.point.lng, drop.point.lat] as [number, number],
  ],
  waypoints: [
    road(pickup.point.lat, pickup.point.lng),
    road(drop.point.lat, drop.point.lng),
  ] as [
    ReturnType<typeof road>,
    ReturnType<typeof road>,
  ],
})

const createInitialState = (): DemoState => {
  const now = Date.now()
  return {
    signedIn: false,
    token: null,
    expiresAt: 0,
    profile: {
      id: DEMO_IDS.me,
      // Matches API default so first-time onboarding can run in demo.
      display_name: "Rider 0000",
      gender: "UNDISCLOSED",
      contact_shared: false,
      profile_version: 1,
      upi_vpa: "demo@okaxis",
      pool_id: null,
    },
    tripDraft: null,
    pool: null,
    archivedPools: [],
    matchCards: [buildMatchCard(now)],
    ownJoinRequests: [],
    joinInbox: null,
    joinReviews: new Map(),
    messages: [],
    peers: [],
    booking: null,
    travel: null,
    fares: null,
    settlement: null,
    schedules: [],
    blocks: [],
    familyLink: null,
    lastPhone: "",
  }
}

const hydrateInitialState = (): DemoState => {
  const base = createInitialState()
  const saved = readDemoSession()
  if (!saved) return base
  return {
    ...base,
    signedIn: true,
    token: saved.token,
    expiresAt: saved.expiresAt,
    lastPhone: saved.phone,
    profile: saved.profile,
  }
}

let state = hydrateInitialState()

const persistAuth = () => {
  if (!state.signedIn || !state.token) {
    clearDemoSession()
    return
  }
  writeDemoSession({
    phone: state.lastPhone,
    token: state.token,
    expiresAt: state.expiresAt,
    profile: state.profile,
  })
}

export const demoStore = {
  reset: () => {
    state = createInitialState()
    clearDemoSession()
  },
  get: () => state,
  set: (patch: Partial<DemoState>) => {
    state = { ...state, ...patch }
    if (
      patch.signedIn !== undefined ||
      patch.profile !== undefined ||
      patch.token !== undefined ||
      patch.expiresAt !== undefined
    )
      persistAuth()
  },
  updateProfile: (patch: Partial<MyProfile>) => {
    state = {
      ...state,
      profile: { ...state.profile, ...patch },
    }
    persistAuth()
  },
  mapVersion: MAP_VERSION,
  places: DEMO_PLACES,
  buildSoloRoute,
  buildMatchCard,
  emptyLocation,
  geo,
  road,
  iso,
  pickup,
  drop,
  makePoolFromTrip: (trip: {
    pickup: { lat: number; lng: number; label: string }
    drop: { lat: number; lng: number; label: string }
    departureWindow: { start: string; end: string }
    seatsNeeded: 1 | 2
    luggageUnits: number
  }): MemberPool => {
    const id = createId()
    const rider = {
      riderId: DEMO_IDS.me,
      pickup: trip.pickup,
      drop: trip.drop,
      seatsNeeded: trip.seatsNeeded,
      luggageUnits: trip.luggageUnits,
      soloDistanceM: 34_200,
      soloDurationS: 2_880,
      baselineMapVersion: MAP_VERSION,
      baselineRoad: {
        pickup: road(trip.pickup.lat, trip.pickup.lng),
        drop: road(trip.drop.lat, trip.drop.lng),
      },
      departureWindow: trip.departureWindow,
    }
    return {
      id,
      version: 1,
      status: "OPEN",
      plan_state: "CURRENT",
      host_id: DEMO_IDS.me,
      booker_id: null,
      departure_start: trip.departureWindow.start,
      departure_end: trip.departureWindow.end,
      discovery_expires_at: iso(liveDiscoveryExpiry(trip.departureWindow)),
      max_seats: 3,
      max_luggage_units: 4,
      riders: [rider],
      route_version: 1,
      route: {
        stops: [
          {
            riderId: DEMO_IDS.me,
            kind: "PICKUP",
            point: trip.pickup,
          },
          {
            riderId: DEMO_IDS.me,
            kind: "DROP",
            point: trip.drop,
          },
        ],
        distanceM: 34_200,
        durationS: 2_880,
        geometry: [
          [trip.pickup.lng, trip.pickup.lat],
          [77.65, 13.05],
          [trip.drop.lng, trip.drop.lat],
        ],
      },
    }
  },
  ensureBooking: (): BookingView => {
    const pool = state.pool
    if (!pool) throw new Error("NO_POOL")
    if (state.booking) return state.booking
    const booking: BookingView = {
      poolId: pool.id,
      version: pool.version,
      status: pool.status,
      bookerId: pool.booker_id,
      claimedAt: pool.booker_id ? iso(Date.now()) : null,
      cab: null,
      suggestedBookerId: DEMO_IDS.me,
      suggestionReason: "FINAL_DROP",
      members: pool.riders.map((r) => ({
        id: r.riderId,
        displayName:
          r.riderId === DEMO_IDS.me
            ? state.profile.display_name
            : "Co-rider Priya",
      })),
      orderedStops: (pool.route?.stops ?? []).map((s) => ({
        kind: s.kind,
        riderId: s.riderId,
        point: s.point,
      })),
      stopListText: (pool.route?.stops ?? [])
        .map((s) => `${s.kind}: ${s.point.label}`)
        .join(" → "),
      transfer: null,
      canClaim:
        !pool.booker_id &&
        (pool.status === "LOCKED" ||
          (pool.status === "OPEN" && pool.riders.length === 1)),
      canManage:
        !!pool.booker_id &&
        pool.booker_id === DEMO_IDS.me &&
        (pool.status === "BOOKING_IN_PROGRESS" ||
          pool.status === "CAB_CONFIRMED"),
      canAcceptTransfer: false,
    }
    state = { ...state, booking }
    return booking
  },
  ensureTravel: (): TravelView => {
    const pool = state.pool ?? state.archivedPools[0]
    if (!pool) throw new Error("NO_POOL")
    if (state.travel) return state.travel
    const travel: TravelView = {
      poolId: pool.id,
      version: pool.version,
      status: pool.status,
      routeVersion: pool.route_version,
      stops: (pool.route?.stops ?? []).map((s, i) => ({
        id: `stop-${i}`,
        kind: s.kind,
        riderId: s.riderId,
        point: s.point,
        completed: false,
        completedAt: null,
      })),
      members: pool.riders.map((r) => ({
        id: r.riderId,
        displayName:
          r.riderId === DEMO_IDS.me
            ? state.profile.display_name
            : "Co-rider Priya",
        arrivedAt: null,
        boardedAt: null,
        droppedAt: null,
        memberStatus: "ACTIVE" as const,
      })),
      pickupDeadline: null,
      interruptReason: null,
      canArrive: true,
      canExtendDeadline: false,
      canReportNoShow: false,
      canBoard: false,
      canStartTransit: false,
      canMarkDrop: false,
      canComplete: false,
      canInterrupt: true,
    }
    state = { ...state, travel }
    return travel
  },
  ensureFares: (): FareLedgerView => {
    const pool = state.pool ?? state.archivedPools[0]
    if (!pool) throw new Error("NO_POOL")
    if (state.fares) return state.fares
    const fares: FareLedgerView = {
      poolId: pool.id,
      version: pool.version,
      status: pool.status,
      bookerId: pool.booker_id,
      currency: "INR",
      paymentMethod: "UPI",
      revisions: [],
      canSubmitRevision: true,
      canAcknowledge: false,
      canDispute: false,
      canCreateObligations: false,
    }
    state = { ...state, fares }
    return fares
  },
  ensureSettlement: (): SettlementView => {
    const pool = state.pool ?? state.archivedPools[0]
    if (!pool) throw new Error("NO_POOL")
    if (state.settlement) return state.settlement
    const settlement: SettlementView = {
      poolId: pool.id,
      version: pool.version,
      status: pool.status,
      currency: "INR",
      paymentMethod: "UPI",
      obligations: [],
      allConfirmed: false,
    }
    state = { ...state, settlement }
    return settlement
  },
  bumpPool: (patch: Partial<MemberPool>) => {
    if (!state.pool) return
    const pool = {
      ...state.pool,
      ...patch,
      version: (patch.version ?? state.pool.version) + (patch.version ? 0 : 1),
    }
    const terminal = ["CANCELLED", "EXPIRED", "COMPLETED", "SETTLED"].includes(
      pool.status,
    )
    state = {
      ...state,
      pool: terminal ? null : pool,
      archivedPools: terminal
        ? [pool, ...state.archivedPools.filter((item) => item.id !== pool.id)].slice(
            0,
            50,
          )
        : state.archivedPools,
      profile: {
        ...state.profile,
        pool_id: terminal ? null : pool.id,
      },
      booking: state.booking
        ? { ...state.booking, version: pool.version, status: pool.status }
        : state.booking,
      travel: state.travel
        ? { ...state.travel, version: pool.version, status: pool.status }
        : state.travel,
      fares: state.fares
        ? { ...state.fares, version: pool.version, status: pool.status }
        : state.fares,
      settlement: state.settlement
        ? {
            ...state.settlement,
            version: pool.version,
            status: pool.status,
          }
        : state.settlement,
    }
    persistAuth()
  },
  archiveCurrentPool: (patch?: Partial<MemberPool>) => {
    if (!state.pool) return
    const pool = {
      ...state.pool,
      ...patch,
      version:
        (patch?.version ?? state.pool.version) + (patch?.version ? 0 : 1),
    }
    state = {
      ...state,
      pool: null,
      archivedPools: [
        pool,
        ...state.archivedPools.filter((item) => item.id !== pool.id),
      ].slice(0, 50),
      profile: { ...state.profile, pool_id: null },
      booking: null,
      travel: null,
      fares: null,
      settlement: null,
    }
    persistAuth()
  },
  signIn: (phone: string) => {
    const last4 = phone.replace(/\D/g, "").slice(-4).padStart(4, "0")
    state = {
      ...state,
      signedIn: true,
      token: DEMO_TOKEN,
      expiresAt: Date.now() + 8 * 60 * 60_000,
      lastPhone: phone,
      profile: {
        ...state.profile,
        display_name: `Rider ${last4}`,
        gender: "UNDISCLOSED",
        profile_version: 1,
      },
    }
    persistAuth()
  },
  signOut: () => {
    const keep = createInitialState()
    state = {
      ...keep,
      lastPhone: state.lastPhone,
    }
    clearDemoSession()
  },
}
