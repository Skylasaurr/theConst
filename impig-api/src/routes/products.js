import { Router } from "express";
import { pool } from "../db.js";
import { HttpError, route } from "../errors.js";
import { owner, inventory } from "../middleware/roles.js";
import { amount, getProductId, positiveInt, text } from "../lib/validators.js";
import { PRODUCT_SELECT, productShape } from "../lib/shapes.js";
import { createSku } from "../lib/sku.js";

const router = Router();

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

export default router;
