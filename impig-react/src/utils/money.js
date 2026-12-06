export const toCents = (n) => Math.round(Number(n) * 100);
export const roundMoney = (n) => toCents(n) / 100;


export const sumMoney = (items, pick = (item) => item) =>
  items.reduce((cents, item) => cents + toCents(pick(item)), 0) / 100;
