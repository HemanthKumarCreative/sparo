// Static welcome page and hydrated app share these interactions.

const HERO_PHASES = [
  ["discover", 0],
  ["match", 1600],
  ["coordinate", 3400],
  ["share", 5000],
  ["save", 7000],
  ["complete", 8200],
]

/** @param {HTMLElement} panel */
export function bindHero(panel) {
  if (!panel) return
  const reduce = matchMedia("(prefers-reduced-motion: reduce)")
  const coarse = matchMedia("(hover: none), (pointer: coarse)")
  const pauseBtn = panel.querySelector("[data-hero-pause]")
  const fare = panel.querySelector("[data-hero-fare]")
  const share = panel.querySelector("[data-hero-share]")
  const cab = panel.querySelector(".hero-eco-cab")
  const path = panel.querySelector("#hero-eco-shared-path")
  const eco = panel.querySelector(".hero-eco")
  const ac = new AbortController()
  const timers = []
  let paused = false
  let onscreen = true
  let storyDone = false
  let storyOrigin = 0
  let frozenAt = 0
  let raf = 0
  let fareRaf = 0
  let cabProgress = 0
  let fareProgress = 0

  const setPhase = phase => panel.setAttribute("data-hero-phase", phase)
  const clearTimers = () => {
    while (timers.length) clearTimeout(timers.pop())
  }
  const stopCab = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }
  const stopFare = () => {
    if (fareRaf) cancelAnimationFrame(fareRaf)
    fareRaf = 0
  }
  const motionAllowed = () => !reduce.matches && !paused && onscreen && !document.hidden
  const syncIdle = () => {
    panel.toggleAttribute("data-hero-idle", !onscreen || document.hidden)
    panel.toggleAttribute("data-hero-paused", paused)
  }
  const elapsed = () => {
    if (!storyOrigin) return 0
    if (frozenAt) return frozenAt - storyOrigin
    return performance.now() - storyOrigin
  }
  const freezeStory = () => {
    if (storyOrigin && !frozenAt) frozenAt = performance.now()
    clearTimers()
    stopCab()
    stopFare()
  }
  const showComplete = () => {
    stopCab()
    stopFare()
    cabProgress = 1
    fareProgress = 1
    setPhase("complete")
    if (fare) fare.textContent = "420"
    if (share) share.textContent = "210"
    placeCab(1)
  }
  const placeCab = t => {
    if (!cab || !path || typeof path.getPointAtLength !== "function") return
    const len = path.getTotalLength()
    const dist = Math.max(0, Math.min(1, t)) * len
    const point = path.getPointAtLength(dist)
    const ahead = path.getPointAtLength(Math.min(len, dist + 2))
    const angle = Math.atan2(ahead.y - point.y, ahead.x - point.x) * 180 / Math.PI
    cab.setAttribute("transform", `translate(${point.x} ${point.y}) rotate(${angle})`)
  }
  const writeFare = t => {
    if (!fare || !share) return
    fare.textContent = String(Math.round(420 * t))
    share.textContent = String(Math.round(210 * t))
  }

  const runCab = fromT => {
    stopCab()
    cabProgress = fromT
    placeCab(fromT)
    if (!motionAllowed() || fromT >= 1) {
      cabProgress = Math.max(fromT, cabProgress)
      return
    }
    const start = performance.now() - fromT * 1800
    const tick = now => {
      if (!motionAllowed()) return
      cabProgress = Math.min(1, (now - start) / 1800)
      placeCab(cabProgress)
      if (cabProgress < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  }

  const runFare = fromT => {
    stopFare()
    fareProgress = fromT
    writeFare(fromT)
    if (!motionAllowed() || fromT >= 1) return
    const start = performance.now() - fromT * 900
    const tick = now => {
      if (!motionAllowed()) return
      fareProgress = Math.min(1, (now - start) / 900)
      writeFare(fareProgress)
      if (fareProgress < 1) fareRaf = requestAnimationFrame(tick)
    }
    fareRaf = requestAnimationFrame(tick)
  }

  const applyPhase = phase => {
    setPhase(phase)
    if (phase === "share") runCab(cabProgress)
    if (phase === "save") runFare(fareProgress)
    if (phase === "complete") {
      storyDone = true
      frozenAt = 0
      showComplete()
    }
  }

  const playStory = () => {
    syncIdle()
    if (reduce.matches) {
      panel.removeAttribute("data-hero-motion")
      showComplete()
      return
    }
    panel.setAttribute("data-hero-motion", "")
    if (storyDone) {
      if (motionAllowed()) showComplete()
      return
    }
    if (!motionAllowed()) {
      freezeStory()
      return
    }
    if (!storyOrigin) storyOrigin = performance.now()
    if (frozenAt) {
      storyOrigin += performance.now() - frozenAt
      frozenAt = 0
    }
    const progressed = elapsed()
    let current = HERO_PHASES[0][0]
    for (const [phase, delay] of HERO_PHASES) {
      if (progressed >= delay) current = phase
    }
    if (progressed >= 5000 && current !== "complete") {
      const shareElapsed = Math.max(0, progressed - 5000)
      cabProgress = Math.min(1, shareElapsed / 1800)
    }
    if (progressed >= 7000 && current !== "complete") {
      const saveElapsed = Math.max(0, progressed - 7000)
      fareProgress = Math.min(1, saveElapsed / 900)
    }
    applyPhase(current)
    if (storyDone) return
    HERO_PHASES.forEach(([phase, delay]) => {
      if (delay <= progressed) return
      timers.push(setTimeout(() => {
        if (!motionAllowed()) {
          freezeStory()
          return
        }
        applyPhase(phase)
      }, delay - progressed))
    })
  }

  const syncPauseUi = () => {
    if (!pauseBtn) return
    pauseBtn.setAttribute("aria-pressed", String(paused))
    pauseBtn.textContent = paused ? "Play motion" : "Pause motion"
  }

  pauseBtn?.addEventListener("click", () => {
    paused = !paused
    syncPauseUi()
    if (paused) freezeStory()
    else playStory()
    syncIdle()
  }, { signal: ac.signal })

  const onReduce = () => {
    if (reduce.matches) {
      paused = false
      syncPauseUi()
    }
    playStory()
  }
  reduce.addEventListener("change", onReduce, { signal: ac.signal })
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) freezeStory()
    else if (!paused) playStory()
    syncIdle()
  }, { signal: ac.signal })

  const io = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting
    if (!onscreen) freezeStory()
    else if (!paused) playStory()
    syncIdle()
  })
  io.observe(panel)

  const onPointer = event => {
    if (!eco || reduce.matches || coarse.matches || paused) return
    const box = eco.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width - 0.5) * 8
    const y = ((event.clientY - box.top) / box.height - 0.5) * 6
    eco.style.setProperty("--hero-eco-parallax-x", `${x.toFixed(2)}px`)
    eco.style.setProperty("--hero-eco-parallax-y", `${y.toFixed(2)}px`)
  }
  const resetPointer = () => {
    eco?.style.setProperty("--hero-eco-parallax-x", "0px")
    eco?.style.setProperty("--hero-eco-parallax-y", "0px")
  }
  panel.addEventListener("pointermove", onPointer, { signal: ac.signal })
  panel.addEventListener("pointerleave", resetPointer, { signal: ac.signal })

  panel.setAttribute("data-hero-booting", "")
  panel.setAttribute("data-hero-ready", "")
  syncPauseUi()
  playStory()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => panel.removeAttribute("data-hero-booting"))
  })
  return () => {
    clearTimers()
    stopCab()
    stopFare()
    io.disconnect()
    ac.abort()
  }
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
