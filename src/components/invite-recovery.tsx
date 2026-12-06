"use client";
import { useEffect, useState } from "react";
import type { useRiderSession } from "../lib/use-rider-session";
import { errorText } from "../lib/api";
import { Button, Status } from "./ui";

const uuidParam = (key: string): string | null => {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get(key);
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
};

export function readInvitePoolId(): string | null {
  return uuidParam("invite");
}

/** Optional Mini App deep links — chat flows do not depend on these. */
export function readPoolDeepLink(): string | null {
  return uuidParam("pool");
}

export function readJoinRequestDeepLink(): string | null {
  return uuidParam("request");
}

export function hasRideDeepLink(): boolean {
  return !!(readInvitePoolId() || readPoolDeepLink() || readJoinRequestDeepLink());
}

export function InviteRecovery({
  session,
  onOpenRides,
}: {
  session: ReturnType<typeof useRiderSession>;
  onOpenRides: () => void;
}) {
  const { api, state, fail } = session;
  const [poolId] = useState(readInvitePoolId);
  const [preview, setPreview] = useState<{
    poolId: string;
    participants: number;
    departureWindow: { start: string; end: string };
    preferences: { womenOnly: boolean; verifiedContactOnly: boolean };
  } | null>(null);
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

  if (!poolId || dismissed) return null;

  return (
    <section className="invite-recovery" aria-label="Pool invite">
      <h2>Invite preview</h2>
      <p>
        A link does not reserve a seat. Exact co-rider pins stay private until
        you become a member.
      </p>
      {message && <Status error>{message}</Status>}
      {preview && (
        <>
          <p>
            About {preview.participants} rider
            {preview.participants === 1 ? "" : "s"} · coarse departure window
            only.
          </p>
          {preview.preferences.womenOnly && <p>Women-only preference applies.</p>}
          {preview.preferences.verifiedContactOnly && (
            <p>Contact-shared riders only.</p>
          )}
          <p>
            Plan your own trip with matching pins, then search or open My rides
            to continue membership.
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
            window.history.replaceState({}, "", url.pathname + url.search);
          }}
        >
          Dismiss invite
        </Button>
      </div>
    </section>
  );
}
