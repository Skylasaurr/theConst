import { useState } from "react";
import Icon from "../Icon";
import { peso } from "../../utils/format";

const stepper =
  "grid h-8 w-8 cursor-pointer place-items-center rounded border border-line bg-surface hover:border-muted disabled:cursor-not-allowed disabled:opacity-50";

export default function CartRow({ item, stock, onQty, onRemove }) {
  const [draft, setDraft] = useState(null);

  const commit = () => {
    if (draft !== null && draft !== "") onQty(item.productId, draft);
    setDraft(null);
  };

  return (
    <li className="flex items-start gap-3 border-b border-line py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-semibold break-words">{item.name}</p>
        <p className="m-0 text-[13px] text-muted">
          {item.sku} · {peso(item.price)} each
        </p>
        <div className="mt-2 flex items-center gap-1.5">
          <button
            type="button"
            className={stepper}
            onClick={() => onQty(item.productId, item.qty - 1)}
            disabled={item.qty <= 1}
            aria-label={`Decrease quantity of ${item.name}`}
          >
            <Icon name="minus" />
          </button>
          <input
            type="text"
            inputMode="numeric"
            value={draft ?? String(item.qty)}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            aria-label={`Quantity of ${item.name}`}
            className="h-8 w-14 rounded border border-line bg-surface text-center focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            className={stepper}
            onClick={() => onQty(item.productId, item.qty + 1)}
            disabled={item.qty >= stock}
            aria-label={`Increase quantity of ${item.name}`}
          >
            <Icon name="plus" />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-2">
        <b className="whitespace-nowrap">{peso(item.price * item.qty)}</b>
        <button
          type="button"
          onClick={() => onRemove(item.productId)}
          aria-label={`Remove ${item.name} from the sale`}
          className="cursor-pointer rounded p-1 text-muted hover:text-bad"
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}
