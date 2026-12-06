import { z } from "zod"
import { moneySchema } from "./schemas"

/** Syntax-only VPA check; does not verify bank ownership. */
export const vpaSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(256)
  .regex(
    /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/,
    "Enter a valid UPI ID (name@bank)",
  )

export const upiPayParamsSchema = z
  .object({
    vpa: vpaSchema,
    payeeName: z.string().trim().min(1).max(80),
    amountRupees: z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, "Amount must use up to two decimal places"),
    transactionNote: z.string().trim().min(1).max(80),
    transactionRef: z.string().trim().min(1).max(40),
  })
  .strict()

export type UpiPayParams = z.infer<typeof upiPayParamsSchema>

export const formatInrFromPaise = (paise: number): string => {
  moneySchema.parse(paise)
  const whole = Math.floor(paise / 100)
  const fraction = paise % 100
  if (!fraction) return String(whole)
  return `${whole}.${String(fraction).padStart(2, "0")}`
}

export const buildUpiPayUri = (params: UpiPayParams): string => {
  const input = upiPayParamsSchema.parse(params)
  const query = new URLSearchParams({
    pa: input.vpa,
    pn: input.payeeName,
    am: input.amountRupees,
    cu: "INR",
    tn: input.transactionNote,
    tr: input.transactionRef,
  })
  return `upi://pay?${query.toString()}`
}