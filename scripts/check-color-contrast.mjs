import { readFile } from "node:fs/promises"

const css = await readFile(new URL("../src/app/tokens.generated.css", import.meta.url), "utf8")
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([a-z-]+):\s*#([\da-f]{6});/gi)].map(([, name, hex]) => [name, hex]),
)
function luminance(hex) {
  const rgb = hex.match(/../g).map((channel) => parseInt(channel, 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}
const pairs = [
  ["ink", "background", 4.5], ["ink", "surface", 4.5], ["muted", "background", 4.5],
  ["muted", "surface-raised", 4.5], ["on-primary", "primary", 4.5],
  ["on-primary", "primary-hover", 4.5], ["on-primary", "secondary", 4.5],
  ["signal", "secondary", 4.5], ["match", "match-surface", 4.5],
  ["success", "success-surface", 4.5], ["danger", "danger-surface", 4.5],
  ["warning", "warning-surface", 4.5], ["info", "info-surface", 4.5],
  ["disabled-text", "disabled", 4.5], ["focus", "surface", 3],
  ["control-border", "surface", 3], ["control-border", "background", 3],
]
let failed = false
for (const [foreground, background, minimum] of pairs) {
  const a = luminance(tokens[foreground]), b = luminance(tokens[background])
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  if (ratio < minimum) failed = true
  console.log(`${foreground} / ${background}: ${ratio.toFixed(2)}:1 ${ratio >= minimum ? "PASS" : "FAIL"}`)
}
if (failed) process.exitCode = 1
