import { useState } from "react";
import StatCard from "../components/StatCard";
import CategoryBrowser from "../components/CategoryBrowser";
import InventoryTable from "../components/InventoryTable";
import ProductFormModal from "../components/ProductFormModal";
import ProductDetailsModal from "../components/ProductDetailsModal";
import AddStockModal from "../components/AddStockModal";
import ManageCategoriesModal from "../components/ManageCategoriesModal";
import ImportProductsModal from "../components/ImportProductsModal";
import ConfirmDialog from "../components/ConfirmDialog";
import Button from "../components/Button";
import Icon from "../components/Icon";
import { stockStatus } from "../components/StockBadge";
import { peso } from "../utils/format";

export default function Inventory({ data, notify, role = "owner", readOnly = false, canDelete = true, onSendRequest }) {
  const { products, categories } = data;
  const [category, setCategory] = useState("all");
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const requestMode = role === "inventory";
  const isOwner = role === "owner";

  const low = products.filter((p) => stockStatus(p)[0] === "low").length;
  const out = products.filter((p) => stockStatus(p)[0] === "out").length;
  const value = products.reduce(
    (sum, p) => sum + p.price * Math.max(0, p.stock),
    0,
  );

  const stats = [
    {
      id: 1,
      label: "Total Items",
      value: products.length,
      note: `Across ${categories.length} categories`,
      tone: "green",
      icon: "box",
    },
    {
      id: 2,
      label: "Low Stock",
      value: low,
      note: "Items need attention",
      tone: "yellow",
      icon: "alert",
    },
    {
      id: 3,
      label: "Out of Stock",
      value: out,
      note: "Replenish these items",
      tone: "red",
      icon: "alertCircle",
    },
    {
      id: 4,
      label: "Inventory Value",
      value: peso(value),
      note: "Total stock valuation",
      tone: "orange",
      icon: "peso",
    },
  ];

  const cats = categories.map((c) => ({
    ...c,
    count: products.filter((p) => p.cat === c.name).length,
  }));
  const shown =
    category === "all" ? products : products.filter((p) => p.cat === category);

  const categoryId = (name) => categories.find((c) => c.name === name)?.id;
  const sendRequest = async (input) => {
    const saved = await data.submitRequest(input);
    if (saved) notify("Request sent to the Administrator");
    return !!saved;
  };
  const saveProduct = async (values) => {
    if (requestMode) {
      const { reason, ...fields } = values;
      const payload = dialog.product
        ? { productId: dialog.product.id, changes: { name: fields.name, categoryId: String(categoryId(fields.cat)), unit: fields.unit, price: fields.price, min: fields.min } }
        : { name: fields.name, categoryId: String(categoryId(fields.cat)), unit: fields.unit, price: fields.price, stock: fields.stock, min: fields.min };
      const type = dialog.product ? "product_edit" : "product_add";
      const text = dialog.product ? `Edit Product Information: ${dialog.product.name} → ${fields.name}` : `Add New Product: ${fields.name} (${fields.unit})`;
      if (await sendRequest({ text, reason, type, payload })) close();
      return;
    }
    if (dialog.product) {
      if (!(await data.updateProduct(dialog.product.id, values))) return;
      notify(`Saved changes to ${values.name}`);
    } else {
      if (!(await data.addProduct(values))) return;
      notify(`${values.name} added to inventory`);
    }
    close();
  };
  const addStock = async (product, qty) => {
    if (!(await data.addStock(product.id, qty))) return;
    notify(`Added ${qty} ${product.unit} to ${product.name}`);
    close();
  };
  const removeProduct = async () => {
    if (!canDelete) return;
    if (!(await data.deleteProduct(dialog.product.id))) return;
    notify(`${dialog.product.name} deleted`);
    close();
  };
  const importProducts = async ({ created = 0, updated = 0 }) => {
    await data.importProducts();
    notify(`Imported ${created} new product${created === 1 ? "" : "s"}${updated ? ` and updated ${updated}` : ""}`);
    close();
  };
  const addCategory = async (name, reason) => {
    if (!requestMode) return data.addCategory(name);
    return sendRequest({ text: `Add New Category: ${name.trim()}`, reason, type: "category_add", payload: { name: name.trim() } });
  };
  const renameCategory = async (id, name, reason) => {
    if (requestMode) {
      const old = categories.find((c) => c.id === id)?.name ?? "Category";
      return sendRequest({ text: `Edit Existing Category: ${old} → ${name.trim()}`, reason, type: "category_edit", payload: { categoryId: String(id), name: name.trim() } });
    }
    const old = categories.find((c) => c.id === id)?.name;
    const ok = await data.renameCategory(id, name);
    if (ok && category === old) setCategory(name.trim());
    return ok;
  };
  const removeCategory = async (c) => {
    if (!canDelete) return;
    if (await data.deleteCategory(c.id)) {
      if (category === c.name) setCategory("all");
      notify(`Category "${c.name}" deleted`);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col flex-wrap gap-2.5 sm:flex-row">
        {isOwner && (
          <Button onClick={() => setDialog({ type: "import" })}>
            <Icon name="upload" /> Import Excel
          </Button>
        )}

        {!readOnly && (
          <Button
            variant="primary"
            onClick={() => setDialog({ type: "form", product: null })}
          >
            <Icon name="plus" /> Add Product
          </Button>
        )}
        {!readOnly && (
          <Button onClick={() => setDialog({ type: "categories" })}>
            <Icon name="list" /> Manage Categories
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.id} {...s} />
        ))}
      </div>
      <CategoryBrowser
        categories={cats}
        selected={category}
        onSelect={setCategory}
      />
      <InventoryTable
        products={shown}
        category={category}
        onView={(product) => setDialog({ type: "view", product })}
        readOnly={readOnly}
        canDelete={canDelete}
        onSendRequest={onSendRequest}
        onEdit={(product) => setDialog({ type: "form", product })}
        onDelete={(product) => setDialog({ type: "delete", product })}
        onAddStock={(product) => setDialog({ type: "stock", product })}
      />
      <ProductDetailsModal
        product={dialog?.type === "view" ? dialog.product : null}
        readOnly={readOnly}
        onSendRequest={(product) => { close(); onSendRequest?.(product); }}
        onClose={close}
        onEdit={(product) => setDialog({ type: "form", product })}
        onAddStock={(product) => setDialog({ type: "stock", product })}
      />
      <ProductFormModal
        open={dialog?.type === "form"}
        product={dialog?.product ?? null}
        categories={categories}
        products={products}
        requestMode={requestMode}
        onSubmit={saveProduct}
        onClose={close}
      />
      <AddStockModal
        open={dialog?.type === "stock"}
        products={products}
        initial={dialog?.product ?? null}
        onSubmit={addStock}
        onClose={close}
      />
      <ManageCategoriesModal
        open={dialog?.type === "categories"}
        categories={categories}
        products={products}
        onAdd={addCategory}
        requestMode={requestMode}
        onRename={renameCategory}
        onDelete={removeCategory}
        canDelete={canDelete}
        onClose={close}
      />
      <ImportProductsModal
        open={dialog?.type === "import"}
        categories={categories}
        onImport={importProducts}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog?.type === "delete"}
        title="Delete product?"
        message="This action can't be undone."
        detail={dialog?.product?.name}
        onConfirm={removeProduct}
        onClose={close}
      />
    </div>
  );
}
