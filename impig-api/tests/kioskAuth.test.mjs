import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import test from "node:test";
import { requireKioskAuth } from "../src/middleware/auth.js";

const originalSecret = process.env.JWT_SECRET;
const secret = "test-kiosk-auth-secret";
process.env.JWT_SECRET = secret;
test.after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

function authorize(token) {
  let error;
  let authorized = false;
  const req = { headers: { authorization: token ? `Bearer ${token}` : "" } };
  requireKioskAuth(req, {}, (value) => {
    if (value) error = value;
    else authorized = true;
  });
  return { error, authorized };
}

test("requires a bearer token for kiosk routes", () => {
  const result = authorize("");
  assert.equal(result.authorized, false);
  assert.equal(result.error.status, 401);
});

test("rejects regular user tokens for kiosk routes", () => {
  const token = jwt.sign({ userId: 1, role: "owner" }, secret);
  const result = authorize(token);
  assert.equal(result.authorized, false);
  assert.equal(result.error.status, 401);
});

test("accepts a kiosk-scoped token", () => {
  const token = jwt.sign({ scope: "attendance_kiosk" }, secret, { expiresIn: "1h" });
  assert.deepEqual(authorize(token), { error: undefined, authorized: true });
});
