import { Router } from "express";
import { pool } from "../db.js";
import { route } from "../errors.js";
import { CASH_FLOW_SELECT, EMPLOYEE_SELECT, PRODUCT_SELECT, cashFlowShape, displayTime, employeeShape, joinName, productShape, receiptNo } from "../lib/shapes.js";

const router = Router();

// Sales, cash flow and requests are sent for this many recent days only; older history is paged on demand.
export const BOOTSTRAP_DAYS = 90;

router.get("/bootstrap", route(async (req, res) => {
  const days = BOOTSTRAP_DAYS;
  const [[products], [categories], [employees], [attendance], [requests], [cashFlow], [sales], [positions], [dayCategories], [dayClassifications], [[window]]] = await Promise.all([
    pool.query(`${PRODUCT_SELECT} ORDER BY p.product_id`),
    pool.query("SELECT category_id AS id,categoryName AS name,categoryIcon AS icon FROM category ORDER BY categoryName"),
    pool.query(`${EMPLOYEE_SELECT} WHERE e.employment_status='Active' AND ?='owner' ORDER BY e.employee_id`, [req.user.role]),
    pool.query("SELECT a.employee_id,a.session,a.time_in,a.time_out FROM attendance a WHERE a.attendance_date=CURRENT_DATE() AND ?='owner'", [req.user.role]),
    pool.query("SELECT r.*,e.first_name,e.middle_name,e.last_name FROM employee_request r JOIN users ru ON ru.user_id=r.requested_by JOIN employee_info e ON e.employee_id=ru.employee_id WHERE (?='owner' OR r.requested_by=?) AND (r.status IN ('pending','appeal_pending') OR r.sent_at >= DATE_SUB(CURRENT_DATE(), INTERVAL ? DAY)) ORDER BY r.sent_at DESC", [req.user.role, req.user.userId, days]),
    pool.query(`${CASH_FLOW_SELECT} AND cf.transaction_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ? DAY) ORDER BY cf.transaction_date DESC,cf.cash_flow_id DESC`, [req.user.role, req.user.role, req.user.userId, days]),
    pool.query("SELECT bt.transaction_id,bt.transaction_number,bt.transaction_date,bt.total_amount,bt.payment_status,bt.amount_received,bt.change_amount,bt.voided_at,bt.remarks,bt.payment_reference,bt.payment_method_name,e.first_name,e.last_name,bt.user_id FROM business_transaction bt JOIN users u ON u.user_id=bt.user_id JOIN employee_info e ON e.employee_id=u.employee_id WHERE bt.transaction_type='Sale' AND (?='owner' OR (?='cashier' AND bt.user_id=?)) AND bt.transaction_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ? DAY) ORDER BY bt.transaction_date DESC", [req.user.role, req.user.role, req.user.userId, days]),
    pool.query("SELECT position_id AS id,position_name AS name FROM `position` ORDER BY position_name"),
    pool.query("SELECT category_id AS id,category_name AS name FROM day_categories ORDER BY category_id"),
    pool.query("SELECT c.classification_date,c.category_id,d.category_name,c.description FROM calendar_day_classifications c JOIN day_categories d ON d.category_id=c.category_id ORDER BY c.classification_date"),
    pool.query("SELECT DATE_FORMAT(DATE_SUB(CURRENT_DATE(), INTERVAL ? DAY),'%Y-%m-%d') AS since", [days]),
  ]);
  const detailIds = sales.map((r) => r.transaction_id);
  let detailRows = [];
  if (detailIds.length) [detailRows] = await pool.query(`SELECT od.transaction_id,od.quantity,od.unit_price,od.subtotal,p.product_id,p.sku,p.productName,u.unitName FROM order_details od JOIN product p ON p.product_id=od.product_id JOIN unit u ON u.unit_id=p.unit_id WHERE od.transaction_id IN (?)`, [detailIds]);
  const details = new Map();
  for (const r of detailRows) {
    const items = details.get(r.transaction_id) ?? [];
    items.push({ productId: `p${r.product_id}`, sku: r.sku, name: r.productName, unit: r.unitName, price: r.unit_price, qty: r.quantity });
    details.set(r.transaction_id, items);
  }
  const role = req.user.role;
  const userRows = role === "owner" ? employees : [];
  const attendanceMap = {};
  if (role === "owner")
    for (const r of attendance)
      (attendanceMap[`u${r.employee_id}`] ??= {})[r.session.toLowerCase()] = { timeIn: displayTime(r.time_in), timeOut: displayTime(r.time_out) };
  const requestRows = requests.map((r) => ({
    id: `Q-${r.request_id}`, by: joinName(r.first_name, r.middle_name, r.last_name),
    text: r.details, reason: r.reason ?? "", type: r.request_type, payload: typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload,
    status: r.status, sentAt: r.sent_at, decidedAt: r.decided_at,
    appealReason: r.appeal_reason ?? "", appealAt: r.appeal_at ?? null,
    decisionReason: r.decision_reason ?? "",
  }));
  const transactionRows = role === "inventory" ? [] : cashFlow.map(cashFlowShape);
  const saleRows = sales.filter((r) => role === "owner" || (role === "cashier" && r.user_id === req.user.userId)).map((r) => {
    const total = Number(r.total_amount);
    const no = r.transaction_number ?? r.transaction_id;
    const remarks = String(r.remarks ?? "");
    const methodMatch = remarks.match(/^Payment:\s*([^;]+)/);
    const referenceMatch = remarks.match(/Reference:\s*([^;]+)/);
    const otherMethodMatch = remarks.match(/OtherMethod:\s*([^;]+)/);
    const method = methodMatch?.[1]?.trim() ?? "Cash";
    return {
      id: receiptNo(no), date: String(r.transaction_date).slice(0, 10),
      createdAt: r.transaction_date, cashier: `${r.first_name} ${r.last_name}`,
      items: details.get(r.transaction_id) ?? [], subtotal: total, total,
      payment: {
        method,
        received: Number(r.amount_received),
        change: Number(r.change_amount),
        reference: r.payment_reference ?? referenceMatch?.[1]?.trim() ?? "",
        otherMethod: r.payment_method_name ?? otherMethodMatch?.[1]?.trim() ?? "",
      },
      status: r.voided_at || r.payment_status === "Voided" ? "voided" : "paid",
    };
  });
  res.json({
    products: products.map(productShape), categories, positions: positions.map((r)=>({id:r.id,name:r.name})), employees: userRows.map(employeeShape),
    dayCategories, dayClassifications: dayClassifications.map((r)=>({date:String(r.classification_date).slice(0,10),categoryId:r.category_id,category:r.category_name,description:r.description??""})),
    attendance: attendanceMap, requests: requestRows, transactions: transactionRows, sales: saleRows,
    window: { days, since: window.since },
  });
}));

export default router;
