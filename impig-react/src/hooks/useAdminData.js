import { useCallback, useEffect, useMemo, useState } from "react";
import { api, subscribeToLiveUpdates } from "../services/apiClient";

const empty = {
  products: [],
  categories: [],
  dayCategories: [],
  dayClassifications: [],
  transactions: [],
  employees: [],
  attendance: {},
  requests: [],
  sales: [],
  window: null,
};
export default function useAdminData(enabled = false) {
  const [rows, setRows] = useState(empty);
  const [loading, setLoading] = useState(enabled);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  // Ledger history older than the bootstrap window, loaded on request and kept across reloads.
  const [older, setOlder] = useState({ rows: [], cursor: null, hasMore: null });

  const refresh = useCallback(async (silent = true) => {
    if (!enabled) return;
    if (!silent) setLoading(true);
    setLoadError("");
    setActionError("");
    try {
      setRows(await api("/bootstrap"));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    setRows(empty);
    setOlder({ rows: [], cursor: null, hasMore: null });
    if (!enabled) return undefined;
    void refresh(false);
    const controller = new AbortController();
    void subscribeToLiveUpdates(() => {
      void refresh(true);
    }, controller.signal);
    return () => controller.abort();
  }, [enabled, refresh]);

  const perform = useCallback(async (action) => {
    setActionError("");
    try {
      const result = await action();
      return result;
    } catch (error) {
      setActionError(error.message);
      return null;
    }
  }, []);
  const clearActionError = useCallback(() => setActionError(""), []);
  const reload = async () => {
    await refresh(true);
  };

  const addProduct = (input) =>
    perform(async () => {
      const category = rows.categories.find((c) => c.name === input.cat);
      if (!category) throw new Error("Choose an existing category.");
      const item = await api("/products", {
        method: "POST",
        body: { ...input, categoryId: category.id },
      });
      setRows((current) => ({
        ...current,
        products: [item, ...current.products],
      }));
      return item;
    });
  const updateProduct = (id, patch) =>
    perform(async () => {
      const item = await api(`/products/${id}`, {
        method: "PATCH",
        body: patch,
      });
      setRows((current) => ({
        ...current,
        products: current.products.map((p) => (p.id === id ? item : p)),
      }));
      return item;
    });
  const deleteProduct = (id) =>
    perform(async () => {
      await api(`/products/${id}`, { method: "DELETE" });
      setRows((current) => ({
        ...current,
        products: current.products.filter((p) => p.id !== id),
      }));
      return true;
    });
  const addStock = (id, qty) =>
    perform(async () => {
      await api(`/products/${id}/stock`, { method: "POST", body: { qty } });
      setRows((current) => ({
        ...current,
        products: current.products.map((p) =>
          p.id === id ? { ...p, stock: p.stock + Number(qty) } : p,
        ),
      }));
      return true;
    });
  const importProducts = async () => {
    await refresh(true);
  };

  const addCategory = (name) =>
    perform(async () => {
      const category = await api("/categories", {
        method: "POST",
        body: { name },
      });
      setRows((current) => ({
        ...current,
        categories: [...current.categories, category],
      }));
      return true;
    });
  const renameCategory = (id, name) =>
    perform(async () => {
      const category = await api(`/categories/${id}`, {
        method: "PATCH",
        body: { name },
      });
      setRows((current) => ({
        ...current,
        categories: current.categories.map((c) => (c.id === id ? category : c)),
        products: current.products.map((p) =>
          p.cat === rows.categories.find((c) => c.id === id)?.name
            ? { ...p, cat: category.name }
            : p,
        ),
      }));
      return true;
    });
  const deleteCategory = (id) =>
    perform(async () => {
      await api(`/categories/${id}`, { method: "DELETE" });
      setRows((current) => ({
        ...current,
        categories: current.categories.filter((c) => c.id !== id),
      }));
      return true;
    });

  const addTransaction = (input) =>
    perform(async () => {
      const result = await api("/cash-flow", { method: "POST", body: input });
      setRows((current) => ({
        ...current,
        transactions: [result, ...current.transactions],
      }));
      return result;
    });
  const updateTransaction = (id, patch) =>
    perform(async () => {
      await api(`/cash-flow/${id}`, { method: "PATCH", body: patch });
      setRows((current) => ({
        ...current,
        transactions: current.transactions.map((r) =>
          r.id === id ? { ...r, ...patch } : r,
        ),
      }));
      return true;
    });
  const deleteTransaction = (id) =>
    perform(async () => {
      await api(`/cash-flow/${id}`, { method: "DELETE" });
      setRows((current) => ({
        ...current,
        transactions: current.transactions.filter((r) => r.id !== id),
      }));
      return true;
    });
  const submitTransactionRequest = (transaction) =>
    submitRequest({
      by: "",
      text: `${transaction.type} transaction: ${transaction.category} (${transaction.date})`,
      reason: "Submitted for admin review",
      type: "transaction",
      payload: transaction,
    });

  const addEmployee = (input) =>
    perform(async () => {
      const employee = await api("/employees", { method: "POST", body: input });
      setRows((current) => ({
        ...current,
        employees: [...current.employees, employee],
      }));
      return employee;
    });
  const updateEmployee = (id, patch) =>
    perform(async () => {
      const employee = await api(`/employees/${id}`, {
        method: "PATCH",
        body: patch,
      });
      setRows((current) => ({
        ...current,
        employees: current.employees.map((e) => (e.id === id ? employee : e)),
      }));
      return employee;
    });
  const deleteEmployee = (id) =>
    perform(async () => {
      await api(`/employees/${id}`, { method: "DELETE" });
      setRows((current) => ({
        ...current,
        employees: current.employees.filter((e) => e.id !== id),
      }));
      return true;
    });
  const recordAttendance = (id, session, action) =>
    perform(async () => {
      const record = await api(`/attendance/${id}`, {
        method: "POST",
        body: { action, session },
      });
      setRows((current) => ({
        ...current,
        attendance: {
          ...current.attendance,
          [id]: {
            ...(current.attendance[id] ?? {}),
            [session.toLowerCase()]: { timeIn: record.timeIn, timeOut: record.timeOut },
          },
        },
      }));
      return record;
    });
  const clockIn = (id, session = "AM") => recordAttendance(id, session, "in");
  const clockOut = (id, session = "AM") => recordAttendance(id, session, "out");
  const correctAttendance = (employeeId, session, record) =>
    perform(async () => {
      await api(`/attendance/${encodeURIComponent(employeeId)}/${session}`, {
        method: "PATCH",
        body: record,
      });
      await refresh(true);
      return true;
    });
  const submitRequest = (input) =>
    perform(async () => {
      const request = await api("/requests", { method: "POST", body: input });
      setRows((current) => ({
        ...current,
        requests: [request, ...current.requests],
      }));
      return request;
    });
  const decideRequest = (id, status, reason) =>
    perform(async () => {
      await api(`/requests/${id}/decision`, { method: "POST", body: { status, reason } });
      await reload();
      return true;
    });
  const updateRequest = (id, patch) =>
    perform(async () => {
      await api(`/requests/${id}`, { method: "PATCH", body: patch });
      await reload();
      return true;
    });
  const appealRequest = (id, appeal) =>
    perform(async () => {
      await api(`/requests/${id}/appeal`, { method: "POST", body: { appeal } });
      await reload();
      return true;
    });
  const getAttendanceHistory = (employeeId, from, to) =>
    perform(() => api(`/attendance/history?employeeId=${encodeURIComponent(employeeId)}&from=${from}&to=${to}`));
  const setDayClassification = (date, categoryId) =>
    perform(async () => {
      const classification = await api("/calendar-classifications", {
        method: "POST",
        body: { date, categoryId },
      });
      setRows((current) => ({
        ...current,
        dayClassifications: [
          ...current.dayClassifications.filter((item) => item.date !== date),
          classification,
        ],
      }));
      return classification;
    });
  const completeSale = ({ items, method, received, paymentReference, otherPaymentName }) =>
    perform(async () => {
      const sale = await api("/sales", {
        method: "POST",
        body: { items, method, received, paymentReference, otherPaymentName },
      });
      await reload();
      return { ok: true, sale };
    });
  const updateSalePayment = (saleId, reference, otherPaymentName) =>
    perform(async () => {
      await api(`/sales/${encodeURIComponent(saleId)}/payment-reference`, {
        method: "PATCH",
        body: { reference, otherPaymentName },
      });
      await reload();
      return true;
    });
  const requestVoid = (sale, _by, reason) =>
    submitRequest({
      text: `Void sale: Receipt ${sale.id}`,
      reason,
      type: "void",
      payload: { saleId: sale.id },
    });

  const loadOlderTransactions = () =>
    perform(async () => {
      const cursor = older.cursor ?? { date: rows.window?.since };
      if (!cursor.date) return false;
      const query = `before=${cursor.date}${cursor.id ? `&beforeId=${cursor.id}` : ""}`;
      const page = await api(`/cash-flow?${query}`);
      const last = page.rows.at(-1);
      setOlder((current) => ({
        rows: [...current.rows, ...page.rows],
        cursor: last ? { date: last.date, id: last.id } : cursor,
        hasMore: page.hasMore,
      }));
      return true;
    });

  const transactions = useMemo(() => {
    const seen = new Set(rows.transactions.map((t) => t.id));
    return [...rows.transactions, ...older.rows.filter((t) => !seen.has(t.id))];
  }, [rows.transactions, older.rows]);

  const sales = useMemo(
    () => rows.sales.filter((sale) => sale.status !== "voided"),
    [rows.sales],
  );
  return {
    ...rows,
    products: rows.products,
    categories: rows.categories,
    transactions,
    historySince: rows.window?.since ?? null,
    hasOlderTransactions: older.hasMore !== false && !!rows.window,
    loadOlderTransactions,
    employees: rows.employees,
    attendance: rows.attendance,
    requests: rows.requests,
    sales,
    salesLog: rows.sales,
    loading,
    loadError,
    actionError,
    clearActionError,
    refresh,
    addProduct,
    updateProduct,
    deleteProduct,
    addStock,
    importProducts,
    addCategory,
    renameCategory,
    deleteCategory,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    submitTransactionRequest,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    clockIn,
    clockOut,
    correctAttendance,
    getAttendanceHistory,
    setDayClassification,
    submitRequest,
    decideRequest,
    updateRequest,
    appealRequest,
    completeSale,
    updateSalePayment,
    requestVoid,
    resetAll: () => setActionError(""),
  };
}
