import { useMemo, useRef, useState } from "react";
import Panel from "../components/Panel";
import Button from "../components/Button";
import Modal from "../components/Modal";
import Icon from "../components/Icon";
import { inputClass } from "../components/Field";
import ProductCard from "../components/pos/ProductCard";
import CartPanel from "../components/pos/CartPanel";
import MySalesPanel from "../components/pos/MySalesPanel";
import ReceiptModal from "../components/pos/ReceiptModal";
import useLoading from "../hooks/useLoading";
import { POS_PAGE_SIZE } from "../constants/sales";
import { formatGcashReference, peso } from "../utils/format";
import { searchProducts } from "../services/productService";
import { newestFirst, validateCheckout } from "../services/salesService";
import { pendingVoidSaleIds } from "../services/requestService";

export default function POS({ data, cart, user, notify }) {
  const { products, categories, salesLog, requests } = data;
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [visible, setVisible] = useState(POS_PAGE_SIZE);
  const [checkoutError, setCheckoutError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState("");
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [otherPaymentName, setOtherPaymentName] = useState("");
  const codeRef = useRef(null);
  const saleRef = useRef(null);
  const loading = useLoading(800);

  const matches = useMemo(
    () => searchProducts(products, { query, category }),
    [products, query, category],
  );
  const inCart = useMemo(
    () => Object.fromEntries(cart.items.map((i) => [i.productId, i.qty])),
    [cart.items],
  );
  const mySales = useMemo(
    () => salesLog.filter((s) => s.cashier === user.name).sort(newestFirst),
    [salesLog, user.name],
  );
  const pendingVoids = useMemo(() => pendingVoidSaleIds(requests), [requests]);

  const addProduct = (product) => {
    const error = cart.add(product);
    if (error) notify(error);
  };

  const submitCode = (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    const matchesBySku = products.filter((p) => p.sku.trim().toLowerCase() === code.trim().toLowerCase());
    const product = matchesBySku.length === 1 ? matchesBySku[0] : null;

    if (!product) {
      setCodeError(matchesBySku.length > 1
        ? `SKU "${code.trim()}" is ambiguous. Ask an administrator to correct duplicate SKUs.`
        : `No active product found for SKU "${code.trim()}".`);
      return;
    }

    const error = cart.add(product);
    setCodeError(error ?? "");
    if (!error) setCode("");
    codeRef.current?.focus();
  };

  const checkout = () => {
    const error = validateCheckout({
      items: cart.items,
      products,
      method: cart.method,
      received: cart.received,
      paymentReference: cart.paymentReference,
      otherPaymentName: cart.otherPaymentName,
    });
    if (error) {
      setCheckoutError(error);
      return;
    }
    setCheckoutError("");
    loading.run("Processing payment", async () => {
      const result = await data.completeSale({
        items: cart.items,
        method: cart.method,
        received: cart.received,
        paymentReference: cart.paymentReference,
        otherPaymentName: cart.otherPaymentName,
        cashier: user.name,
      });
      if (!result?.ok) {
        if (result?.error) setCheckoutError(result.error);
        return;
      }
      cart.clear();
      setReceipt(result.sale);
      notify(`Sale ${result.sale.id} completed`);
    });
  };

  const clearSale = () => {
    cart.clear();
    setCheckoutError("");
  };

  const closeVoid = () => {
    setVoidTarget(null);
    setVoidReason("");
  };
  const closePaymentEdit = () => {
    setPaymentTarget(null);
    setPaymentReference("");
    setOtherPaymentName("");
  };
  const savePaymentEdit = async (e) => {
    e.preventDefault();
    if (!paymentTarget || !paymentReference.trim()) return;
    if (paymentTarget.payment?.method === "GCash") {
      const digits = paymentReference.replace(/\D/g, "");
      if (!/^\d{13}$/.test(digits)) return;
    }
    if (!(await data.updateSalePayment(paymentTarget.id, paymentReference.trim(), otherPaymentName.trim()))) return;
    notify("Payment reference updated");
    closePaymentEdit();
  };

  const sendVoid = async (e) => {
    e.preventDefault();
    if (!voidReason.trim()) return;
    if (!(await data.requestVoid(voidTarget, user.name, voidReason.trim()))) return;
    notify("Void request sent to the owner");
    closeVoid();
  };

  const closeReceipt = () => {
    setReceipt(null);
    codeRef.current?.focus();
  };

  return (
    <>
      <p className="m-0 mb-4 text-muted">
        Record sales and take payments. You can see your own sales and request a void for the owner to approve.
      </p>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel>
            <form onSubmit={submitCode}>
              <label htmlFor="pos-code" className="mb-1.5 block text-sm font-semibold">
                Enter or Scan Product SKU
              </label>
              <div className="flex gap-2">
                <input
                  id="pos-code"
                  ref={codeRef}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setCodeError("");
                  }}
                  placeholder="Enter or scan a product SKU"
                  autoFocus
                  autoComplete="off"
                  aria-invalid={!!codeError}
                  className={inputClass}
                />
                <Button type="submit" variant="primary" className="shrink-0">
                  Add item
                </Button>
              </div>
              {codeError ? (
                <p role="alert" className="m-0 mt-1.5 text-[13px] text-bad">
                  {codeError}
                </p>
              ) : (
                <p className="m-0 mt-1.5 text-[13px] text-muted">
                  Type the SKU of a product and press Enter. It will add 1 pc to the current sale.
                </p>
              )}
            </form>

            <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_220px]">
              <div className="relative">
                <Icon
                  name="search"
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisible(POS_PAGE_SIZE);
                  }}
                  placeholder="Or search products by name or SKU"
                  aria-label="Search products"
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setVisible(POS_PAGE_SIZE);
                }}
                aria-label="Filter by category"
                className={inputClass}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 max-h-[420px] overflow-y-auto pr-1 grid grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))] gap-3">
              {matches.slice(0, visible).map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  inCart={inCart[product.id] ?? 0}
                  onAdd={addProduct}
                />
              ))}
            </div>

            {matches.length === 0 && (
              <p className="m-0 py-8 text-center text-muted">No products match your search.</p>
            )}

            {matches.length > visible && (
              <div className="mt-4 text-center">
                <Button onClick={() => setVisible(visible + POS_PAGE_SIZE)}>
                  Show more ({matches.length - visible} left)
                </Button>
              </div>
            )}
        </Panel>

        <div ref={saleRef} className="min-w-0">
          <CartPanel
            cart={cart}
            products={products}
            error={checkoutError}
            busy={!!loading.modal}
            onCheckout={checkout}
            onClear={clearSale}
            onNotify={notify}
          />
        </div>

        <div className="min-w-0 lg:col-start-1">
          <MySalesPanel
            sales={mySales}
            pendingVoids={pendingVoids}
            onView={setReceipt}
            onRequestVoid={setVoidTarget}
            onEditPayment={(sale) => {
              setPaymentTarget(sale);
              setPaymentReference(
                sale.payment?.method === "GCash"
                  ? formatGcashReference(sale.payment?.reference)
                  : (sale.payment?.reference ?? ""),
              );
              setOtherPaymentName(sale.payment?.otherMethod ?? "");
            }}
          />
        </div>
      </div>

      {cart.items.length > 0 && (
        <button
          type="button"
          onClick={() => saleRef.current?.scrollIntoView({ behavior: "smooth" })}
          className="fixed right-4 bottom-4 z-30 flex cursor-pointer items-center gap-2 rounded-full border border-accent bg-accent px-4 py-2.5 font-semibold text-accent-ink shadow-lg lg:hidden"
        >
          <Icon name="cart" />
          {cart.count} {cart.count === 1 ? "item" : "items"} · {peso(cart.total)}
        </button>
      )}

      <ReceiptModal sale={receipt} onClose={closeReceipt} />

      <Modal open={!!paymentTarget} title="Edit e-payment details" onClose={closePaymentEdit}>
        {paymentTarget && (
          <form onSubmit={savePaymentEdit}>
            <p className="m-0 mb-3 text-sm text-muted">
              Receipt {paymentTarget.id}. Transaction amount and other financial details cannot be changed here.
            </p>
            {paymentTarget.payment?.method === "Other E-Payment" && (
              <label className="mb-3 block text-sm font-semibold">
                Payment method
                <input className={`${inputClass} mt-1`} value={otherPaymentName} onChange={(e) => setOtherPaymentName(e.target.value)} required />
              </label>
            )}
            <label className="block text-sm font-semibold">
              Reference number
              <input
                className={`${inputClass} mt-1`}
                value={paymentReference}
                onChange={(e) => setPaymentReference(
                  paymentTarget.payment?.method === "GCash"
                    ? formatGcashReference(e.target.value)
                    : e.target.value,
                )}
                inputMode={paymentTarget.payment?.method === "GCash" ? "numeric" : "text"}
                pattern={paymentTarget.payment?.method === "GCash" ? "[0-9]{4} [0-9]{3} [0-9]{6}" : undefined}
                maxLength={paymentTarget.payment?.method === "GCash" ? 15 : undefined}
                required
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={closePaymentEdit}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!paymentReference.trim() || (paymentTarget.payment?.method === "Other E-Payment" && !otherPaymentName.trim())}>Save details</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!voidTarget}
        title="Request void"
        subtitle="The owner reviews this request. The sale stays as paid until it is approved."
        onClose={closeVoid}
      >
        {voidTarget && (
          <form onSubmit={sendVoid}>
            <p className="m-0 mb-3 text-sm">
              Receipt <b>{voidTarget.id}</b> · {peso(voidTarget.total)}
            </p>
            <label htmlFor="void-reason" className="block text-sm font-semibold">
              Reason
            </label>
            <textarea
              id="void-reason"
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Why should this sale be voided?"
              className={`${inputClass} mt-1`}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={closeVoid}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!voidReason.trim()}>
                Send request
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {loading.modal}
    </>
  );
}
