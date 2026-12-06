import { Router } from "express";
import { withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { sellers } from "../middleware/roles.js";
import { positiveInt, text } from "../lib/validators.js";
import { createSale, parseSaleRequest } from "../services/salesService.js";

const router = Router();

const normalizeGcashReference = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!/^\d{13}$/.test(digits)) throw new HttpError(400, "GCash reference number must contain exactly 13 digits.");
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
};

router.post("/sales", sellers, route(async (req, res) => {
  const request = parseSaleRequest(req.body);
  const sale = await withTransaction((conn) => createSale(conn, req.user, request));
  res.status(201).json(sale);
}));

router.patch("/sales/:id/payment-reference", sellers, route(async(req,res)=>{
  const ref=String(req.params.id).replace(/^R-/,"");
  const saleNo=positiveInt(ref,"Sale ID");
  let reference=text(req.body.reference,"Payment reference",100);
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
    if(method==="GCash") reference=normalizeGcashReference(reference);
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
