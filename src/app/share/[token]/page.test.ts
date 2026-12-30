import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, test, vi } from "vitest"
import FamilySharePage from "./page"

const serverTime = "2026-12-17T04:00:00.000Z"
const token = "LOCALDEMO12345678"

async function renderShare(data: unknown, status = 200) {
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false")
  vi.stubEnv("NEXT_PUBLIC_API_ORIGIN", "http://127.0.0.1:3189")
  const request = vi.fn().mockResolvedValue(Response.json(data, { status }))
  vi.stubGlobal("fetch", request)
  const page = await FamilySharePage({ params: Promise.resolve({ token }) })
  expect(request).toHaveBeenCalledWith(
    `http://127.0.0.1:3189/api/share/${token}`, expect.objectContaining({ cache: "no-store" }),
  )
  return renderToStaticMarkup(page)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test.each(["EXPIRED", "REVOKED", "UNAVAILABLE"])("inactive %s links hide previous progress", async reason => {
  const html = await renderShare({ stale: true, reason, serverTime, issuerLabel: "Previous rider" })
  expect(html).toContain("Trip share unavailable")
  expect(html).toContain('href="/welcome"')
  expect(html).not.toContain("Previous rider")
  expect(html).not.toContain(token)
})

test("an unavailable response offers a public recovery link", async () => {
  const html = await renderShare({}, 503)
  expect(html).toContain("Trip share unavailable")
  expect(html).toContain("Visit Savari home")
})

test("a status-only share displays progress without extra journey details", async () => {
  const html = await renderShare({ stale: false, status: "IN_TRANSIT", serverTime })
  expect(html).toContain("in transit")
  expect(html).toContain("Refresh trip progress")
  expect(html).not.toMatch(/Pickup window|Shared by|Approximate corridor|Travelling together/)
})
