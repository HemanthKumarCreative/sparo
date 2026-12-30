// Static welcome page and hydrated app share these interactions.

/** @param {HTMLElement} panel */
export function bindHero(panel) {
  if (!panel) return
  const slides = panel.querySelectorAll("[data-hero-slide]")
  const caption = panel.querySelector("[data-hero-caption]")
  const reduce = matchMedia("(prefers-reduced-motion: reduce)")
  const ac = new AbortController()
  let i = 0, timer = 0
  const show = n => {
    i = n
    slides.forEach((s, k) => {
      s.setAttribute("data-active", String(k === i))
      s.setAttribute("aria-hidden", String(k !== i))
    })
    if (caption) caption.textContent = slides[i].dataset.caption
  }
  const stop = () => { clearInterval(timer); timer = 0 }
  const play = () => {
    stop()
    if (!reduce.matches && !document.hidden)
      timer = setInterval(() => show((i + 1) % slides.length), 3200)
  }
  document.addEventListener("visibilitychange", play, { signal: ac.signal })
  reduce.addEventListener("change", () => {
    if (reduce.matches) show(1)
    play()
  }, { signal: ac.signal })
  const io = new IntersectionObserver(([e]) => e.isIntersecting ? play() : stop())
  io.observe(panel)
  panel.setAttribute("data-hero-ready", "")
  show(reduce.matches ? 1 : 0)
  play()
  return () => { stop(); io.disconnect(); ac.abort() }
}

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
