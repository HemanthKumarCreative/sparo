import { mkdir, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { chromium } from "@playwright/test"
import lighthouse, { desktopConfig } from "lighthouse"
import { summarize } from "./summarize-lighthouse.mjs"

const target = new URL("/welcome", process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188")
const dir = new URL("../docs/ui-ux-redesign/evidence/", import.meta.url)
await mkdir(dir, { recursive: true })

async function measure(factor) {
  // Playwright owns the entire temporary browser lifecycle, including cleanup.
  const listener = createServer()
  await new Promise((resolve, reject) => listener.once("error", reject).listen(0, "127.0.0.1", resolve))
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  const browser = await chromium.launch({ channel: "chrome", args: [`--remote-debugging-port=${port}`] })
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
    return summarize(run.lhr)
  } finally {
    await browser.close()
  }
}

for (const factor of ["mobile-simulated", "desktop", "mobile"]) {
  const runs = []
  for (let n = 0; n < (factor === "mobile" ? 3 : 1); n++) {
    const report = await measure(factor)
    console.log(factor, report.categories, Object.values(report.metrics).map(metric => metric.display))
    runs.push(report)
  }
  const median = [...runs].sort((a, b) => a.categories.performance - b.categories.performance)[Math.floor(runs.length / 2)]
  const write = (name, data) => writeFile(new URL(`lighthouse-${name}.json`, dir), JSON.stringify(data, null, 2) + "\n")
  await write(factor, median)
  if (runs.length > 1) await write(factor + "-runs", runs)
}
