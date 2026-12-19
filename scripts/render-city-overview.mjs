// Regenerate when the default OpenFreeMap Liberty style / city camera changes.
// Capture only the public Bengaluru overview, never a rider's location or pin.
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { writeFile } from "node:fs/promises"

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 488, height: 512 }, deviceScaleFactor: 1 })
  const module = new URL(import.meta.resolve("maplibre-gl"))
  await page.route("http://127.0.0.1:3191/**", route => {
    const name = new URL(route.request().url()).pathname
    if (name === "/") return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><body style="margin:0"><div id="map" style="height:100vh;width:100vw"></div></body>',
    })
    if (name !== "/maplibre-gl.mjs" && name !== "/maplibre-gl-worker.mjs") return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL("." + name, module)), contentType: "application/javascript" })
  })
  await page.goto("http://127.0.0.1:3191/")
  const data = await page.evaluate(async () => {
    const { Map, setWorkerUrl } = await import("/maplibre-gl.mjs")
    setWorkerUrl("/maplibre-gl-worker.mjs")
    const map = new Map({
      container: "map", style: "https://tiles.openfreemap.org/styles/liberty",
      center: [77.5946, 12.9716], zoom: 11, attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    })
    await new Promise((resolve, reject) => {
      map.once("idle", resolve)
      map.once("error", event => reject(event.error))
      setTimeout(() => reject(new Error("Map render timed out")), 60000)
    })
    const image = map.getCanvas().toDataURL("image/webp", 0.87)
    map.remove()
    return image
  })
  if (!data.startsWith("data:image/webp") || data.length < 30000) throw new Error("Invalid overview")
  const file = new URL("../public/bengaluru-z11.webp", import.meta.url)
  await writeFile(file, Buffer.from(data.split(",")[1], "base64"))
  console.log("Saved the default map overview at " + file.pathname)
} finally {
  await browser.close()
}
