export async function copyText(value: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Copy is unavailable")
  await navigator.clipboard.writeText(value)
}
