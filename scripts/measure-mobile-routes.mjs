// Run against an isolated production build. Use a local API for the sample share links.
import { createRequire } from "node:module"
import { mkdir, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { join } from "node:path"
import { chromium } from "@playwright/test"
import lighthouse from "lighthouse"
import { summarize } from "./summarize-lighthouse.mjs"

const origin = new URL(process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188")
const output = process.env.SPARO_REPORT_DIR ?? "docs/ui-ux-redesign/evidence"
const repeats = Number(process.env.SPARO_RUNS ?? 3)
const profile = process.argv.includes("--devtools") ? "devtools" : "simulate"
const paths = {
  app: "/app",
  root: "/",
  install: "/install",
  welcome: "/welcome",
  share: "/share/LOCALDEMO12345678",
  expired: "/share/EXPIRED1234567890",
  invite: "/?invite=10000000-0000-4000-8000-000000000001",
  pool: "/?pool=10000000-0000-4000-8000-000000000001",
  request: "/?request=10000000-0000-4000-8000-000000000001",
  revoked: "/share/REVOKED1234567890",
  unavailable: "/share/UNAVAILABLE123456",
  offline: "/offline.html",
  planner: "/app",
  rides: "/?pool=10000000-0000-4000-8000-000000000001",
}
const names = process.argv.slice(2).filter(arg => !arg.startsWith("--"))
if (!names.length) names.push(...Object.keys(paths))
if (names.some(name => !Object.hasOwn(paths, name))) throw new Error("Unknown screen")
if (!Number.isInteger(repeats) || repeats < 1 || repeats % 2 === 0) throw new Error("Use an odd sample count")
await mkdir(output, { recursive: true })

// Supply just the saved login to Lighthouse's own Puppeteer page. Keep its
// standard storage reset and network throttling on every navigation.
const signedIn = { planner: '[data-screen="trip"] input[role="combobox"]', rides: '[data-screen="rides"] h1' }
const needsSession = names.some(name => Object.hasOwn(signedIn, name))
if (needsSession && origin.origin !== "http://127.0.0.1:3188") {
  throw new Error("Signed-in checks require a local build pointing to the loopback fixture")
}
const channel = process.env.SPARO_BROWSER === "chrome" ? "chrome" : undefined
const listener = createServer()
await new Promise((resolve, reject) => listener.once("error", reject).listen(0, "127.0.0.1", resolve))
const { port } = listener.address()
await new Promise(resolve => listener.close(resolve))
const browser = await chromium.launch({ channel, timeout: 100000, args: [`--remote-debugging-port=${port}`] })
const driver = needsSession
  ? await createRequire(import.meta.resolve("lighthouse"))("puppeteer-core").connect({ browserURL: "http://127.0.0.1:" + port })
  : null
const runs = []
const score = item => item.categories?.performance
const save = async () => {
  const results = names.map(name => {
    const attempts = runs.filter(item => item.name === name)
    const scores = attempts.map(score).filter(Number.isFinite).sort((a,b) => a - b)
    return {
      name, path: paths[name], attempts,
      median: scores.length === repeats ? scores[Math.floor(repeats / 2)] : null,
    }
  })
  await writeFile(join(output, `mobile-routes-${profile}.json`), JSON.stringify({
    browser: { channel: channel ?? "chromium", version: browser.version(), platform: process.platform },
    profile, requestedRuns: repeats, results,
  }, null, 2) + "\n")
}

try {
  // Rotate routes, allowing Lighthouse to clear browser storage on each navigation.
  for (let i = 0; i < repeats + 1; i++) {
    for (const name of names) {
      if (runs.filter(r => r.name === name && Number.isFinite(score(r))).length >= repeats) continue
      let context, page
      try {
        const url = new URL(paths[name], origin)
        if (Object.hasOwn(signedIn, name)) {
          context = await driver.createBrowserContext()
          page = await context.newPage()
          await page.evaluateOnNewDocument(local => {
            if (location.origin === local) localStorage.setItem("costride.auth.session", JSON.stringify({
              v: 1, token: "x".repeat(43), expiresAt: Date.now() + 3600000,
            }))
          }, origin.origin)
        }
        const { lhr } = await lighthouse(url.href, {
          port, output: "json", logLevel: "error",
          onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
          ...(profile === "devtools" ? { throttlingMethod: "devtools" } : {}),
        }, undefined, page)
        if (lhr.runtimeError) throw new Error(lhr.runtimeError.message)
        if (page && !(await page.$(signedIn[name]))) {
          throw new Error("Expected signed-in screen missing: " + (await page.title()))
        }
        const scripts = lhr.audits["network-requests"].details.items.filter(r => r.resourceType === "Script")
        const tasks = lhr.audits["long-tasks"]?.details?.items ?? []
        const record = {
          name, ...summarize(lhr), ...(page ? { verifiedScreen: signedIn[name] } : {}),
          lcpElement: lhr.audits["lcp-breakdown-insight"]?.details?.items?.find(item => item.type === "node")?.selector,
          scriptBytes: scripts.reduce((sum, item) => sum + item.resourceSize, 0),
          longTasks: tasks.slice(0, 5).map(({ url, duration }) => ({ file: url?.startsWith(origin.origin + "/") ? new URL(url).pathname.split("/").pop() || "/" : "other", duration })),
        }
        runs.push(record)
        console.log(name, score(record), Object.values(record.metrics).map(m => m.display), record.scriptBytes)
      } catch (error) {
        runs.push({ name, error: error.message })
        console.error(name, error.message)
      } finally {
        await context?.close()
      }
      await save()
    }
  }
  if (names.some(name => runs.filter(r => r.name === name && Number.isFinite(score(r))).length !== repeats)) {
    throw new Error("Incomplete mobile run. See the saved attempts.")
  }
} finally {
  await driver?.disconnect()
  await browser.close()
}
