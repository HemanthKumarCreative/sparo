export {
  bindInstall,
  detectInstallPath,
  installHelp,
} from "./pwa-install.js"

export type InstallPath =
  | "ios-safari"
  | "ios-other"
  | "in-app"
  | "desktop-safari"
  | "chromium"
  | "unsupported"
