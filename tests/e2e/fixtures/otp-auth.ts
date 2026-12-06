import type { Page } from "@playwright/test"

/** Stub phone OTP endpoints so UI e2e can sign in without SMS or Redis. */
export const installOtpAuthMocks = async (
  page: Page,
  options: {
    phone?: string
    token?: string
    displayName?: string
  } = {},
) => {
  const phone = options.phone ?? "+919800000001"
  const token = options.token ?? "e2e-test-token-abcdefghijklmnopqrstuvw"
  const displayName = options.displayName ?? "E2E Rider"
  const profile = {
    id: "00000000-0000-4000-8000-000000000001",
    display_name: displayName,
    contact_shared: false,
    gender: "UNDISCLOSED",
    profile_version: 1,
    upi_vpa: null,
    pool_id: null,
  }

  await page.route("**/api/auth/otp/request", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    })
  })

  await page.route("**/api/auth/otp/verify", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    })
  })

  await page.route("**/api/me", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(profile),
      })
      return
    }
    await route.continue()
  })

  return { phone, token, profile }
}
