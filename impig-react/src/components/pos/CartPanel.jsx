import Panel from "../Panel";
import Button from "../Button";
import Icon from "../Icon";
import CartRow from "./CartRow";
import { inputClass } from "../Field";
import { PAYMENT_METHODS } from "../../constants/sales";
import { formatGcashReference, peso } from "../../utils/format";
import { roundMoney, validateCheckout } from "../../services/salesService";

const quickAmounts = (total) => {
  const options = [total, ...[100, 500, 1000].map((step) => Math.ceil(total / step) * step)];
  return [...new Set(options)].slice(0, 4);
};

export default function CartPanel({
  cart,
  products,
  error,
  busy,
  onCheckout,
  onClear,
  onNotify,
}) {
  const cash = cart.method === "Cash";
  const problem = validateCheckout({
    items: cart.items,
    products,
    method: cart.method,
    received: cart.received,
    paymentReference: cart.paymentReference,
    otherPaymentName: cart.otherPaymentName,
  });
  const received = Number(cart.received);
  const change =
    cash && cart.received !== "" ? roundMoney(received - cart.total) : null;

  const changeQty = (productId, qty) => {
    const message = cart.setQty(productId, qty);
    if (message) onNotify(message);
  };

  const setReceived = (value) => {
    if (/^\d*\.?\d{0,2}$/.test(value)) cart.setReceived(value);
  };

  return (
    <Panel className="p-0">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="m-0 font-display text-[22px] font-bold">Current sale</h2>
        <span className="rounded-full border border-ok bg-ok/15 px-2.5 py-0.5 text-xs font-semibold text-ok">
          {cart.count} {cart.count === 1 ? "item" : "items"}
        </span>
      </div>

      <div className="px-4">
        {cart.items.length === 0 ? (
          <p className="m-0 py-8 text-center text-muted">
            No items yet. Enter a product code or tap a product's cart button.
          </p>
        ) : (
          <ul className="m-0 max-h-[38dvh] list-none overflow-y-auto p-0">
            {cart.items.map((item) => (
              <CartRow
                key={item.productId}
                item={item}
                stock={products.find((p) => p.id === item.productId)?.stock ?? item.qty}
                onQty={changeQty}
                onRemove={cart.remove}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t border-line px-4 py-3">
        <div className="flex justify-between text-sm text-muted">
          <span>Subtotal</span>
          <span>{peso(cart.subtotal)}</span>
        </div>
        <div className="flex items-baseline justify-between">
          <b>Total</b>
          <b className="font-display text-[34px] leading-none">{peso(cart.total)}</b>
        </div>
      </div>

      <div className="space-y-3 border-t border-line px-4 py-3">
        <div>
          <p className="m-0 mb-1.5 text-sm font-semibold">Mode of payment</p>
          <div role="group" aria-label="Mode of payment" className="grid grid-cols-2 gap-2">
            {PAYMENT_METHODS.map((method) => (
              <Button
                key={method}
                aria-pressed={cart.method === method}
                variant={cart.method === method ? "green" : "default"}
                onClick={() => cart.setMethod(method)}
              >
                {method}
              </Button>
            ))}
          </div>
        </div>

        {cash ? (
          <div>
            <label htmlFor="cash-received" className="mb-1.5 block text-sm font-semibold">
              Cash received
            </label>
            <input
              id="cash-received"
              type="text"
              inputMode="decimal"
              value={cart.received}
              onChange={(e) => setReceived(e.target.value)}
              placeholder="0.00"
              className={inputClass}
            />
            {cart.total > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickAmounts(cart.total).map((amount, index) => (
                  <Button key={amount} small onClick={() => cart.setReceived(String(amount))}>
                    {index === 0 ? "Exact" : peso(amount)}
                  </Button>
                ))}
              </div>
            )}
            {change !== null && (
              <p className={`m-0 mt-2 text-sm font-semibold ${change < 0 ? "text-bad" : "text-ok"}`}>
                {change < 0 ? `Short by ${peso(-change)}` : `Change: ${peso(change)}`}
              </p>
            )}
          </div>
        ) : cart.method === "GCash" ? (
          <div>
            <label htmlFor="gcash-reference" className="mb-1.5 block text-sm font-semibold">
              GCash reference number <span className="text-bad">*</span>
            </label>
            <input
              id="gcash-reference"
              value={cart.paymentReference}
              onChange={(e) => cart.setPaymentReference(formatGcashReference(e.target.value))}
              placeholder="Enter GCash reference number"
              inputMode="numeric"
              pattern="[0-9]{4} [0-9]{3} [0-9]{6}"
              maxLength={15}
              className={inputClass}
              required
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="epayment-name" className="mb-1.5 block text-sm font-semibold">
                Payment method <span className="text-bad">*</span>
              </label>
              <input
                id="epayment-name"
                value={cart.otherPaymentName}
                onChange={(e) => cart.setOtherPaymentName(e.target.value)}
                placeholder="e.g. Maya"
                className={inputClass}
                required
              />
            </div>
            <div>
              <label htmlFor="epayment-reference" className="mb-1.5 block text-sm font-semibold">
                Reference number <span className="text-bad">*</span>
              </label>
              <input
                id="epayment-reference"
                value={cart.paymentReference}
                onChange={(e) => cart.setPaymentReference(e.target.value)}
                placeholder="Enter reference number"
                className={inputClass}
                required
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="m-0 text-sm text-bad">
            {error}
          </p>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button variant="primary" onClick={onCheckout} disabled={busy || !!problem}>
            <Icon name="printer" /> Complete sale
          </Button>
          <Button onClick={onClear} disabled={busy || cart.items.length === 0}>
            Clear
          </Button>
        </div>
        {problem && cart.items.length > 0 && (
          <p className="m-0 text-[13px] text-muted">{problem}</p>
        )}
      </div>
    </Panel>
  );
}
