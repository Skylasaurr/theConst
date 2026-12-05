// Boots the real Express app on a random port with the database pool replaced by a scripted fake.
import bcrypt from "bcryptjs";

export const ORIGIN = "https://app.example.test";

export function setEnv(extra = {}) {
  Object.assign(process.env, {
    JWT_SECRET: "test-secret-test-secret-test-secret",
    CLIENT_ORIGIN: ORIGIN,
    NODE_ENV: "test",
    AUTH_MODE: "cookie",
    ...extra,
  });
}

/**
 * Replaces pool.query / pool.getConnection. `handler(sql, params)` returns the ROWS for a query
 * (or { affectedRows, insertId } for writes). Every statement is recorded in `log`.
 */
export async function startServer(handler) {
  const { pool } = await import("../../src/db.js");
  const { createApp } = await import("../../src/app.js");
  const log = [];
  const run = async (sql, params = []) => {
    log.push({ sql, params });
    const result = await handler(sql, params);
    return [result ?? [], undefined];
  };
  pool.query = run;
  const conn = { query: run, beginTransaction: async () => log.push({ sql: "BEGIN" }), commit: async () => log.push({ sql: "COMMIT" }), rollback: async () => log.push({ sql: "ROLLBACK" }), release() {} };
  pool.getConnection = async () => conn;

  const server = await new Promise((resolve) => {
    const s = createApp().listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return { base, log, close: () => new Promise((r) => server.close(r)) };
}

export const passwordHash = (plain) => bcrypt.hashSync(plain, 4);

export const userRow = (over = {}) => ({
  user_id: 5, employee_id: 9, user_name: "cashier1", password_hash: passwordHash("secret-pass"),
  account_status: "Active", role_name: "Cashier", first_name: "Ana", last_name: "Cruz",
  contact_number: null, position_name: "Cashier", ...over,
});

export async function login(base, body = { username: "cashier1", password: "secret-pass" }) {
  return fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

/** Handler pieces shared by tests: login lookup + per-request account check. */
export const authQueries = (role_name = "Cashier") => (sql) => {
  if (sql.includes("FROM users u") && sql.includes("WHERE u.user_name")) return [userRow({ role_name })];
  if (sql.includes("FROM users u") && sql.includes("WHERE u.user_id")) return [userRow({ role_name })];
  if (sql.includes("SELECT u.account_status,r.role_name")) return [{ account_status: "Active", role_name }];
  return undefined;
};
