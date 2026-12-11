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

const root = `:root {
  --color-primary: ${colors.primary.toLowerCase()};
  --color-primary-hover: ${colors["primary-hover"].toLowerCase()};
  --color-on-primary: ${colors["on-primary"].toLowerCase()};
  --color-ink: ${colors.ink.toLowerCase()};
  --color-muted: ${colors.muted.toLowerCase()};
  --color-background: ${colors.background.toLowerCase()};
  --color-surface: ${colors.surface.toLowerCase()};
  --color-border: ${colors.border.toLowerCase()};
  --color-accent: ${colors.accent.toLowerCase()};
  --color-danger: ${colors.danger.toLowerCase()};
  --color-success: ${colors.success.toLowerCase()};
  --color-focus: ${colors.focus.toLowerCase()};
  --font-display: var(--font-outfit), "Segoe UI", system-ui, sans-serif;
  --font-body: var(--font-work-sans), "Segoe UI", system-ui, sans-serif;
  --radius-control: ${rounded.control ?? "0.75rem"};
  --radius-panel: ${rounded.panel ?? "1.25rem"};
  --spacing-field-gap: ${spacing["field-gap"] ?? "1.5rem"};
  --spacing-page-max: ${spacing["page-max"] ?? "90rem"};
  --spacing-control-height: ${spacing["control-height"] ?? "3rem"};
  --surface-soft: color-mix(in srgb, var(--color-accent) 55%, var(--color-background));
  --surface-dark: var(--color-primary);
  --text-on-dark: var(--color-on-primary);
  --error-surface: #fff1f2;
}`

const theme = `@theme inline {
  --color-primary: ${colors.primary.toLowerCase()};
  --color-primary-hover: ${colors["primary-hover"].toLowerCase()};
  --color-on-primary: ${colors["on-primary"].toLowerCase()};
  --color-ink: ${colors.ink.toLowerCase()};
  --color-muted: ${colors.muted.toLowerCase()};
  --color-background: ${colors.background.toLowerCase()};
  --color-surface: ${colors.surface.toLowerCase()};
  --color-border: ${colors.border.toLowerCase()};
  --color-accent: ${colors.accent.toLowerCase()};
  --color-danger: ${colors.danger.toLowerCase()};
  --color-success: ${colors.success.toLowerCase()};
  --color-focus: ${colors.focus.toLowerCase()};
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
