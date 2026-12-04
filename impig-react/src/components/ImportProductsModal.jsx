import { useState } from "react";
import Modal from "./Modal";
import Button from "./Button";
import Icon from "./Icon";
import { api } from "../services/apiClient";

export default function ImportProductsModal({ open, onClose, onImport, categories = [] }) {
  const [file, setFile] = useState(null);
  const [defaultCategory, setDefaultCategory] = useState("");
  const [allowSharedCodes, setAllowSharedCodes] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (endpoint) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("options", JSON.stringify({ defaultCategory: defaultCategory || null, allowSharedCodes }));
      const result = await api(`/products/import/${endpoint}`, { method: "POST", body });
      if (endpoint === "preview") setPreview(result);
      else {
        await onImport?.(result);
        onClose?.();
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (busy) return;
    setFile(null);
    setPreview(null);
    setError("");
    onClose?.();
  };

  return (
    <Modal open={open} title="Import products" subtitle="Preview and import products from an Excel workbook." onClose={close}>
      <p className="m-0 mb-3 text-sm text-muted">Choose an .xlsx file. Existing products are only updated when explicitly enabled in import settings; this preview defaults to creating new records only.</p>
      <div className="space-y-3">
        <label className="block text-sm font-semibold">
          Excel workbook (.xlsx)
          <input type="file" accept=".xlsx" className="mt-1 block w-full text-sm" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setError(""); }} />
        </label>
        <label className="block text-sm font-semibold">
          Default category for uncategorized rows
          <select className="mt-1 w-full rounded border border-line bg-surface px-3 py-2" value={defaultCategory} onChange={(e) => { setDefaultCategory(e.target.value); setPreview(null); }}>
            <option value="">Select a default category</option>
            {categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allowSharedCodes} onChange={(e) => { setAllowSharedCodes(e.target.checked); setPreview(null); }} />
          Allow shared product codes (review warnings before importing)
        </label>
      </div>
      {error && <p role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {preview && (
        <div className="mt-4 rounded border border-line bg-soft p-3 text-sm">
          <p className="m-0 font-semibold">{preview.summary.create} new · {preview.summary.update} updates · {preview.summary.invalid} errors · {preview.summary.excluded} excluded</p>
          <p className="mb-0 mt-1 text-muted">{preview.canCommit ? "Ready to import." : "Resolve invalid rows or choose different options before importing."}</p>
          {preview.errors?.length > 0 && <p className="mb-0 mt-2 text-bad">{preview.errors.slice(0, 3).map((item) => item.message).join(" ")}</p>}
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={close} disabled={busy}>Cancel</Button>
        {!preview ? (
          <Button variant="primary" disabled={!file || busy} onClick={() => send("preview")}><Icon name="upload" />{busy ? "Checking..." : "Preview"}</Button>
        ) : (
          <Button variant="primary" disabled={!preview.canCommit || busy} onClick={() => send("commit")}>{busy ? "Importing..." : "Import products"}</Button>
        )}
      </div>
    </Modal>
  );
}
