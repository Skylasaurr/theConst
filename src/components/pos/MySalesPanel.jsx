import { useState } from "react";
import Panel from "../Panel";
import Button from "../Button";
import StatusBadge from "../StatusBadge";
import { MY_SALES_PAGE_SIZE } from "../../constants/sales";
import { peso, shortDateTime } from "../../utils/format";

const summary = (sale) => sale.items.map((i) => `${i.qty}× ${i.name}`).join(", ");

const statusOf = (sale, pendingVoids) => {
  if (sale.status === "voided") return ["absent", "Voided"];
  if (pendingVoids.has(sale.id)) return ["late", "Void requested"];
  return ["present", "Paid"];
};

const th = "px-2 py-2 text-[13px] font-semibold text-muted";

export default function MySalesPanel({ sales, pendingVoids, onView, onRequestVoid, onEditPayment }) {
  const [shown, setShown] = useState(MY_SALES_PAGE_SIZE);
  const rows = sales.slice(0, shown);

  return (
    <Panel title="My sales">
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Receipt</th>
              <th className={th}>Time</th>
              <th className={th}>Items</th>
              <th className={`${th} text-right`}>Total</th>
              <th className={th}>Payment</th>
              <th className={th}>Status</th>
              <th className={th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((sale) => {
              const [variant, label] = statusOf(sale, pendingVoids);
              const locked = variant !== "present";
              return (
                <tr key={sale.id} className="border-b border-line">
                  <td className="px-2 py-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onView(sale)}
                      className="cursor-pointer text-ink underline decoration-line underline-offset-2 hover:decoration-accent"
                    >
                      {sale.id}
                    </button>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{shortDateTime(sale.createdAt)}</td>
                  <td className="px-2 py-2">
                    <span className="block max-w-[260px] truncate" title={summary(sale)}>
                      {summary(sale)}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-right font-semibold whitespace-nowrap">
                    {peso(sale.total)}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{sale.payment?.method ?? "-"}</td>
                  <td className="px-2 py-2">
                    <StatusBadge variant={variant} small>
                      {label}
                    </StatusBadge>
                  </td>
                  <td className="px-2 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      {["GCash", "Other E-Payment"].includes(sale.payment?.method) && (
                        <Button small disabled={sale.status === "voided"} onClick={() => onEditPayment(sale)}>
                          Edit payment
                        </Button>
                      )}
                      <Button small disabled={locked} onClick={() => onRequestVoid(sale)}>Request void</Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-4 text-center text-muted">
                  No sales yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {sales.length > shown && (
        <div className="mt-3 text-center">
          <Button small onClick={() => setShown(shown + MY_SALES_PAGE_SIZE)}>
            Show more ({sales.length - shown} left)
          </Button>
        </div>
      )}
    </Panel>
  );
}
