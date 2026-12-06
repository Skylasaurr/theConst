import test from "node:test";
import assert from "node:assert/strict";
import { displayReference, formatGcashRef, isGcashRefComplete } from "../src/utils/format.js";

test("formatGcashRef keeps digits only and groups them 4-3-6", () => {
  assert.equal(formatGcashRef("6"), "6");
  assert.equal(formatGcashRef("60288"), "6028 8");
  assert.equal(formatGcashRef("6028871"), "6028 871");
  assert.equal(formatGcashRef("60288718"), "6028 871 8");
  assert.equal(formatGcashRef("6028871884223"), "6028 871 884223");
  assert.equal(formatGcashRef("60a28-871 884223"), "6028 871 884223");
  assert.equal(formatGcashRef("abc"), "");
  assert.equal(formatGcashRef("60288718842239999"), "6028 871 884223");
});

test("isGcashRefComplete needs exactly 13 digits", () => {
  assert.equal(isGcashRefComplete("6028 871 884223"), true);
  assert.equal(isGcashRefComplete("6028 871 88422"), false);
});

test("displayReference formats GCash only, and leaves legacy/other values alone", () => {
  assert.equal(displayReference("GCash", "6028871884223"), "6028 871 884223");
  assert.equal(displayReference("GCash", "OLD-REF-1"), "OLD-REF-1");
  assert.equal(displayReference("Other E-Payment", "6028871884223"), "6028871884223");
});
