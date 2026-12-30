import { mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const root = new URL("../", import.meta.url)
const design = await readFile(new URL("DESIGN.md", root), "utf8")
const primary = design.match(/^  primary: "(#[0-9a-f]{6})"/im)?.[1]
const foreground = design.match(/^  on-primary: "(#[0-9a-f]{6})"/im)?.[1]
if (!primary || !foreground) throw new Error("Missing brand colors in DESIGN.md")
const car = await readFile(new URL("public/icons/car-front.svg", root), "utf8")
const glyph = car.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i)?.[1]
if (!glyph) throw new Error("Missing CarFront artwork")
const icon = (maskable) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="Savari">
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="${primary}"/>
  <g fill="none" stroke="${foreground}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" transform="translate(128 128) scale(10.6667)">${glyph}</g>
</svg>\n`
const output = new URL("public/icons/", root)
await mkdir(output, { recursive: true })
await writeFile(new URL("icon.svg", output), icon(false))
for (const [name, size, maskable] of [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["icon-maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, true],
]) {
  await sharp(Buffer.from(icon(maskable))).resize(size, size).png().toFile(fileURLToPath(new URL(name, output)))
}
// Browsers also request /favicon.ico directly. Embed a 32px PNG in an ICO.
const favicon = await sharp(Buffer.from(icon(false))).resize(32, 32).png().toBuffer()
const header = Buffer.alloc(22)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
header[6] = 32
header[7] = 32
header.writeUInt16LE(1, 10)
header.writeUInt16LE(32, 12)
header.writeUInt32LE(favicon.length, 14)
header.writeUInt32LE(22, 18)
await writeFile(new URL("src/app/favicon.ico", root), Buffer.concat([header, favicon]))
console.log("Generated Savari app icons")
