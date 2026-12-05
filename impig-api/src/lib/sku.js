import { randomBytes } from "node:crypto";
import { HttpError } from "../errors.js";

/** Generates an unused SKU. `db` is a pool or a transaction connection. */
export async function createSku(db) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const sku = `NEW${randomBytes(6).toString("hex").toUpperCase()}`;
    const [[existing]] = await db.query("SELECT product_id FROM product WHERE sku=? LIMIT 1", [sku]);
    if (!existing) return sku;
  }
  throw new HttpError(500, "Could not generate an unused product SKU.");
}
