// The static welcome page and hydrated app share the same interactions.

/** @param {HTMLElement} panel */
export function bindPreview(panel) {
  const controls = panel.querySelectorAll(".preview-controls button")
  const slides = panel.querySelectorAll(".preview-content")
  const listeners = new AbortController()
  controls.forEach((button, index) => {
    button.addEventListener("click", () => {
      // A hidden lazy image may still be waiting for an intersection.
      // A user selection should start the request immediately.
      const image = slides[index].querySelector("img")
      image.loading = "eager"
      controls.forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)))
      slides.forEach((slide, i) => slide.toggleAttribute("hidden", i !== index))
    }, { signal: listeners.signal })
  })
  return () => listeners.abort()
}

/** @param {HTMLElement} banner */
export function bindUpdates(banner) {
  if (!("serviceWorker" in navigator)) return

  const listeners = new AbortController()
  const { signal } = listeners
  let updating = false
  let waiting
  const show = worker => {
    waiting = worker
    banner.hidden = false
  }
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
    if (updating) window.location.reload()
  }, { signal })

  navigator.serviceWorker.register("/sw.js", { scope: "/" })
    .then(registration => {
      if (signal.aborted) return
      if (registration.waiting) show(registration.waiting)
      const observe = () => {
        const worker = registration.installing
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            show(registration.waiting ?? worker)
          }
        }, { signal })
      }
      registration.addEventListener("updatefound", observe, { signal })
      if (registration.installing) observe()
    })
    .catch(() => {
      // The site and the manual install guide still work without a worker.
    })
  return () => listeners.abort()
}
