import { mkdir } from "node:fs/promises"
import sharp from "sharp"

// Captures are produced in local demo mode with SPARO_CAPTURE=after.
const shots = {
  plan: "after-mobile-plan",
  matches: "after-mobile-matches",
  ride: "after-mobile-ride",
}

await mkdir("public/previews", { recursive: true })
for (const [name, shot] of Object.entries(shots)) {
  for (const [width, suffix] of [[192, "-small"], [256, "-medium"], [390, ""]]) {
    await sharp(`docs/ui-ux-redesign/screenshots/${shot}.png`)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(`public/previews/${name}${suffix}.webp`)
  }
}
