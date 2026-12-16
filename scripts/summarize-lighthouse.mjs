import { mkdir, readFile, writeFile } from "node:fs/promises"

import { pathToFileURL } from "node:url"

const metrics = ["largest-contentful-paint", "cumulative-layout-shift", "total-blocking-time", "first-contentful-paint", "speed-index"]
export const summarize = report => ({
  lighthouseVersion: report.lighthouseVersion,
  url: report.finalDisplayedUrl,
  fetchTime: report.fetchTime,
  formFactor: report.configSettings.formFactor,
  throttlingMethod: report.configSettings.throttlingMethod,
  throttling: report.configSettings.throttling,
  benchmarkIndex: report.environment.benchmarkIndex,
  runWarnings: report.runWarnings,
  categories: Object.fromEntries(Object.entries(report.categories).map(([key, value]) => [key, value.score])),
  metrics: Object.fromEntries(metrics.map((key) => [key, {
    value: report.audits[key]?.numericValue,
    display: report.audits[key]?.displayValue,
  }])),
  checksToReview: Object.values(report.audits)
    .filter((audit) => audit.score !== null && audit.score < 0.9 && audit.details?.type !== "screenshot")
    .map(({ id, title, score, displayValue }) => ({ id, title, score, displayValue })),
})

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, target] = process.argv.slice(2)
  if (!source || !target) throw new Error("Pass a Lighthouse JSON file and an output path")
  const summary = summarize(JSON.parse(await readFile(source, "utf8")))
  await mkdir(new URL("../docs/ui-ux-redesign/evidence/", import.meta.url), { recursive: true })
  await writeFile(target, JSON.stringify(summary, null, 2) + "\n")
  console.log(JSON.stringify(summary, null, 2))
}
