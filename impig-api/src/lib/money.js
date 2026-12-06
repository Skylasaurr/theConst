
const MAX_CENTS = 9_999_999_999;


export function toCents(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  return Math.abs(n * 100 - cents) < 0.001 ? cents : null;
}


export const roundCents = (n) => Math.round(Number(n) * 100);

export const fromCents = (cents) => cents / 100;


export const moneyDiff = (a, b) => fromCents(roundCents(a) - roundCents(b));

export { MAX_CENTS };
