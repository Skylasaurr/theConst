import "dotenv/config";
import fs from "fs";
import bcrypt from "bcryptjs";
import { pool, withTransaction } from "../../src/db.js";

const seedPassword = process.env.SEED_PASSWORD;
if (!seedPassword || seedPassword.length < 10) {
  throw new Error("Set SEED_PASSWORD to a strong value (at least 10 characters) before seeding.");
}

const products = JSON.parse(
  fs.readFileSync(new URL("../products.json", import.meta.url), "utf8"),
);

const employees = [
  {
    first: "Patricia",
    last: "Bonto",
    position: "Administrator",
    contact: "0917 000 0001",
    email: "patricia.bonto@impig.example",
    birth: "1985-03-14",
    hired: "2023-01-09",
    account: { username: "pbonto", role: "Administrator" },
  },
  {
    first: "Justine",
    last: "Oriola",
    position: "Cashier",
    contact: "0917 000 0002",
    email: "justine.oriola@impig.example",
    birth: "1999-07-21",
    hired: "2024-02-12",
    account: { username: "joriola", role: "Cashier" },
  },
  {
    first: "Darren Jake",
    last: "Payoran",
    position: "Inventory staff",
    contact: "0917 000 0003",
    email: "darren.payoran@impig.example",
    birth: "2000-11-02",
    hired: "2024-05-20",
    account: { username: "dpayoran", role: "Inventory Staff" },
  },
  {
    first: "Christian Angelo",
    last: "Basbas",
    position: "Sales helper",
    contact: "0917 000 0004",
    email: "christian.basbas@impig.example",
    birth: "2001-01-30",
    hired: "2025-03-03",
  },
  {
    first: "Christine Joy",
    last: "San Pablo",
    position: "Delivery helper",
    contact: "0917 000 0005",
    email: "christine.sanpablo@impig.example",
    birth: "2000-09-18",
    hired: "2025-06-16",
  },
];

const lookup = async (table, idColumn, nameColumn) => {
  const [rows] = await pool.query(
    `SELECT ${idColumn} AS id, ${nameColumn} AS name FROM ${table}`,
  );
  return Object.fromEntries(rows.map((r) => [r.name, r.id]));
};

try {
const [[counts]] = await pool.query(
  "SELECT (SELECT COUNT(*) FROM employee_info) AS employees, (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM product) AS products",
);
if (counts.employees > 0 || counts.users > 0 || counts.products > 0) {
  console.log("Database already contains employee, account, or product data. Nothing was changed.");
  process.exitCode = 0;
} else {

const positions = await lookup("`position`", "position_id", "position_name");
const roles = await lookup("user_role", "role_id", "role_name");
const categories = await lookup("category", "category_id", "categoryName");
const units = await lookup("unit", "unit_id", "unitName");
if (employees.some((e) => !positions[e.position] || (e.account && !roles[e.account.role])))
  throw new Error("A required position or login role is missing; no data was seeded.");
const skuCount = {};
let clamped = 0;
const rows = products.map((p) => {
  if (!categories[p.cat] || !units[p.unit])
    throw new Error("Unknown category or unit for " + p.name);
  if (p.stock < 0) clamped++;
  skuCount[p.sku] = (skuCount[p.sku] ?? 0) + 1;
  return [
    p.sku,
    p.name,
    categories[p.cat],
    units[p.unit],
    Math.max(0, p.stock),
    p.min,
    0,
    p.price,
  ];
});

await withTransaction(async (conn) => {
  for (const e of employees) {
    const [result] = await conn.query(
      "INSERT INTO employee_info (first_name, middle_name, last_name, position_id, contact_number, email_address, birthdate, date_hired) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        e.first,
        "",
        e.last,
        positions[e.position],
        e.contact,
        e.email,
        e.birth,
        e.hired,
      ],
    );
    if (e.account) {
      const passwordHash = await bcrypt.hash(seedPassword, 10);
      await conn.query(
        "INSERT INTO users (employee_id, user_name, password_hash, role_id) VALUES (?, ?, ?, ?)",
        [result.insertId, e.account.username, passwordHash, roles[e.account.role]],
      );
    }
  }
  await conn.query(
    "INSERT INTO product (sku, productName, category_id, unit_id, quantityStock, minStock, purchasePrice, sellingPrice) VALUES ?",
    [rows],
  );
});

const duplicates = Object.entries(skuCount)
  .filter(([, count]) => count > 1)
  .map(([sku]) => sku);
console.log(
  `Imported ${employees.length} employees and ${rows.length} products.`,
);
console.log(
  `Negative stock set to 0: ${clamped}. Duplicate SKUs to review: ${duplicates.join(", ")}`,
);
}
} finally {
  await pool.end();
}
