import test from "node:test";
import assert from "node:assert/strict";
import { fromCents, moneyDiff, roundCents, toCents } from "../src/lib/money.js";
import { amount } from "../src/lib/validators.js";

test("accepts every valid two-decimal amount that naive float checks reject", () => {
  for (const v of [0.07, 1.15, 4.35, 19.99, 33.3, 100.1, 1234.56, "12.50"]) {
    assert.notEqual(toCents(v), null, `${v} should be valid`);
  }
  assert.equal(toCents(19.99), 1999);
  assert.equal(toCents(33.3), 3330);
});

test("rejects more than two decimals and non-numbers", () => {
  for (const v of [2.675, 1.005, "abc", "", null, undefined, NaN, Infinity, {}]) {
    assert.equal(toCents(v), null, `${String(v)} should be invalid`);
  }
});

test("amount() validator allows real prices and enforces bounds", () => {
  assert.equal(amount(19.99), 19.99);
  assert.equal(amount("33.30"), 33.3);
  assert.throws(() => amount(0), /positive amount/);
  assert.throws(() => amount(-5), /positive amount/);
  assert.throws(() => amount(100000000), /positive amount/);
  assert.throws(() => amount(1.005), /two decimals/);
});

test("cent arithmetic is exact where float subtraction is not", () => {
  assert.notEqual(100.1 - 99.9, 0.2); // 0.19999999999999574
  assert.equal(moneyDiff(100.1, 99.9), 0.2);
  assert.equal(roundCents(99.9), 9990);
  assert.equal(fromCents(4003), 40.03);
});
