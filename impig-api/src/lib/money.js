// Money is handled as integer centavos so floating-point error can never change a total.
// Example: 19.99 * 100 === 1998.9999999999998, so naive checks reject valid prices.

const MAX_CENTS = 9_999_999_999; // PHP 99,999,999.99

/** Whole centavos for a user-supplied amount, or null if it is not a number with at most 2 decimals. */
export function toCents(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  // A genuine third decimal is off by >= 0.5 cent; float noise is ~1e-9.
  return Math.abs(n * 100 - cents) < 0.001 ? cents : null;
}

/** Whole centavos for a trusted number that already has two decimals (e.g. a DECIMAL(10,2) column). */
export const roundCents = (n) => Math.round(Number(n) * 100);

export const fromCents = (cents) => cents / 100;

/** Exact a - b for two-decimal amounts. */
export const moneyDiff = (a, b) => fromCents(roundCents(a) - roundCents(b));

export { MAX_CENTS };
