"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MyProfile, Profile } from "@costride/shared";
import { ApiError, errorText, RiderApi } from "./api";
import { isDemoMode } from "./demo/mode";
import { demoStore } from "./demo/store";

type State = "signed_out" | "otp_sent" | "ready" | "expired" | "error";

const readDemoBootstrap = () => {
  if (typeof window === "undefined" || !isDemoMode()) return null
  const demo = demoStore.get()
  if (!demo.signedIn || !demo.token || demo.expiresAt <= Date.now()) return null
  return demo
}

export function useRiderSession() {
  const [api] = useState(() => {
    const client = new RiderApi()
    const demo = readDemoBootstrap()
    if (demo) client.restoreSession(demo.token!, demo.expiresAt)
    return client
  })
  const [state, setState] = useState<State>(() =>
    readDemoBootstrap() ? "ready" : "signed_out",
  )
  const [profile, setProfile] = useState<MyProfile | null>(
    () => readDemoBootstrap()?.profile ?? null,
  )
  const [message, setMessage] = useState("")
  const [otpPhone, setOtpPhone] = useState("")
  const mounted = useRef(true)
  const inFlight = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const demoBootstrapped = useRef(!!readDemoBootstrap())

  const publish = useCallback((next: Profile | MyProfile) => {
    if (!mounted.current) return;
    setMessage("");
    setProfile((prior) =>
      prior?.id === next.id && prior.profile_version > next.profile_version
        ? prior
        : { pool_id: prior?.id === next.id ? prior.pool_id : null, ...next },
    );
  }, []);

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
      } else if (error instanceof ApiError && error.status === 403) {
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
        if (error instanceof ApiError && error.status === 401) {
          setState("otp_sent");
        } else {
          setState("otp_sent");
        }
        setMessage(errorText(error));
      } finally {
        inFlight.current = false;
      }
    },
    [api, publish],
  );

  const bootstrap = useCallback(() => {
    /* Real auth: memory-only until OTP. Demo: restore sessionStorage. */
    if (!isDemoMode() || demoBootstrapped.current) return;
    demoBootstrapped.current = true;
    const demo = demoStore.get();
    if (!demo.signedIn || !demo.token || demo.expiresAt <= Date.now()) return;
    api.restoreSession(demo.token, demo.expiresAt);
    setProfile(demo.profile);
    setState("ready");
    setMessage("");
  }, [api]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const refresh = useCallback(
    async (announceFailure = false) => {
      const generation = api.generation;
      try {
        const next = await api.me();
        if (!mounted.current || generation !== api.generation)
          throw new ApiError("ABORTED", 0);
        publish(next);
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
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      inFlight.current = false;
    };
  }, []);

  useEffect(() => {
    if (state !== "ready") return;
    const expires = setTimeout(
      () => {
        api.clear();
        if (isDemoMode()) demoStore.signOut();
        setProfile(null);
        setState("expired");
        setMessage(
          "Your session has expired. Sign in again to continue; your edits are still here.",
        );
      },
      Math.max(0, api.expiresAt - Date.now()),
    );
    const refreshIn = Math.max(
      30_000,
      api.expiresAt - 5 * 60 * 1000 - Date.now(),
    );
    const proactiveRefresh = setTimeout(() => {
      void refresh(false).catch(() => {});
    }, refreshIn);
    const resume = () => {
      if (document.visibilityState === "visible")
        void refresh(true).catch(() => {});
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(expires);
      clearTimeout(proactiveRefresh);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [api, state, refresh]);

  const logout = useCallback(
    async (signal: AbortSignal) => {
      controller.current?.abort();
      await api.logout(signal);
      if (isDemoMode()) demoStore.signOut();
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
    requestOtp,
    verifyOtp,
    bootstrap,
    refresh,
    publish,
    fail,
    logout,
    resetSignIn,
  };
}