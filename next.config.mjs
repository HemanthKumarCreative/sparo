import { URL } from "node:url";
import process from "node:process";
import { mapConfig } from "./map-config.mjs";

const map = mapConfig();
const tileOrigin = map?.resourceOrigins.join(" ") ?? "";
const api = new URL(
  process.env.NEXT_PUBLIC_API_ORIGIN ??
    process.env.COSTRIDE_API_ORIGIN ??
    "http://127.0.0.1:4000",
);
if (
  !["http:", "https:"].includes(api.protocol) ||
  api.username ||
  api.password ||
  api.pathname !== "/" ||
  api.search ||
  api.hash
)
  throw new Error("NEXT_PUBLIC_API_ORIGIN must be an HTTP(S) origin");

const apiOrigin = api.origin;
const connectSrc = `'self' ${apiOrigin} ${tileOrigin} ws: wss:`;

const config = {
  poweredByHeader: false,
  devIndicators: false,
  // Allow phone/LAN access to Next.js HMR & dev resources (same Wi‑Fi)
  allowedDevOrigins: ["192.168.1.2", "127.0.0.1", "localhost"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' ${process.env.NODE_ENV === "development" ? "'unsafe-eval'" : ""}; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${tileOrigin}; font-src 'self'; connect-src ${connectSrc}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`,
          },
        ],
      },
    ];
  },
};

export default config;
