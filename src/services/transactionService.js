import { initialTransactions } from '../data/transactions'
import { cloneRows, nextNumber } from '../utils/ids'

export const getTransactions = () => cloneRows(initialTransactions)

export const addTransaction = (rows, input) => [
  { ...input, id: nextNumber(rows.map((r) => r.id), /^(\d+)$/) },
  ...rows,
]

export const updateTransaction = (rows, id, patch) =>
  rows.map((r) => (r.id === id ? { ...r, ...patch } : r))

export const removeTransaction = (rows, id) => rows.filter((r) => r.id !== id)

export const removeSaleTransactions = (rows, saleId) =>
  rows.filter((r) => r.saleId !== saleId)

export const transactionFromSale = (sale) => ({
  date: sale.date,
  category: 'Sales',
  note: `POS sale ${sale.id}`,
  amount: sale.total,
  type: 'Cash in',
  saleId: sale.id,
})
