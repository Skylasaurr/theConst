import { products as seedProducts } from '../data/inventory'
import { cloneRows, nextNumber } from '../utils/ids'

export const getProducts = () => cloneRows(seedProducts)

export const buildProduct = (rows, input) => {
  const number = nextNumber(rows.map((r) => r.id), /^p(\d+)$/)
  const skuNumber = nextNumber(rows.map((r) => r.sku), /^ITM(\d+)$/)
  return { ...input, id: `p${number}`, sku: `ITM${String(skuNumber).padStart(4, '0')}` }
}

export const buildProducts = (rows, list) => {
  const made = []
  for (const input of list) made.push(buildProduct([...made, ...rows], input))
  return made
}

export const updateProduct = (rows, id, patch) =>
  rows.map((r) => (r.id === id ? { ...r, ...patch } : r))

export const removeProduct = (rows, id) => rows.filter((r) => r.id !== id)

export const addStock = (rows, id, qty) =>
  rows.map((r) => (r.id === id ? { ...r, stock: r.stock + qty } : r))

const totalsByProduct = (items) => {
  const totals = new Map()
  for (const item of items) {
    totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.qty)
  }
  return totals
}

export const deductStock = (rows, items) => {
  const totals = totalsByProduct(items)
  return rows.map((r) =>
    totals.has(r.id) ? { ...r, stock: Math.max(0, r.stock - totals.get(r.id)) } : r,
  )
}

export const restoreStock = (rows, items) => {
  const totals = totalsByProduct(items)
  return rows.map((r) =>
    totals.has(r.id) ? { ...r, stock: r.stock + totals.get(r.id) } : r,
  )
}

export const searchProducts = (rows, { query = '', category = 'all' } = {}) => {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((p) => {
    if (category !== 'all' && p.cat !== category) return false
    const text = `${p.name} ${p.sku}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

export const lookupProduct = (rows, code) => {
  const q = code.trim().toLowerCase()
  if (!q) return { product: null, matches: [] }

  const bySku = rows.filter((p) => p.sku.toLowerCase() === q)
  if (bySku.length) return { product: bySku.length === 1 ? bySku[0] : null, matches: bySku }

  const byName = rows.filter((p) => p.name.toLowerCase() === q)
  if (byName.length === 1) return { product: byName[0], matches: byName }

  const matches = searchProducts(rows, { query: code })
  return { product: matches.length === 1 ? matches[0] : null, matches }
}
