import { expect, test, type Locator, type Page } from "@playwright/test"
import { expectTouchLayout } from "./screen-checks"
import { captureViewport, closeRideSheet, completeDemoOnboarding, confirmDemoLocations, findDemoMatches } from "./helpers"

const widths = [320, 360, 375, 390, 393, 412, 430, 480, 600, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 2560]
test.use({ reducedMotion: "reduce" })

// The rider shell clips the viewport. A document-level check alone misses
// overflowing form panels, headers and navigation inside that shell.
async function expectNoOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(
      "html, body, .rider-shell, .rider-app-header, main, .sparo-sign-in, .rider-app-footer, [role=tablist]",
    )].filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1)
      .map(node => [node.tagName, node.className, node.clientWidth, node.scrollWidth]),
  ), { message: `Horizontal overflow at ${page.viewportSize()?.width}px` }).toEqual([])
}

// Playwright can scroll overflow:hidden ancestors to click a clipped control.
// Move only through user-scrollable containers, then check for covering chrome.
async function expectReachable(target: Locator) {
  await expect(target).toBeVisible()
  await expect.poll(() => target.evaluate(node => {
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      if (!["auto", "scroll"].includes(getComputedStyle(parent).overflowY)) continue
      if (parent.scrollHeight <= parent.clientHeight) continue
      const bounds = node.getBoundingClientRect()
      const frame = parent.getBoundingClientRect()
      parent.scrollTop += bounds.top + bounds.height / 2 - frame.top - parent.clientHeight / 2
    }
    const { left, top, width, height } = node.getBoundingClientRect()
    return [[0.5, 0.1], [0.5, 0.5], [0.5, 0.9]].every(([x, y]) =>
      node.contains(document.elementFromPoint(left + width * x, top + height * y)),
    )
  }), { message: `Action is clipped or covered: ${target}` }).toBe(true)
  await expect(target).toBeInViewport({ ratio: 0.95 })
}

for (const path of ["/welcome", "/app", "/share/LOCALDEMO12345678"]) {
  test(`responsive layouts: ${path}`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      await expectNoOverflow(page)
      if (width === 320 || width === 768) await expectTouchLayout(page, path)
    }
    await page.setViewportSize({ width: 844, height: 390 })
    await expectNoOverflow(page)
  })
}

for (const { width, height, textSize } of [
  { width: 844, height: 390, textSize: "100%" },
  { width: 768, height: 1024, textSize: "200%" },
]) {
  test(`sign-in controls are reachable at ${width}×${height} with ${textSize} text`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/app")
    await page.addStyleTag({ content: `html { font-size: ${textSize} !important; }` })
    await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expectNoOverflow(page)
    const next = page.getByRole("button", { name: "Continue", exact: true })
    await expectReachable(next)
    await next.click()
    const phone = page.getByRole("textbox", { name: /Phone number/ })
    await expect(phone).toBeFocused()
    await expectReachable(phone)
    await phone.fill("9876543210")
    await page.keyboard.press("Tab")
    const send = page.getByRole("button", { name: "Send code" })
    await expect(send).toBeFocused()
    await expectReachable(send)
    await page.keyboard.press("Enter")
    const code = page.getByRole("textbox", { name: "SMS code" })
    await expect(code).toBeFocused()
    await expectNoOverflow(page)
    await expectReachable(page.getByRole("button", { name: "Use a different number" }))
    await expectReachable(code)
    await code.fill("000000")
    const verify = page.getByRole("button", { name: "Verify", exact: true })
    await expectReachable(verify)
    await verify.click()
    const name = page.getByRole("textbox", { name: "Display name" })
    await expectReachable(name)
    const profile = page.getByRole("progressbar", { name: "Set up profile" })
    await expect(profile).toHaveAttribute("aria-valuetext", "Step 1 of 2")
    await name.fill("Test Rider")
    await next.click()
    await expect(profile).toHaveAttribute("aria-valuetext", "Step 2 of 2")
    const choices = page.getByRole("radiogroup", { name: "Gender" }).getByRole("radio")
    await expect(choices.first()).toBeFocused()
    for (const choice of await choices.all()) await expectReachable(choice)
    await expectNoOverflow(page)
    await expectReachable(page.getByRole("button", { name: "Get started" }))
  })
}

for (const [width, height] of [[320, 640], [375, 740]]) {
  test(`mobile ride setup keeps actions in view at ${width}×${height}`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height })
    await completeDemoOnboarding(page, "/app")
    const button = (name: string) => page.getByRole("button", { name, exact: true })
    const inView = async (target: Locator) => {
      await expect(target).toBeEnabled()
      await expect.poll(() => target.evaluate(node => {
        const box = node.getBoundingClientRect()
        const middle = box.left + box.width / 2
        return [box.top + 2, box.bottom - 2].every(y =>
          node.contains(document.elementFromPoint(middle, y)))
      })).toBe(true)
    }

    await page.getByRole("combobox", { name: "Where do you want to go?" }).fill("MG Road")
    await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
    await inView(button("Confirm destination"))
    await button("Confirm destination").click()
    await page.getByRole("combobox", { name: "Search pickup" }).fill("Kempegowda")
    await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
    await inView(button("Confirm pickup"))
    await inView(button("Zoom out"))
    await inView(button("Use map centre"))
    await button("Confirm pickup").click()
    const frame = page.locator(".trip-review-map .map-frame")
    await expect(frame).toHaveAttribute("aria-busy", "false", { timeout: 20_000 })
    await inView(button("Continue"))
    await button("Continue").click()
    await closeRideSheet(page)
    await expect(frame).toBeVisible()
    await expect(page.getByRole("button", { name: /Change Pickup/i })).toBeVisible()
    await expectNoOverflow(page)
    await expectTouchLayout(page, "ride summary")
    await button("Continue planning").click()
    await expect(page.getByRole("dialog", { name: "How many seats?" })).toBeVisible()
    for (const label of ["Continue", "Continue", "Find matching rides"]) {
      await inView(button(label))
      await button(label).click()
    }
    await inView(button("View details"))
    await inView(button("Request to join"))
    await button("Request to join").click()
    await expect(page.getByText(/Sending shares your pickup/)).toBeVisible()
    if (width >= 375) {
      await inView(button("Send join request"))
      await inView(button("Keep reviewing"))
      await captureViewport(page, "mobile-join-review")
    }
    const areas = page.getByText(/Area centres only/)
    await expect(areas).toBeHidden()
    await page.getByText("Route, seats and luggage", { exact: true }).click()
    await expect(areas).toBeVisible()
  })
}

test("a short phone can reach the ride setup choices and review a match", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page, "/app")
  await confirmDemoLocations(page)
  await page.setViewportSize({ width: 568, height: 320 })
  const sheet = page.getByRole("dialog")
  const next = sheet.getByRole("button", { name: /^(Continue|Find matching rides)$/ })
  for (const choice of [
    sheet.getByLabel("Leave in how many minutes"),
    sheet.getByText("Just me", { exact: true }),
    sheet.getByText("Cabin bag", { exact: true }),
    sheet.getByText("Anyone", { exact: true }),
  ]) {
    await expectReachable(choice)
    await expectReachable(next)
    await next.click()
  }
  await expectNoOverflow(page)
  const details = page.getByRole("button", { name: "View details" })
  await expectReachable(details)
  await details.click()
  await expect(page.getByRole("heading", { name: "Request to join this ride?" })).toBeFocused()
  await expectReachable(page.getByRole("button", { name: "Send join request" }))
  const back = page.getByRole("button", { name: "Keep reviewing" })
  await expectReachable(back)
  await back.click()
  await expectReachable(details)
})

test("ride tabs and the cancellation dialog stay usable by keyboard after rotation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await completeDemoOnboarding(page, "/app")
  await findDemoMatches(page)
  await page.getByRole("button", { name: "Create your own ride" }).click()
  await page.getByRole("button", { name: "Create ride", exact: true }).click()
  const overview = page.getByRole("tab", { name: "Overview" })
  await expectReachable(overview)
  await expectNoOverflow(page)
  await overview.focus()
  for (const [key, name] of [["ArrowRight", "Route"], ["End", "Fare"], ["Home", "Overview"]]) {
    await page.keyboard.press(key)
    await expect(page.getByRole("tab", { name, selected: true })).toBeFocused()
    await expect(page.getByRole("tabpanel", { name })).toBeVisible()
  }
  await page.keyboard.press("Tab")
  await expect(page.getByRole("tabpanel", { name: "Overview" })).toBeFocused()
  await page.setViewportSize({ width: 844, height: 390 })
  await expectNoOverflow(page)
  await expectReachable(overview)
  const open = page.getByRole("button", { name: "Cancel live pool" })
  await expectReachable(open)
  await open.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Cancel your unmatched live pool?" })
  const keep = dialog.getByRole("button", { name: "Keep live pool" })
  await expect(keep).toBeFocused()
  await expectReachable(keep)
  await page.keyboard.press("Shift+Tab")
  await expect(dialog.getByRole("button", { name: "Cancel live pool" })).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(keep).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()
})
