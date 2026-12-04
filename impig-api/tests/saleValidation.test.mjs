import test from "node:test";
import assert from "node:assert/strict";
import { aggregateSaleQuantities } from "../src/services/saleValidation.js";

const productId = (value) => Number(String(value).replace(/^p/, ""));

test("aggregates duplicate product lines without accepting client price fields", () => {
  const result = aggregateSaleQuantities([
    { productId: "p12", qty: 2, price: 0.01 },
    { productId: "p12", qty: 3, price: 999999 },
    { productId: "p7", qty: 1, price: 0 },
  ], productId);
  assert.deepEqual([...result.entries()], [[12, 5], [7, 1]]);
});

test("rejects fractional, zero, negative, and unsafe quantities", () => {
  for (const qty of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => aggregateSaleQuantities([{ productId: "p1", qty }], productId));
  }
});

test("rejects aggregate quantity overflow across repeated lines", () => {
  assert.throws(
    () => aggregateSaleQuantities([
      { productId: "p1", qty: Number.MAX_SAFE_INTEGER },
      { productId: "p1", qty: 1 },
    ], productId),
    /too large/,
  );
});
