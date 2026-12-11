"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MemberPool } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { PoolRealtime } from "../lib/realtime";
import { ApiError, errorText } from "../lib/api";
import type { MapConfig } from "../../map-config.mjs";
import { Button, FormField, Status } from "./ui";
import { LivePeerMap } from "./live-peer-map";

const liveStatuses: MemberPool["status"][] = [
  "OPEN",
  "LOCKED",
  "BOOKING_IN_PROGRESS",
  "CAB_CONFIRMED",
  "IN_TRANSIT",
];

export function LiveRoom({
  pool,
  session,
  active,
  config,
}: {
  pool: MemberPool;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  config: MapConfig | null;
}) {
  const { api, state } = session;
  const [realtime] = useState(() => new PoolRealtime());
  const [, setTick] = useState(0);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [familyLink, setFamilyLink] = useState("");
  const [familyLinkId, setFamilyLinkId] = useState("");
  const [familyScope, setFamilyScope] = useState<"PROGRESS" | "STATUS_ONLY">(
    "PROGRESS",
  );
  const [familyBusy, setFamilyBusy] = useState(false);
  const mounted = useRef(true);
  const sequence = useRef(0);
  const tokenRef = useRef<string | undefined>(undefined);
  const bump = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      realtime.disconnect();
    };
  }, [realtime]);

  useEffect(() => realtime.onChange(bump), [realtime, bump]);

  useEffect(() => {
    if (!active || state !== "ready" || !liveStatuses.includes(pool.status)) {
      realtime.disconnect();
      return;
    }
    const token = api.sessionToken();
    if (!token) return;
    if (tokenRef.current !== token) {
      tokenRef.current = token;
      realtime.connect(token);
    }
  }, [active, state, pool.id, pool.status, api, realtime]);

  useEffect(() => {
    if (active && state === "ready" && realtime.state === "connected")
      realtime.joinPool(pool.id);
  }, [active, state, pool.id, realtime, realtime.state]);

  useEffect(() => {
    if (!active || state !== "ready") return;
    const load = async () => {
      setHistoryBusy(true);
      setMessage("");
      try {
        const [history, locations] = await Promise.all([
          api.poolChat(pool.id),
          api.poolLocations(pool.id),
        ]);
        if (!mounted.current) return;
        realtime.messages = history.messages;
        realtime.peers = locations.peers;
        bump();
      } catch (error) {
        if (!mounted.current) return;
        setMessage(errorText(error));
      } finally {
        if (mounted.current) setHistoryBusy(false);
      }
    };
    void load();
  }, [active, state, pool.id, api, realtime, bump]);

  const peerLabels = useMemo(
    () =>
      Object.fromEntries(
        realtime.peers.map((peer) => [
          peer.riderId,
          peer.riderId === session.profile?.id
            ? "You"
            : `Co-rider ${pool.riders.findIndex((rider) => rider.riderId === peer.riderId) + 1}`,
        ]),
      ),
    [realtime.peers, session.profile?.id, pool.riders],
  );
  const connectionLabel = useMemo(() => {
    if (historyBusy && realtime.state === "idle") return "Loading live room…";
    if (realtime.state === "connecting") return "Connecting to the live room…";
    if (realtime.state === "connected") return "Live room connected";
    if (realtime.state === "error")
      return realtime.lastError || "Live room unavailable";
    return "Live room idle";
  }, [historyBusy, realtime.state, realtime.lastError]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text || state !== "ready" || realtime.state !== "connected") return;
    realtime.sendChat(pool.id, crypto.randomUUID(), text);
    setDraft("");
  };

  const handleShareLocation = () => {
    if (!navigator.geolocation || shareBusy || state !== "ready") return;
    setShareBusy(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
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
        };
        try {
          const result = await api.updatePoolLocation(pool.id, body);
          if (!mounted.current) return;
          if (result.peer) {
            const rest = realtime.peers.filter(
              (item) => item.riderId !== result.peer!.riderId,
            );
            realtime.peers = [...rest, result.peer];
            bump();
          }
          realtime.publishLocation(pool.id, body);
        } catch (error) {
          if (!mounted.current) return;
          if (!(error instanceof ApiError) || error.code !== "RATE_LIMITED")
            setMessage(errorText(error));
        } finally {
          if (mounted.current) setShareBusy(false);
        }
      },
      () => {
        if (mounted.current) {
          setShareBusy(false);
          setMessage("Location permission is required to share your position.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 },
    );
  };

  return (
    <section aria-label="Live room" className="live-room">
      <h3>Live room</h3>
      <p className="field-help">{connectionLabel}</p>
      {message && <Status error>{message}</Status>}
      <div className="live-room-layout">
        <div className="live-room-chat">
          <h4>Trip chat</h4>
          <ul className="chat-list" aria-live="polite">
            {!realtime.messages.length && <li>No messages yet.</li>}
            {realtime.messages.map((item) => (
              <li
                key={item.messageId}
                data-own={item.senderId === session.profile?.id}
              >
                <strong>
                  {item.senderId === session.profile?.id
                    ? "You"
                    : item.senderName}
                </strong>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
          <FormField
            id="live-room-chat"
            label="Message co-riders"
            hint="Plain text only. Messages are visible to active pool members."
            error=""
          >
            <textarea
              id="live-room-chat"
              rows={3}
              aria-describedby="live-room-chat-help"
              maxLength={500}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={state !== "ready" || realtime.state !== "connected"}
            />
          </FormField>
          <Button
            type="button"
            disabled={
              !draft.trim() ||
              state !== "ready" ||
              realtime.state !== "connected"
            }
            onClick={handleSend}
          >
            Send message
          </Button>
        </div>
        <div className="live-room-location">
          <h4>Co-rider positions</h4>
          <p className="field-help">
            Positions are shared on demand. They are not continuous tracking
            and they are not the cab&apos;s GPS.
          </p>
          {!realtime.peers.length && (
            <p>
              No shared positions yet. Share yours when you are ready to travel.
            </p>
          )}
          <LivePeerMap
            peers={realtime.peers}
            config={config}
            labels={peerLabels}
          />
          <ul className="peer-list">
            {realtime.peers.map((peer) => (
              <li key={peer.riderId}>
                <strong>
                  {peer.riderId === session.profile?.id
                    ? "You"
                    : `Co-rider ${pool.riders.findIndex((r) => r.riderId === peer.riderId) + 1}`}
                </strong>
                <p className="coordinates">
                  {peer.point.lat.toFixed(6)}, {peer.point.lng.toFixed(6)}
                  {peer.accuracyM !== null
                    ? ` · accuracy about ${Math.round(peer.accuracyM)} m`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            emphasis="outline"
            busy={shareBusy}
            disabled={state !== "ready" || realtime.state !== "connected"}
            onClick={handleShareLocation}
          >
            Share my current position
          </Button>
          {["CAB_CONFIRMED", "IN_TRANSIT"].includes(pool.status) && (
            <div className="family-share">
              <h4>Family trip link</h4>
              <p className="field-help">
                Short-lived read-only link. No chat, payments or other
                riders&apos; exact pins. Progress includes approximate areas;
                status-only shares trip phase without areas.
              </p>
              {familyLink ? (
                <div className="trip-details-fields">
                  <p>
                    Share:{" "}
                    <code>
                      {typeof window !== "undefined"
                        ? `${window.location.origin}/share/${familyLink}`
                        : `/share/${familyLink}`}
                    </code>
                  </p>
                  <Button
                    type="button"
                    intent="danger"
                    emphasis="outline"
                    busy={familyBusy}
                    disabled={state !== "ready" || !familyLinkId}
                    onClick={async () => {
                      if (!familyLinkId) return;
                      setFamilyBusy(true);
                      try {
                        await api.revokeFamilyLink(
                          familyLinkId,
                          crypto.randomUUID(),
                        );
                        if (mounted.current) {
                          setFamilyLink("");
                          setFamilyLinkId("");
                          setMessage("Family link revoked.");
                        }
                      } catch (error) {
                        if (mounted.current) setMessage(errorText(error));
                      } finally {
                        if (mounted.current) setFamilyBusy(false);
                      }
                    }}
                  >
                    Revoke link
                  </Button>
                </div>
              ) : (
                <div className="trip-details-fields">
                  <label className="field">
                    Link detail
                    <select
                      value={familyScope}
                      onChange={(event) =>
                        setFamilyScope(
                          event.target.value as "PROGRESS" | "STATUS_ONLY",
                        )
                      }
                      aria-label="Family link scope"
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
                      setFamilyBusy(true);
                      try {
                        const link = await api.createFamilyLink(
                          pool.id,
                          { scope: familyScope },
                          crypto.randomUUID(),
                        );
                        if (mounted.current) {
                          setFamilyLink(link.token);
                          setFamilyLinkId(link.linkId);
                        }
                      } catch (error) {
                        if (mounted.current) setMessage(errorText(error));
                      } finally {
                        if (mounted.current) setFamilyBusy(false);
                      }
                    }}
                  >
                    Create family link
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
