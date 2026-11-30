import { initialEmployees } from '../data/accounts'
import { cloneRows, nextNumber } from '../utils/ids'

export const getEmployees = () => cloneRows(initialEmployees)

export const buildEmployeeIdentity = (rows) => ({
  id: `u${nextNumber(rows.map((r) => r.id), /^u(\d+)$/)}`,
  no: `E-${String(nextNumber(rows.map((r) => r.no), /^E-(\d+)$/)).padStart(3, '0')}`,
})

export const updateEmployee = (rows, id, patch) =>
  rows.map((r) => (r.id === id ? { ...r, ...patch } : r))

export const removeEmployee = (rows, id) => rows.filter((r) => r.id !== id)
