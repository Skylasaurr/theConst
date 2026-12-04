import Icon from "../Icon";
import { peso, pluralUnit } from "../../utils/format";

export default function ProductCard({ product, inCart, onAdd }) {
  const out = product.stock <= 0;
  const low = !out && product.stock <= product.min;
  const atLimit = !out && inCart >= product.stock;

  return (
    <div
      className={`flex flex-col justify-between gap-3 rounded-md border border-line bg-surface p-3 ${
        out ? "opacity-60" : ""
      }`}
    >
      <div className="min-w-0">
        <h3 className="m-0 line-clamp-2 text-[15px] leading-snug font-semibold">
          {product.name}
        </h3>
        <p className={`m-0 mt-0.5 text-[13px] ${out ? "text-bad" : low ? "text-warn" : "text-muted"}`}>
          {out
            ? "Out of stock"
            : `${product.stock.toLocaleString()} ${pluralUnit(product.unit, product.stock)} available`}
        </p>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div>
          <b className="font-display text-[22px] leading-none">{peso(product.price)}</b>
          <small className="block text-xs text-muted">per {product.unit}</small>
        </div>

        <button
          type="button"
          onClick={() => onAdd(product)}
          disabled={out || atLimit}
          aria-label={`Add ${product.name} to the sale`}
          className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded border border-accent bg-accent text-accent-ink hover:brightness-95 disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:text-muted disabled:opacity-100"
        >
          <Icon name="cart" className="h-5 w-5" />
          {inCart > 0 && (
            <span className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-ok px-1 text-[11px] font-bold text-white">
              {inCart}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
