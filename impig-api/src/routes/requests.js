import { Router } from "express";
import { pool, withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { owner } from "../middleware/roles.js";
import { amount, getProductId, positiveInt, text } from "../lib/validators.js";
import { applyApproval } from "../services/requestApproval.js";

const router = Router();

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
    if(status==="approved") await applyApproval(conn,r,payload,{requestId:id,user:req.user});
    await conn.query("INSERT INTO employee_request_history (request_id,actor_user_id,action,old_status,new_status,reason) VALUES (?,?,?,?,?,?)",[id,req.user.userId,`decision_${status}`,r.status,status,decisionReason]);
    await conn.query("UPDATE employee_request SET status=?,decided_by=?,decided_at=CURRENT_TIMESTAMP,decision_reason=CASE WHEN ?='rejected' THEN ? ELSE decision_reason END WHERE request_id=?",[status,req.user.userId,status,decisionReason,id]);
  });
  res.json({ok:true,status});
}));

export default router;
