/**
 * Writes src/app/tokens.generated.css from the DESIGN.md YAML front matter.
 * Use when the official designmd CLI export is unavailable.
 */
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath, URL } from "node:url"

const designPath = new URL("../DESIGN.md", import.meta.url)
const target = new URL("../src/app/tokens.generated.css", import.meta.url)
const raw = await readFile(designPath, "utf8")
const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
if (!match) throw new Error("DESIGN.md is missing YAML front matter")

const colors = {}
const fonts = { display: "", body: "" }
const rounded = {}
const spacing = {}
const extras = { layout: {}, breakpoints: {}, motion: {}, icons: {}, layers: {}, elevation: {} }
let section = ""

for (const line of match[1].split(/\r?\n/)) {
  if (/^colors:\s*$/.test(line)) {
    section = "colors"
    continue
  }
  if (/^typography:\s*$/.test(line)) {
    section = "typography"
    continue
  }
  if (/^rounded:\s*$/.test(line)) {
    section = "rounded"
    continue
  }
  if (/^spacing:\s*$/.test(line)) {
    section = "spacing"
    continue
  }
  const extraSection = line.match(/^(layout|breakpoints|motion|icons|layers|elevation):\s*$/)
  if (extraSection) {
    section = extraSection[1]
    continue
  }
  if (/^[a-z]/.test(line) && line.includes(":") && !line.startsWith(" ")) {
    section = ""
    continue
  }
  const pair = line.match(/^\s+([a-z0-9-]+):\s*"([^"]+)"/)
  if (!pair) {
    if (section === "typography") {
      const role = line.match(/^\s+(display|body):\s*$/)
      if (role) section = `font-${role[1]}`
    }
    continue
  }
  const [, key, value] = pair
  if (section === "colors") colors[key] = value
  if (section === "rounded") rounded[key] = value
  if (section === "spacing") spacing[key] = value
  if (section in extras) extras[section][key] = value
  if (section === "font-display" && key === "fontFamily") fonts.display = value
  if (section === "font-body" && key === "fontFamily") fonts.body = value
}

const required = [
  "primary",
  "primary-hover",
  "on-primary",
  "ink",
  "muted",
  "background",
  "surface",
  "border",
  "accent",
  "danger",
  "success",
  "focus",
]
for (const key of required) {
  if (!colors[key]) throw new Error(`DESIGN.md colors.${key} is required`)
}

const colorVars = Object.entries(colors)
  .map(([key, value]) => `  --color-${key}: ${value.toLowerCase()};`)
  .join("\n")
const groupVars = (prefix, values) => Object.entries(values)
  .map(([key, value]) => `  --${prefix}-${key}: ${value};`)
  .join("\n")
const root = `:root {
${colorVars}
  --font-display: var(--font-outfit), "Segoe UI", system-ui, sans-serif;
  --font-body: var(--font-work-sans), "Segoe UI", system-ui, sans-serif;
  --radius-control: ${rounded.control ?? "0.75rem"};
  --radius-panel: ${rounded.panel ?? "1.25rem"};
  --spacing-field-gap: ${spacing["field-gap"] ?? "1.5rem"};
  --spacing-page-max: ${spacing["page-max"] ?? "90rem"};
  --spacing-control-height: ${spacing["control-height"] ?? "3rem"};
  --radius-pill: ${rounded.pill ?? "999px"};
  --radius-device: ${rounded.device ?? "1.5rem"};
  --radius-detail: ${rounded.detail ?? "0.4rem"};
  --space-gutter: ${spacing.gutter ?? "1rem"};
  --space-section: ${spacing["section-gap"] ?? "4rem"};
${groupVars("layout", extras.layout)}
${groupVars("breakpoint", extras.breakpoints)}
${groupVars("motion", extras.motion)}
${groupVars("icon", extras.icons)}
${groupVars("z", extras.layers)}
${groupVars("shadow", extras.elevation)}
  --ease-standard: var(--motion-ease);
  --surface-soft: color-mix(in srgb, var(--color-accent) 55%, var(--color-background));
  --surface-dark: var(--color-primary);
  --text-on-dark: var(--color-on-primary);
  --error-surface: var(--color-danger-surface);
}`

const theme = `@theme inline {
${colorVars}
  --font-display: var(--font-outfit), "Segoe UI", system-ui, sans-serif;
  --font-body: var(--font-work-sans), "Segoe UI", system-ui, sans-serif;
  --radius-control: ${rounded.control ?? "0.75rem"};
  --radius-panel: ${rounded.panel ?? "1.25rem"};
  --spacing-field-gap: ${spacing["field-gap"] ?? "1.5rem"};
  --spacing-page-max: ${spacing["page-max"] ?? "90rem"};
  --spacing-control-height: ${spacing["control-height"] ?? "3rem"};
}`

const out = `/* Generated from DESIGN.md by ui:tokens; do not edit. */\n${root}\n\n${theme}\n`
await writeFile(target, out, "utf8")
console.log("Wrote", fileURLToPath(target))
