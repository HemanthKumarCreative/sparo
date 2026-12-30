const isLinkId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)

/** Server-side counterpart of hasRideDeepLink. */
export const hasRideDeepLinkParam = (params: Record<string, string | string[] | undefined>) =>
  ["invite", "pool", "request"].some(key => isLinkId([params[key]].flat()[0]))

const uuidParam = (key: string): string | null => {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get(key);
  return isLinkId(value) ? value : null;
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
