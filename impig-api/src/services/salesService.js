import { HttpError } from "../errors.js";
import { MAX_CENTS, fromCents, roundCents } from "../lib/money.js";
import { amount, getProductId, text } from "../lib/validators.js";
import { receiptNo } from "../lib/shapes.js";
import { aggregateSaleQuantities } from "./saleValidation.js";

const METHODS = ["Cash", "GCash", "Other E-Payment"];

const normalizeGcashReference = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!/^\d{13}$/.test(digits)) throw new HttpError(400, "GCash reference number must contain exactly 13 digits.");
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
};


export function parseSaleRequest(body = {}) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 100) throw new HttpError(400, "Add between 1 and 100 sale items.");

  const method = body.method;
  if (!METHODS.includes(method)) throw new HttpError(400, "Payment method is invalid.");

  let paymentReference = String(body.paymentReference ?? "").trim().slice(0, 100);
  if (method !== "Cash" && !paymentReference) throw new HttpError(400, "Payment reference is required.");
  if (method === "GCash") paymentReference = normalizeGcashReference(paymentReference);
  const otherPaymentName = method === "Other E-Payment" ? text(body.otherPaymentName, "Payment method name", 100) : null;

  let quantities;
  try {
    quantities = aggregateSaleQuantities(items, getProductId);
  } catch (error) {
    throw error instanceof HttpError ? error : new HttpError(400, error.message);
  }
  const lines = [...quantities].sort(([a], [b]) => a - b).map(([id, qty]) => ({ id, qty }));

  const received = method === "Cash" ? amount(body.received, "Cash received") : null;
  return { lines, method, paymentReference, otherPaymentName, received };
}

const remarksFor = ({ method, paymentReference, otherPaymentName }) =>
  method === "Cash"
    ? "Payment: Cash"
    : method === "GCash"
      ? `Payment: GCash; Reference: ${paymentReference}`
      : `Payment: Other E-Payment; Reference: ${paymentReference}; OtherMethod: ${otherPaymentName}`;


export async function createSale(conn, user, request) {
  const { lines, method, paymentReference, otherPaymentName } = request;

  let totalCents = 0;
  const priced = [];
  for (const { id, qty } of lines) {
    const [[p]] = await conn.query(
      "SELECT p.product_id,p.sku,p.productName,p.quantityStock,p.sellingPrice,u.unitName FROM product p JOIN unit u ON u.unit_id=p.unit_id WHERE p.product_id=? AND p.isActive=1 FOR UPDATE",
      [id],
    );
    if (!p) throw new HttpError(404, "A sale product is no longer available.");
    if (p.quantityStock < qty) throw new HttpError(409, `Insufficient stock for ${p.productName}.`);
    const subtotalCents = roundCents(p.sellingPrice) * qty;
    totalCents += subtotalCents;
    if (!Number.isSafeInteger(totalCents) || totalCents > MAX_CENTS)
      throw new HttpError(400, "Sale total exceeds the supported limit.");
    priced.push({ id, qty, p, price: Number(p.sellingPrice), subtotal: fromCents(subtotalCents) });
  }

  const receivedCents = method === "Cash" ? roundCents(request.received) : totalCents;
  if (receivedCents < totalCents) throw new HttpError(400, "Cash received is less than the sale total.");
  const total = fromCents(totalCents);
  const received = fromCents(receivedCents);
  const change = fromCents(receivedCents - totalCents);

  const [bt] = await conn.query(
    "INSERT INTO business_transaction (transaction_number,transaction_type,user_id,total_amount,payment_status,amount_received,change_amount,remarks,payment_reference,payment_method_name) VALUES (NULL,'Sale',?,?,'Paid',?,?,?,?,?)",
    [user.userId, total, received, change, remarksFor(request), method === "Cash" ? null : paymentReference, otherPaymentName],
  );
  const no = bt.insertId;
  await conn.query("UPDATE business_transaction SET transaction_number=? WHERE transaction_id=?", [no, bt.insertId]);

  for (const line of priced) {
    const [updated] = await conn.query(
      "UPDATE product SET quantityStock=quantityStock-? WHERE product_id=? AND quantityStock>=?",
      [line.qty, line.id, line.qty],
    );
    if (!updated.affectedRows) throw new HttpError(409, `Insufficient stock for ${line.p.productName}.`);
    await conn.query(
      "INSERT INTO order_details (transaction_id,product_id,quantity,unit_price,subtotal) VALUES (?,?,?,?,?)",
      [bt.insertId, line.id, line.qty, line.price, line.subtotal],
    );
  }

  const [[cashCategory]] = await conn.query(
    "SELECT category_cat_id FROM cash_flow_category WHERE category_name='Sales' AND category_type='Cash in' LIMIT 1",
  );
  if (cashCategory)
    await conn.query(
      "INSERT INTO cash_flow (transaction_id,user_id,category_cat_id,amount,payment_method,transaction_date,description) VALUES (?,?,?,?,?,CURRENT_DATE(),?)",
      [bt.insertId, user.userId, cashCategory.category_cat_id, total, method, `POS sale ${receiptNo(no)}`],
    );

  const [[cashier]] = await conn.query(
    "SELECT CONCAT(first_name,' ',last_name) AS name FROM employee_info WHERE employee_id=?",
    [user.employeeId],
  );
  const [[stamp]] = await conn.query("SELECT transaction_date FROM business_transaction WHERE transaction_id=?", [bt.insertId]);
  const createdAt = stamp.transaction_date;

  return {
    id: receiptNo(no),
    date: String(createdAt).slice(0, 10),
    createdAt,
    cashier: cashier.name,
    items: priced.map(({ id, qty, p, price }) => ({ productId: `p${id}`, sku: p.sku, name: p.productName, unit: p.unitName, price, qty })),
    subtotal: total,
    total,
    payment: { method, received, change, reference: paymentReference, otherMethod: otherPaymentName ?? "" },
    status: "paid",
  };
}
