import { initialCategories } from '../data/inventory'
import { cloneRows } from '../utils/ids'

export const getCategories = () => cloneRows(initialCategories)

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase()

export const addCategory = (rows, name) => {
  const clean = name.trim()
  if (rows.some((c) => sameName(c.name, clean))) return null
  const id = Math.max(0, ...rows.map((c) => c.id)) + 1
  return [...rows, { id, name: clean, icon: 'box' }]
}

export const renameCategory = (rows, id, name) => {
  const clean = name.trim()
  const exists = rows.some((c) => c.id === id)
  if (!exists || rows.some((c) => c.id !== id && sameName(c.name, clean))) return null
  return rows.map((c) => (c.id === id ? { ...c, name: clean } : c))
}

export const removeCategory = (rows, products, id) => {
  const current = rows.find((c) => c.id === id)
  if (!current || products.some((p) => p.cat === current.name)) return null
  return rows.filter((c) => c.id !== id)
}
