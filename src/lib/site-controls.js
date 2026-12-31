// Static welcome page and hydrated app share these interactions.

/** @param {HTMLElement} banner */
export function bindUpdates(banner) {
  if (!("serviceWorker" in navigator)) return
  const ac = new AbortController()
  const { signal } = ac
  let updating = false, waiting
  const show = w => { waiting = w; banner.hidden = false }
  banner.querySelector("[data-activate]").addEventListener("click", () => {
    if (!waiting) return
    updating = true
    waiting.postMessage({ type: "ACTIVATE_UPDATE" })
  }, { signal })
  banner.querySelector("[data-dismiss]").addEventListener("click", () => {
    banner.hidden = true
  }, { signal })
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    banner.hidden = true
    if (updating) location.reload()
  }, { signal })
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(reg => {
    if (signal.aborted) return
    if (reg.waiting) show(reg.waiting)
    const watch = () => {
      const w = reg.installing
      w?.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) show(reg.waiting ?? w)
      }, { signal })
    }
    reg.addEventListener("updatefound", watch, { signal })
    if (reg.installing) watch()
  }).catch(() => {})
  return () => ac.abort()
}
