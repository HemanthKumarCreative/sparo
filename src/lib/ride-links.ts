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
