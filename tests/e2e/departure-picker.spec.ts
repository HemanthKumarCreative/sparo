import { expect, test } from "@playwright/test"
import { auditScreen, expectTouchLayout } from "./screen-checks"
import { chooseOption, closeRideSheet, completeDemoOnboarding, confirmDemoLocations } from "./helpers"

test.use({ timezoneId: "Asia/Kolkata" })

test("a rider picks a scheduled day, time and pickup window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: new Date("2027-01-12T19:57:00+05:30") })
  await completeDemoOnboarding(page)
  await confirmDemoLocations(page)
  await page.getByRole("button", { name: "Schedule for later" }).click()
  const sheet = page.getByRole("dialog", { name: "When are you leaving?" })
  const hour = sheet.getByRole("combobox", { name: "Earliest pickup Hour" })
  const time = sheet.getByRole("combobox", { name: "Earliest pickup Time" })
  const summary = sheet.locator("#trip-departureEnd-help")
  await expect(sheet.locator('input[type="datetime-local"]')).toHaveCount(0)
  await expect(sheet.getByRole("radio", { name: /^Today/ })).toBeChecked()
  await expect(time).toHaveText("9:00 pm")
  await auditScreen(page, "departure picker")

  await hour.click()
  await expect(page.getByRole("option")).toHaveText(["8 pm", "9 pm", "10 pm", "11 pm"])
  await page.keyboard.press("Escape")
  await expect(page.getByRole("listbox")).toBeHidden()
  await expect(sheet).toBeVisible()
  await expect(hour).toBeFocused()

  await chooseOption(hour, "11 pm")
  await chooseOption(time, "11:50 pm")
  await sheet.getByText("+20", { exact: true }).click()
  await expect(summary).toContainText(/12 Jan.*11:50 pm.*13 Jan.*12:10 am/)

  await sheet.getByText("Tomorrow", { exact: true }).click()
  await expect(time).toHaveText("12:00 am")
  await chooseOption(hour, "7 am")
  await chooseOption(time, "7:30 am")
  await expect(sheet.getByRole("radio", { name: "20 minutes after earliest pickup" })).toBeChecked()
  await expect(summary).toContainText(/13 Jan 2027, 7:30.*7:50 am/)

  await sheet.getByRole("radio", { name: "20 minutes after earliest pickup" }).press("ArrowRight")
  await expect(sheet.getByRole("radio", { name: "30 minutes after earliest pickup" })).toBeChecked()

  await closeRideSheet(page)
  await page.getByRole("button", { name: /Leaving.*13 Jan.*7:30 am/ }).click()
  await expect(time).toHaveText("7:30 am")

  await page.setViewportSize({ width: 320, height: 640 })
  await expectTouchLayout(page, "departure picker at 320px")
  await page.setViewportSize({ width: 568, height: 320 })
  await expectTouchLayout(page, "departure picker in landscape")
  await page.setViewportSize({ width: 390, height: 844 })

  await sheet.getByRole("button", { name: "In 1 hour" }).click()
  await page.clock.fastForward("00:40:00")
  await expect(sheet.getByText(/no longer available/)).toBeVisible()
  await expect(time).toHaveText("9:00 pm")
  await chooseOption(hour, "10 pm")
  await expect(sheet.getByText(/no longer available/)).toBeHidden()

  await sheet.getByRole("button", { name: "Switch to a live ride" }).click()
  await expect(sheet.getByRole("radio", { name: "10 minutes" })).toBeChecked()
})

test("a repeated clock time asks which occurrence is meant", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: new Date("2027-11-07T03:00:00Z") })
  await completeDemoOnboarding(page)
  await confirmDemoLocations(page)
  await page.getByRole("button", { name: "Schedule for later" }).click()
  await page.locator("#trip-timeZone").click()
  await page.keyboard.type("America/New York")
  await page.getByRole("option", { name: "America/New York", exact: true }).click()
  await chooseOption(page.getByRole("combobox", { name: "Earliest pickup Hour" }), "1 am")
  const next = page.getByRole("button", { name: "Continue", exact: true })
  await next.click()
  await expect(page.getByText(/occurs twice/).first()).toBeVisible()
  await expectTouchLayout(page, "repeated clock time")
  await page.getByRole("group", { name: "Which earliest pickup time?" }).getByText("Second occurrence").click()
  await expect(page.getByText(/occurs twice/)).toHaveCount(0)
  await next.click()
  await expect(page.getByRole("dialog", { name: "How many seats?" })).toBeVisible()
})
