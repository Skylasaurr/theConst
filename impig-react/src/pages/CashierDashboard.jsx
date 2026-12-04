import { useMemo } from "react";
import Button from "../components/Button";
import Icon from "../components/Icon";
import KpiCard from "../components/KpiCard";
import Panel from "../components/Panel";
import SalesChart from "../components/SalesChart";
import StockBadge, { stockStatus } from "../components/StockBadge";
import { isoDate, peso, shortDateTime } from "../utils/format";
import { newestFirst, salesByDay } from "../services/salesService";

const RECENT_LIMIT = 6;
const ALERT_LIMIT = 6;

const itemCount = (sale) => sale.items.reduce((sum, item) => sum + item.qty, 0);

export default function CashierDashboard({ user, data, onPage }) {
  const { products, sales, requests } = data;

  const mine = useMemo(
    () => sales.filter((sale) => sale.cashier === user.name).sort(newestFirst),
    [sales, user.name],
  );
  const daily = useMemo(() => salesByDay(mine), [mine]);
  const today = daily[daily.length - 1];
  const itemsToday = useMemo(
    () => mine.filter((sale) => sale.date === isoDate()).reduce((sum, sale) => sum + itemCount(sale), 0),
    [mine],
  );
  const alerts = useMemo(
    () => products.filter((p) => stockStatus(p)[0] !== "ok").sort((a, b) => a.stock - b.stock),
    [products],
  );
  const openRequests = requests.filter((r) => r.by === user.name && ["pending", "appeal_pending"].includes(r.status)).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-sm text-muted">Your sales activity for today.</p>
        <Button variant="primary" onClick={() => onPage("pos")}>
          <Icon name="cart" className="h-4 w-4" /> New sale
        </Button>
      </div>

      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] overflow-hidden rounded-md border border-line bg-surface">
        <KpiCard label="Sales today" value={peso(today.value)} />
        <KpiCard label="Transactions today" value={today.count} />
        <KpiCard label="Items sold today" value={itemsToday} />
        <KpiCard label="Low-stock items" value={alerts.filter((p) => p.stock > 0).length} warn />
        <KpiCard label="Out of stock" value={alerts.filter((p) => p.stock <= 0).length} warn />
        <KpiCard label="Open requests" value={openRequests} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 gap-4">
          <Panel title="Sales, last 7 days">
            <SalesChart data={daily} />
          </Panel>

          <Panel title="Recent sales">
            {mine.length === 0 ? (
              <p className="m-0 py-3 text-muted">No sales recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                  <thead className="text-muted">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-3 font-semibold">Receipt</th>
                      <th className="py-2 pr-3 font-semibold">Time</th>
                      <th className="py-2 pr-3 text-right font-semibold">Items</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mine.slice(0, RECENT_LIMIT).map((sale) => (
                      <tr key={sale.id} className="border-b border-line last:border-0">
                        <td className="py-2 pr-3 whitespace-nowrap">{sale.id}</td>
                        <td className="py-2 pr-3 whitespace-nowrap text-muted">{shortDateTime(sale.createdAt)}</td>
                        <td className="py-2 pr-3 text-right">{itemCount(sale)}</td>
                        <td className="py-2 text-right font-semibold whitespace-nowrap">{peso(sale.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Button small variant="ghost" className="mt-3" onClick={() => onPage("pos")}>
              View all in POS
            </Button>
          </Panel>
        </div>

        <Panel title="Low-stock alerts" className="min-w-0">
          {alerts.length === 0 ? (
            <p className="m-0 py-3 text-muted">All products are sufficiently stocked.</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {alerts.slice(0, ALERT_LIMIT).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2.5 border-b border-line py-2 last:border-0">
                  <span className="min-w-0">
                    <span className="block truncate">{p.name}</span>
                    <small className="text-muted">{p.stock} {p.unit} left · min {p.min}</small>
                  </span>
                  <StockBadge product={p} />
                </li>
              ))}
            </ul>
          )}
          {alerts.length > ALERT_LIMIT && (
            <p className="m-0 mt-2 text-xs text-muted">{alerts.length - ALERT_LIMIT} more items need attention.</p>
          )}
          <Button small variant="ghost" className="mt-3" onClick={() => onPage("inv")}>
            View stock
          </Button>
        </Panel>
      </div>
    </div>
  );
}
