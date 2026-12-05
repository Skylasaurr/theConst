import { HttpError } from "../errors.js";
import { amount, dateOnly, getProductId, positiveInt, text } from "../lib/validators.js";
import { createSku } from "../lib/sku.js";
import { moneyDiff } from "../lib/money.js";
import { attendanceSessionAt, validateClockIn } from "./attendanceValidation.js";

// What happens when the administrator approves each kind of request.
// Every approver runs inside the decision transaction and receives { conn, payload, request, requestId, user }.
const APPROVERS = {
  restock: async ({ conn, payload, request: r, requestId: id, user }) => {
      const productId=getProductId(payload.productId), quantity=Number(payload.quantity);
      if(!Number.isSafeInteger(quantity)||quantity<1) throw new HttpError(400,"Requested quantity is invalid.");
      const [u]=await conn.query("UPDATE product SET quantityStock=quantityStock+? WHERE product_id=? AND isActive=1",[quantity,productId]);
      if(!u.affectedRows) throw new HttpError(404,"Requested product not found.");
  },
  product_add: async ({ conn, payload, request: r, requestId: id, user }) => {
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
  },
  product_edit: async ({ conn, payload, request: r, requestId: id, user }) => {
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
  },
  category_add: async ({ conn, payload, request: r, requestId: id, user }) => {
      const name=text(payload.name,"Category",100);
      const [[existing]]=await conn.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) LIMIT 1",[name]);
      if(existing) throw new HttpError(409,"Category already exists.");
      await conn.query("INSERT INTO category (categoryName,categoryIcon) VALUES (?,?)",[name,"box"]);
  },
  category_edit: async ({ conn, payload, request: r, requestId: id, user }) => {
      const categoryId=positiveInt(payload.categoryId,"Category");
      const name=text(payload.name,"Category",100);
      const [[duplicate]]=await conn.query("SELECT category_id FROM category WHERE LOWER(categoryName)=LOWER(?) AND category_id<>? LIMIT 1",[name,categoryId]);
      if(duplicate) throw new HttpError(409,"Category already exists.");
      const [updated]=await conn.query("UPDATE category SET categoryName=? WHERE category_id=?",[name,categoryId]);
      if(!updated.affectedRows) throw new HttpError(404,"Category not found.");
  },
  dtr: async ({ conn, payload, request: r, requestId: id, user }) => {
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
  },
  void: async ({ conn, payload, request: r, requestId: id, user }) => {
      const ref=String(payload.saleId??"").replace(/^R-/,""); const saleNo=positiveInt(ref,"Sale ID");
      const [[sale]]=await conn.query("SELECT * FROM business_transaction WHERE (transaction_number=? OR transaction_id=?) AND transaction_type='Sale' FOR UPDATE",[saleNo,saleNo]);
      if(!sale||sale.voided_at) throw new HttpError(404,"Sale not found or already voided.");
      const [items]=await conn.query("SELECT product_id,quantity FROM order_details WHERE transaction_id=?",[sale.transaction_id]);
      for(const item of items) await conn.query("UPDATE product SET quantityStock=quantityStock+? WHERE product_id=?",[item.quantity,item.product_id]);
      await conn.query("UPDATE business_transaction SET voided_at=CURRENT_TIMESTAMP,payment_status='Voided',voided_by=?,void_reason=?,void_request_id=? WHERE transaction_id=?",[user.userId,r.reason,id,sale.transaction_id]);
      const refundAmount=moneyDiff(sale.amount_received,sale.change_amount);
      if(sale.payment_status==="Paid"&&refundAmount>0){
        const remarks=String(sale.remarks??"");
        const refundMethod=remarks.match(/^Payment:\s*([^;]+)/)?.[1]?.trim()??"Cash";
        const refundReference=remarks.match(/Reference:\s*([^;]+)/)?.[1]?.trim()??null;
        await conn.query(
          "INSERT INTO sale_refund (transaction_id,processed_by,amount,payment_method,payment_reference) VALUES (?,?,?,?,?)",
          [sale.transaction_id,user.userId,refundAmount,refundMethod,refundReference],
        );
      }
  },
  transaction: async ({ conn, payload, request: r, requestId: id, user }) => {
      const d=payload;
      if(!["Cash in","Cash out"].includes(d.type)) throw new HttpError(400,"Transaction type is invalid.");
      const flowType=d.type==="Cash in"?"Cash in":"Cash out";
      const requestedCategory=text(d.category,"Category",45);
      const categoryName=requestedCategory==="Other"?(flowType==="Cash in"?"Other income":"Other expense"):requestedCategory;
      const [[category]]=await conn.query("SELECT category_cat_id FROM cash_flow_category WHERE category_name=? AND category_type=? LIMIT 1",[categoryName,flowType]);
      if(!category) throw new HttpError(400,"Cash-flow category not found.");
      await conn.query("INSERT INTO cash_flow (user_id,category_cat_id,amount,payment_method,transaction_date,description) VALUES (?,?,?,?,?,?)",[user.userId,category.category_cat_id,amount(d.amount), "Cash",dateOnly(d.date),String(d.note??"").slice(0,100)||null]);
  },
};

/** Runs the side effect for an approved request (types such as "general" have none). */
export async function applyApproval(conn, request, payload, { requestId, user }) {
  const approve = APPROVERS[request.request_type];
  if (approve) await approve({ conn, payload, request, requestId, user });
}
