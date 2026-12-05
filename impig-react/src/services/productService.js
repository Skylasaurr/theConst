export const searchProducts = (rows, { query = '', category = 'all' } = {}) => {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((p) => {
    if (category !== 'all' && p.cat !== category) return false
    const text = `${p.name} ${p.sku}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}
