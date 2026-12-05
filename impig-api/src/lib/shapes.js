// Row -> API shape mappers and the SELECT statements they depend on.

export const employeeNo = (id) => `E-${String(id).padStart(3, "0")}`;
export const receiptNo = (n) => `R-${String(n).padStart(4, "0")}`;
export const joinName = (...parts) => parts.filter(Boolean).join(" ");

export const displayTime = (time) => {
  if (!time) return null;
  const [hour, minute] = String(time).split(":").map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return String(time);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
};

export const PRODUCT_SELECT =
  "SELECT p.product_id,p.sku,p.productName,p.productDescription,p.quantityStock,p.minStock,p.sellingPrice,c.categoryName,u.unitName FROM product p JOIN category c ON c.category_id=p.category_id JOIN unit u ON u.unit_id=p.unit_id WHERE p.isActive=1";

export const productShape = (r) => ({
  id: `p${r.product_id}`, sku: r.sku, name: r.productName, description: r.productDescription,
  cat: r.categoryName, unit: r.unitName, price: r.sellingPrice, stock: r.quantityStock, min: r.minStock,
});

export const EMPLOYEE_SELECT =
  "SELECT e.*,p.position_name,u.user_name,r.role_name FROM employee_info e JOIN `position` p ON p.position_id=e.position_id LEFT JOIN users u ON u.employee_id=e.employee_id AND u.account_status='Active' LEFT JOIN user_role r ON r.role_id=u.role_id";

export const employeeShape = (r) => ({
  id: `u${r.employee_id}`, no: employeeNo(r.employee_id),
  first: r.first_name, middle: r.middle_name ?? "", last: r.last_name,
  role: ({ Administrator: "owner", Cashier: "cashier", "Inventory Staff": "inventory" })[r.role_name] ?? "staff",
  pos: r.position_name, contact: r.contact_number ?? "", email: r.email_address ?? "",
  birthdate: r.birthdate, hired: r.date_hired, created: r.date_hired,
  username: r.user_name ?? "", status: r.employment_status,
});

// Cash-flow ledger rows visible to the signed-in user (owner: all, cashier: own, others: none).
// Callers append further conditions and bind [role, role, userId, ...].
export const CASH_FLOW_SELECT =
  "SELECT cf.cash_flow_id,cf.user_id,cf.transaction_id,bt.transaction_number,cf.amount,cf.transaction_date,cf.description,cf.payment_method,cc.category_name,cc.category_type FROM cash_flow cf JOIN cash_flow_category cc ON cc.category_cat_id=cf.category_cat_id LEFT JOIN business_transaction bt ON bt.transaction_id=cf.transaction_id WHERE (?='owner' OR (?='cashier' AND cf.user_id=?)) AND (cf.transaction_id IS NULL OR bt.voided_at IS NULL)";

export const cashFlowShape = (r) => ({
  id: r.cash_flow_id, date: r.transaction_date,
  category: ["Other income", "Other expense"].includes(r.category_name) ? "Other" : r.category_name,
  note: r.description ?? "", amount: r.amount, type: r.category_type,
  editable: !r.transaction_id,
  ...(r.transaction_id ? { saleId: receiptNo(r.transaction_number ?? r.transaction_id) } : {}),
});
