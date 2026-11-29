
import { useState } from "react";
import Modal from "./Modal";
import Button from "./Button";

const TYPES_BY_ROLE = {
  cashier: {
    "Stock count adjustment": "Item and new count, e.g. PPR PIPE 1 32mm to 152",
    "Void sale": "Receipt number, e.g. Receipt 0042",
    Other: "What do you need?",
  },
  inventory: {
    "Stock count adjustment": "Item and new count, e.g. PPR PIPE 1 32mm to 152",
    "Restock request": "Item and quantity needed, e.g. FUSION MACHINE 5 pcs",
    "Damaged or lost item": "Item and quantity, e.g. PPR PIPE 1 32mm 2 pcs",
    Other: "What do you need?",
  },
};

const label = "block text-sm font-semibold";
const field = "rounded border border-line bg-surface px-3 py-2 text-ink";

export default function NewRequestModal({
  open,
  onClose,
  onSubmit,
  role = "cashier",
}) {
  const TYPES = TYPES_BY_ROLE[role] ?? TYPES_BY_ROLE.cashier;
  const firstType = Object.keys(TYPES)[0];
  const [type, setType] = useState(firstType);
  const [details, setDetails] = useState("");
  const [reason, setReason] = useState("");

  const ready = Boolean(details.trim() && reason.trim());

  const resetForm = () => {
    setType(firstType);
    setDetails("");
    setReason("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!ready) return;

    onSubmit({
      type,
      details: details.trim(),
      reason: reason.trim(),
    });

    resetForm();
  };

  return (
    <Modal
      open={open}
      title="New request"
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit}>
        <label htmlFor="req-type" className={label}>
          Request type
        </label>

        <select
          id="req-type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className={`${field} mt-1 w-full`}
        >
          {Object.keys(TYPES).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>

        <label htmlFor="req-details" className={`${label} mt-3`}>
          Details
        </label>

        <input
          id="req-details"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder={TYPES[type]}
          className={`${field} mt-1 w-full`}
        />

        <label htmlFor="req-reason" className={`${label} mt-3`}>
          Reason
        </label>

        <textarea
          id="req-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is this needed?"
          className={`${field} mt-1 w-full`}
        />

        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            variant="primary"
            disabled={!ready}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  );
}