import { readFile, writeFile } from "node:fs/promises";
import { URL } from "node:url";
import process from "node:process";
let css = "";
for await (const chunk of process.stdin) css += chunk;
if (
  !css.trimStart().startsWith("@theme {") ||
  !css.includes("--color-primary:")
)
  throw new Error("Expected the official DESIGN.md CSS export");
// The official Tailwind export needs a standards-CSS adapter for this application.
css =
  "/* Generated from DESIGN.md by ui:tokens; do not edit. */\n" +
  css
    .trim()
    .replace(/^@theme/, ":root")
    .replace(/(--font-[\w-]+:\s*)"([^"]+)";/g, "$1$2;") +
  "\n";
const target = new URL(
  "../apps/web/src/app/tokens.generated.css",
  import.meta.url,
);
if (process.argv.includes("--check")) {
  if ((await readFile(target, "utf8")).replaceAll("\r\n", "\n") !== css)
    throw new Error("UI tokens drifted; run pnpm ui:tokens");
} else await writeFile(target, css, "utf8");
