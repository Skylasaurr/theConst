import { useEffect, useState } from "react";
import Panel from "../components/Panel";
import Button from "../components/Button";
import NewRequestModal from "../components/NewRequestModal";

const STATUS = {
  pending: ["Pending", "text-warn"],
  appeal_pending: ["Appeal Pending", "text-warn"],
  approved: ["Approved", "text-ok"],
  rejected: ["Rejected", "text-bad"],
};

const TABS = [
  ["pending", "Pending"],
  ["appeal_pending", "Appeal Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["all", "All"],
];

const SUBTITLE = {
  inventory: "Requests you sent to the owner for inventory review.",
  cashier: "Requests you sent to the owner for cashier assistance.",
};

const stamp = (d) => {
  const date = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${date} · ${time}`;
};

const sentValue = (r) => r.sentAt ?? r.time;
const sentTime = (r) => (sentValue(r) ? new Date(sentValue(r)).getTime() : 0);

const statusKey = (r) => {
  const key = String(r.status ?? "pending").toLowerCase();
  return STATUS[key] ? key : "pending";
};

const th = "py-2 pr-4 font-semibold";
const td = "py-3 pr-4 align-top";
const field = "rounded border border-line bg-surface px-3 py-2 text-ink";

export default function MyRequests({
  role = "cashier",
  requests = [],
  products = [],
  categories = [],
  user,
  onCreate,
  onUpdate,
  onAppeal,
  notify,
  initialRequest,
  onClearInitialRequest,
}) {
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (initialRequest) setFormOpen(true);
  }, [initialRequest]);

  const name = user?.name;
  const mine = requests.filter((r) => name && r.by === name).sort((a, b) => sentTime(b) - sentTime(a));

  const count = (key) =>
    key === "all"
      ? mine.length
      : mine.filter((r) => statusKey(r) === key).length;

  const q = query.trim().toLowerCase();
  const shown = mine.filter((r) => {
    const inTab = tab === "all" || statusKey(r) === tab;
    const words = `${r.id} ${r.text} ${r.reason} ${STATUS[statusKey(r)][0]}`;
    return inTab && (!q || words.toLowerCase().includes(q));
  });

  const send = async (draft) => {
    const typeMap = {
      "Request Restock": "restock",
      "Add New Product": "product_add",
      "Edit Product Information": "product_edit",
      "Add New Category": "category_add",
      "Edit Existing Category": "category_edit",
      "Report Product or Pricing Issue": "cashier_issue",
      "Report POS Problem": "cashier_issue",
      "Request Transaction Assistance": "cashier_issue",
      "Other Cashier Concern": "cashier_issue",
      "Other Inventory Concern": "inventory_concern",
    };
    if (!(await onCreate({
      by: name,
      text: `${draft.type}: ${draft.details}`,
      reason: draft.reason,
      type: typeMap[draft.type] ?? "general",
      payload: ["cashier_issue", "inventory_concern"].includes(typeMap[draft.type])
        ? { ...(draft.payload ?? {}), requestType: draft.type }
        : draft.payload,
    }))) return false;
    setFormOpen(false);
    onClearInitialRequest?.();
    setTab("all");
    setQuery("");
    notify?.("Request sent to the owner");
    return true;
  };

  return (
    <>
      <p className="m-0 mb-3 text-muted">
        {SUBTITLE[role] ?? SUBTITLE.cashier}
      </p>

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2">
            {TABS.map(([key, text]) => (
              <Button
                key={key}
                small
                variant={tab === key ? "primary" : "default"}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {text} ({count(key)})
              </Button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search requests"
              aria-label="Search requests"
              className={`${field} w-56`}
            />
            <Button variant="primary" onClick={() => setFormOpen(true)}>
              New request
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Request</th>
                <th className={th}>Reason</th>
                <th className={th}>Sent</th>
                <th className={th}>Status</th>
                <th className={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const [statusLabel, tone] = STATUS[statusKey(r)];
                return (
                  <tr key={r.id} className="border-b border-line last:border-0">
                    <td className={td}>
                      <span className="text-muted">{r.id} · </span>
                      {r.text}
                    </td>
                    <td className={td}>{r.reason}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {sentValue(r) ? stamp(new Date(sentValue(r))) : "-"}
                    </td>
                    <td className={td}>
                      <span
                        className={`inline-block rounded-[3px] border border-current bg-current/10 px-2 text-xs font-semibold ${tone}`}
                      >
                        {statusLabel}
                      </span>
                      {statusKey(r) === "rejected" && r.appealReason && (
                        <p className="m-0 mt-1 text-xs text-muted">Appeal: {r.appealReason}</p>
                      )}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {statusKey(r) === "pending" && (
                        <Button
                          small
                          onClick={async () => {
                            const details = window.prompt("Edit request details", r.text);
                            if (!details?.trim()) return;
                            if (await onUpdate?.(r.id, { text: details.trim(), reason: r.reason })) {
                              notify?.("Request updated");
                            }
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {statusKey(r) === "rejected" && (
                        <Button
                          small
                          onClick={async () => {
                            const appeal = window.prompt("Explain why this request should be reconsidered");
                            if (!appeal?.trim()) return;
                            if (await onAppeal?.(r.id, appeal.trim())) {
                              notify?.("Appeal sent to the owner");
                            }
                          }}
                        >
                          Appeal
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3.5 text-muted">
                    {mine.length === 0
                      ? "No requests yet."
                      : "No requests match your search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <NewRequestModal
        open={formOpen}
        role={role}
        products={products}
        categories={categories}
        initialRequest={initialRequest}
        onClose={() => {
          setFormOpen(false);
          onClearInitialRequest?.();
        }}
        onSubmit={send}
      />
    </>
  );
}
