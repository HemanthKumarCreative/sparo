"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MyProfile, Profile } from "@costride/shared";
import type { RiderApi } from "./api/rider"
import { sendRequest } from "./api/http"
import { ApiError, errorText } from "./api/errors"
import {
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
} from "./auth/persist";
import { isDemoMode } from "./demo/mode";
import { readDemoSession } from "./demo/persist"

export const OTP_SENT_MESSAGE = "We sent a sign-in code to your phone."

type State = "signed_out" | "otp_sent" | "ready" | "expired" | "error";

const MAX_TIMEOUT_MS = 2_147_483_647;

const readBootstrap = () => {
  if (typeof window === "undefined") return null;
  if (isDemoMode()) {
    return readDemoSession()
  }
  const saved = readAuthSession();
  if (!saved) return null;
  return { token: saved.token, expiresAt: saved.expiresAt, profile: null };
};

export function useRiderSession() {
  // Keep SSR and the first client paint identical — restore storage only after mount.
  // Keep ride schemas, realtime and routing out of a signed-out page load.
  // Every request in this hook shares one client and its session generation.
  const [api, setApi] = useState<RiderApi | null>(null)
  const client = useRef<Promise<RiderApi> | null>(null)
  const demoSignOut = useRef<(() => void) | null>(null)
  const loadClient = useCallback(() => {
    client.current ??= Promise.all([
      import("./api/rider"),
      isDemoMode() ? import("./demo/store") : null,
    ])
      .then(([{ RiderApi }, demo]) => {
        demoSignOut.current = demo?.demoStore.signOut ?? null
        return new RiderApi()
      })
      .catch(error => {
        client.current = null
        throw error
      })
    return client.current
  }, [])
  const [state, setState] = useState<State>("signed_out")
  const [profile, setProfile] = useState<MyProfile | null>(null)
  const [booting, setBooting] = useState<boolean | null>(null)
  const [message, setMessage] = useState("")
  const [otpPhone, setOtpPhone] = useState("")
  const mounted = useRef(true)
  const inFlight = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const bootstrapped = useRef(false)

  const publish = useCallback((next: Profile | MyProfile) => {
    if (!mounted.current) return
    setProfile((prior) => {
      if (prior?.id === next.id && prior.profile_version > next.profile_version)
        return prior
      const poolId =
        "pool_id" in next
          ? next.pool_id
          : prior?.id === next.id
            ? prior.pool_id
            : null
      if (
        prior &&
        prior.id === next.id &&
        prior.display_name === next.display_name &&
        prior.gender === next.gender &&
        prior.profile_version === next.profile_version &&
        prior.upi_vpa === next.upi_vpa &&
        prior.contact_shared === next.contact_shared &&
        prior.pool_id === poolId
      ) {
        return prior
      }
      return { ...next, pool_id: poolId }
    })
    setMessage("")
  }, [])

  const fail = useCallback(
    (error: unknown) => {
      if (
        !mounted.current ||
        (error instanceof ApiError && error.code === "ABORTED")
      )
        return;
      if (error instanceof ApiError && error.status === 401) {
        setMessage(errorText(error));
        api?.clear();
        setProfile(null);
        setState("expired");
      } else if (
        error instanceof ApiError && error.status === 403 &&
        error.code !== "PREFERENCE_INELIGIBLE" && error.code !== "RIDER_INELIGIBLE"
      ) {
        setMessage(errorText(error));
        api?.clear();
        setProfile(null);
        setState("error");
      }
    },
    [api],
  );

  const requestOtp = useCallback(
    async (phone: string) => {
      if (inFlight.current) return;
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      inFlight.current = true;
      setMessage("");
      try {
        const active = await loadClient()
        if (!mounted.current || current.signal.aborted) return
        setApi(active)
        await active.requestOtp(phone, current.signal);
        if (!mounted.current || current.signal.aborted) return;
        setOtpPhone(phone);
        setState("otp_sent");
        setMessage(OTP_SENT_MESSAGE);
      } catch (error) {
        if (!mounted.current || current.signal.aborted) return;
        setState("signed_out");
        setMessage(errorText(error));
      } finally {
        inFlight.current = false;
      }
    },
    [loadClient],
  );

  const verifyOtp = useCallback(
    async (phone: string, code: string) => {
      if (!api || inFlight.current) return;
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      inFlight.current = true;
      setMessage("");
      try {
        await api.verifyOtp(phone, code, current.signal);
        const next = await api.me(current.signal);
        if (!mounted.current || current.signal.aborted) return;
        publish(next);
        setOtpPhone("");
        setState("ready");
      } catch (error) {
        if (!mounted.current || current.signal.aborted) return;
        setState("otp_sent");
        setMessage(errorText(error));
      } finally {
        inFlight.current = false;
      }
    },
    [api, publish],
  );

  const bootstrap = useCallback(async () => {
    if (bootstrapped.current) return
    bootstrapped.current = true
    const boot = readBootstrap()
    if (!boot) {
      setState("signed_out")
      setMessage("")
      setBooting(false)
      return
    }
    setBooting(true)
    // Overlap the authenticated GET with the schema download. The normal me()
    // path still validates the result and checks the session generation.
    const profileRead = !isDemoMode() && navigator.onLine
      ? sendRequest("me", boot.token)
      : undefined
    // Avoid an unhandled rejection if the client chunk fails to load first.
    void profileRead?.catch(() => {})
    try {
      const active = await loadClient()
      if (!mounted.current) return
      active.restoreSession(boot.token, boot.expiresAt, profileRead)
      setApi(active)
      if (boot.profile) setProfile(boot.profile)
      setState("ready")
      setMessage("")
    } catch {
      // A failed chunk request must not erase a valid saved session.
      if (mounted.current) {
        bootstrapped.current = false
        setState("ready")
        setMessage("Check your connection and retry loading your profile.")
      }
    } finally {
      if (mounted.current) setBooting(false)
    }
  }, [loadClient])

  // Render the signed-out screen on the server. Only show recovery for a stored session.
  useLayoutEffect(() => {
    void bootstrap()
  }, [bootstrap])

  const refresh = useCallback(
    async (announceFailure = false) => {
      if (!api) throw new ApiError("ABORTED", 0)
      const generation = api.generation;
      try {
        const next = await api.me();
        if (!mounted.current || generation !== api.generation)
          throw new ApiError("ABORTED", 0);
        publish(next);
        if (!isDemoMode() && api.sessionToken() && api.expiresAt > Date.now()) {
          writeAuthSession({
            token: api.sessionToken()!,
            expiresAt: api.expiresAt,
          });
        }
        if (mounted.current) {
          setMessage("");
          setState("ready");
        }
        return next;
      } catch (error) {
        fail(error);
        if (
          mounted.current &&
          announceFailure &&
          !(error instanceof ApiError && error.code === "ABORTED")
        )
          setMessage(errorText(error));
        throw error;
      }
    },
    [api, fail, publish],
  );

  useEffect(() => {
    if (state !== "ready") return;
    if (api && !profile) {
      void refresh(true).catch(() => {});
    }
  }, [api, state, profile, refresh]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      inFlight.current = false;
    };
  }, []);

  useEffect(() => {
    if (state !== "ready" || !api) return
    const token = api.sessionToken()
    if (!token) return
    let cancelled = false
    let disconnect: (() => void) | undefined
    void import("./activity-realtime").then(({ activityRealtime }) => {
      if (cancelled || api.sessionToken() !== token) return
      activityRealtime.connect(token)
      disconnect = () => activityRealtime.disconnect()
    }).catch(() => {
      // A lost realtime connection should not block ordinary HTTP actions.
    })
    return () => {
      cancelled = true
      disconnect?.()
    }
  }, [api, state])

  useEffect(() => {
    if (state !== "ready" || !api) return;
    const remaining = api.expiresAt - Date.now();
    const expires =
      remaining > 0 && remaining < MAX_TIMEOUT_MS
        ? setTimeout(() => {
            api.clear()
            if (isDemoMode()) demoSignOut.current?.()
            else clearAuthSession()
            setProfile(null);
            setState("expired");
            setMessage(
              "Your session has expired. Sign in again to continue.",
            );
          }, remaining)
        : undefined;
    const resume = () => {
      if (document.visibilityState === "visible")
        void refresh(true).catch(() => {});
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      if (expires) clearTimeout(expires);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [api, state, refresh]);

  const logout = useCallback(
    async (signal: AbortSignal) => {
      controller.current?.abort();
      if (!api) return
      await api.logout(signal);
      if (isDemoMode()) demoSignOut.current?.()
      else clearAuthSession()
      setProfile(null);
      setOtpPhone("");
      setState("signed_out");
      setMessage("");
    },
    [api],
  );

  const resetSignIn = useCallback(() => {
    controller.current?.abort();
    setOtpPhone("");
    setMessage("");
    setState("signed_out");
  }, []);

  const session = {
    state,
    profile,
    message,
    otpPhone,
    booting,
    requestOtp,
    verifyOtp,
    bootstrap,
    refresh,
    publish,
    fail,
    logout,
    resetSignIn,
    prepareSignIn: () => { void loadClient().catch(() => { /* Submit retries a failed preload. */ }) },
  }
  return api ? { ...session, api } : { ...session, api: null }
}

// Authenticated components are mounted only after the client is available.
export type RiderSession = Extract<ReturnType<typeof useRiderSession>, { api: RiderApi }>
