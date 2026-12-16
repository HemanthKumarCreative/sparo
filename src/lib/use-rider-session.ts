"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MyProfile, Profile } from "@costride/shared";
import { ApiError, errorText, RiderApi } from "./api";
import {
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
} from "./auth/persist";
import { activityRealtime } from "./activity-realtime";
import { isDemoMode } from "./demo/mode";
import { demoStore } from "./demo/store";

type State = "signed_out" | "otp_sent" | "ready" | "expired" | "error";

const MAX_TIMEOUT_MS = 2_147_483_647;

const readBootstrap = () => {
  if (typeof window === "undefined") return null;
  if (isDemoMode()) {
    const demo = demoStore.get();
    if (!demo.signedIn || !demo.token || demo.expiresAt <= Date.now())
      return null;
    return {
      token: demo.token,
      expiresAt: demo.expiresAt,
      profile: demo.profile as MyProfile | null,
    };
  }
  const saved = readAuthSession();
  if (!saved) return null;
  return { token: saved.token, expiresAt: saved.expiresAt, profile: null };
};

export function useRiderSession() {
  // Keep SSR and the first client paint identical — restore storage only after mount.
  const [api] = useState(() => new RiderApi())
  const [state, setState] = useState<State>("signed_out")
  const [profile, setProfile] = useState<MyProfile | null>(null)
  const [booting, setBooting] = useState(true)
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
        api.clear();
        setProfile(null);
        setState("expired");
      } else if (
        error instanceof ApiError && error.status === 403 &&
        error.code !== "PREFERENCE_INELIGIBLE" && error.code !== "RIDER_INELIGIBLE"
      ) {
        setMessage(errorText(error));
        api.clear();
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
        await api.requestOtp(phone, current.signal);
        if (!mounted.current || current.signal.aborted) return;
        setOtpPhone(phone);
        setState("otp_sent");
        setMessage("We sent a sign-in code to your phone.");
      } catch (error) {
        if (!mounted.current || current.signal.aborted) return;
        setState("signed_out");
        setMessage(errorText(error));
      } finally {
        inFlight.current = false;
      }
    },
    [api],
  );

  const verifyOtp = useCallback(
    async (phone: string, code: string) => {
      if (inFlight.current) return;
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

  const bootstrap = useCallback(() => {
    if (bootstrapped.current) return
    bootstrapped.current = true
    const boot = readBootstrap()
    if (!boot) return
    api.restoreSession(boot.token, boot.expiresAt)
    if (boot.profile) setProfile(boot.profile)
    setState("ready")
    setMessage("")
  }, [api])

  useEffect(() => {
    bootstrap()
    setBooting(false)
  }, [bootstrap])

  const refresh = useCallback(
    async (announceFailure = false) => {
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
    if (!profile) {
      void refresh(true).catch(() => {});
    }
  }, [state, profile, refresh]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      inFlight.current = false;
    };
  }, []);

  useEffect(() => {
    if (state !== "ready") {
      activityRealtime.disconnect()
      return
    }
    const token = api.sessionToken()
    if (token) activityRealtime.connect(token)
    return () => {
      activityRealtime.disconnect()
    }
  }, [api, state])

  useEffect(() => {
    if (state !== "ready") return;
    const remaining = api.expiresAt - Date.now();
    const expires =
      remaining > 0 && remaining < MAX_TIMEOUT_MS
        ? setTimeout(() => {
            api.clear();
            if (isDemoMode()) demoStore.signOut();
            else clearAuthSession();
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
      await api.logout(signal);
      if (isDemoMode()) demoStore.signOut();
      else clearAuthSession();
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

  return {
    api,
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
  }
}
