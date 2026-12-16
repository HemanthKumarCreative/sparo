import { readFile, writeFile } from "node:fs/promises"

const [chromeLog, edgeLog, output, integrationLog, publicLog] = process.argv.slice(2)
if (!chromeLog || !edgeLog || !output) throw new Error("Pass Chrome log, Edge log and output paths")

async function summarize(path) {
  const log = (await readFile(path, "utf8")).replace(/\u001b\[[0-9;]*m/g, "")
  const tests = [...log.matchAll(/^\s*(ok|x|-)\s+(\d+)\s+(.+?)\s*$/gm)].map(([, result, index, title]) => ({
    index: Number(index),
    status: result === "ok" ? "passed" : result === "x" ? "failed" : "skipped",
    title: title.trim(),
  })).sort((a, b) => a.index - b.index)
  if (!tests.length) throw new Error(`No Playwright results in ${path}`)
  return {
    counts: Object.fromEntries(["passed", "failed", "skipped"].map((status) => [status, tests.filter((test) => test.status === status).length])),
    tests,
  }
}

const result = {
  chrome: await summarize(chromeLog),
  edge: await summarize(edgeLog),
  ...(integrationLog ? { localHttp: await summarize(integrationLog) } : {}),
  ...(publicLog ? { finalPublicChecks: await summarize(publicLog) } : {}),
}
await writeFile(output, JSON.stringify(result, null, 2) + "\n")
