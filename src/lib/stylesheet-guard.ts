const isBundlerStylesheet = (node: Node): node is HTMLLinkElement =>
  node instanceof HTMLLinkElement &&
  node.rel === "stylesheet" &&
  typeof node.onload === "function" &&
  new URL(node.href).pathname.startsWith("/_next/static/")

const isStyleElement = (node: Node) => node instanceof HTMLStyleElement

/**
 * Some browser extensions (for example mobile device simulators) replace each
 * `<link rel="stylesheet">` with an inline `<style>` copy. When that happens
 * before the link's `load` event, Next.js waits for that stylesheet forever
 * and the lazily loaded screen never opens. The copy already holds the CSS,
 * so settle the removed link.
 */
export const guardStylesheetChunks = (head: HTMLElement) => {
  const observer = new MutationObserver((records) => {
    if (!records.some((record) => Array.from(record.addedNodes).some(isStyleElement))) return
    for (const record of records) {
      for (const node of Array.from(record.removedNodes)) {
        if (isBundlerStylesheet(node) && !node.isConnected) node.dispatchEvent(new Event("load"))
      }
    }
  })
  observer.observe(head, { childList: true })
  return () => observer.disconnect()
}
