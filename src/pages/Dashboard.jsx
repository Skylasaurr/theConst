import KpiCard from "../components/KpiCard";
import Panel from "../components/Panel";
import Button from "../components/Button";
import SalesChart from "../components/SalesChart";
import StockPanel from "../components/StockPanel";
import RequestsPanel from "../components/RequestsPanel";
import { peso, withinLastDays } from "../utils/format";
import { salesByDay } from "../services/salesService";

const Kpis = ({ children }) => (
  <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] overflow-hidden rounded-md border border-line bg-surface">
    {children}
  </div>
);
const Cols = ({ children }) => (
  <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
    {children}
  </div>
);

export default function Dashboard({ role, user, data, onDecide, onPage }) {
  const { products, requests, employees, attendance, transactions, sales } = data;
  const low = products.filter((p) => p.stock <= p.min).length;
  const out = products.filter((p) => p.stock <= 0).length;
  const clocked = employees.filter((e) => attendance[e.id]?.am?.timeIn || attendance[e.id]?.pm?.timeIn).length;
  const weekExpenses = transactions
    .filter((t) => t.type === "Cash out" && withinLastDays(t.date, 7))
    .reduce((sum, t) => sum + t.amount, 0);
  const dailySales = salesByDay(sales);
  const week = dailySales.reduce((t, d) => t + d.value, 0);
  const today = dailySales[dailySales.length - 1];

  if (role === "owner")
    return (
      <>
        <Kpis>
          <KpiCard label="Sales today" value={peso(today.value)} />
          <KpiCard label="Sales, last 7 days" value={peso(week)} />
          <KpiCard label="Expenses, last 7 days" value={peso(weekExpenses)} />
          <KpiCard label="Low or out of stock" value={low} warn />
          <KpiCard
            label="Staff clocked in"
            value={`${clocked} of ${employees.length}`}
          />
        </Kpis>
        <Cols>
          <Panel title="Sales, last 7 days">
            <SalesChart data={dailySales} />
          </Panel>
          <RequestsPanel
            requests={requests}
            products={products}
            onDecide={onDecide}
            onPage={onPage}
          />
        </Cols>
        <div className="mt-4">
          <StockPanel title="Low-stock alerts" products={products} />
        </div>
      </>
    );
  if (role === "cashier")
    return (
      <>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <section className="rounded-xl border border-[#dce9e2] bg-[#eaf4ef] p-6 sm:p-8">
              <p className="m-0 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-green-700">
                Your cashier workspace
              </p>
              <h2 className="m-0 mb-2 font-display text-2xl">Welcome back, {user.name}</h2>
              <p className="m-0 text-sm text-muted">Ready for a productive day? Start a new sale and keep your customers moving.</p>
            </section>
            <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3">
              <KpiCard label="My sales today" value={peso(today.value)} />
              <KpiCard label="My transactions today" value={today.count} />
              <KpiCard label="Low-stock items" value={low} warn />
            </div>
            <div className="mt-4">
              <StockPanel title="Low-stock alerts" products={products} />
            </div>
          </div>
          <div className="rounded-[10px] bg-[#123f47] p-5 text-white shadow-sm">
            <h3 className="m-0 font-display text-xl">Start serving</h3>
            <p className="mt-3 mb-5 text-sm leading-6 text-white/70">
              Ring up customers and the system deducts stock automatically.
            </p>
            <Button
              variant="primary"
              className="w-full bg-[#ffd56a] text-[#123f47] hover:bg-[#f4c84e]"
              onClick={() => onPage("pos")}
            >
              New sale
            </Button>
          </div>
        </div>
      </>
    );
  if (role === "inventory")
    return (
      <>
        <Kpis>
          <KpiCard label="Products" value={products.length} />
          <KpiCard label="Low stock" value={low - out} warn />
          <KpiCard label="Out of stock" value={out} warn />
        </Kpis>
        <StockPanel title="Restock soon" products={products} />
      </>
    );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="My information">
        <ul className="m-0 list-none p-0">
          {[
            ["Name", user.name],
            ["Employee no.", user.no],
            ["Position", user.pos],
            ["Contact", user.contact],
          ].map(([k, v]) => (
            <li
              key={k}
              className="flex justify-between gap-2.5 border-b border-line py-2 last:border-0"
            >
              <span>{k}</span>
              <b>{v}</b>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Today">
        <p className="mt-0 mb-3 text-muted">You have not timed in yet today.</p>
      </Panel>
    </div>
  );
}
