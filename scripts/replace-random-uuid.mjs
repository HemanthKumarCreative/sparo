import fs from "node:fs"
import path from "node:path"

const root = path.resolve("src")
const skip = new Set([
  path.normalize(path.join(root, "lib/id.ts")),
  path.normalize(path.join(root, "components/trip-route-step.tsx")),
  path.normalize(path.join(root, "lib/use-trip-draft.ts")),
])

const walk = (dir, out = []) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

const hasCreateIdImport = (text) =>
  /from\s+["'](?:@\/lib\/id|\.\.?\/(?:.*\/)?id)["']/.test(text)

const importSpecFor = (file) => {
  const normalized = file.replaceAll("\\", "/")
  if (normalized.includes("/src/components/")) return "@/lib/id"
  const rel = path
    .relative(path.dirname(file), path.join(root, "lib/id.ts"))
    .replaceAll("\\", "/")
    .replace(/\.ts$/, "")
  return rel.startsWith(".") ? rel : `./${rel}`
}

const addImport = (text, spec) => {
  const line = `import { createId } from "${spec}"\n`
  if (/^["']use client["'];?\r?\n/.test(text)) {
    return text.replace(/^(["']use client["'];?\r?\n)/, `$1${line}`)
  }
  if (/^import /m.test(text)) {
    return text.replace(/^(import .+?\r?\n)/m, `${line}$1`)
  }
  return `${line}${text}`
}

let changed = 0
for (const file of walk(root)) {
  if (skip.has(path.normalize(file))) continue
  const text = fs.readFileSync(file, "utf8")
  if (!text.includes("crypto.randomUUID()")) continue
  let next = text.replaceAll("crypto.randomUUID()", "createId()")
  if (!hasCreateIdImport(next)) {
    next = addImport(next, importSpecFor(file))
  }
  fs.writeFileSync(file, next)
  changed += 1
  console.log("updated", path.relative(root, file))
}
console.log("changed", changed)
