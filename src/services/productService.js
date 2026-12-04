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
