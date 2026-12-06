export type MapConfig = {
  resourceOrigins: string[];
  credits: { label: string; url: string }[];
} & (
  | { kind: "openfreemap"; styleUrl: string }
  | { kind: "raster"; tileUrl: string }
);
export function mapConfig(
  env?: Record<string, string | undefined>,
): MapConfig | null;