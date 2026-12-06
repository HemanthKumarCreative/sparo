import { z } from "zod";
import { moneySchema, riderIdSchema } from "./schemas";

const partySchema = z.object({
  id: riderIdSchema,
  soloDistanceM: z.number().int().positive().max(1_000_000),
  passengers: z.number().int().min(1).max(2),
});
const chargeSchema = z.object({
  id: z.string().min(1),
  amountPaise: moneySchema,
  eligible: z
    .array(
      z.object({
        id: riderIdSchema,
        passengers: z.number().int().min(1).max(2),
      }),
    )
    .min(1),
});
const fareSchema = z.object({
  totalPaise: moneySchema,
  parties: z.array(partySchema).min(1).max(3),
  charges: z.array(chargeSchema).max(50),
});
export type FareInput = z.infer<typeof fareSchema>;

/** Integer largest-remainder allocation; identifiers make ties independent of input order. */
export function allocate(
  amount: number,
  weights: ReadonlyArray<{ id: string; weight: number }>,
): Record<string, number> {
  moneySchema.parse(amount);
  if (
    !weights.length ||
    new Set(weights.map((v) => v.id)).size !== weights.length
  )
    throw new Error("Weights require unique participants");
  for (const v of weights)
    if (!v.id || !Number.isSafeInteger(v.weight) || v.weight <= 0)
      throw new Error("Invalid weight");
  const denominator = weights.reduce((sum, v) => sum + BigInt(v.weight), 0n);
  const rows = weights.map((v) => ({
    id: v.id,
    value: Number((BigInt(amount) * BigInt(v.weight)) / denominator),
    remainder: (BigInt(amount) * BigInt(v.weight)) % denominator,
  }));
  rows.sort((a, b) =>
    a.remainder === b.remainder
      ? a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : 0
      : a.remainder > b.remainder
        ? -1
        : 1,
  );
  const remaining = amount - rows.reduce((sum, v) => sum + v.value, 0);
  for (let i = 0; i < remaining; i++) rows[i]!.value++;
  return Object.fromEntries(rows.map((v) => [v.id, v.value]));
}

export function splitFare(input: FareInput) {
  const { totalPaise, parties, charges } = fareSchema.parse(input);
  const ids = new Map(parties.map((p) => [p.id, p]));
  if (
    ids.size !== parties.length ||
    new Set(charges.map((c) => c.id)).size !== charges.length
  )
    throw new Error("Duplicate party or charge");
  const fixedTotal = charges.reduce((sum, c) => sum + c.amountPaise, 0);
  if (fixedTotal > totalPaise)
    throw new Error("Included fixed charges exceed all-in fare");
  const base = allocate(
    totalPaise - fixedTotal,
    parties.map((p) => ({ id: p.id, weight: p.soloDistanceM * p.passengers })),
  );
  const fixed: Record<string, number> = Object.fromEntries(
    parties.map((p) => [p.id, 0]),
  );
  for (const c of charges) {
    for (const e of c.eligible)
      if (!ids.has(e.id) || e.passengers > ids.get(e.id)!.passengers)
        throw new Error("Invalid charge eligibility");
    const shares = allocate(
      c.amountPaise,
      c.eligible.map((e) => ({ id: e.id, weight: e.passengers })),
    );
    for (const [id, share] of Object.entries(shares))
      fixed[id] = fixed[id]! + share;
  }
  return parties.map((p) => ({
    id: p.id,
    basePaise: base[p.id]!,
    fixedPaise: fixed[p.id]!,
    totalPaise: base[p.id]! + fixed[p.id]!,
  }));
}

export function parseRupees(value: string): number {
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value))
    throw new Error("Enter rupees with at most two decimal places");
  const [whole, fraction = ""] = value.split(".");
  const result = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  return moneySchema.parse(Number(result));
}
