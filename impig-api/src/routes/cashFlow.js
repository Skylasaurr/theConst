import { Router } from "express";
import { pool } from "../db.js";
import { HttpError, route } from "../errors.js";
import { owner } from "../middleware/roles.js";
import { sellers } from "../middleware/roles.js";
import { amount, dateOnly, positiveInt, text } from "../lib/validators.js";
import { CASH_FLOW_SELECT, cashFlowShape } from "../lib/shapes.js";

const router = Router();

const PAGE = 200;

// Older ledger history than the bootstrap window, newest first. The cursor is (before, beforeId):
// rows strictly older than that date, or on that date with a smaller id (so a busy day can span pages).
router.get("/cash-flow", sellers, route(async (req, res) => {
  const before = dateOnly(req.query.before);
  const beforeId = req.query.beforeId === undefined ? null : positiveInt(req.query.beforeId, "Cursor ID");
  const [rows] = await pool.query(
    `${CASH_FLOW_SELECT} AND ${beforeId ? "(cf.transaction_date < ? OR (cf.transaction_date = ? AND cf.cash_flow_id < ?))" : "cf.transaction_date < ?"} ORDER BY cf.transaction_date DESC,cf.cash_flow_id DESC LIMIT ?`,
    [req.user.role, req.user.role, req.user.userId, ...(beforeId ? [before, before, beforeId] : [before]), PAGE + 1],
  );
  res.json({ rows: rows.slice(0, PAGE).map(cashFlowShape), hasMore: rows.length > PAGE });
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

export default router;
