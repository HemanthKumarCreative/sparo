import { guardStylesheetChunks } from "./lib/stylesheet-guard"

try {
  if (document.head) guardStylesheetChunks(document.head)
} catch {
  // Loading still works without the guard in browsers that lack these APIs.
}
