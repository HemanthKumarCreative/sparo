export {
  bindInstall,
  captureInstallEvents,
  chromeHandoff,
  copyInstallLink,
  createInstallController,
  detectInstallPath,
  getInstallController,
  installCaptureScript,
  installHelp,
  installSheet,
} from "./pwa-install.js"

export type InstallPath = import("./pwa-install.js").InstallPath
export type InstallResult = import("./pwa-install.js").InstallResult
export type InstallState = import("./pwa-install.js").InstallState
