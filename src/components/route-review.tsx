"use client";
import type { RoutePreview, Point } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { RouteMap } from "./route-map";
import { Button } from "./ui";
import { localTimestamp } from "../lib/time-zone";
const pointText = (point: Point) =>
  `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
export function RouteReview({
  preview,
  config,
  edit,
  timeZone,
  showMap = true,
}: {
  preview: RoutePreview;
  config: MapConfig | null;
  edit: (kind: "pickup" | "drop") => void;
  timeZone: string;
  showMap?: boolean;
}) {
  return (
    <section
      className="m-0 border-0 p-0 [&_.map-frame]:h-72"
      aria-label="Road route review"
    >
      <h2 className="mb-1 text-[1.4rem]">Review your road route</h2>
      <dl className="my-4 grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3 border-y border-[var(--color-border)] py-3">
        <div>
          <dt className="mb-1 text-[0.72rem] text-[var(--color-muted)]">
            Solo distance
          </dt>
          <dd className="m-0 text-[1.4rem] leading-tight font-semibold tracking-tight">
            {(preview.route.distanceM / 1000).toLocaleString("en-IN", {
              maximumFractionDigits: 1,
            })}{" "}
            km
          </dd>
        </div>
        <div>
          <dt className="mb-1 text-[0.72rem] text-[var(--color-muted)]">
            Estimated drive
          </dt>
          <dd className="m-0 text-[1.4rem] leading-tight font-semibold tracking-tight">
            {Math.max(1, Math.ceil(preview.route.durationS / 60))} min
          </dd>
        </div>
      </dl>
      <p className="field-help">
        Estimated from the road network, without live traffic. This does not
        confirm a safe crossing, usable curb, correct carriageway or terminal
        access.
      </p>
      {showMap ? <RouteMap route={preview.route} config={config} /> : null}
      {preview.route.waypoints.map((point, i) => (
        <div
          className="my-5 border-l-[3px] border-[var(--color-primary)] py-2 ps-4 [&_p]:mb-2 [&_p]:text-[0.8rem]"
          key={i}
        >
          <h3 className="mb-2 text-base">
            {i === 0 ? "Pickup" : "Destination"} road point
          </h3>
          <p>
            Your pin:{" "}
            <span className="tabular-nums">{pointText(point.requested)}</span>
          </p>
          <p>
            Road point:{" "}
            <span className="tabular-nums">{pointText(point.snapped)}</span>
          </p>
          <p
            className={
              point.distanceM > preview.snapWarningM
                ? "border-l-[3px] border-[var(--color-primary)] bg-[var(--color-background)] px-3 py-2 text-[0.88rem]"
                : "field-help"
            }
          >
            {point.distanceM > preview.snapWarningM
              ? `Check this road point: it is ${point.distanceM} m from your pin. `
              : `Road point is ${point.distanceM} m from your pin. `}
            Your selected pin has not moved. Confirm the road side and access
            before meeting.
          </p>
          <Button
            type="button"
            emphasis="outline"
            onClick={() => edit(i === 0 ? "pickup" : "drop")}
          >
            Adjust {i === 0 ? "pickup" : "destination"} pin
          </Button>
        </div>
      ))}
      <p className="field-help">
        Checked {localTimestamp(preview.checkedAt, timeZone)}. Availability and
        routes are checked again when you search or create a pool. No ride has
        been created.
      </p>
    </section>
  );
}
