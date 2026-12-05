// Money is added in whole centavos so totals never drift (0.1 + 0.2 !== 0.3 in floating point).
export const toCents = (n) => Math.round(Number(n) * 100);
export const roundMoney = (n) => toCents(n) / 100;

/** Exact sum of money values; `pick` selects the amount from each item. */
export const sumMoney = (items, pick = (item) => item) =>
  items.reduce((cents, item) => cents + toCents(pick(item)), 0) / 100;
