import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { authQueries, login, setEnv, startServer } from "./helpers/testServer.mjs";

setEnv();
let server, cookie;
before(async () => {
  const auth = authQueries("Cashier"); // user_id 5, employee_id 9: the two ids deliberately differ
  server = await startServer((sql, params) => {
    const a = auth(sql, params); if (a) return a;
    if (sql.includes("FROM employee_request r")) return [{ request_id: 11, requested_by: 5, request_type: "general", details: "Need tape", reason: "", payload: null, status: "pending", sent_at: "2026-12-01 09:00:00", decided_at: null, first_name: "Ana", middle_name: null, last_name: "Cruz" }];
    if (sql.startsWith("SELECT DATE_FORMAT(DATE_SUB")) return [{ since: "2026-09-06" }];
    return [];
  });
  cookie = (await login(server.base)).headers.getSetCookie()[0].split(";")[0];
});
after(() => server.close());

test("non-admin users still see their own requests (user id differs from employee id)", async () => {
  const body = await (await fetch(`${server.base}/bootstrap`, { headers: { Cookie: cookie } })).json();
  assert.equal(body.requests.length, 1);
  assert.equal(body.requests[0].id, "Q-11");
});

test("bootstrap is limited to a recent window and says so", async () => {
  const res = await fetch(`${server.base}/bootstrap`, { headers: { Cookie: cookie } });
  const body = await res.json();
  assert.deepEqual(body.window, { days: 90, since: "2026-09-06" });
  const sales = server.log.find((e) => e.sql?.includes("bt.transaction_type='Sale'") && e.sql.includes("ORDER BY"));
  assert.match(sales.sql, /INTERVAL \? DAY/);
  assert.equal(sales.params.at(-1), 90);
});

test("older cash-flow history is paged on demand", async () => {
  const res = await fetch(`${server.base}/cash-flow?before=2026-09-06`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { rows: [], hasMore: false });
  assert.equal((await fetch(`${server.base}/cash-flow?before=garbage`, { headers: { Cookie: cookie } })).status, 400);
});

test("the history cursor includes the id so a busy day can span pages", async () => {
  await fetch(`${server.base}/cash-flow?before=2026-09-06&beforeId=50`, { headers: { Cookie: cookie } });
  const query = server.log.at(-1);
  assert.match(query.sql, /cf\.transaction_date = \? AND cf\.cash_flow_id < \?/);
  assert.deepEqual(query.params.slice(3, 6), ["2026-09-06", "2026-09-06", 50]);
});
