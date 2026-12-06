import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { authQueries, login, ORIGIN, setEnv, startServer } from "./helpers/testServer.mjs";

setEnv();

const products = new Map();
const lockOrder = [];
let forceStockUpdateMiss = false;
const reset = () => {
  products.clear();
  products.set(1, { product_id: 1, sku: "A", productName: "Pencil", quantityStock: 10, sellingPrice: 33.3, unitName: "pc" });
  products.set(2, { product_id: 2, sku: "B", productName: "Notebook", quantityStock: 2, sellingPrice: 19.99, unitName: "pc" });
  lockOrder.length = 0;
  forceStockUpdateMiss = false;
};

const auth = authQueries("Cashier");
let server, cookie;

before(async () => {
  server = await startServer((sql, params) => {
    const a = auth(sql, params); if (a) return a;
    if (sql.includes("FROM product p JOIN unit u") && sql.includes("FOR UPDATE")) { lockOrder.push(params[0]); const p = products.get(params[0]); return p ? [p] : []; }
    if (sql.startsWith("INSERT INTO business_transaction")) return { insertId: 7, affectedRows: 1 };
    if (sql.startsWith("UPDATE business_transaction")) return { affectedRows: 1 };
    if (sql.startsWith("UPDATE product SET quantityStock=quantityStock-?")) {
      const [qty, id] = params; const p = products.get(id);
      if (forceStockUpdateMiss || p.quantityStock < qty) return { affectedRows: 0 };
      p.quantityStock -= qty; return { affectedRows: 1 };
    }
    if (sql.includes("FROM cash_flow_category")) return [{ category_cat_id: 3 }];
    if (sql.startsWith("INSERT INTO")) return { insertId: 1, affectedRows: 1 };
    if (sql.includes("CONCAT(first_name")) return [{ name: "Ana Cruz" }];
    if (sql.includes("SELECT transaction_date FROM business_transaction")) return [{ transaction_date: "2026-12-05 10:30:00" }];
    return [];
  });
  const res = await login(server.base);
  cookie = res.headers.getSetCookie()[0].split(";")[0];
});
after(() => server.close());

const sell = (body) => fetch(`${server.base}/sales`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie, Origin: ORIGIN },
  body: JSON.stringify(body),
});
const line = (n, qty) => ({ productId: `p${n}`, qty });

test("change is exact in centavos (naive float math gives 0.19999999999999574)", async () => {
  reset();
  const res = await sell({ items: [line(1, 3)], method: "Cash", received: 100.1 });
  assert.equal(res.status, 201);
  const sale = await res.json();
  assert.equal(sale.total, 99.9);
  assert.equal(sale.payment.change, 0.2);
  assert.equal(products.get(1).quantityStock, 7);
});

test("accepts a price like 19.99 and totals it exactly", async () => {
  reset();
  const sale = await (await sell({ items: [line(2, 2)], method: "Cash", received: 50 })).json();
  assert.equal(sale.total, 39.98);
  assert.equal(sale.payment.change, 10.02);
});

test("insufficient stock is refused with 409 and nothing is deducted", async () => {
  reset();
  const res = await sell({ items: [line(1, 1), line(2, 5)], method: "Cash", received: 500 });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /Insufficient stock for Notebook/);
  assert.equal(products.get(1).quantityStock, 10);
  assert.equal(server.log.at(-1).sql, "ROLLBACK");
});

test("product rows are always locked in ascending id order (deadlock-safe)", async () => {
  reset();
  await sell({ items: [line(2, 1), line(1, 1)], method: "Cash", received: 100 });
  assert.deepEqual(lockOrder, [1, 2]);
});

test("a lost race at the stock UPDATE is caught and rolled back", async () => {
  reset();
  forceStockUpdateMiss = true;
  const res = await sell({ items: [line(1, 1)], method: "Cash", received: 100 });
  assert.equal(res.status, 409);
  assert.equal(server.log.at(-1).sql, "ROLLBACK");
});

test("rejects underpayment, bad method, and e-payment without a reference", async () => {
  reset();
  assert.equal((await sell({ items: [line(1, 1)], method: "Cash", received: 10 })).status, 400);
  assert.equal((await sell({ items: [line(1, 1)], method: "Barter", received: 100 })).status, 400);
  assert.equal((await sell({ items: [line(1, 1)], method: "GCash" })).status, 400);
  assert.equal((await sell({ items: [], method: "Cash", received: 10 })).status, 400);
  assert.equal(products.get(1).quantityStock, 10);
});

test("duplicate cart lines are merged before the stock check", async () => {
  reset();
  const res = await sell({ items: [line(2, 1), line(2, 2)], method: "Cash", received: 100 });
  assert.equal(res.status, 409);
});

test("a completed sale broadcasts a live update", async () => {
  reset();
  const stream = await fetch(`${server.base}/events`, { headers: { Cookie: cookie } });
  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  try {
    const ready = await reader.read();
    assert.match(decoder.decode(ready.value), /event: ready/);

    const sale = await sell({ items: [line(1, 1)], method: "Cash", received: 50 });
    assert.equal(sale.status, 201);

    const update = await reader.read();
    assert.match(decoder.decode(update.value), /event: update/);
  } finally {
    await reader.cancel();
  }
});

test("GCash sales need a 13-digit reference and store it as 0000 000 000000", async () => {
  reset();
  for (const bad of ["6028 871 88422", "6028 871 8842234", "6028 871 88422A", "abcdefghijklm"]) {
    assert.equal((await sell({ items: [line(1, 1)], method: "GCash", paymentReference: bad })).status, 400, bad);
  }
  const res = await sell({ items: [line(1, 1)], method: "GCash", paymentReference: "6028871884223" });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).payment.reference, "6028 871 884223");
});
