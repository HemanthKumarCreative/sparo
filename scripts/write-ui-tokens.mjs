import { readFile, writeFile } from "node:fs/promises"
import { URL } from "node:url"
import process from "node:process"

let css = ""
for await (const chunk of process.stdin) css += chunk
if (
  !css.trimStart().startsWith("@theme {") ||
  !css.includes("--color-primary:")
)
  throw new Error("Expected the official DESIGN.md CSS export")

const rootBlock = css
  .trim()
  .replace(/^@theme/, ":root")
  .replace(/(--font-[\w-]+:\s*)"([^"]+)";/g, "$1$2;")

const varNames = [
  ...rootBlock.matchAll(/--([a-z0-9-]+):/g),
].map((match) => match[1])

const themeLines = varNames
  .filter((name) =>
    name.startsWith("color-") ||
    name.startsWith("font-") ||
    name.startsWith("radius-") ||
    name.startsWith("spacing-"),
  )
  .map((name) => `  --${name}: var(--${name});`)
  .join("\n")

const out =
  "/* Generated from DESIGN.md by ui:tokens; do not edit. */\n" +
  rootBlock +
  "\n\n@theme inline {\n" +
  themeLines +
  "\n}\n"

const target = new URL("../src/app/tokens.generated.css", import.meta.url)
if (process.argv.includes("--check")) {
  if ((await readFile(target, "utf8")).replaceAll("\r\n", "\n") !== out)
    throw new Error("UI tokens drifted; run pnpm ui:tokens")
} else await writeFile(target, out, "utf8")
