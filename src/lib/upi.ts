import { buildUpiPayUri, formatInrFromPaise, type UpiPayParams } from "@costride/shared"

export { buildUpiPayUri, formatInrFromPaise }

export { copyText } from "./clipboard"

export const openUpiLink = (uri: string) => {
  window.location.assign(uri)
}

export const describeUpiAmount = (paise: number) =>
  `INR ${formatInrFromPaise(paise)}`

export const upiLinkLabel = (params: UpiPayParams) =>
  `${params.payeeName} · INR ${params.amountRupees}`
