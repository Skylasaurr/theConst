import test from "node:test";
import assert from "node:assert/strict";
import { roundMoney, sumMoney, toCents } from "../src/utils/money.js";

test("sumMoney adds exactly where plain floats drift", () => {
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(sumMoney([0.1, 0.2]), 0.3);
  assert.equal(sumMoney([{ a: 19.99 }, { a: 33.3 }, { a: 0.07 }], (x) => x.a), 53.36);
  assert.equal(sumMoney([]), 0);
});

test("roundMoney and toCents round to centavos", () => {
  assert.equal(toCents(19.99), 1999);
  assert.equal(roundMoney(100.1 - 99.9), 0.2);
});
