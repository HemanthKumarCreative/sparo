import { mkdir, readFile, copyFile } from "node:fs/promises";
import { URL } from "node:url";
const moduleUrl = import.meta.resolve("maplibre-gl");
const pkg = JSON.parse(
  await readFile(new URL("../package.json", moduleUrl), "utf8"),
);
if (!/^\d+\.\d+\.\d+$/.test(pkg.version))
  throw new Error("A pinned MapLibre release is required");
const target = new URL("../public/vendor/", import.meta.url);
await mkdir(target, { recursive: true });
await copyFile(
  new URL("maplibre-gl-worker.mjs", moduleUrl),
  new URL(`maplibre-worker-${pkg.version}.mjs`, target),
);
await copyFile(
  new URL("../LICENSE.txt", moduleUrl),
  new URL("maplibre-LICENSE.txt", target),
);
