import { afterEach, expect, it, vi } from "vitest"
import { RiderApi } from "./rider"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("does not send a pending command after the signed-in rider changes", async () => {
  const send = vi.fn()
  vi.stubGlobal("fetch", send)
  vi.stubGlobal("navigator", { onLine: true })
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false")
  const api = new RiderApi()
  api.restoreSession("x".repeat(43), Date.now() + 60_000)
  const command = api.block("11111111-1111-4111-8111-111111111111", "local-command")
  api.clear()
  api.restoreSession("y".repeat(43), Date.now() + 60_000)
  await expect(command).rejects.toMatchObject({ code: "ABORTED" })
  expect(send).not.toHaveBeenCalled()
})

it("validates the prefetched profile once and performs a fresh read on retry", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 }))
  vi.stubGlobal("fetch", send)
  vi.stubGlobal("navigator", { onLine: true })
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false")
  const api = new RiderApi()
  api.restoreSession("x".repeat(43), Date.now() + 60_000, Promise.resolve(Response.json({ id: "bad" })))
  await expect(api.me()).rejects.toHaveProperty("issues")
  expect(send).not.toHaveBeenCalled()
  await expect(api.me()).rejects.toMatchObject({ status: 401 })
  expect(send).toHaveBeenCalledTimes(1)
})
