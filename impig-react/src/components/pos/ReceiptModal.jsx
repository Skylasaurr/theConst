import Modal from "../Modal";
import Button from "../Button";
import Icon from "../Icon";
import { formatGcashReference, peso, shortDateTime } from "../../utils/format";

const PRINT_CSS = `@media print {
  body * { visibility: hidden !important; }
  #receipt, #receipt * { visibility: visible !important; }
  dialog { position: static !important; overflow: visible !important; max-height: none !important; border: 0 !important; }
  #receipt { position: absolute; left: 0; top: 0; width: 100%; }
  .no-print { display: none !important; }
}`;

const Row = ({ label, value, bold }) => (
  <div className={`flex justify-between gap-3 ${bold ? "font-bold" : ""}`}>
    <span>{label}</span>
    <span>{value}</span>
  </div>
);

export default function ReceiptModal({ sale, onClose }) {
  return (
    <Modal open={!!sale} title="Receipt" onClose={onClose} size="sm">
      {sale && (
        <>
          <style>{PRINT_CSS}</style>
          <div
            id="receipt"
            className="rounded border border-dashed border-line bg-white p-4 font-mono text-[13px] text-black"
          >
            <p className="m-0 text-center font-bold">IMPIG CONSTRUCTION SUPPLY</p>
            <p className="m-0 text-center">Official receipt</p>
            <hr className="my-2 border-dashed border-neutral-400" />
            <Row label={sale.id} value={shortDateTime(sale.createdAt)} />
            {sale.cashier && <p className="m-0">Cashier: {sale.cashier}</p>}
            <hr className="my-2 border-dashed border-neutral-400" />
            {sale.items.map((i) => (
              <div key={i.productId} className="mb-1.5">
                <p className="m-0 break-words">{i.name}</p>
                <Row label={`${i.qty} x ${peso(i.price)}`} value={peso(i.qty * i.price)} />
              </div>
            ))}
            <hr className="my-2 border-dashed border-neutral-400" />
            <Row label="Subtotal" value={peso(sale.subtotal ?? sale.total)} />
            <Row label="TOTAL" value={peso(sale.total)} bold />
            {sale.payment && (
              <>
                <hr className="my-2 border-dashed border-neutral-400" />
                <Row label={`Payment (${sale.payment.method})`} value={peso(sale.payment.received)} />
                {sale.payment.reference && (
                  <Row
                    label="Reference"
                    value={sale.payment.method === "GCash"
                      ? formatGcashReference(sale.payment.reference)
                      : sale.payment.reference}
                  />
                )}
                {sale.payment.otherMethod && <Row label="E-payment method" value={sale.payment.otherMethod} />}
                <Row label="Change" value={peso(sale.payment.change)} />
              </>
            )}
            <hr className="my-2 border-dashed border-neutral-400" />
            <p className="m-0 text-center">Thank you!</p>
          </div>

          <div className="no-print mt-4 flex justify-end gap-2">
            <Button onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={() => window.print()}>
              <Icon name="printer" /> Print
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
