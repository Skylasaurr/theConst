import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { authQueries, login, setEnv, startServer } from "./helpers/testServer.mjs";

// AUTH_MODE=token is the fallback for sites where the web page and API are on different domains.
setEnv({ AUTH_MODE: "token" });
let server;
before(async () => {
  const auth = authQueries("Cashier");
  server = await startServer((sql, params) => auth(sql, params) ?? []);
});
after(() => server.close());

test("token mode: login returns a bearer token and sets no cookie", async () => {
  const res = await login(server.base);
  const body = await res.json();
  assert.ok(body.token);
  assert.equal(res.headers.getSetCookie().length, 0);
  const me = await fetch(`${server.base}/auth/me`, { headers: { Authorization: `Bearer ${body.token}` } });
  assert.equal(me.status, 200);
});
