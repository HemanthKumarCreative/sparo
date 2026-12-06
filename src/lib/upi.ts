import { buildUpiPayUri, formatInrFromPaise, type UpiPayParams } from "@costride/shared"

export { buildUpiPayUri, formatInrFromPaise }

export const copyText = async (value: string) => {
  if (!navigator.clipboard?.writeText) throw new Error("Copy is unavailable")
  await navigator.clipboard.writeText(value)
}

export const openUpiLink = (uri: string) => {
  window.location.assign(uri)
}

export const describeUpiAmount = (paise: number) =>
  `INR ${formatInrFromPaise(paise)}`

export const upiLinkLabel = (params: UpiPayParams) =>
  `${params.payeeName} · INR ${params.amountRupees}`