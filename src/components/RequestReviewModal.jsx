import { useEffect, useState } from "react";
import Modal from "./Modal";
import Button from "./Button";
import StatusBadge from "./StatusBadge";
import { peso } from "../utils/format";
import { inputClass } from "./Field";

export const STATUS_VARIANT = { pending: "late", appeal_pending: "late", approved: "present", rejected: "absent" };
export const STATUS_LABEL = { pending: "Pending", appeal_pending: "Appeal pending", approved: "Approved", rejected: "Rejected" };

export default function RequestReviewModal({ request, products, onClose, onDecide }) {
  const [rejectionReason, setRejectionReason] = useState("");
  useEffect(() => setRejectionReason(""), [request?.id]);
  const product = ["stock", "restock"].includes(request?.type) ? products.find((p) => p.id === request.payload.productId) : null;
  const decide = async (status) => {
    if (status === "rejected" && !rejectionReason.trim()) return;
    const result=await onDecide(request, status, status === "rejected" ? rejectionReason.trim() : undefined);
    if(result) onClose();
  };
  return (
    <Modal open={!!request} title="Review request" onClose={onClose}>
      {request && (
        <>
          <p className="m-0 mb-1 font-semibold">{request.text}</p>
          <p className="m-0 mb-2 text-muted">
            From {request.by}. Reason: {request.reason}.
          </p>
          {request.decisionReason && (
            <p className="m-0 mb-2 text-sm text-bad">Admin rejection reason: {request.decisionReason}</p>
          )}
          {request.appealReason && (
            <p className="m-0 mb-2 text-sm">Employee appeal: {request.appealReason}</p>
          )}
          {product && (
            <p className="m-0 mb-2 text-sm">
              {request.type === "restock"
                ? <>Approving adds <b>{request.payload.quantity}</b> {product.unit} to {product.name}.</>
                : <>Approving changes {product.name} from <b>{product.stock}</b> to <b>{request.payload.stock}</b> {product.unit}.</>}
            </p>
          )}
          {["product_add", "product_edit", "category_add", "category_edit"].includes(request.type) && (
            <pre className="max-h-48 overflow-auto rounded bg-soft p-3 text-xs">{JSON.stringify(request.payload, null, 2)}</pre>
          )}
          {request.type === "dtr" && (
            <p className="m-0 mb-2 text-sm">
              Approving sets today's time in to <b>{request.payload.timeIn}</b> and time out to <b>{request.payload.timeOut}</b>.
            </p>
          )}
          {request.type === "void" && (
            <p className="m-0 mb-2 text-sm">
              Approving cancels receipt <b>{request.payload.saleId}</b>, returns its items to stock and removes the sale from the reports and cash flow.
            </p>
          )}
          {request.type === "transaction" && (
            <div className="mb-4 space-y-1 text-sm">
              <p className="m-0">Date: <b>{request.payload.date}</b></p>
              <p className="m-0">Type: <b>{request.payload.type}</b></p>
              <p className="m-0">Category: <b>{request.payload.category}</b></p>
              <p className="m-0">Amount: <b>{peso(request.payload.amount)}</b></p>
              <p className="m-0">Note: <b>{request.payload.note || "-"}</b></p>
            </div>
          )}
          <p className="m-0 mb-4 text-sm">
            Status: <StatusBadge variant={STATUS_VARIANT[request.status]}>{STATUS_LABEL[request.status]}</StatusBadge>
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Close</Button>
            {["pending", "appeal_pending"].includes(request.status) && (
              <>
                <input
                  aria-label="Rejection reason"
                  placeholder="Reason required to reject"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className={`${inputClass} max-w-56`}
                />
                <Button variant="warning" disabled={!rejectionReason.trim()} onClick={() => decide("rejected")}>Reject</Button>
                <Button variant="primary" onClick={() => decide("approved")}>Approve</Button>
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
