import { familyShareViewSchema } from "@costride/shared";
import { BrandMark, BRAND_NAME } from "../../../components/brand";
import { handleDemoRequest } from "../../../lib/demo/handlers";
import { isDemoMode } from "../../../lib/demo/mode";
import { getApiOrigin } from "../../../lib/api-origin";
import "../../workspace-styles.css";

export const metadata = { title: `Shared trip progress · ${BRAND_NAME}`, referrer: "no-referrer" as const };
const stamp = (value: string) =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value)) + " UTC";

async function loadShare(token: string) {
  if (isDemoMode()) {
    const parsed = familyShareViewSchema.safeParse(
      await handleDemoRequest(`share/${encodeURIComponent(token)}`),
    );
    return parsed.success ? parsed.data : null;
  }
  const origin = getApiOrigin();
  const response = await fetch(
    `${origin}/api/share/${encodeURIComponent(token)}`,
    {
      cache: "no-store",
      headers: { "ngrok-skip-browser-warning": "1" },
    },
  ).catch(() => null);
  if (!response?.ok) return null;
  const parsed = familyShareViewSchema.safeParse(
    await response.json().catch(() => null),
  );
  return parsed.success ? parsed.data : null;
}

export default async function FamilySharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const view = await loadShare(token);
  if (!view)
    return (
      <main className="share-view mx-auto grid max-w-xl gap-4 px-6 py-16">
        <p className="wordmark">
          <BrandMark /> {BRAND_NAME}
        </p>
        <p className="eyebrow">Shared journey</p>
        <h1>Trip share unavailable</h1>
        <p>
          This link could not be loaded. It may have expired or been revoked.
        </p>
        <a className="button" data-emphasis="outline" href="/welcome">Visit Sparo home</a>
      </main>
    );
  if (view.stale)
    return (
      <main className="share-view mx-auto grid max-w-xl gap-4 px-6 py-16">
        <p className="wordmark">
          <BrandMark /> {BRAND_NAME}
        </p>
        <p className="eyebrow">Shared journey</p>
        <h1>Trip share unavailable</h1>
        <p>
          This read-only link is no longer active
          {view.reason
            ? ` (${view.reason.toLowerCase().replaceAll("_", " ")})`
            : ""}
          .
        </p>
        <a className="button" data-emphasis="outline" href="/welcome">Visit Sparo home</a>
      </main>
    );
  return (
    <main className="share-view mx-auto grid max-w-xl gap-4 px-6 py-16">
      <p className="wordmark">
        <BrandMark /> {BRAND_NAME}
      </p>
      <p className="eyebrow">Read-only link</p>
      <h1>Shared trip progress</h1>
      <p className="field-help">
        Read-only view for family or friends. No chat, payments or other
        riders&apos; exact locations appear here.
      </p>
      <dl className="share-facts">
        <div>
          <dt>Journey status</dt>
          <dd>{view.status?.replaceAll("_", " ").toLowerCase()}</dd>
        </div>
        {view.issuerLabel && (
          <div>
            <dt>Shared by</dt>
            <dd>{view.issuerLabel}</dd>
          </div>
        )}
        {view.departureWindow && (
          <div>
            <dt>Pickup window</dt>
            <dd>
              {stamp(view.departureWindow.start)} –{" "}
              {stamp(view.departureWindow.end)}
            </dd>
          </div>
        )}
        {view.participantCount !== undefined && (
          <div>
            <dt>Travelling together</dt>
            <dd>{view.participantCount} rider {view.participantCount === 1 ? "account" : "accounts"}</dd>
          </div>
        )}
      </dl>
      {view.pickupArea && view.dropArea && (
        <p>
          Approximate corridor: grid cells only (not exact addresses). Updated{" "}
          {stamp(view.serverTime)}.
        </p>
      )}
      <a
        className="button"
        data-emphasis="outline"
        href={`/share/${encodeURIComponent(token)}`}
      >
        Refresh trip progress
      </a>
    </main>
  );
}
