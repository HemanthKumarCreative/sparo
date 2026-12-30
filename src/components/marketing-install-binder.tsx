"use client"

import { useEffect } from "react"
import { bindInstall } from "../lib/pwa-install.js"

export function MarketingInstallBinder() {
  useEffect(() => bindInstall(document.querySelector(".install-callout")), [])
  return null
}
