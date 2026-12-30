"use client"
import { SkeletonText } from "./ui/skeleton"
import { ChatSkeleton } from "./screen-skeletons"
import { copyText } from "../lib/clipboard"
import { riderLabel } from "../lib/rider-label"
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
import type { RiderSession } from "../lib/use-rider-session"
import { PoolRealtime } from "../lib/realtime"
import { ApiError, errorText } from "../lib/api"
import type { MapConfig } from "../../map-config.mjs"
import { deviceTimeZone, localTimeCompact } from "../lib/time-zone"
import { Button, Status } from "./ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"
import { Icon } from "./workspace-ui"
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

export function LiveRoom({
  pool,
  session,
  active,
  config,
}: {
  pool: MemberPool
  session: RiderSession
  active: boolean
  config: MapConfig | null
}) {
  const { api, state } = session
  const [realtime] = useState(() => new PoolRealtime())
  const [, setTick] = useState(0)
  const [message, setMessage] = useState("")
  const [draft, setDraft] = useState("")
  const [historyBusy, setHistoryBusy] = useState(true)
  const [shareBusy, setShareBusy] = useState(false)
  const [sendBusy, setSendBusy] = useState(false)
  const [liveSharing, setLiveSharing] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [familyOpen, setFamilyOpen] = useState(false)
  const [familyLink, setFamilyLink] = useState("")
  const [copyFeedback, setCopyFeedback] = useState("")
  const linkInput = useRef<HTMLInputElement>(null)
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
  const roomRef = useRef<HTMLElement>(null)
  const attachmentToggle = useRef<HTMLButtonElement>(null)
  const familyPanel = useRef<HTMLDivElement>(null)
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
    "Message everyone on this ride. Enter sends · Shift+Enter for a new line."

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

  // Keep the active action visible when rotation or the keyboard shortens the room.
  useEffect(() => {
    const room = roomRef.current
    if (!room) return
    const observer = new ResizeObserver(() => {
      const control = document.activeElement
      if (control instanceof HTMLElement && room.contains(control)) {
        control.scrollIntoView({ block: "nearest", behavior: "instant" })
      }
    })
    observer.observe(room)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (attachOpen) {
      roomRef.current?.querySelector<HTMLButtonElement>(".live-room-attach button:enabled")?.focus()
    } else if (familyOpen) {
      familyPanel.current?.querySelector<HTMLElement>(".family-link, #family-detail")?.focus()
    }
  }, [attachOpen, familyOpen, familyLink])

  const closeTools = () => {
    setAttachOpen(false)
    setFamilyOpen(false)
    setCopyFeedback("")
    attachmentToggle.current?.focus()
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
    <section
      ref={roomRef}
      aria-label="Ride group chat"
      className="live-room"
      onKeyDown={event => {
        if (event.key === "Escape" && !event.defaultPrevented && (attachOpen || familyOpen)) closeTools()
      }}
    >
      <header className="live-room-bar">
        <p className="live-room-bar-copy">
          <span
            className={cn(
              "live-room-pulse",
              connected && "live-room-pulse--on",
            )}
            aria-hidden="true"
          />
          <span className="live-room-bar-status">{historyBusy ? <SkeletonText>Live</SkeletonText> : statusLabel}</span>
          <span className="live-room-bar-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {pool.riders.length}{" "}
            {pool.riders.length === 1 ? "rider" : "riders"}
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
        {!timeline.length && historyBusy ? <ChatSkeleton /> : null}
        {!timeline.length && !historyBusy ? (
          <div className="live-room-empty">
            <Icon name="chat" size="lg" />
            <p>Messages to this ride group appear here.</p>
          </div>
        ) : null}

        <ul className="live-room-feed">
          {timeline.map((item, index) => {
            const previous = timeline[index - 1]
            if (item.kind === "chat") {
              const own = item.message.senderId === session.profile?.id
              const sameSender =
                previous?.kind === "chat" &&
                previous.message.senderId === item.message.senderId
              const showSender = !own && !sameSender
              return (
                <li
                  key={`chat:${item.message.messageId}`}
                  className={cn(
                    "live-room-bubble",
                    sameSender && "live-room-bubble--stacked",
                  )}
                  data-own={own}
                >
                  {showSender ? (
                    <span className="live-room-bubble-sender">
                      {riderLabel(
                        item.message.senderId,
                        session.profile?.id,
                        pool.riders,
                        item.message.senderName,
                      )}
                    </span>
                  ) : null}
                  <p className="live-room-bubble-text">{item.message.text}</p>
                  <time
                    className="live-room-bubble-time"
                    dateTime={item.message.sentAt}
                  >
                    {localTimeCompact(item.message.sentAt, zone)}
                  </time>
                </li>
              )
            }
            const own = item.peer.riderId === session.profile?.id
            const samePeer =
              previous?.kind === "location" &&
              previous.peer.riderId === item.peer.riderId
            return (
              <li
                key={`loc:${item.peer.riderId}:${item.peer.sequence}`}
                className={cn(
                  "live-room-bubble",
                  "live-room-bubble--location",
                  samePeer && "live-room-bubble--stacked",
                )}
                data-own={own}
              >
                {!own && !samePeer ? (
                  <span className="live-room-bubble-sender">
                    {riderLabel(
                      item.peer.riderId,
                      session.profile?.id,
                      pool.riders,
                    )}
                  </span>
                ) : null}
                <div className="live-room-location-card">
                  <span className="live-room-location-mark" aria-hidden="true">
                    <Icon name="locate" />
                  </span>
                  <div className="live-room-location-copy">
                    <strong>Location</strong>
                    <span>
                      {item.peer.point.lat.toFixed(5)},{" "}
                      {item.peer.point.lng.toFixed(5)}
                      {item.peer.accuracyM !== null
                        ? ` · ~${Math.round(item.peer.accuracyM)} m`
                        : ""}
                    </span>
                  </div>
                </div>
                <time
                  className="live-room-bubble-time"
                  dateTime={item.peer.observedAt}
                >
                  {localTimeCompact(item.peer.observedAt, zone)}
                </time>
              </li>
            )
          })}
        </ul>
        <div ref={endRef} />
      </div>

      {attachOpen ? (
        <div
          className="live-room-attach"
          role="group"
          aria-label="Chat attachments"
        >
          <Button
            type="button"
            emphasis="ghost"
            className="live-room-attach-item"
            busy={shareBusy}
            disabled={!canType}
            onClick={() => {
              handleShareLocation()
              closeTools()
            }}
          >
            <span className="live-room-attach-icon" aria-hidden="true">
              <Icon name="locate" />
            </span>
            <span>Location</span>
          </Button>
          <Button
            type="button"
            emphasis="ghost"
            className="live-room-attach-item"
            disabled={!canType}
            aria-pressed={liveSharing}
            onClick={() => setLiveSharing((value) => !value)}
          >
            <span
              className={cn(
                "live-room-attach-icon",
                liveSharing && "live-room-attach-icon--on",
              )}
              aria-hidden="true"
            >
              <Icon name="pin" />
            </span>
            <span>{liveSharing ? "Live on" : "Live share"}</span>
          </Button>
          {realtime.peers.length > 0 ? (
            <Button
              type="button"
              emphasis="ghost"
              className="live-room-attach-item"
              aria-expanded={showMap}
              aria-controls={showMap ? "live-room-map" : undefined}
              onClick={() => {
                setShowMap((value) => !value)
                closeTools()
              }}
            >
              <span className="live-room-attach-icon" aria-hidden="true">
                <Icon name="route" />
              </span>
              <span>{showMap ? "Hide map" : "Peers map"}</span>
            </Button>
          ) : null}
          {showFamily ? (
            <Button
              type="button"
              emphasis="ghost"
              className="live-room-attach-item"
              aria-expanded={familyOpen}
              aria-controls={familyOpen ? "live-room-family" : undefined}
              onClick={() => {
                if (familyOpen) closeTools()
                else {
                  setFamilyOpen(true)
                  setAttachOpen(false)
                }
              }}
            >
              <span className="live-room-attach-icon" aria-hidden="true">
                <Icon name="shield" />
              </span>
              <span>Family</span>
            </Button>
          ) : null}
        </div>
      ) : null}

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

      {showFamily && familyOpen ? (
        <div id="live-room-family" className="live-room-family" ref={familyPanel}>
          <p className="field-help">
            Optional read-only trip link for family. No chat or payments.
          </p>
          {familyLink ? (
            <div className="live-room-family-row">
              <input
                ref={linkInput}
                className="family-link"
                aria-label="Family trip link"
                readOnly
                value={`${window.location.origin}/share/${familyLink}`}
                onFocus={event => event.currentTarget.select()}
              />
              <Button
                type="button"
                emphasis="outline"
                disabled={familyBusy}
                onClick={async () => {
                  const field = linkInput.current
                  if (!field) return
                  try {
                    await copyText(field.value)
                    if (field.isConnected) setCopyFeedback("Family link copied.")
                  } catch {
                    if (!field.isConnected) return
                    field.focus()
                    field.select()
                    setCopyFeedback("Copy the selected link manually.")
                  }
                }}
              >
                Copy link
              </Button>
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
                      setCopyFeedback("")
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
              {copyFeedback && <p role="status" className="field-help">{copyFeedback}</p>}
            </div>
          ) : (
            <div className="live-room-family-row">
              <div className="live-room-family-scope">
                <label htmlFor="family-detail">Family link detail</label>
                <Select
                  value={familyScope}
                  disabled={familyBusy}
                  onValueChange={(value) =>
                    setFamilyScope(value as "PROGRESS" | "STATUS_ONLY")
                  }
                >
                  <SelectTrigger id="family-detail">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PROGRESS">
                      Progress with areas
                    </SelectItem>
                    <SelectItem value="STATUS_ONLY">Status only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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

      <div className="live-room-composer">
        <form className="live-room-form" onSubmit={handleSubmit}>
          <Button
            type="button"
            emphasis="ghost"
            ref={attachmentToggle}
            className="live-room-attach-toggle"
            aria-expanded={attachOpen || familyOpen}
            aria-label={attachOpen || familyOpen ? "Close attachments" : "Open attachments"}
            disabled={!canType && !showFamily}
            onClick={attachOpen || familyOpen ? closeTools : () => setAttachOpen(true)}
          >
            <Icon name={attachOpen || familyOpen ? "close" : "plus"} />
          </Button>
          <div className="live-room-field">
            <label className="sr-only" htmlFor="live-room-input">
              Message
            </label>
            <textarea
              id="live-room-input"
              rows={1}
              maxLength={500}
              value={draft}
              placeholder="Message"
              inputMode="text"
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="on"
              autoCapitalize="sentences"
              aria-describedby="live-room-hint"
              disabled={!canType}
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
            <Icon name="send" />
          </Button>
        </form>
        <p id="live-room-hint" className="sr-only">
          {composerHelp}
        </p>
      </div>
    </section>
  )
}
