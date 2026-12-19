import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

export async function expectTouchLayout(page: Page, screen: string) {
  // Measure real controls. Radix renders hidden native inputs for form submission.
  // Map credits are inline attribution links, not standalone actions.
  await expect.poll(() => page.evaluate(() => {
    const controls = document.querySelectorAll<HTMLElement>(
      "button, input, textarea, summary, a[href], [role=option], [role=tab]",
    )
    const failures: string[] = []
    for (const el of controls) {
      if (!el.checkVisibility() || el.closest('[hidden], [aria-hidden=true], .map-credit, .place-credits')) continue
      const target = el.matches('input[type=radio], input[type=checkbox]') ? el.closest("label") ?? el : el
      const { left, right, width, height } = target.getBoundingClientRect()
      if (!width || !height || getComputedStyle(target).clipPath === "inset(50%)") continue
      const clipped = !target.matches("input, textarea") && target.scrollWidth > target.clientWidth + 1
      if (width < 44 || height < 44 || left < -1 || right > innerWidth + 1 || clipped) {
        const name = el.getAttribute("aria-label") || el.id || el.innerText
        failures.push(`${name}: ${width} × ${height} at ${left}, content width ${target.scrollWidth}`)
      }
    }
    return failures
  }), { message: `Small or clipped controls on ${screen}` }).toEqual([])
}

export async function auditScreen(page: Page, screen: string) {
  await expectTouchLayout(page, screen)
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()
  expect(results.violations.map(({ id, nodes }) => ({
    id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  })), screen).toEqual([])
}
