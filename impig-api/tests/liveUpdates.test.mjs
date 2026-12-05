import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { publishDataUpdate } from "../src/lib/liveUpdates.js";
import { authQueries, login, setEnv, startServer } from "./helpers/testServer.mjs";

setEnv({ AUTH_MODE: "token" });
let server;

before(async () => {
  const auth = authQueries("Cashier");
  server = await startServer((sql, params) => auth(sql, params) ?? []);
});

after(() => server.close());

test("authenticated clients receive live update events", async () => {
  const unauthorized = await fetch(`${server.base}/events`);
  assert.equal(unauthorized.status, 401);

  const loginResponse = await login(server.base);
  const { token } = await loginResponse.json();
  const response = await fetch(`${server.base}/events`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  try {
    const ready = await reader.read();
    assert.match(decoder.decode(ready.value), /event: ready/);

    publishDataUpdate();
    const update = await reader.read();
    assert.match(decoder.decode(update.value), /event: update/);
  } finally {
    await reader.cancel();
  }
});
