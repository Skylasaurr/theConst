import { useEffect, useState } from "react";
import Modal from "./Modal";
import Button from "./Button";

const TYPES_BY_ROLE = {
  cashier: {
    "Request Restock": "Item and quantity needed",
    "Report Product or Pricing Issue": "Describe the product or pricing issue",
    "Report POS Problem": "Describe the POS problem",
    "Request Transaction Assistance": "Describe the transaction that needs assistance",
    "Other Cashier Concern": "What do you need?",
  },
  inventory: {
    "Add New Product": "Propose a new inventory product",
    "Edit Product Information": "Propose product information changes",
    "Add New Category": "Request a category",
    "Edit Existing Category": "Propose a category name change",
    "Request Restock": "Item and quantity needed",
    "Other Inventory Concern": "What do you need?",
  },
};

const TYPE_LABELS = {
  restock: "Request Restock",
  product_add: "Add New Product",
  product_edit: "Edit Product Information",
  category_add: "Add New Category",
  category_edit: "Edit Existing Category",
  inventory_concern: "Other Inventory Concern",
};
const label = "block text-sm font-semibold";
const field = "rounded border border-line bg-surface px-3 py-2 text-ink";

export default function NewRequestModal({
  open,
  onClose,
  onSubmit,
  role = "cashier",
  products = [],
  categories = [],
  initialRequest,
  editing = null,
}) {
  const TYPES = TYPES_BY_ROLE[role] ?? TYPES_BY_ROLE.cashier;
  const firstType = Object.keys(TYPES)[0];
  const [type, setType] = useState(firstType);
  const [details, setDetails] = useState("");
  const [reason, setReason] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [price, setPrice] = useState("");
  const [minimum, setMinimum] = useState("0");
  const [categoryName, setCategoryName] = useState("");

  const editLabel = editing ? (TYPE_LABELS[editing.type] ?? (editing.type === "cashier_issue" ? editing.payload?.requestType : null)) : null;
  const legacyEdit = Boolean(editing && !editLabel);

  useEffect(() => {
    if (!open || !editing) return;
    const p = editing.payload ?? {};
    setType(editLabel ?? firstType);
    setReason(editing.reason ?? "");
    setProductId(p.productId ?? "");
    setQuantity(String(p.quantity ?? p.stock ?? ""));
    const source = p.changes ?? p;
    setName(source.name ?? "");
    setCategoryId(String(source.categoryId ?? ""));
    setCategoryName(editing.type === "category_add" || editing.type === "category_edit" ? (p.name ?? "") : "");
    setUnit(source.unit ?? "");
    setPrice(source.price != null ? String(source.price) : "");
    setMinimum(String(source.min ?? "0"));
    setDetails(legacyEdit ? editing.text : String(editing.text).replace(/^[^:]+:\s*/, ""));
  }, [open, editing]);

  useEffect(() => {
    if (!open || !initialRequest || editing) return;
    setType(initialRequest.type);
    setProductId(initialRequest.productId ?? "");
  }, [open, initialRequest]);

  const restock = type === "Request Restock";
  const addProduct = type === "Add New Product";
  const editProduct = type === "Edit Product Information";
  const addCategory = type === "Add New Category";
  const editCategory = type === "Edit Existing Category";
  const selectedProduct = products.find((p) => p.id === productId);
  const validWhole = (v, min = 0) => Number.isSafeInteger(Number(v)) && Number(v) >= min;

  const ready = Boolean(
    (restock
      ? productId && validWhole(quantity, 1)
      : addProduct
        ? name.trim() && categoryId && unit.trim() && Number(price) > 0 && validWhole(quantity) && validWhole(minimum)
        : editProduct
          ? productId && name.trim() && categoryId && unit.trim() && Number(price) > 0 && validWhole(minimum)
          : addCategory
            ? categoryName.trim()
            : editCategory
              ? categoryId && categoryName.trim()
              : details.trim()) && reason.trim(),
  );

  const reset = () => {
    setType(firstType);
    setDetails("");
    setReason("");
    setProductId("");
    setQuantity("");
    setCategoryId("");
    setName("");
    setUnit("");
    setPrice("");
    setMinimum("0");
    setCategoryName("");
  };
  const close = () => {
    reset();
    onClose();
  };
  useEffect(() => {
    if (!open) reset();
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    let payload;
    if (legacyEdit) payload = undefined;
    if (restock) payload = { productId, quantity: Number(quantity) };
    if (addProduct) payload = { name: name.trim(), categoryId, unit: unit.trim(), price: Number(price), stock: Number(quantity), min: Number(minimum) };
    if (editProduct) payload = { productId, changes: { name: name.trim(), categoryId, unit: unit.trim(), price: Number(price), min: Number(minimum) } };
    if (addCategory) payload = { name: categoryName.trim() };
    if (editCategory) payload = { categoryId, name: categoryName.trim() };

    const description = restock
      ? `${selectedProduct?.name ?? "Product"} restock: ${quantity}`
      : addProduct
        ? `${name.trim()} (${unit})`
        : editProduct
          ? `${selectedProduct?.name ?? "Product"}: ${name.trim()}`
          : addCategory
            ? categoryName.trim()
            : editCategory
              ? `${categories.find((c) => String(c.id) === categoryId)?.name ?? "Category"} → ${categoryName.trim()}`
              : details.trim();

    const result = await onSubmit({ type: legacyEdit ? null : type, details: description, reason: reason.trim(), payload });
    if (result !== false) reset();
  };

  return (
    <Modal open={open} title={editing ? "Edit request" : "New request"} subtitle={editing ? `${editing.id} can be edited until it is approved.` : undefined} onClose={close}>
      <form onSubmit={handleSubmit}>
        {!legacyEdit && <label htmlFor="req-type" className={label}>Request type</label>}
        {!legacyEdit && <select id="req-type" value={type} disabled={!!editing} onChange={(e) => {
          setType(e.target.value);
          setProductId("");
          setCategoryId("");
          setQuantity("");
        }} className={`${field} mt-1 w-full`}>
          {Object.keys(TYPES).map((t) => <option key={t}>{t}</option>)}
        </select>}

        {(restock || editProduct) && (
          <label className={`${label} mt-3`}>
            Product
            <select className={`${field} mt-1 w-full`} value={productId} onChange={(e) => {
              const id = e.target.value;
              const selected = products.find((p) => p.id === id);
              setProductId(id);
              if (editProduct && selected) {
                setName(selected.name);
                setCategoryId(String(categories.find((c) => c.name === selected.cat)?.id ?? ""));
                setUnit(selected.unit);
                setPrice(String(selected.price));
                setMinimum(String(selected.min));
              }
            }}>
              <option value="">Select a product</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
            </select>
          </label>
        )}

        {restock && (
          <label className={`${label} mt-3`}>
            Quantity requested
            <input className={`${field} mt-1 w-full`} type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </label>
        )}

        {(addProduct || editProduct) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className={label}>Product name
              <input className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={label}>Category
              <select className={`${field} mt-1 w-full`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className={label}>Unit
              <input className={`${field} mt-1 w-full`} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. pc, box" />
            </label>
            <label className={label}>Selling price
              <input className={`${field} mt-1 w-full`} type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
            {addProduct && <label className={label}>Starting quantity
              <input className={`${field} mt-1 w-full`} type="number" min="0" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </label>}
            <label className={label}>Low-stock threshold
              <input className={`${field} mt-1 w-full`} type="number" min="0" step="1" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
            </label>
          </div>
        )}

        {(addCategory || editCategory) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {editCategory && <label className={label}>Existing category
              <select className={`${field} mt-1 w-full`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>}
            <label className={label}>{editCategory ? "Proposed category name" : "Category name"}
              <input className={`${field} mt-1 w-full`} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
            </label>
          </div>
        )}

        {(legacyEdit || (!restock && !addProduct && !editProduct && !addCategory && !editCategory)) && (
          <>
            <label htmlFor="req-details" className={`${label} mt-3`}>Details</label>
            <input id="req-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder={TYPES[type]} className={`${field} mt-1 w-full`} />
          </>
        )}

        <label htmlFor="req-reason" className={`${label} mt-3`}>Reason</label>
        <textarea id="req-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this needed?" className={`${field} mt-1 w-full`} />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!ready} className="disabled:cursor-not-allowed disabled:opacity-50">{editing ? "Save changes" : "Send request"}</Button>
        </div>
      </form>
    </Modal>
  );
}
