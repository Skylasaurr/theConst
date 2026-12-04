export async function loadReferenceData(conn) {
  const [units] = await conn.query('SELECT unitName AS name FROM unit ORDER BY unit_id')
  const [categories] = await conn.query('SELECT categoryName AS name FROM category ORDER BY category_id')
  const [existing] = await conn.query(
    [
      'SELECT p.product_id AS id, p.sku, p.productName AS name, c.categoryName AS cat, u.unitName AS unit,',
      'p.sellingPrice AS price, p.quantityStock AS stock',
      'FROM product p JOIN category c ON c.category_id = p.category_id JOIN unit u ON u.unit_id = p.unit_id',
    ].join(' '),
  )
  return { units, categories: categories.map((c) => c.name), existing }
}

export async function commitImport(conn, plan) {
  const [unitRows] = await conn.query('SELECT unit_id, unitName FROM unit')
  const [categoryRows] = await conn.query('SELECT category_id, categoryName FROM category')
  const unitId = new Map(unitRows.map((r) => [r.unitName.toLowerCase(), r.unit_id]))
  const categoryId = new Map(categoryRows.map((r) => [r.categoryName.toLowerCase(), r.category_id]))

  for (const item of plan.creates) {
    await conn.query(
      'INSERT INTO product (sku, productName, category_id, unit_id, quantityStock, minStock, purchasePrice, sellingPrice) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
      [
        item.code,
        item.name,
        categoryId.get(item.category.toLowerCase()),
        unitId.get(item.unit.toLowerCase()),
        item.quantity,
        item.minStock,
        item.price,
      ],
    )
  }

  for (const item of plan.updates) {
    const sets = []
    const values = []
    if (item.price !== undefined) {
      sets.push('sellingPrice = ?')
      values.push(item.price)
    }
    if (item.quantity !== undefined) {
      sets.push('quantityStock = ?')
      values.push(item.quantity)
    }
    if (!sets.length) continue
    await conn.query(`UPDATE product SET ${sets.join(', ')} WHERE product_id = ?`, [...values, item.id])
  }

  return { created: plan.creates.length, updated: plan.updates.length }
}
