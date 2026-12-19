// Local-only family links and signed-in reads for the production mobile checks.
// Start with NEXT_PUBLIC_API_ORIGIN=http://127.0.0.1:3189 in the web build.
import { createServer } from "node:http"

const serverTime = "2026-12-19T04:00:00Z"
const shares = new Map([
  ["/api/share/LOCALDEMO12345678", {
    stale: false, reason: "ACTIVE", status: "IN_TRANSIT", issuerLabel: "Demo Rider",
    departureWindow: { start: "2026-12-19T03:30:00Z", end: "2026-12-19T03:45:00Z" },
    participantCount: 2, serverTime,
  }],
  ["/api/share/EXPIRED1234567890", { stale: true, reason: "EXPIRED", serverTime }],
  ["/api/share/REVOKED1234567890", { stale: true, reason: "REVOKED", serverTime }],
])

const reads = new Map([
  ["/api/me", {
    id: "11111111-1111-4111-8111-111111111111", display_name: "Demo Rider",
    gender: "UNDISCLOSED", contact_shared: false, profile_version: 2,
    upi_vpa: null, pool_id: null,
  }],
  ["/api/me/trip-draft", { draft: null }],
  ["/api/me/pools", { pools: [] }],
  ["/api/me/join-requests", { requests: [], truncated: false }],
  ["/api/scheduled-pools", { listings: [], truncated: false }],
])

createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:3188")
  res.setHeader("Access-Control-Allow-Headers", "authorization, ngrok-skip-browser-warning")
  if (req.method === "OPTIONS") return res.writeHead(204).end()
  const url = new URL(req.url, "http://127.0.0.1:3189")
  const rider = req.headers.authorization === "Bearer " + "x".repeat(43)
  const body = req.method === "GET" && (shares.get(url.pathname) || (rider && reads.get(url.pathname)))
  res.writeHead(body ? 200 : 404, { "Content-Type": "application/json", "Cache-Control": "no-store" })
  res.end(JSON.stringify(body || {}))
}).listen(3189, "127.0.0.1", () => console.log("Local share fixtures ready on port 3189"))
