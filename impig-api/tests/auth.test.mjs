import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { authQueries, login, ORIGIN, setEnv, startServer } from "./helpers/testServer.mjs";

setEnv();
let server;
before(async () => {
  const auth = authQueries("Cashier");
  server = await startServer((sql, params) => auth(sql, params) ?? []);
});
after(() => server.close());

const cookieOf = (res) => res.headers.getSetCookie()[0];

test("cookie mode: login sets an httpOnly session cookie and returns no token", async () => {
  const res = await login(server.base);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.token, undefined);
  assert.equal(body.user.role, "cashier");
  const set = cookieOf(res);
  assert.match(set, /^impig_session=/);
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=Lax/i);
  assert.match(set, /Path=\/api/);
});

test("cookie authenticates reads (GET /auth/me)", async () => {
  const cookie = cookieOf(await login(server.base)).split(";")[0];
  const me = await fetch(`${server.base}/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).name, "Ana Cruz");
});

test("CSRF: cookie-authenticated writes need an allowed Origin", async () => {
  const cookie = cookieOf(await login(server.base)).split(";")[0];
  const post = (origin) => fetch(`${server.base}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie, ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify({ text: "x", type: "general" }),
  });
  assert.equal((await post(undefined)).status, 403);
  assert.equal((await post("https://evil.example")).status, 403);
  assert.notEqual((await post(ORIGIN)).status, 403);
});

test("logout clears the cookie", async () => {
  const res = await fetch(`${server.base}/auth/logout`, { method: "POST" });
  assert.equal(res.status, 200);
  assert.match(cookieOf(res), /impig_session=;/);
});

test("unauthenticated requests are refused", async () => {
  assert.equal((await fetch(`${server.base}/bootstrap`)).status, 401);
  assert.equal((await fetch(`${server.base}/auth/me`)).status, 401);
});

test("wrong password is rejected without setting a cookie", async () => {
  const res = await login(server.base, { username: "cashier1", password: "nope" });
  assert.equal(res.status, 401);
  assert.equal(res.headers.getSetCookie().length, 0);
});

test("roles are enforced on the server (cashier cannot add products or employees)", async () => {
  const cookie = cookieOf(await login(server.base)).split(";")[0];
  for (const path of ["/products", "/employees", "/categories"]) {
    const res = await fetch(`${server.base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie, Origin: ORIGIN }, body: "{}" });
    assert.equal(res.status, 403, path);
  }
});

test("a deactivated account is locked out even with a valid cookie", async () => {
  const cookie = cookieOf(await login(server.base)).split(";")[0];
  const { pool } = await import("../src/db.js");
  const original = pool.query;
  pool.query = async (sql, params) => sql.includes("SELECT u.account_status,r.role_name") ? [[{ account_status: "Inactive", role_name: "Cashier" }]] : original(sql, params);
  const res = await fetch(`${server.base}/bootstrap`, { headers: { Cookie: cookie } });
  pool.query = original;
  assert.equal(res.status, 401);
});
