import { Fragment } from "react";
import type { MapConfig } from "../../map-config.mjs";

export function MapCredits({ config }: { config: MapConfig }) {
  return (
    <p className="map-credit">
      {config.credits.map((credit, index) => (
        <Fragment key={credit.url}>
          {index > 0 && " · "}
          <a href={credit.url} target="_blank" rel="noreferrer">
            {credit.label}
          </a>
        </Fragment>
      ))}
    </p>
  );
}
