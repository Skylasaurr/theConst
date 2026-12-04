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

export default function Inventory({ data, notify, readOnly = false, canDelete = true }) {
  const { products, categories } = data;
  const [category, setCategory] = useState("all");
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);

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

  const saveProduct = async (values) => {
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
  const renameCategory = async (id, name) => {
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
        {!readOnly && (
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
        onEdit={(product) => setDialog({ type: "form", product })}
        onDelete={(product) => setDialog({ type: "delete", product })}
        onAddStock={(product) => setDialog({ type: "stock", product })}
      />
      <ProductDetailsModal
        product={dialog?.type === "view" ? dialog.product : null}
        readOnly={readOnly}
        onClose={close}
        onEdit={(product) => setDialog({ type: "form", product })}
        onAddStock={(product) => setDialog({ type: "stock", product })}
      />
      <ProductFormModal
        open={dialog?.type === "form"}
        product={dialog?.product ?? null}
        categories={categories}
        products={products}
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
        onAdd={data.addCategory}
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
