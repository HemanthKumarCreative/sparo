import { mkdir, readFile, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { chromium } from "@playwright/test"
import lighthouse, { desktopConfig } from "lighthouse"
import { summarize } from "./summarize-lighthouse.mjs"

const target = new URL("/welcome", process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188")
const dir = new URL("../docs/ui-ux-redesign/evidence/", import.meta.url)
const channel = process.env.SPARO_BROWSER === "chromium" ? undefined : "chrome"
await mkdir(dir, { recursive: true })

async function measure(factor) {
  // Playwright owns the entire temporary browser lifecycle, including cleanup.
  const listener = createServer()
  await new Promise((resolve, reject) => listener.once("error", reject).listen(0, "127.0.0.1", resolve))
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  const browser = await chromium.launch({ channel, args: [`--remote-debugging-port=${port}`] })
  try {
    const config = factor === "desktop" ? desktopConfig : undefined
    const run = await lighthouse(target.href, {
      port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      ...(factor === "mobile" ? { throttlingMethod: "devtools" } : {}),
    }, config)
    if (!run || run.lhr.runtimeError) throw new Error(run?.lhr.runtimeError?.message ?? "Missing report")
    return {
      ...summarize(run.lhr),
      browser: { channel: channel ?? "chromium", version: browser.version(), platform: process.platform },
    }
  } finally {
    await browser.close()
  }
}

const resume = process.argv.includes("--resume-mobile")
const simulateOnly = process.argv.includes("--simulate-mobile")
const file = name => new URL(`lighthouse-${name}.json`, dir)
const write = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2) + "\n")
const scored = report => Number.isFinite(report.categories.performance)

const profiles = resume ? ["mobile"] : simulateOnly ? ["mobile-simulated"] : ["mobile-simulated", "desktop", "mobile"]
for (const factor of profiles) {
  const required = factor === "desktop" ? 1 : 3
  const runs = resume ? JSON.parse(await readFile(file("mobile-runs"), "utf8")) : []
  if (runs.some(run => run.url !== target.href || run.throttlingMethod !== "devtools" ||
      run.formFactor !== "mobile" || run.browser?.channel !== (channel ?? "chromium") || run.browser?.platform !== process.platform)) {
    throw new Error("The saved runs use a different URL, browser or mobile profile.")
  }
  // Lighthouse can return a null performance score when a timing is missing.
  // Keep the attempt in the evidence without treating it as a score of zero.
  while (runs.filter(scored).length < required && runs.length < required + 2) {
    const report = await measure(factor)
    console.log(factor, report.categories, Object.values(report.metrics).map(metric => metric.display))
    runs.push(report)
    if (required > 1 || runs.length > 1 || !scored(report)) await write(factor + "-runs", runs)
  }
  const valid = runs.filter(scored).sort((a, b) => a.categories.performance - b.categories.performance)
  if (valid.length !== required) throw new Error(`Expected ${required} scored ${factor} runs, got ${valid.length}.`)
  await write(factor, valid[Math.floor(valid.length / 2)])
}
