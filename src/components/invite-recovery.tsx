"use client";
import { InviteSkeleton } from "./screen-skeletons"
import { useEffect, useState } from "react";
import type { OwnJoinRequest } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
import { errorText } from "../lib/api";
import { Button, Status } from "./ui";

import { readInvitePoolId, readJoinRequestDeepLink } from "../lib/ride-links"

export function InviteRecovery({
  session,
  onOpenRides,
}: {
  session: RiderSession;
  onOpenRides: () => void;
}) {
  const { api, state, fail } = session;
  const [poolId] = useState(readInvitePoolId);
  const [requestId] = useState(readJoinRequestDeepLink);
  const [preview, setPreview] = useState<{
    poolId: string;
    participants: number;
    departureWindow: { start: string; end: string };
    preferences: { womenOnly: boolean; verifiedContactOnly: boolean };
  } | null>(null);
  const [joinRequest, setJoinRequest] = useState<OwnJoinRequest | null>(null);
  const [message, setMessage] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!poolId || state !== "ready" || dismissed) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const result = await api.invitePreview(poolId, controller.signal);
        if (controller.signal.aborted) return;
        setPreview(result);
        setMessage("");
      } catch (error) {
        if (controller.signal.aborted) return;
        fail(error);
        setPreview(null);
        setMessage(
          errorText(error) ||
            "This invite is unavailable or expired. Search for current rides instead.",
        );
      }
    })();
    return () => controller.abort();
  }, [api, dismissed, fail, poolId, state]);

  useEffect(() => {
    if (!requestId || state !== "ready" || dismissed) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const result = await api.viewJoinRequest(requestId, controller.signal);
        if (controller.signal.aborted) return;
        setJoinRequest(result);
        setMessage("");
      } catch (error) {
        if (controller.signal.aborted) return;
        fail(error);
        setJoinRequest(null);
        setMessage(
          errorText(error) ||
            "This join request is unavailable or expired. Open My rides for current status.",
        );
      }
    })();
    return () => controller.abort();
  }, [api, dismissed, fail, requestId, state]);

  if ((!poolId && !requestId) || dismissed) return null;

  return (
    <section className="invite-recovery" aria-label="Pool invite">
      <h2>{requestId ? "Join request" : "Invite preview"}</h2>
      <p>
        A link does not reserve a seat. Exact co-rider pins stay private until
        you become a member.
      </p>
      {message && <Status error>{message}</Status>}
      {!message && !preview && !joinRequest && state === "ready" && <InviteSkeleton request={!!requestId} />}
      {preview && (
        <>
          <p>
            About {preview.participants} rider
            {preview.participants === 1 ? "" : "s"} · coarse departure window
            only.
          </p>
          {preview.preferences.womenOnly && <p>Women-only preference applies.</p>}
          {preview.preferences.verifiedContactOnly && (
            <p>A phone verification preference applies.</p>
          )}
          <p>
            Plan your own trip with matching pins, then search or open My rides
            to continue membership.
          </p>
        </>
      )}
      {joinRequest && (
        <>
          <p>
            Status: {joinRequest.status.replaceAll("_", " ").toLowerCase()}.
          </p>
          <p>
            Open My rides to follow this request or respond if you are hosting.
          </p>
        </>
      )}
      <div className="action-row">
        <Button type="button" onClick={onOpenRides}>
          Open My rides
        </Button>
        <Button
          type="button"
          emphasis="outline"
          onClick={() => {
            setDismissed(true);
            const url = new URL(window.location.href);
            url.searchParams.delete("invite");
            url.searchParams.delete("request");
            window.history.replaceState({}, "", url.pathname + url.search);
          }}
        >
          Dismiss
        </Button>
      </div>
    </section>
  );
}
