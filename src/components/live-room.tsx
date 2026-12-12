"use client"
import { createId } from "@/lib/id"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import type { ChatMessage, LocationPeer, MemberPool } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
import { PoolRealtime } from "../lib/realtime"
import { ApiError, errorText } from "../lib/api"
import type { MapConfig } from "../../map-config.mjs"
import { deviceTimeZone, localTimeCompact } from "../lib/time-zone"
import { Button, Status } from "./ui"
import { EmptyState, Icon } from "./workspace-ui"
import { LivePeerMap } from "./live-peer-map"
import { cn } from "@/lib/utils"

const liveStatuses: MemberPool["status"][] = [
  "OPEN",
  "LOCKED",
  "BOOKING_IN_PROGRESS",
  "CAB_CONFIRMED",
  "IN_TRANSIT",
]

type TimelineItem =
  | { kind: "chat"; at: number; message: ChatMessage }
  | { kind: "location"; at: number; peer: LocationPeer }

const riderLabel = (
  riderId: string,
  selfId: string | undefined,
  riders: MemberPool["riders"],
  fallbackName?: string,
) => {
  if (riderId === selfId) return "You"
  const index = riders.findIndex((rider) => rider.riderId === riderId)
  if (index >= 0) return `Co-rider ${index + 1}`
  return fallbackName?.trim() || "Rider"
}

export function LiveRoom({
  pool,
  session,
  active,
  config,
}: {
  pool: MemberPool
  session: ReturnType<typeof useRiderSession>
  active: boolean
  config: MapConfig | null
}) {
  const { api, state } = session
  const [realtime] = useState(() => new PoolRealtime())
  const [, setTick] = useState(0)
  const [message, setMessage] = useState("")
  const [draft, setDraft] = useState("")
  const [historyBusy, setHistoryBusy] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [sendBusy, setSendBusy] = useState(false)
  const [liveSharing, setLiveSharing] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [familyLink, setFamilyLink] = useState("")
  const [familyLinkId, setFamilyLinkId] = useState("")
  const [familyScope, setFamilyScope] = useState<"PROGRESS" | "STATUS_ONLY">(
    "PROGRESS",
  )
  const [familyBusy, setFamilyBusy] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [zone] = useState(deviceTimeZone)
  const mounted = useRef(true)
  const sequence = useRef(0)
  const tokenRef = useRef<string | undefined>(undefined)
  const streamRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const stickToBottom = useRef(true)
  const bump = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      realtime.disconnect()
    }
  }, [realtime])

  useEffect(() => realtime.onChange(bump), [realtime, bump])

  useEffect(() => {
    if (!active || state !== "ready" || !liveStatuses.includes(pool.status)) {
      // Drop the session marker so the next eligible pass reconnects once.
      if (tokenRef.current !== undefined) {
        tokenRef.current = undefined
        realtime.disconnect()
        setLiveSharing(false)
      }
      return
    }
    const token = api.sessionToken()
    if (!token) return
    // Connect once per token/eligibility. Never key off realtime.state —
    // that re-enters connect on idle/error and flickers forever.
    if (tokenRef.current === token) return
    tokenRef.current = token
    realtime.connect(token)
  }, [active, state, pool.id, pool.status, api, realtime])

  useEffect(() => {
    if (
      !active ||
      state !== "ready" ||
      !liveStatuses.includes(pool.status) ||
      realtime.state !== "connected"
    )
      return
    realtime.joinPool(pool.id)
  }, [active, state, pool.id, pool.status, realtime, realtime.state])

  useEffect(() => {
    if (!active || state !== "ready") return
    const load = async () => {
      setHistoryBusy(true)
      setMessage("")
      try {
        const [history, locations] = await Promise.all([
          api.poolChat(pool.id),
          api.poolLocations(pool.id),
        ])
        if (!mounted.current) return
        realtime.messages = history.messages
        realtime.peers = locations.peers
        bump()
      } catch (error) {
        if (!mounted.current) return
        setMessage(errorText(error))
      } finally {
        if (mounted.current) setHistoryBusy(false)
      }
    }
    void load()
  }, [active, state, pool.id, api, realtime, bump])

  const publishPoint = useCallback(
    async (position: GeolocationPosition) => {
      const body = {
        poolId: pool.id,
        point: {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        },
        accuracyM: Number.isFinite(position.coords.accuracy)
          ? position.coords.accuracy
          : null,
        observedAt: new Date(position.timestamp).toISOString(),
        sequence: ++sequence.current,
      }
      const result = await api.updatePoolLocation(pool.id, body)
      if (!mounted.current) return
      if (result.peer) {
        const rest = realtime.peers.filter(
          (item) => item.riderId !== result.peer!.riderId,
        )
        realtime.peers = [...rest, result.peer]
        bump()
      }
      realtime.publishLocation(pool.id, body)
    },
    [api, bump, pool.id, realtime],
  )

  const handleShareLocation = () => {
    if (shareBusy || state !== "ready") return
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage(
        "Location needs HTTPS or localhost. Sharing is blocked on this address.",
      )
      return
    }
    setShareBusy(true)
    setMessage("")
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await publishPoint(position)
        } catch (error) {
          if (!mounted.current) return
          if (!(error instanceof ApiError) || error.code !== "RATE_LIMITED")
            setMessage(errorText(error))
        } finally {
          if (mounted.current) setShareBusy(false)
        }
      },
      () => {
        if (mounted.current) {
          setShareBusy(false)
          setMessage(
            "Location permission is blocked. Allow it in browser settings to share here.",
          )
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 },
    )
  }

  useEffect(() => {
    if (!liveSharing || !active || state !== "ready") return
    if (!window.isSecureContext || !navigator.geolocation) {
      setLiveSharing(false)
      setMessage(
        "Live location needs HTTPS or localhost. Sharing is blocked on this address.",
      )
      return
    }
    setMessage("")
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        void publishPoint(position).catch((error) => {
          if (!mounted.current) return
          if (!(error instanceof ApiError) || error.code !== "RATE_LIMITED")
            setMessage(errorText(error))
        })
      },
      () => {
        if (!mounted.current) return
        setLiveSharing(false)
        setMessage(
          "Live location stopped. Allow location permission to keep sharing.",
        )
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [liveSharing, active, state, publishPoint])

  const peerLabels = useMemo(
    () =>
      Object.fromEntries(
        realtime.peers.map((peer) => [
          peer.riderId,
          riderLabel(peer.riderId, session.profile?.id, pool.riders),
        ]),
      ),
    [realtime.peers, session.profile?.id, pool.riders],
  )

  const timeline = useMemo(() => {
    const items: TimelineItem[] = [
      ...realtime.messages.map((item) => ({
        kind: "chat" as const,
        at: Date.parse(item.sentAt),
        message: item,
      })),
      ...realtime.peers.map((peer) => ({
        kind: "location" as const,
        at: Date.parse(peer.observedAt),
        peer,
      })),
    ]
    return items.sort((a, b) => a.at - b.at || a.kind.localeCompare(b.kind))
  }, [realtime.messages, realtime.peers])

  useEffect(() => {
    if (!stickToBottom.current) return
    const root = streamRef.current
    if (root) root.scrollTop = root.scrollHeight
    else endRef.current?.scrollIntoView({ block: "nearest" })
  }, [timeline.length, historyBusy])

  const connected = realtime.state === "connected"
  const canType = state === "ready"
  const canSend = canType && !!draft.trim() && !sendBusy
  const showFamily = ["CAB_CONFIRMED", "IN_TRANSIT"].includes(pool.status)
  const statusLabel = historyBusy
    ? "Loading room…"
    : realtime.state === "connecting"
      ? "Connecting…"
      : connected
        ? "Live"
        : realtime.state === "error"
          ? "Offline · REST chat"
          : "Ready"
  const composerHelp =
    "Everyone on this ride sees the same thread. Align on fare here, or leave from Route if you cannot agree."

  const handleSend = async () => {
    const text = draft.trim()
    if (!text || !canType || sendBusy) return
    const clientMessageId = createId()
    setSendBusy(true)
    setMessage("")
    stickToBottom.current = true
    try {
      // Prefer HTTP so chat works even when the socket is still connecting.
      const saved = await api.sendPoolChat(pool.id, {
        clientMessageId,
        text,
      })
      if (!mounted.current) return
      // Server already broadcasts over the socket; only append locally if needed.
      if (
        !realtime.messages.some(
          (item) =>
            item.messageId === saved.messageId ||
            item.clientMessageId === saved.clientMessageId,
        )
      ) {
        realtime.messages = [...realtime.messages, saved].slice(-50)
        bump()
      }
      setDraft("")
    } catch (error) {
      if (!mounted.current) return
      // Socket-only fallback when the chat HTTP route is unavailable.
      if (connected) {
        realtime.sendChat(pool.id, clientMessageId, text)
        setDraft("")
      } else setMessage(errorText(error))
    } finally {
      if (mounted.current) setSendBusy(false)
    }
  }

  const handleComposerFocus = () => {
    // Keep the focused composer clear of sticky ride tabs / app footer.
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      })
      inputRef.current?.focus({ preventScroll: true })
    }, 50)
  }

  const handleStreamScroll = () => {
    const root = streamRef.current
    if (!root) return
    const remaining = root.scrollHeight - root.scrollTop - root.clientHeight
    stickToBottom.current = remaining < 72
  }

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.repeat
    )
      return
    void handleSend()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void handleSend()
  }

  return (
    <section aria-label="Ride chat" className="live-room">
      <header className="live-room-bar">
        <p className="live-room-bar-copy">
          <span
            className={cn(
              "live-room-pulse",
              connected && "live-room-pulse--on",
            )}
            aria-hidden="true"
          />
          <span className="live-room-bar-status">{statusLabel}</span>
          <span className="live-room-bar-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {pool.riders.length}{" "}
            {pool.riders.length === 1 ? "rider" : "riders"} in this room
          </span>
        </p>
      </header>

      {message ? <Status error>{message}</Status> : null}

      <div
        className="live-room-stream"
        ref={streamRef}
        aria-live="polite"
        aria-relevant="additions"
        onScroll={handleStreamScroll}
      >
        {!timeline.length && !historyBusy ? (
          <EmptyState icon="chat" title="Start the ride conversation">
            One shared room for everyone on this trip. Chat about pickup, fare,
            and plans — share a pin when you need to meet.
          </EmptyState>
        ) : null}

        <ul className="live-room-feed">
          {timeline.map((item) => {
            if (item.kind === "chat") {
              const own = item.message.senderId === session.profile?.id
              return (
                <li
                  key={`chat:${item.message.messageId}`}
                  className="live-room-bubble"
                  data-own={own}
                >
                  <div className="live-room-bubble-meta">
                    <strong>
                      {riderLabel(
                        item.message.senderId,
                        session.profile?.id,
                        pool.riders,
                        item.message.senderName,
                      )}
                    </strong>
                    <time dateTime={item.message.sentAt}>
                      {localTimeCompact(item.message.sentAt, zone)}
                    </time>
                  </div>
                  <p>{item.message.text}</p>
                </li>
              )
            }
            const own = item.peer.riderId === session.profile?.id
            return (
              <li
                key={`loc:${item.peer.riderId}:${item.peer.sequence}`}
                className="live-room-event"
                data-own={own}
              >
                <div className="live-room-event-head">
                  <Icon name="locate" aria-hidden="true" />
                  <strong>
                    {riderLabel(
                      item.peer.riderId,
                      session.profile?.id,
                      pool.riders,
                    )}{" "}
                    shared a location
                  </strong>
                  <time dateTime={item.peer.observedAt}>
                    {localTimeCompact(item.peer.observedAt, zone)}
                  </time>
                </div>
                <p className="live-room-event-copy">
                  {item.peer.point.lat.toFixed(5)},{" "}
                  {item.peer.point.lng.toFixed(5)}
                  {item.peer.accuracyM !== null
                    ? ` · about ${Math.round(item.peer.accuracyM)} m`
                    : ""}
                </p>
              </li>
            )
          })}
        </ul>
        <div ref={endRef} />
      </div>

      <div className="live-room-composer" ref={composerRef}>
        <div className="live-room-tools" role="toolbar" aria-label="Chat tools">
          <Button
            type="button"
            emphasis="outline"
            className="live-room-tool"
            busy={shareBusy}
            disabled={!canType}
            onClick={handleShareLocation}
            aria-label="Share my current location in chat"
          >
            <Icon name="locate" aria-hidden="true" />
            <span>Share pin</span>
          </Button>
          <Button
            type="button"
            emphasis={liveSharing ? "solid" : "outline"}
            className="live-room-tool"
            disabled={!canType}
            aria-pressed={liveSharing}
            onClick={() => setLiveSharing((value) => !value)}
            aria-label={
              liveSharing
                ? "Stop live location sharing"
                : "Start live location sharing"
            }
          >
            <Icon name="pin" aria-hidden="true" />
            <span>{liveSharing ? "Live on" : "Live share"}</span>
          </Button>
          {realtime.peers.length > 0 ? (
            <Button
              type="button"
              emphasis="ghost"
              className="live-room-tool"
              aria-expanded={showMap}
              aria-controls="live-room-map"
              onClick={() => setShowMap((value) => !value)}
            >
              <Icon name="route" aria-hidden="true" />
              <span>{showMap ? "Hide map" : "Show map"}</span>
            </Button>
          ) : null}
          {showFamily ? (
            <Button
              type="button"
              emphasis="ghost"
              className="live-room-tool"
              aria-expanded={toolsOpen}
              aria-controls="live-room-family"
              onClick={() => setToolsOpen((value) => !value)}
            >
              <Icon name="shield" aria-hidden="true" />
              <span>Family</span>
            </Button>
          ) : null}
        </div>

        {showMap && realtime.peers.length > 0 ? (
          <div
            id="live-room-map"
            className="live-room-map-card"
            aria-label="Shared locations map"
          >
            <LivePeerMap
              peers={realtime.peers}
              config={config}
              labels={peerLabels}
            />
          </div>
        ) : null}

        {showFamily && toolsOpen ? (
          <div id="live-room-family" className="live-room-family">
            <p className="field-help">
              Optional read-only trip link for family. No chat or payments.
            </p>
            {familyLink ? (
              <div className="live-room-family-row">
                <code>
                  {typeof window !== "undefined"
                    ? `${window.location.origin}/share/${familyLink}`
                    : `/share/${familyLink}`}
                </code>
                <Button
                  type="button"
                  intent="danger"
                  emphasis="outline"
                  busy={familyBusy}
                  disabled={state !== "ready" || !familyLinkId}
                  onClick={async () => {
                    if (!familyLinkId) return
                    setFamilyBusy(true)
                    try {
                      await api.revokeFamilyLink(familyLinkId, createId())
                      if (mounted.current) {
                        setFamilyLink("")
                        setFamilyLinkId("")
                      }
                    } catch (error) {
                      if (mounted.current) setMessage(errorText(error))
                    } finally {
                      if (mounted.current) setFamilyBusy(false)
                    }
                  }}
                >
                  Revoke
                </Button>
              </div>
            ) : (
              <div className="live-room-family-row">
                <label className="live-room-family-scope">
                  <span className="sr-only">Family link detail</span>
                  <select
                    value={familyScope}
                    onChange={(event) =>
                      setFamilyScope(
                        event.target.value as "PROGRESS" | "STATUS_ONLY",
                      )
                    }
                    disabled={familyBusy}
                  >
                    <option value="PROGRESS">Progress with areas</option>
                    <option value="STATUS_ONLY">Status only</option>
                  </select>
                </label>
                <Button
                  type="button"
                  emphasis="outline"
                  busy={familyBusy}
                  disabled={state !== "ready"}
                  onClick={async () => {
                    setFamilyBusy(true)
                    try {
                      const link = await api.createFamilyLink(
                        pool.id,
                        { scope: familyScope },
                        createId(),
                      )
                      if (mounted.current) {
                        setFamilyLink(link.token)
                        setFamilyLinkId(link.linkId)
                      }
                    } catch (error) {
                      if (mounted.current) setMessage(errorText(error))
                    } finally {
                      if (mounted.current) setFamilyBusy(false)
                    }
                  }}
                >
                  Create link
                </Button>
              </div>
            )}
          </div>
        ) : null}

        <form className="live-room-form" onSubmit={handleSubmit}>
          <div className="live-room-field">
            <label className="live-room-label" htmlFor="live-room-input">
              Message
            </label>
            <textarea
              ref={inputRef}
              id="live-room-input"
              rows={2}
              maxLength={500}
              value={draft}
              placeholder="Type to everyone on this ride"
              inputMode="text"
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="on"
              autoCapitalize="sentences"
              aria-describedby="live-room-hint"
              disabled={!canType}
              onFocus={handleComposerFocus}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleComposerKeyDown}
            />
          </div>
          <Button
            type="submit"
            className="live-room-send"
            busy={sendBusy}
            disabled={!canSend}
            aria-label="Send message"
          >
            <Icon name="send" aria-hidden="true" />
            <span>Send</span>
          </Button>
        </form>
        <p id="live-room-hint" className="field-help live-room-hint">
          {composerHelp}
        </p>
      </div>
    </section>
  )
}
