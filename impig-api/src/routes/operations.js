import { Router } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { pool, withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { requireAuth, requireKioskAuth, requireRole } from "../middleware/auth.js";
import { aggregateSaleQuantities } from "../services/saleValidation.js";
import { attendanceSessionAt, validateClockIn } from "../services/attendanceValidation.js";

const router = Router();
const owner = requireRole("owner");
const inventory = requireRole("owner", "inventory");
const attendanceKioskLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const kioskPinLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});
const positiveInt = (value, label = "ID") => {
  const n = Number(String(value).replace(/^[p u]/i, ""));
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `${label} is invalid.`);
  return n;
};
const text = (value, label, max = 100) => {
  const result = String(value ?? "").trim();
  if (!result || result.length > max) throw new HttpError(400, `${label} is required (maximum ${max} characters).`);
  return result;
};
const amount = (value, label = "Amount") => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 99999999.99 || Math.round(n * 100) !== n * 100) throw new HttpError(400, `${label} must be a positive amount with at most two decimals.`);
  return n;
};
const productShape = (r) => ({ id: `p${r.product_id}`, sku: r.sku, name: r.productName, description: r.productDescription, cat: r.categoryName, unit: r.unitName, price: r.sellingPrice, stock: r.quantityStock, min: r.minStock });
const PRODUCT_SELECT = "SELECT p.product_id,p.sku,p.productName,p.productDescription,p.quantityStock,p.minStock,p.sellingPrice,c.categoryName,u.unitName FROM product p JOIN category c ON c.category_id=p.category_id JOIN unit u ON u.unit_id=p.unit_id WHERE p.isActive=1";
const employeeShape = (r) => ({
  id: `u${r.employee_id}`, no: `E-${String(r.employee_id).padStart(3, "0")}`,
  first: r.first_name, middle: r.middle_name ?? "", last: r.last_name,
  role: ({ Administrator: "owner", Cashier: "cashier", "Inventory Staff": "inventory" })[r.role_name] ?? "staff",
  pos: r.position_name, contact: r.contact_number ?? "", email: r.email_address ?? "",
  birthdate: r.birthdate, hired: r.date_hired, created: r.date_hired,
  username: r.user_name ?? "", status: r.employment_status,
});
const displayTime = (time) => {
  if (!time) return null;
  const [hour, minute] = String(time).split(":").map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return String(time);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
};
const EMPLOYEE_SELECT = "SELECT e.*,p.position_name,u.user_name,r.role_name FROM employee_info e JOIN `position` p ON p.position_id=e.position_id LEFT JOIN users u ON u.employee_id=e.employee_id AND u.account_status='Active' LEFT JOIN user_role r ON r.role_id=u.role_id";
const dateOnly = (value) => {
  const s = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, "Date must use YYYY-MM-DD.");
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s)
    throw new HttpError(400, "Date must use YYYY-MM-DD.");
  return s;
};
const getProductId = (id) => positiveInt(id, "Product ID");
const createSku = async (connection) => {
  for (let attempt=0;attempt<5;attempt++) {
    const sku=`NEW${randomBytes(6).toString("hex").toUpperCase()}`;
    const [[existing]]=await connection.query("SELECT product_id FROM product WHERE sku=? LIMIT 1",[sku]);
    if(!existing) return sku;
  }
  throw new HttpError(500,"Could not generate an unused product SKU.");
};

router.post("/attendance/kiosk/session", kioskPinLimit, route(async (req, res) => {
  const expectedPin = process.env.KIOSK_PIN;
  if (!expectedPin || Buffer.byteLength(expectedPin) < 16)
    throw new HttpError(503, "Attendance kiosk access is not securely configured.");

  const expected = Buffer.from(expectedPin);
  const provided = Buffer.from(String(req.body?.pin ?? ""));
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided))
    throw new HttpError(401, "Invalid kiosk access code.");

  const token = jwt.sign({ scope: "attendance_kiosk" }, process.env.JWT_SECRET, { expiresIn: "1h" });
  res.json({ token });
}));

router.get("/attendance/kiosk", requireKioskAuth, attendanceKioskLimit, route(async (req, res) => {
  const [rows] = await pool.query(
    "SELECT e.employee_id,e.first_name,e.middle_name,e.last_name,a.session,a.time_in,a.time_out FROM employee_info e JOIN attendance a ON a.employee_id=e.employee_id AND a.attendance_date=CURRENT_DATE() WHERE e.employment_status='Active' AND a.time_in IS NOT NULL ORDER BY a.time_in DESC,e.first_name,e.last_name",
  );
  const grouped = new Map();
  for (const row of rows) {
    const employeeNo = `E-${String(row.employee_id).padStart(3, "0")}`;
    const record = grouped.get(employeeNo) ?? {
      employeeNo,
      employeeName: [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" "),
      am: {},
      pm: {},
    };
    record[row.session.toLowerCase()] = { timeIn: displayTime(row.time_in), timeOut: displayTime(row.time_out) };
    grouped.set(employeeNo, record);
  }
  res.json([...grouped.values()]);
}));

router.post("/attendance/kiosk", requireKioskAuth, attendanceKioskLimit, route(async (req, res) => {
  const match = /^E-(\d+)$/i.exec(String(req.body?.employeeNo ?? "").trim());
  const employeeId = Number(match?.[1]);
  if (!match || !Number.isSafeInteger(employeeId) || employeeId < 1)
    throw new HttpError(400, "Enter a valid employee ID.");

  const record = await withTransaction(async (conn) => {
    const [[employee]] = await conn.query(
      "SELECT employee_id,first_name,middle_name,last_name FROM employee_info WHERE employee_id=? AND employment_status='Active'",
      [employeeId],
    );
    if (!employee) throw new HttpError(404, "Active employee not found.");

    const [[clock]] = await conn.query("SELECT TIME_FORMAT(CURRENT_TIME(),'%H:%i:%s') AS nowTime");
    const session = attendanceSessionAt(clock.nowTime);
    const [[existing]] = await conn.query(
      "SELECT * FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? FOR UPDATE",
      [employeeId,session],
    );
    if (existing?.time_in && existing.time_out)
      throw new HttpError(409, "Attendance is already completed for today.");

    const [[category]] = await conn.query(
      "SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1",
    );
    if (!category) throw new HttpError(500, "Attendance categories are not configured.");

    const action = existing?.time_in ? "out" : "in";
    if (action === "in" && existing) {
      const timeIn = validateClockIn(session, clock.nowTime);
      if (!timeIn) throw new HttpError(400, `The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query(
        "UPDATE attendance SET category_id=?,time_in=? WHERE attendance_id=?",
        [category.category_id, timeIn, existing.attendance_id],
      );
    } else if (action === "in") {
      const timeIn = validateClockIn(session, clock.nowTime);
      if (!timeIn) throw new HttpError(400, `The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query(
        "INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in) VALUES (?,?,CURRENT_DATE(),?,?)",
        [employeeId, category.category_id, session, timeIn],
      );
    } else {
      await conn.query(
        "UPDATE attendance SET time_out=CURRENT_TIME() WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? AND time_out IS NULL",
        [employeeId,session],
      );
    }

    const [[row]] = await conn.query(
      "SELECT time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=?",
      [employeeId,session],
    );
    return {
      action,
      session,
      employeeNo: `E-${String(employee.employee_id).padStart(3, "0")}`,
      employeeName: [employee.first_name, employee.middle_name, employee.last_name]
        .filter(Boolean)
        .join(" "),
      timeIn: displayTime(row.time_in),
      timeOut: displayTime(row.time_out),
    };
  });
  res.json(record);
}));

router.use(requireAuth);

router.get("/bootstrap", route(async (req, res) => {
  const [[products], [categories], [employees], [attendance], [requests], [cashFlow], [sales], [positions], [dayCategories], [dayClassifications]] = await Promise.all([
    pool.query(`${PRODUCT_SELECT} ORDER BY p.product_id`),
    pool.query("SELECT category_id AS id,categoryName AS name,categoryIcon AS icon FROM category ORDER BY categoryName"),
    pool.query(`${EMPLOYEE_SELECT} WHERE e.employment_status='Active' AND ?='owner' ORDER BY e.employee_id`, [req.user.role]),
    pool.query("SELECT a.employee_id,a.session,a.time_in,a.time_out FROM attendance a WHERE a.attendance_date=CURRENT_DATE() AND ?='owner'", [req.user.role]),
    pool.query("SELECT r.*,e.first_name,e.middle_name,e.last_name FROM employee_request r JOIN users ru ON ru.user_id=r.requested_by JOIN employee_info e ON e.employee_id=ru.employee_id WHERE (?='owner' OR r.requested_by=?) ORDER BY r.sent_at DESC", [req.user.role, req.user.userId]),
    pool.query("SELECT cf.cash_flow_id,cf.user_id,cf.transaction_id,bt.transaction_number,cf.amount,cf.transaction_date,cf.description,cf.payment_method,cc.category_name,cc.category_type FROM cash_flow cf JOIN cash_flow_category cc ON cc.category_cat_id=cf.category_cat_id LEFT JOIN business_transaction bt ON bt.transaction_id=cf.transaction_id WHERE (?='owner' OR (?='cashier' AND cf.user_id=?)) AND (cf.transaction_id IS NULL OR bt.voided_at IS NULL) ORDER BY cf.transaction_date DESC,cf.cash_flow_id DESC", [req.user.role, req.user.role, req.user.userId]),
    pool.query("SELECT bt.transaction_id,bt.transaction_number,bt.transaction_date,bt.total_amount,bt.payment_status,bt.amount_received,bt.change_amount,bt.voided_at,bt.remarks,bt.payment_reference,bt.payment_method_name,e.first_name,e.last_name,bt.user_id FROM business_transaction bt JOIN users u ON u.user_id=bt.user_id JOIN employee_info e ON e.employee_id=u.employee_id WHERE bt.transaction_type='Sale' AND (?='owner' OR (?='cashier' AND bt.user_id=?)) ORDER BY bt.transaction_date DESC", [req.user.role, req.user.role, req.user.userId]),
    pool.query("SELECT position_id AS id,position_name AS name FROM `position` ORDER BY position_name"),
    pool.query("SELECT category_id AS id,category_name AS name FROM day_categories ORDER BY category_id"),
    pool.query("SELECT c.classification_date,c.category_id,d.category_name,c.description FROM calendar_day_classifications c JOIN day_categories d ON d.category_id=c.category_id ORDER BY c.classification_date"),
  ]);
  const detailIds = sales.map((r) => r.transaction_id);
  let detailRows = [];
  if (detailIds.length) [detailRows] = await pool.query(`SELECT od.transaction_id,od.quantity,od.unit_price,od.subtotal,p.product_id,p.sku,p.productName,u.unitName FROM order_details od JOIN business_transaction bt ON bt.transaction_id=od.transaction_id JOIN product p ON p.product_id=od.product_id JOIN unit u ON u.unit_id=p.unit_id WHERE bt.transaction_type='Sale' AND (?='owner' OR (?='cashier' AND bt.user_id=?))`, [req.user.role, req.user.role, req.user.userId]);
  const details = new Map();
  for (const r of detailRows) {
    const items = details.get(r.transaction_id) ?? [];
    items.push({ productId: `p${r.product_id}`, sku: r.sku, name: r.productName, unit: r.unitName, price: r.unit_price, qty: r.quantity });
    details.set(r.transaction_id, items);
  }
  const role = req.user.role;
  const userRows = role === "owner" ? employees : [];
  const attendanceMap = role === "owner" ? Object.fromEntries(attendance.map((r) => {
    const employee=`u${r.employee_id}`, sessions=attendance.filter((row)=>row.employee_id===r.employee_id);
    return [employee,Object.fromEntries(sessions.map((row)=>[row.session.toLowerCase(),{timeIn:displayTime(row.time_in),timeOut:displayTime(row.time_out)}]))];
  })) : {};
  const requestRows = requests.filter((r) => role === "owner" || r.requested_by === req.user.employeeId).map((r) => ({
    id: `Q-${r.request_id}`, by: [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(" "),
    text: r.details, reason: r.reason ?? "", type: r.request_type, payload: typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload,
    status: r.status, sentAt: r.sent_at, decidedAt: r.decided_at,
    appealReason: r.appeal_reason ?? "", appealAt: r.appeal_at ?? null,
    decisionReason: r.decision_reason ?? "",
  }));
  const transactionRows = (role === "owner" ? cashFlow : role === "cashier" ? cashFlow.filter((r) => r.user_id === req.user.userId) : []).map((r) => ({
    id: r.cash_flow_id, date: r.transaction_date,
    category: ["Other income", "Other expense"].includes(r.category_name) ? "Other" : r.category_name,
    note: r.description ?? "", amount: r.amount, type: r.category_type,
    editable: !r.transaction_id,
    ...(r.transaction_id ? { saleId: `R-${String(r.transaction_number ?? r.transaction_id).padStart(4, "0")}` } : {}),
  }));
  const saleRows = sales.filter((r) => role === "owner" || (role === "cashier" && r.user_id === req.user.userId)).map((r) => {
    const total = Number(r.total_amount);
    const no = r.transaction_number ?? r.transaction_id;
    const remarks = String(r.remarks ?? "");
    const methodMatch = remarks.match(/^Payment:\s*([^;]+)/);
    const referenceMatch = remarks.match(/Reference:\s*([^;]+)/);
    const otherMethodMatch = remarks.match(/OtherMethod:\s*([^;]+)/);
    const method = methodMatch?.[1]?.trim() ?? "Cash";
    return {
      id: `R-${String(no).padStart(4, "0")}`, date: String(r.transaction_date).slice(0, 10),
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
  });
}));

router.post("/products", owner, route(async (req, res) => {
  const b = req.body;
  const category = positiveInt(b.categoryId, "Category");
  const unitName = text(b.unit, "Unit", 45);
  const [[unit]] = await pool.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?) LIMIT 1", [unitName]);
  if (!unit) throw new HttpError(400, "Choose an existing unit.");
  const price = amount(b.price, "Price");
  const stock = Number(b.stock), min = Number(b.min);
  if (!Number.isInteger(stock) || stock < 0 || !Number.isInteger(min) || min < 0) throw new HttpError(400, "Stock and minimum stock must be whole numbers.");
  const sku = b.sku ? text(b.sku, "SKU", 30) : await createSku(pool);
  const [[skuUsed]]=await pool.query("SELECT product_id FROM product WHERE sku=? LIMIT 1",[sku]);
  if(skuUsed) throw new HttpError(409,"This SKU has already been used. Products are never reactivated through Add Product.");
  const name = text(b.name, "Name", 100);
  const [[cat]] = await pool.query("SELECT category_id FROM category WHERE category_id=?", [category]);
  if (!cat) throw new HttpError(400, "Choose an existing category.");
  const [result] = await pool.query("INSERT INTO product (sku,productName,productDescription,category_id,unit_id,quantityStock,minStock,purchasePrice,sellingPrice,isActive) VALUES (?,?,?,?,?,?,?,?,?,1)", [sku,name,String(b.description ?? "").slice(0,100) || null,category,unit.unit_id,stock,min,0,price]);
  const [[row]] = await pool.query(`${PRODUCT_SELECT} AND p.product_id=?`, [result.insertId]);
  res.status(201).json(productShape(row));
}));

router.patch("/products/:id", owner, route(async (req, res) => {
  const id = getProductId(req.params.id), b = req.body;
  const [[current]] = await pool.query("SELECT * FROM product WHERE product_id=? AND isActive=1", [id]);
  if (!current) throw new HttpError(404, "Product not found.");
  const allowed = ["name","sku","description","price","stock","min","cat","unit"];
  if (Object.keys(b).some((k) => !allowed.includes(k))) throw new HttpError(400, "Unsupported product field.");
  const next = { ...current };
  if (b.name !== undefined) next.productName = text(b.name, "Name");
  if (b.sku !== undefined) next.sku = text(b.sku, "SKU", 30);
  if (b.description !== undefined) next.productDescription = String(b.description).slice(0,100);
  if (b.price !== undefined) next.sellingPrice = amount(b.price, "Price");
  if (b.stock !== undefined) { next.quantityStock=Number(b.stock); if (!Number.isInteger(next.quantityStock)||next.quantityStock<0) throw new HttpError(400,"Stock must be a non-negative whole number."); }
  if (b.min !== undefined) { next.minStock=Number(b.min); if (!Number.isInteger(next.minStock)||next.minStock<0) throw new HttpError(400,"Minimum stock must be a non-negative whole number."); }
  if (b.cat !== undefined) { const [[c]]=await pool.query("SELECT category_id FROM category WHERE categoryName=?",[text(b.cat,"Category")]); if(!c) throw new HttpError(400,"Category not found."); next.category_id=c.category_id; }
  if (b.unit !== undefined) { const [[u]]=await pool.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?)",[text(b.unit,"Unit",45)]); if(!u) throw new HttpError(400,"Unit not found."); next.unit_id=u.unit_id; }
  await pool.query("UPDATE product SET sku=?,productName=?,productDescription=?,category_id=?,unit_id=?,quantityStock=?,minStock=?,sellingPrice=? WHERE product_id=? AND isActive=1", [next.sku,next.productName,next.productDescription,next.category_id,next.unit_id,next.quantityStock,next.minStock,next.sellingPrice,id]);
  const [[row]] = await pool.query(`${PRODUCT_SELECT} AND p.product_id=?`, [id]);
  res.json(productShape(row));
}));
router.delete("/products/:id", owner, route(async(req,res)=>{
  const id=getProductId(req.params.id); const [r]=await pool.query("UPDATE product SET isActive=0 WHERE product_id=? AND isActive=1",[id]);
  if(!r.affectedRows) throw new HttpError(404,"Product not found."); res.json({ok:true});
}));
router.post("/products/:id/stock", inventory, route(async(req,res)=>{
  const id=getProductId(req.params.id), qty=Number(req.body.qty);
  if(!Number.isInteger(qty)||qty<1) throw new HttpError(400,"Quantity must be a positive whole number.");
  const [r]=await pool.query("UPDATE product SET quantityStock=quantityStock+? WHERE product_id=? AND isActive=1",[qty,id]);
  if(!r.affectedRows) throw new HttpError(404,"Product not found."); res.json({ok:true});
}));

router.post("/categories", owner, route(async(req,res)=>{
  const name=text(req.body.name,"Category",100);
  const [[existing]]=await pool.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) LIMIT 1",[name]);
  if(existing) throw new HttpError(409,"Category already exists.");
  try { const [r]=await pool.query("INSERT INTO category (categoryName,categoryIcon) VALUES (?,?)",[name,"box"]); res.status(201).json({id:r.insertId,name,icon:"box"}); }
  catch(e){if(e.code==="ER_DUP_ENTRY") throw new HttpError(409,"Category already exists."); throw e;}
}));
router.patch("/categories/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Category ID"), name=text(req.body.name,"Category",100);
  const [[duplicate]]=await pool.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) AND category_id<>? LIMIT 1",[name,id]);
  if(duplicate) throw new HttpError(409,"Category already exists.");
  const [r]=await pool.query("UPDATE category SET categoryName=? WHERE category_id=?",[name,id]);
  if(!r.affectedRows) {const [[exists]]=await pool.query("SELECT category_id FROM category WHERE category_id=?",[id]); if(!exists) throw new HttpError(404,"Category not found.");}
  res.json({id,name,icon:"box"});
}));
router.delete("/categories/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Category ID"), [[count]]=await pool.query("SELECT COUNT(*) AS n FROM product WHERE category_id=? AND isActive=1",[id]);
  if(count.n) throw new HttpError(409,"Category is used by products.");
  const [r]=await pool.query("DELETE FROM category WHERE category_id=?",[id]); if(!r.affectedRows) throw new HttpError(404,"Category not found."); res.json({ok:true});
}));

router.post("/employees", owner, route(async(req,res)=>{
  const b=req.body;
  const first=text(b.first,"First name",45), last=text(b.last,"Last name",45);
  const accountRoles={owner:"Administrator",cashier:"Cashier",inventory:"Inventory Staff"};
  const fixedPositions={owner:"Administrator",cashier:"Cashier",inventory:"Inventory staff"};
  const pos=text(fixedPositions[b.role]??b.pos,"Position",45);
  if(b.role==="staff"&&["administrator","cashier","inventory staff","inventory"].includes(pos.toLowerCase()))
    throw new HttpError(400,"Select a regular staff position.");
  if(b.hired) {
    const hired=dateOnly(b.hired);
    const today=await pool.query("SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') AS today");
    if(hired>String(today[0][0].today).slice(0,10)) throw new HttpError(400,"Date hired cannot be in the future.");
  }
  const [[position]]=await pool.query("SELECT position_id FROM `position` WHERE position_name=?",[pos]);
  if(!position) throw new HttpError(400,"Choose an existing position.");
  const accountRole=accountRoles[b.role];
  let roleId=null, passwordHash=null, username=null;
  if(accountRole){
    username=text(b.username,"Username",45);
    if(String(b.password??"").length<8) throw new HttpError(400,"Account password must contain at least 8 characters.");
    const [[duplicate]]=await pool.query("SELECT user_id FROM users WHERE user_name=?",[username]);
    if(duplicate) throw new HttpError(409,"Username is already in use.");
    const [[role]]=await pool.query("SELECT role_id FROM user_role WHERE role_name=?",[accountRole]);
    if(!role) throw new HttpError(400,"Account role is not configured.");
    roleId=role.role_id; passwordHash=await bcrypt.hash(b.password,10);
  }
  if(!accountRole&&b.role!=="staff") throw new HttpError(400,"Employee role is invalid.");
  const employee=await withTransaction(async(conn)=>{
    const [r]=await conn.query("INSERT INTO employee_info (first_name,middle_name,last_name,position_id,address,birthdate,contact_number,email_address,date_hired,employment_status) VALUES (?,?,?,?,?,?,?,?,?,'Active')",[first,String(b.middle??"").slice(0,45)||null,last,position.position_id,String(b.address??"").slice(0,100)||null,b.birthdate||null,String(b.contact??"").slice(0,20)||null,String(b.email??"").slice(0,100)||null,b.hired||null]);
    if(accountRole) await conn.query("INSERT INTO users (employee_id,user_name,password_hash,role_id) VALUES (?,?,?,?)",[r.insertId,username,passwordHash,roleId]);
    const [[e]]=await conn.query(`${EMPLOYEE_SELECT} WHERE e.employee_id=?`,[r.insertId]); return employeeShape(e);
  });
  res.status(201).json(employee);
}));
router.patch("/employees/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Employee ID"), b=req.body;
  if(b.hired) {
    const hired=dateOnly(b.hired);
    const [[today]]=await pool.query("SELECT DATE_FORMAT(CURRENT_DATE(),'%Y-%m-%d') AS today");
    if(hired>String(today.today).slice(0,10)) throw new HttpError(400,"Date hired cannot be in the future.");
  }
  const [[current]]=await pool.query("SELECT * FROM employee_info WHERE employee_id=? AND employment_status='Active'",[id]);
  if(!current) throw new HttpError(404,"Employee not found.");
  const fields={first_name:"first",middle_name:"middle",last_name:"last",contact_number:"contact",email_address:"email",birthdate:"birthdate",date_hired:"hired",address:"address"};
  const next={...current};
  for(const [column,key] of Object.entries(fields)) if(b[key]!==undefined) next[column]=b[key]||null;
  if(b.pos!==undefined){const [[p]]=await pool.query("SELECT position_id FROM `position` WHERE position_name=?",[text(b.pos,"Position",45)]); if(!p) throw new HttpError(400,"Choose an existing position."); next.position_id=p.position_id;}
  let accountChange=null;
  const deactivateAccount = b.role === "staff";
  if(b.username!==undefined||b.password){
    const accountRoles={owner:"Administrator",cashier:"Cashier",inventory:"Inventory Staff"}, accountRole=accountRoles[b.role];
    if(!accountRole) throw new HttpError(400,"An account cannot be changed to a non-login role.");
    const username=text(b.username,"Username",45);
    const [[duplicate]]=await pool.query("SELECT user_id FROM users WHERE user_name=? AND employee_id<>?",[username,id]);
    if(duplicate) throw new HttpError(409,"Username is already in use.");
    const [[role]]=await pool.query("SELECT role_id FROM user_role WHERE role_name=?",[accountRole]);
    if(!role) throw new HttpError(400,"Account role is not configured.");
    const [[existingUser]]=await pool.query("SELECT user_id FROM users WHERE employee_id=?",[id]);
    if(b.password && String(b.password).length<8) throw new HttpError(400,"Account password must contain at least 8 characters.");
    if(!existingUser&&!b.password) throw new HttpError(400,"A password is required when creating an account.");
    accountChange={username,roleId:role.role_id,existing:!!existingUser,hash:b.password?await bcrypt.hash(b.password,10):null};
  }
  const employee=await withTransaction(async(conn)=>{
    await conn.query("UPDATE employee_info SET first_name=?,middle_name=?,last_name=?,position_id=?,address=?,birthdate=?,contact_number=?,email_address=?,date_hired=? WHERE employee_id=?",[next.first_name,next.middle_name,next.last_name,next.position_id,next.address,next.birthdate,next.contact_number,next.email_address,next.date_hired,id]);
    if(accountChange){
      if(accountChange.existing) await conn.query(`UPDATE users SET user_name=?,role_id=?,account_status='Active'${accountChange.hash?",password_hash=?":""} WHERE employee_id=?`,accountChange.hash?[accountChange.username,accountChange.roleId,accountChange.hash,id]:[accountChange.username,accountChange.roleId,id]);
      else await conn.query("INSERT INTO users (employee_id,user_name,password_hash,role_id) VALUES (?,?,?,?)",[id,accountChange.username,accountChange.hash,accountChange.roleId]);
    }
    if(deactivateAccount) await conn.query("UPDATE users SET account_status='Inactive' WHERE employee_id=?",[id]);
    const [[e]]=await conn.query(`${EMPLOYEE_SELECT} WHERE e.employee_id=?`,[id]); return employeeShape(e);
  });
  res.json(employee);
}));
router.delete("/employees/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Employee ID");
  await withTransaction(async(conn)=>{
    const [[target]] = await conn.query(
      "SELECT r.role_name FROM employee_info e JOIN users u ON u.employee_id=e.employee_id JOIN user_role r ON r.role_id=u.role_id WHERE e.employee_id=?",
      [id],
    );
    if(target?.role_name==="Administrator") throw new HttpError(403,"The primary Administrator account cannot be deleted.");
    const [r]=await conn.query("UPDATE employee_info SET employment_status='Inactive' WHERE employee_id=? AND employment_status='Active'",[id]);
    if(!r.affectedRows) throw new HttpError(404,"Employee not found.");
    await conn.query("UPDATE users SET account_status='Inactive' WHERE employee_id=?",[id]);
  });
  res.json({ok:true});
}));

router.get("/attendance/history", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.query.employeeId,"Employee ID");
  const from=dateOnly(req.query.from), to=dateOnly(req.query.to);
  if(to<from || (new Date(`${to}T00:00:00Z`)-new Date(`${from}T00:00:00Z`))/86400000>6) throw new HttpError(400,"Attendance range must be no more than seven days.");
  const [records]=await pool.query("SELECT attendance_date,session,time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date BETWEEN ? AND ? ORDER BY attendance_date,session",[employeeId,from,to]);
  const grouped=new Map();
  for(const row of records){
    const date=String(row.attendance_date).slice(0,10);
    const record=grouped.get(date)??{date,am:{timeIn:null,timeOut:null},pm:{timeIn:null,timeOut:null}};
    record[row.session.toLowerCase()]={timeIn:displayTime(row.time_in),timeOut:displayTime(row.time_out)};
    grouped.set(date,record);
  }
  res.json([...grouped.values()]);
}));
router.post("/calendar-classifications", owner, route(async(req,res)=>{
  const date=dateOnly(req.body.date);
  const categoryId=positiveInt(req.body.categoryId,"Day category");
  const description=String(req.body.description??"").trim().slice(0,255)||null;
  const [[category]]=await pool.query("SELECT category_id,category_name FROM day_categories WHERE category_id=?",[categoryId]);
  if(!category) throw new HttpError(400,"Choose an existing day category.");
  await pool.query(
    "INSERT INTO calendar_day_classifications (classification_date,category_id,description) VALUES (?,?,?) ON DUPLICATE KEY UPDATE category_id=VALUES(category_id),description=VALUES(description)",
    [date,categoryId,description],
  );
  res.json({date,categoryId,category:category.category_name,description:description??""});
}));
router.post("/attendance/:id", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.params.id,"Employee ID"), action=req.body.action;
  const session=String(req.body.session??"AM").toUpperCase();
  if(!["AM","PM"].includes(session)) throw new HttpError(400,"Attendance session must be AM or PM.");
  if(!["in","out"].includes(action)) throw new HttpError(400,"Attendance action is invalid.");
  const record=await withTransaction(async(conn)=>{
    const [[emp]]=await conn.query("SELECT employee_id FROM employee_info WHERE employee_id=? AND employment_status='Active'",[employeeId]);
    if(!emp) throw new HttpError(404,"Employee not found.");
    const [[existing]]=await conn.query("SELECT * FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? FOR UPDATE",[employeeId,session]);
    if(action==="in"&&existing?.time_in) throw new HttpError(409,"Employee has already timed in today.");
    if(action==="out"&&(!existing?.time_in||existing?.time_out)) throw new HttpError(409,"Employee cannot time out at this time.");
    const [[category]]=await conn.query("SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1");
    if(!category) throw new HttpError(500,"Attendance categories are not configured.");
    if(action==="in") {
      const [[clock]]=await conn.query("SELECT TIME_FORMAT(CURRENT_TIME(),'%H:%i:%s') AS nowTime");
      const timeIn=validateClockIn(session,clock.nowTime);
      if(!timeIn) throw new HttpError(400,`The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query("INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in) VALUES (?,?,CURRENT_DATE(),?,?)",[employeeId,category.category_id,session,timeIn]);
    }
    else await conn.query("UPDATE attendance SET time_out=CURRENT_TIME() WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? AND time_out IS NULL",[employeeId,session]);
    const [[row]]=await conn.query("SELECT time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=?",[employeeId,session]); return {session,timeIn:displayTime(row.time_in),timeOut:displayTime(row.time_out)};
  });
  res.json(record);
}));
router.patch("/attendance/:id/:session", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.params.id,"Employee ID");
  const session=String(req.params.session).toUpperCase();
  if(!["AM","PM"].includes(session)) throw new HttpError(400,"Attendance session must be AM or PM.");
  const date=dateOnly(req.body.date);
  const reason=text(req.body.reason,"Correction reason",255);
  const parseTime=(value,label)=>{
    if(value===null||value==="") return null;
    const match=/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value));
    if(!match) throw new HttpError(400,`${label} must be a valid 24-hour time.`);
    return `${match[1]}:${match[2]}:${match[3]??"00"}`;
  };
  const rawTimeIn=parseTime(req.body.timeIn,"Time in");
  const timeIn=rawTimeIn ? validateClockIn(session,rawTimeIn) : null;
  if(rawTimeIn&&!timeIn) throw new HttpError(400,`The ${session} shift has ended; a new clock-in is not allowed.`);
  const timeOut=parseTime(req.body.timeOut,"Time out");
  if(timeOut&&!timeIn) throw new HttpError(400,"A time in is required when a time out is set.");
  if(timeIn&&timeOut&&timeOut<=timeIn) throw new HttpError(400,"Time out must be later than time in.");
  const result=await withTransaction(async(conn)=>{
    const [[existing]]=await conn.query(
      "SELECT attendance_id,category_id,time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=? AND session=? FOR UPDATE",
      [employeeId,date,session],
    );
    if(existing){
      await conn.query(
        "INSERT INTO attendance_correction_audit (attendance_id,corrected_by,original_time_in,original_time_out,corrected_time_in,corrected_time_out,reason) VALUES (?,?,?,?,?,?,?)",
        [existing.attendance_id,req.user.userId,existing.time_in,existing.time_out,timeIn,timeOut,reason],
      );
      await conn.query("UPDATE attendance SET time_in=?,time_out=? WHERE attendance_id=?",[timeIn,timeOut,existing.attendance_id]);
      return existing.attendance_id;
    }
    if(!timeIn) throw new HttpError(400,"A time in is required to create an attendance record.");
    const [[category]]=await conn.query("SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1");
    if(!category) throw new HttpError(500,"Attendance categories are not configured.");
    const [inserted]=await conn.query(
      "INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in,time_out) VALUES (?,?,?,?,?,?)",
      [employeeId,category.category_id,date,session,timeIn,timeOut],
    );
    await conn.query(
      "INSERT INTO attendance_correction_audit (attendance_id,corrected_by,original_time_in,original_time_out,corrected_time_in,corrected_time_out,reason) VALUES (?,?,NULL,NULL,?,?,?)",
      [inserted.insertId,req.user.userId,timeIn,timeOut,reason],
    );
    return inserted.insertId;
  });
  res.json({ok:true,attendanceId:result});
}));

const REQUEST_TYPES=["general","dtr","transaction","void","restock","product_add","product_edit","category_add","category_edit","cashier_issue","inventory_concern"];
const CASHIER_REQUESTS=["Report Product or Pricing Issue","Report POS Problem","Request Transaction Assistance","Other Cashier Concern"];
const validateRequest=async(type,payload,user)=>{
  if(!REQUEST_TYPES.includes(type)) throw new HttpError(400,"Request type is invalid.");
  const role=user.role, b={payload};
  if(["product_add","product_edit","category_add","category_edit"].includes(type) && role!=="inventory")
    throw new HttpError(403,"Only Inventory Staff can request product or category changes.");
  if(type==="cashier_issue"&&role!=="cashier") throw new HttpError(403,"Only Cashiers can submit cashier requests.");
  if(type==="inventory_concern"&&role!=="inventory") throw new HttpError(403,"Only Inventory Staff can submit inventory concerns.");
  if(type==="cashier_issue"&&!CASHIER_REQUESTS.includes(payload?.requestType))
    throw new HttpError(400,"Cashier request type is invalid.");
  if(type==="inventory_concern"&&payload?.requestType!=="Other Inventory Concern")
    throw new HttpError(400,"Inventory request type is invalid.");
  if(type==="restock" && !["cashier","inventory"].includes(role))
    throw new HttpError(403,"This account cannot request stock.");
  if(type==="restock"){
    const productId=getProductId(b.payload?.productId), quantity=Number(b.payload?.quantity);
    if(!Number.isSafeInteger(quantity)||quantity<1) throw new HttpError(400,"Requested quantity must be a positive whole number.");
    const [[product]]=await pool.query("SELECT product_id FROM product WHERE product_id=? AND isActive=1",[productId]);
    if(!product) throw new HttpError(404,"Requested product not found.");
  }
  if(type==="product_add"){
    text(b.payload?.name,"Product name",100);
    const categoryId=positiveInt(b.payload?.categoryId,"Category");
    const price=amount(b.payload?.price,"Price");
    const stock=Number(b.payload?.stock), min=Number(b.payload?.min);
    if(!Number.isSafeInteger(stock)||stock<0||!Number.isSafeInteger(min)||min<0) throw new HttpError(400,"Stock and minimum stock must be non-negative whole numbers.");
    const unitName=text(b.payload?.unit,"Unit",45);
    const [[category]]=await pool.query("SELECT category_id FROM category WHERE category_id=?",[categoryId]);
    const [[unit]]=await pool.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?)",[unitName]);
    if(!category||!unit||price<=0) throw new HttpError(400,"Choose an existing category and unit and provide a valid price.");
  }
  if(type==="product_edit"){
    const productId=getProductId(b.payload?.productId), changes=b.payload?.changes??{};
    const [[product]]=await pool.query("SELECT product_id FROM product WHERE product_id=? AND isActive=1",[productId]);
    if(!product) throw new HttpError(404,"Requested product not found.");
    text(changes.name,"Product name",100);
    const categoryId=positiveInt(changes.categoryId,"Category");
    const unitName=text(changes.unit,"Unit",45);
    const min=Number(changes.min);
    if(!Number.isSafeInteger(min)||min<0) throw new HttpError(400,"Minimum stock must be a non-negative whole number.");
    amount(changes.price,"Price");
    const [[category]]=await pool.query("SELECT category_id FROM category WHERE category_id=?",[categoryId]);
    const [[unit]]=await pool.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?)",[unitName]);
    if(!category||!unit) throw new HttpError(400,"Choose an existing category and unit.");
  }
  if(type==="category_add") text(b.payload?.name,"Category",100);
  if(type==="category_edit"){
    positiveInt(b.payload?.categoryId,"Category");
    text(b.payload?.name,"Category",100);
  }
  if(type==="void"){
    if(role!=="cashier") throw new HttpError(403,"Only a cashier can request a sale void.");
    const ref=String(b.payload?.saleId??"").replace(/^R-/,""), saleNo=positiveInt(ref,"Sale ID");
    const [[sale]]=await pool.query("SELECT transaction_id FROM business_transaction WHERE (transaction_number=? OR transaction_id=?) AND user_id=? AND transaction_type='Sale' AND voided_at IS NULL",[saleNo,saleNo,user.userId]);
    if(!sale) throw new HttpError(404,"Sale not found.");
  }
};
router.post("/requests", route(async(req,res)=>{
  const b=req.body, details=text(b.text,"Request",255), reason=String(b.reason??"").trim().slice(0,255)||null;
  const type=String(b.type??"general");
  await validateRequest(type,b.payload,req.user);
  const requestId=await withTransaction(async(conn)=>{
    const [r]=await conn.query("INSERT INTO employee_request (requested_by,request_type,details,reason,payload,status) VALUES (?,?,?,?,?,'pending')",[req.user.userId,type,details,reason,b.payload?JSON.stringify(b.payload):null]);
    await conn.query("INSERT INTO employee_request_history (request_id,actor_user_id,action,new_status,new_details,reason) VALUES (?,?,'created','pending',?,?)",[r.insertId,req.user.userId,details,reason]);
    return r.insertId;
  });
  res.status(201).json({id:`Q-${requestId}`,by:req.user.name,text:details,reason:reason??"",type,payload:b.payload??null,status:"pending",sentAt:new Date().toISOString(),decidedAt:null});
}));
router.patch("/requests/:id", route(async(req,res)=>{
  const id=positiveInt(String(req.params.id).replace(/^Q-/,""),"Request ID");
  const details=text(req.body.text,"Request",255);
  const reason=String(req.body.reason??"").trim().slice(0,255)||null;
  await withTransaction(async(conn)=>{
    const [[existing]]=await conn.query("SELECT * FROM employee_request WHERE request_id=? FOR UPDATE",[id]);
    if(!existing) throw new HttpError(404,"Request not found.");
    if(existing.requested_by!==req.user.userId) throw new HttpError(403,"You can only edit your own requests.");
    if(existing.status!=="pending") throw new HttpError(409,"Only pending requests can be edited.");
    const oldPayload=typeof existing.payload==="string"?JSON.parse(existing.payload||"null"):existing.payload;
    const payload=req.body.payload===undefined?oldPayload:req.body.payload;
    if(req.body.payload!==undefined) await validateRequest(existing.request_type,payload,req.user);
    await conn.query("INSERT INTO employee_request_history (request_id,actor_user_id,action,old_status,new_status,old_details,new_details,reason) VALUES (?,?,'edited',?,?,?,?,?)",[id,req.user.userId,existing.status,existing.status,existing.details,details,reason]);
    await conn.query("UPDATE employee_request SET details=?,reason=?,payload=? WHERE request_id=?",[details,reason,payload?JSON.stringify(payload):null,id]);
  });
  res.json({ok:true});
}));
router.post("/requests/:id/appeal", route(async(req,res)=>{
  const id=positiveInt(String(req.params.id).replace(/^Q-/,""),"Request ID");
  const appeal=text(req.body.appeal ?? req.body.reason, "Appeal reason", 255);
  await withTransaction(async(conn)=>{
    const [[existing]]=await conn.query("SELECT * FROM employee_request WHERE request_id=? FOR UPDATE",[id]);
    if(!existing) throw new HttpError(404,"Request not found.");
    if(existing.requested_by!==req.user.userId) throw new HttpError(403,"You can only appeal your own requests.");
    if(existing.status!=="rejected") throw new HttpError(409,"Only rejected requests can be appealed.");
    if(existing.appeal_at) throw new HttpError(409,"This request has already been appealed.");
    await conn.query("INSERT INTO employee_request_history (request_id,actor_user_id,action,old_status,new_status,reason) VALUES (?,?,'appealed',?,?,?)",[id,req.user.userId,existing.status,"appeal_pending",appeal]);
    await conn.query("UPDATE employee_request SET status='appeal_pending',appeal_reason=?,appeal_at=CURRENT_TIMESTAMP WHERE request_id=?",[appeal,id]);
  });
  res.json({ok:true,status:"appeal_pending"});
}));
router.post("/requests/:id/decision", owner, route(async(req,res)=>{
  const id=positiveInt(String(req.params.id).replace(/^Q-/,""),"Request ID"), status=req.body.status;
  if(!["approved","rejected"].includes(status)) throw new HttpError(400,"Decision must be approved or rejected.");
  const decisionReason=status==="rejected"?text(req.body.reason,"Rejection reason",255):null;
  await withTransaction(async(conn)=>{
    const [[r]]=await conn.query("SELECT * FROM employee_request WHERE request_id=? FOR UPDATE",[id]);
    if(!r) throw new HttpError(404,"Request not found.");
    if(!["pending","appeal_pending"].includes(r.status)) throw new HttpError(409,"Request has already been decided.");
    const payload=typeof r.payload==="string"?JSON.parse(r.payload||"{}"):r.payload??{};
    if(status==="approved"&&r.request_type==="restock"){
      const productId=getProductId(payload.productId), quantity=Number(payload.quantity);
      if(!Number.isSafeInteger(quantity)||quantity<1) throw new HttpError(400,"Requested quantity is invalid.");
      const [u]=await conn.query("UPDATE product SET quantityStock=quantityStock+? WHERE product_id=? AND isActive=1",[quantity,productId]);
      if(!u.affectedRows) throw new HttpError(404,"Requested product not found.");
    }
    if(status==="approved"&&r.request_type==="product_add"){
      const name=text(payload.name,"Product name",100);
      const categoryId=positiveInt(payload.categoryId,"Category");
      const unitName=text(payload.unit,"Unit",45);
      const price=amount(payload.price,"Price"), stock=Number(payload.stock), min=Number(payload.min);
      if(!Number.isSafeInteger(stock)||stock<0||!Number.isSafeInteger(min)||min<0) throw new HttpError(400,"Stock and minimum stock must be non-negative whole numbers.");
      const [[category]]=await conn.query("SELECT category_id FROM category WHERE category_id=?",[categoryId]);
      const [[unit]]=await conn.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?)",[unitName]);
      if(!category||!unit) throw new HttpError(400,"The requested category or unit is no longer available.");
      const sku=await createSku(conn);
      await conn.query("INSERT INTO product (sku,productName,productDescription,category_id,unit_id,quantityStock,minStock,purchasePrice,sellingPrice,isActive) VALUES (?,?,NULL,?,?,?, ?,0,?,1)",[sku,name,categoryId,unit.unit_id,stock,min,price]);
    }
    if(status==="approved"&&r.request_type==="product_edit"){
      const productId=getProductId(payload.productId), changes=payload.changes??{};
      const [[current]]=await conn.query("SELECT product_id FROM product WHERE product_id=? AND isActive=1 FOR UPDATE",[productId]);
      if(!current) throw new HttpError(404,"Requested product not found.");
      const name=text(changes.name,"Product name",100);
      const categoryId=positiveInt(changes.categoryId,"Category");
      const unitName=text(changes.unit,"Unit",45);
      const price=amount(changes.price,"Price"), min=Number(changes.min);
      if(!Number.isSafeInteger(min)||min<0) throw new HttpError(400,"Minimum stock must be a non-negative whole number.");
      const [[category]]=await conn.query("SELECT category_id FROM category WHERE category_id=?",[categoryId]);
      const [[unit]]=await conn.query("SELECT unit_id FROM unit WHERE LOWER(unitName)=LOWER(?)",[unitName]);
      if(!category||!unit) throw new HttpError(400,"The requested category or unit is no longer available.");
      await conn.query("UPDATE product SET productName=?,category_id=?,unit_id=?,sellingPrice=?,minStock=? WHERE product_id=? AND isActive=1",[name,categoryId,unit.unit_id,price,min,productId]);
    }
    if(status==="approved"&&r.request_type==="category_add"){
      const name=text(payload.name,"Category",100);
      const [[existing]]=await conn.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) LIMIT 1",[name]);
      if(existing) throw new HttpError(409,"Category already exists.");
      await conn.query("INSERT INTO category (categoryName,categoryIcon) VALUES (?,?)",[name,"box"]);
    }
    if(status==="approved"&&r.request_type==="category_edit"){
      const categoryId=positiveInt(payload.categoryId,"Category");
      const name=text(payload.name,"Category",100);
      const [[duplicate]]=await conn.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) AND category_id<>? LIMIT 1",[name,categoryId]);
      if(duplicate) throw new HttpError(409,"Category already exists.");
      const [updated]=await conn.query("UPDATE category SET categoryName=? WHERE category_id=?",[name,categoryId]);
      if(!updated.affectedRows) throw new HttpError(404,"Category not found.");
    }
    if(status==="approved"&&r.request_type==="dtr"){
      const employeeId=positiveInt(payload.employeeId,"Employee ID");
      const [[employee]]=await conn.query("SELECT employee_id FROM employee_info WHERE employee_id=? AND employment_status='Active'",[employeeId]);
      if(!employee) throw new HttpError(404,"Requested employee not found.");
      const parseTime=(value)=>{
        const m=String(value??"").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
        if(!m) throw new HttpError(400,"Requested attendance time is invalid.");
        let hour=Number(m[1]); const minute=Number(m[2]), second=Number(m[3]??0), suffix=m[4]?.toUpperCase();
        if(minute>59||second>59||(suffix&&hour>12)||hour>23) throw new HttpError(400,"Requested attendance time is invalid.");
        if(suffix) hour=(hour%12)+(suffix==="PM"?12:0);
        return `${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")}:${String(second).padStart(2,"0")}`;
      };
      const [[category]]=await conn.query("SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1");
      if(!category) throw new HttpError(500,"Attendance categories are not configured.");
      if(!payload.timeIn) throw new HttpError(400,"Attendance correction must include a time-in.");
      const rawTimeIn=parseTime(payload.timeIn);
      const session=attendanceSessionAt(rawTimeIn);
      const timeIn=validateClockIn(session,rawTimeIn);
      if(!timeIn) throw new HttpError(400,`The ${session} shift has ended; a new clock-in is not allowed.`);
      const timeOut=payload.timeOut?parseTime(payload.timeOut):null;
      if(timeOut&&timeOut<=timeIn) throw new HttpError(400,"Time out must be later than time in.");
      const [[existing]]=await conn.query("SELECT attendance_id FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? FOR UPDATE",[employeeId,session]);
      if(existing) await conn.query("UPDATE attendance SET category_id=?,time_in=?,time_out=? WHERE attendance_id=?",[category.category_id,timeIn,timeOut,existing.attendance_id]);
      else await conn.query("INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in,time_out) VALUES (?,?,CURRENT_DATE(),?,?,?)",[employeeId,category.category_id,session,timeIn,timeOut]);
    }
    if(status==="approved"&&r.request_type==="void"){
      const ref=String(payload.saleId??"").replace(/^R-/,""); const saleNo=positiveInt(ref,"Sale ID");
      const [[sale]]=await conn.query("SELECT * FROM business_transaction WHERE (transaction_number=? OR transaction_id=?) AND transaction_type='Sale' FOR UPDATE",[saleNo,saleNo]);
      if(!sale||sale.voided_at) throw new HttpError(404,"Sale not found or already voided.");
      const [items]=await conn.query("SELECT product_id,quantity FROM order_details WHERE transaction_id=?",[sale.transaction_id]);
      for(const item of items) await conn.query("UPDATE product SET quantityStock=quantityStock+? WHERE product_id=?",[item.quantity,item.product_id]);
      await conn.query("UPDATE business_transaction SET voided_at=CURRENT_TIMESTAMP,payment_status='Voided',voided_by=?,void_reason=?,void_request_id=? WHERE transaction_id=?",[req.user.userId,r.reason,id,sale.transaction_id]);
      const refundAmount=Number(sale.amount_received)-Number(sale.change_amount);
      if(sale.payment_status==="Paid"&&refundAmount>0){
        const remarks=String(sale.remarks??"");
        const refundMethod=remarks.match(/^Payment:\s*([^;]+)/)?.[1]?.trim()??"Cash";
        const refundReference=remarks.match(/Reference:\s*([^;]+)/)?.[1]?.trim()??null;
        await conn.query(
          "INSERT INTO sale_refund (transaction_id,processed_by,amount,payment_method,payment_reference) VALUES (?,?,?,?,?)",
          [sale.transaction_id,req.user.userId,refundAmount,refundMethod,refundReference],
        );
      }
    }
    if(status==="approved"&&r.request_type==="transaction"){
      const d=payload;
      if(!["Cash in","Cash out"].includes(d.type)) throw new HttpError(400,"Transaction type is invalid.");
      const flowType=d.type==="Cash in"?"Cash in":"Cash out";
      const requestedCategory=text(d.category,"Category",45);
      const categoryName=requestedCategory==="Other"?(flowType==="Cash in"?"Other income":"Other expense"):requestedCategory;
      const [[category]]=await conn.query("SELECT category_cat_id FROM cash_flow_category WHERE category_name=? AND category_type=? LIMIT 1",[categoryName,flowType]);
      if(!category) throw new HttpError(400,"Cash-flow category not found.");
      await conn.query("INSERT INTO cash_flow (user_id,category_cat_id,amount,payment_method,transaction_date,description) VALUES (?,?,?,?,?,?)",[req.user.userId,category.category_cat_id,amount(d.amount), "Cash",dateOnly(d.date),String(d.note??"").slice(0,100)||null]);
    }
    await conn.query("INSERT INTO employee_request_history (request_id,actor_user_id,action,old_status,new_status,reason) VALUES (?,?,?,?,?,?)",[id,req.user.userId,`decision_${status}`,r.status,status,decisionReason]);
    await conn.query("UPDATE employee_request SET status=?,decided_by=?,decided_at=CURRENT_TIMESTAMP,decision_reason=CASE WHEN ?='rejected' THEN ? ELSE decision_reason END WHERE request_id=?",[status,req.user.userId,status,decisionReason,id]);
  });
  res.json({ok:true,status});
}));

router.post("/cash-flow", owner, route(async(req,res)=>{
  const b=req.body;
  if(!["Cash in","Cash out"].includes(b.type)) throw new HttpError(400,"Transaction type is invalid.");
  const type=b.type, categoryName=text(b.category,"Category",45);
  const mappedCategory=categoryName==="Other"?(type==="Cash in"?"Other income":"Other expense"):categoryName;
  const [[category]]=await pool.query("SELECT category_cat_id FROM cash_flow_category WHERE category_name=? AND category_type=? LIMIT 1",[mappedCategory,type]);
  if(!category) throw new HttpError(400,"Cash-flow category not found.");
  const [result]=await pool.query("INSERT INTO cash_flow (user_id,category_cat_id,amount,payment_method,transaction_date,description) VALUES (?,?,?,?,?,?)",[req.user.userId,category.category_cat_id,amount(b.amount), "Cash",dateOnly(b.date),String(b.note??"").slice(0,100)||null]);
  res.status(201).json({id:result.insertId,date:b.date,category:categoryName==="Other income"||categoryName==="Other expense"?"Other":mappedCategory,note:String(b.note??""),amount:Number(b.amount),type,editable:true});
}));
router.patch("/cash-flow/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Transaction ID"), b=req.body;
  if(!["Cash in","Cash out"].includes(b.type)) throw new HttpError(400,"Transaction type is invalid.");
  const type=b.type;
  const requested=text(b.category,"Category",45),categoryName=requested==="Other"?(type==="Cash in"?"Other income":"Other expense"):requested;
  const [[cat]]=await pool.query("SELECT category_cat_id FROM cash_flow_category WHERE category_name=? AND category_type=?",[categoryName,type]);
  if(!cat) throw new HttpError(400,"Cash-flow category not found.");
  const [r]=await pool.query("UPDATE cash_flow SET category_cat_id=?,amount=?,transaction_date=?,description=? WHERE cash_flow_id=? AND transaction_id IS NULL",[cat.category_cat_id,amount(b.amount),dateOnly(b.date),String(b.note??"").slice(0,100)||null,id]);
  if(!r.affectedRows) throw new HttpError(404,"Editable transaction not found."); res.json({ok:true});
}));
router.delete("/cash-flow/:id", owner, route(async(req,res)=>{
  const id=positiveInt(req.params.id,"Transaction ID"),[r]=await pool.query("DELETE FROM cash_flow WHERE cash_flow_id=? AND transaction_id IS NULL",[id]);
  if(!r.affectedRows) throw new HttpError(404,"Editable transaction not found."); res.json({ok:true});
}));

router.post("/sales", requireRole("owner","cashier"), route(async(req,res)=>{
  const items=Array.isArray(req.body.items)?req.body.items:[];
  if(!items.length||items.length>100) throw new HttpError(400,"Add between 1 and 100 sale items.");
  const method=req.body.method; if(!["Cash","GCash","Other E-Payment"].includes(method)) throw new HttpError(400,"Payment method is invalid.");
  const paymentReference=String(req.body.paymentReference ?? "").trim().slice(0,100);
  const otherPaymentName=method==="Other E-Payment"?text(req.body.otherPaymentName,"Payment method name",100):null;
  if(method==="Cash") {
    void paymentReference;
  } else if(!paymentReference) throw new HttpError(400,"Payment reference is required.");
  const result=await withTransaction(async(conn)=>{
    let normalized;
    try { normalized=aggregateSaleQuantities(items,getProductId); }
    catch(error) { if(error instanceof HttpError) throw error; throw new HttpError(400,error.message); }
    let totalCents=0; const lines=[];
    for(const [id,qty] of normalized){
      const [[p]]=await conn.query("SELECT p.product_id,p.sku,p.productName,p.quantityStock,p.sellingPrice,u.unitName FROM product p JOIN unit u ON u.unit_id=p.unit_id WHERE p.product_id=? AND p.isActive=1 FOR UPDATE",[id]);
      if(!p) throw new HttpError(404,"A sale product is no longer available.");
      if(p.quantityStock<qty) throw new HttpError(409,`Insufficient stock for ${p.productName}.`);
      const price=Number(p.sellingPrice), subtotal=Math.round(price*100)*qty; totalCents+=subtotal;
      if(!Number.isSafeInteger(totalCents)||totalCents>9999999999) throw new HttpError(400,"Sale total exceeds the supported limit.");
      lines.push({id,qty,p,price,subtotal:subtotal/100});
    }
    const total=totalCents/100, received=method==="Cash"?amount(req.body.received,"Cash received"):total;
    if(received<total) throw new HttpError(400,"Cash received is less than the sale total.");
    const change=method==="Cash"?received-total:0;
    const remarks=method==="Cash"
      ? "Payment: Cash"
      : method==="GCash"
        ? `Payment: GCash; Reference: ${paymentReference}`
        : `Payment: Other E-Payment; Reference: ${paymentReference}; OtherMethod: ${otherPaymentName}`;
    const [bt]=await conn.query("INSERT INTO business_transaction (transaction_number,transaction_type,user_id,total_amount,payment_status,amount_received,change_amount,remarks,payment_reference,payment_method_name) VALUES (NULL,'Sale',?,?,'Paid',?,?,?,?,?)",[req.user.userId,total,received,change,remarks,method==="Cash"?null:paymentReference,otherPaymentName]);
    const no=bt.insertId;
    await conn.query("UPDATE business_transaction SET transaction_number=? WHERE transaction_id=?",[no,bt.insertId]);
    for(const line of lines){
      await conn.query("UPDATE product SET quantityStock=quantityStock-? WHERE product_id=? AND quantityStock>=?",[line.qty,line.id,line.qty]);
      await conn.query("INSERT INTO order_details (transaction_id,product_id,quantity,unit_price,subtotal) VALUES (?,?,?,?,?)",[bt.insertId,line.id,line.qty,line.price,line.subtotal]);
    }
    const [[cashCategory]]=await conn.query("SELECT category_cat_id FROM cash_flow_category WHERE category_name='Sales' AND category_type='Cash in' LIMIT 1");
    if(cashCategory) await conn.query("INSERT INTO cash_flow (transaction_id,user_id,category_cat_id,amount,payment_method,transaction_date,description) VALUES (?,?,?,?,?,CURRENT_DATE(),?)",[bt.insertId,req.user.userId,cashCategory.category_cat_id,total,method,`POS sale R-${String(no).padStart(4,"0")}`]);
    const [[user]]=await conn.query("SELECT CONCAT(first_name,' ',last_name) AS name FROM employee_info WHERE employee_id=?",[req.user.employeeId]);
    const [[timestamp]]=await conn.query("SELECT transaction_date FROM business_transaction WHERE transaction_id=?",[bt.insertId]);
    const createdAt=timestamp.transaction_date;
    return {sale:{id:`R-${String(no).padStart(4,"0")}`,date:String(createdAt).slice(0,10),createdAt,cashier:user.name,items:lines.map(({id,qty,p,price})=>({productId:`p${id}`,sku:p.sku,name:p.productName,unit:p.unitName,price,qty})),subtotal:total,total,payment:{method,received,change,reference:paymentReference,otherMethod:otherPaymentName??""},status:"paid"}};
  });
  res.status(201).json(result.sale);
}));

router.patch("/sales/:id/payment-reference", requireRole("owner","cashier"), route(async(req,res)=>{
  const ref=String(req.params.id).replace(/^R-/,"");
  const saleNo=positiveInt(ref,"Sale ID");
  const reference=text(req.body.reference,"Payment reference",100);
  await withTransaction(async(conn)=>{
    const [[sale]]=await conn.query(
      "SELECT transaction_id,user_id,remarks,payment_reference,payment_method_name,voided_at,payment_status FROM business_transaction WHERE (transaction_number=? OR transaction_id=?) AND transaction_type='Sale' FOR UPDATE",
      [saleNo,saleNo],
    );
    if(!sale||sale.voided_at||sale.payment_status!=="Paid") throw new HttpError(404,"Paid sale not found.");
    if(req.user.role==="cashier"&&sale.user_id!==req.user.userId) throw new HttpError(403,"You can only edit payment references for your own sales.");
    const remarks=String(sale.remarks??"");
    const method=remarks.match(/^Payment:\s*([^;]+)/)?.[1]?.trim()??"Cash";
    if(!["GCash","Other E-Payment"].includes(method)) throw new HttpError(400,"Only electronic payment references can be edited.");
    const oldReference=sale.payment_reference??remarks.match(/Reference:\s*([^;]+)/)?.[1]?.trim()??"";
    const oldOtherMethod=sale.payment_method_name??remarks.match(/OtherMethod:\s*([^;]+)/)?.[1]?.trim()??"";
    const newOtherMethod=method==="Other E-Payment"?text(req.body.otherPaymentName,"Payment method name",100):"";
    const newRemarks=method==="GCash"
      ? `Payment: GCash; Reference: ${reference}`
      : `Payment: Other E-Payment; Reference: ${reference}; OtherMethod: ${newOtherMethod}`;
    await conn.query(
      "INSERT INTO sale_payment_audit (transaction_id,changed_by,old_method,old_reference,old_other_method,new_method,new_reference,new_other_method) VALUES (?,?,?,?,?,?,?,?)",
      [sale.transaction_id,req.user.userId,method,oldReference,oldOtherMethod,method,reference,newOtherMethod],
    );
    await conn.query("UPDATE business_transaction SET remarks=?,payment_reference=?,payment_method_name=? WHERE transaction_id=?",[newRemarks,reference,method==="Other E-Payment"?newOtherMethod:null,sale.transaction_id]);
  });
  res.json({ok:true});
}));

export default router;
