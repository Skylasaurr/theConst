export const COLUMN_ALIASES = {
  code: ['productinventorycode', 'productcode', 'inventorycode', 'itemcode', 'sku', 'code'],
  name: ['itemdescription', 'productname', 'itemname', 'description', 'name'],
  price: ['unitprice', 'sellingprice', 'price'],
  quantity: ['quantityinstocks', 'quantityinstock', 'quantity', 'stock', 'qty'],
  unit: ['unitofmeasurement', 'unit', 'uom'],
  category: ['category', 'productcategory'],
  cost: ['purchaseprice', 'costprice'],
  total: ['totalcost'],
}

export const REQUIRED_COLUMNS = ['code', 'name', 'price', 'quantity', 'unit']

export const DEFAULT_OPTIONS = {
  allowSharedCodes: false,
  updatePrice: false,
  updateStock: false,
  defaultCategory: null,
  categoryOverrides: {},
  excludeRows: [],
  defaultMinStock: 10,
}

export const LIMITS = { code: 30, name: 100, maxPrice: 999999.99, maxQuantity: 2147483647 }

const HEADER_SEARCH_ROWS = 40

const normalizeHeader = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

export const columnLetter = (index) => {
  let n = index + 1
  let letters = ''
  while (n > 0) {
    const rest = (n - 1) % 26
    letters = String.fromCharCode(65 + rest) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

const isBlank = (value) => value === null || value === undefined || String(value).trim() === ''

export const cleanText = (value) => {
  if (isBlank(value)) return ''
  return String(value).replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').trim()
}

const nameKey = (value) => cleanText(value).toUpperCase()
const rowKey = (code, name) => `${cleanText(code).toUpperCase()}|${nameKey(name)}`

export function findHeader(rows) {
  const limit = Math.min(rows.length, HEADER_SEARCH_ROWS)
  for (let r = 0; r < limit; r++) {
    const columns = {}
    ;(rows[r] ?? []).forEach((cell, index) => {
      const key = normalizeHeader(cell)
      if (!key) return
      for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
        if (columns[field] === undefined && aliases.includes(key)) {
          columns[field] = { index, label: cleanText(cell), letter: columnLetter(index) }
        }
      }
    })
    if (columns.code && columns.name) return { rowIndex: r, columns }
  }
  return null
}

export function readRecords(rows) {
  const header = findHeader(rows)
  if (!header) {
    return {
      ok: false,
      fileErrors: ['Could not find the header row. The sheet needs columns for the product code and the item description.'],
    }
  }

  const missing = REQUIRED_COLUMNS.filter((field) => !header.columns[field])
  if (missing.length) {
    const labels = { code: 'product code', name: 'item description', price: 'unit price', quantity: 'quantity in stocks', unit: 'unit of measurement' }
    return {
      ok: false,
      fileErrors: [`Missing required column(s): ${missing.map((field) => labels[field]).join(', ')}.`],
    }
  }

  const { columns } = header
  const records = []
  let blankRows = 0
  let declaredTotal = null

  for (let r = header.rowIndex + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    const cell = (field) => (columns[field] ? row[columns[field].index] : undefined)

    if (row.every(isBlank)) {
      blankRows++
      continue
    }

    const labelled = row.some((value) => cleanText(value).toUpperCase() === 'TOTAL')
    if (labelled && isBlank(cell('code'))) {
      const total = cell('total') ?? row.find((value) => typeof value === 'number')
      declaredTotal = typeof total === 'number' ? total : parseNumber(total)
      break
    }

    const hasData = !isBlank(cell('name')) || !isBlank(cell('price')) || !isBlank(cell('quantity'))
    if (isBlank(cell('code')) && !hasData) continue

    records.push({
      rowNumber: r + 1,
      raw: {
        code: cell('code'),
        name: cell('name'),
        price: cell('price'),
        quantity: cell('quantity'),
        unit: cell('unit'),
        category: cell('category'),
        cost: cell('cost'),
        total: cell('total'),
      },
    })
  }

  return { ok: true, header, records, blankRows, declaredTotal }
}

export function parseNumber(value) {
  if (isBlank(value)) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  const text = String(value).replace(/[\u00a0\s]/g, '').replace(/[₱$]/g, '').replace(/,/g, '').replace(/^PHP/i, '')
  if (text === '' || !/^-?\d+(\.\d+)?$/.test(text)) return NaN
  return Number(text)
}

const decimals = (n) => (String(n).split('.')[1] ?? '').length

const prefixOf = (code) => (cleanText(code).match(/^[A-Za-z]+/) ?? [''])[0].toUpperCase()

function suggestCategory(code, existing) {
  const prefix = prefixOf(code)
  if (!prefix) return null
  const categories = new Set(existing.filter((p) => prefixOf(p.sku) === prefix).map((p) => p.cat))
  return categories.size === 1 ? [...categories][0] : null
}

export function validateImport({ records, header, declaredTotal = null, blankRows = 0, units, categories, existing, options = {} }) {
  const opts = { ...DEFAULT_OPTIONS, ...options, categoryOverrides: { ...(options.categoryOverrides ?? {}) } }
  const excluded = new Set((opts.excludeRows ?? []).map(Number))
  const label = (field) => header.columns[field]?.label ?? field
  const letter = (field) => header.columns[field]?.letter ?? ''

  const unitByName = new Map(units.map((u) => [u.name.toLowerCase(), u.name]))
  const categoryByName = new Map(categories.map((c) => [c.toLowerCase(), c]))
  const existingByKey = new Map(existing.map((p) => [rowKey(p.sku, p.name), p]))
  const existingByCode = new Map()
  for (const p of existing) {
    const code = p.sku.toUpperCase()
    existingByCode.set(code, [...(existingByCode.get(code) ?? []), p])
  }

  const rows = records.map((record) => {
    const errors = []
    const warnings = []
    const problem = (field, message) => errors.push({ field, column: label(field), letter: letter(field), message })
    const warn = (field, message) => warnings.push({ field, column: label(field), letter: letter(field), message })

    const code = cleanText(record.raw.code)
    const name = cleanText(record.raw.name)
    if (!code) problem('code', 'Product code is missing.')
    else if (code.length > LIMITS.code) problem('code', `Product code is longer than ${LIMITS.code} characters.`)
    if (!name) problem('name', 'Item description is missing.')
    else if (name.length > LIMITS.name) problem('name', `Item description is longer than ${LIMITS.name} characters.`)

    const price = parseNumber(record.raw.price)
    if (price === null) problem('price', 'Unit price is missing.')
    else if (Number.isNaN(price)) problem('price', `Unit price "${cleanText(record.raw.price)}" is not a number.`)
    else if (price < 0) problem('price', 'Unit price cannot be negative.')
    else if (price > LIMITS.maxPrice) problem('price', `Unit price is larger than ${LIMITS.maxPrice}.`)
    else if (decimals(price) > 2) problem('price', 'Unit price has more than 2 decimal places.')
    else if (price === 0) warn('price', 'Unit price is 0.')

    const quantity = parseNumber(record.raw.quantity)
    if (quantity === null) problem('quantity', 'Quantity in stocks is missing.')
    else if (Number.isNaN(quantity)) problem('quantity', `Quantity "${cleanText(record.raw.quantity)}" is not a number.`)
    else if (quantity < 0) problem('quantity', 'Quantity cannot be negative.')
    else if (!Number.isInteger(quantity)) problem('quantity', 'Quantity must be a whole number.')
    else if (quantity > LIMITS.maxQuantity) problem('quantity', 'Quantity is too large.')

    let unit = null
    const unitText = cleanText(record.raw.unit)
    if (!unitText) problem('unit', 'Unit of measurement is missing.')
    else if (!unitByName.has(unitText.toLowerCase())) {
      problem('unit', `Unit "${unitText}" does not exist. Known units: ${units.map((u) => u.name).join(', ')}.`)
    } else {
      unit = unitByName.get(unitText.toLowerCase())
    }

    let category = null
    const categoryText = cleanText(record.raw.category)
    if (categoryText) {
      category = categoryByName.get(categoryText.toLowerCase()) ?? null
      if (!category) problem('category', `Category "${categoryText}" does not exist.`)
    }

    return {
      rowNumber: record.rowNumber,
      code,
      name,
      price: typeof price === 'number' && !Number.isNaN(price) ? price : null,
      quantity: typeof quantity === 'number' && !Number.isNaN(quantity) ? quantity : null,
      unit,
      category,
      errors,
      warnings,
      action: null,
      differs: null,
      existingId: null,
      suggestedCategory: null,
    }
  })

  const seenKeys = new Map()
  const codeGroups = new Map()
  for (const row of rows) {
    if (!row.code || !row.name) continue
    const key = rowKey(row.code, row.name)
    if (seenKeys.has(key)) {
      row.errors.push({ field: 'code', column: label('code'), letter: letter('code'), message: `Duplicate of row ${seenKeys.get(key)} (same code and description).` })
    } else {
      seenKeys.set(key, row.rowNumber)
    }
    const code = row.code.toUpperCase()
    const group = codeGroups.get(code) ?? []
    if (!group.some((g) => nameKey(g.name) === nameKey(row.name))) group.push(row)
    codeGroups.set(code, group)
  }

  const reportShared = (row, message) => {
    const entry = { field: 'code', column: label('code'), letter: letter('code'), message }
    if (opts.allowSharedCodes) row.warnings.push(entry)
    else row.errors.push(entry)
  }

  for (const row of rows) {
    if (!row.code || !row.name) continue

    const group = codeGroups.get(row.code.toUpperCase())
    if (group.length > 1) {
      const others = group.filter((g) => g.rowNumber !== row.rowNumber).map((g) => `row ${g.rowNumber}`).join(', ')
      reportShared(row, `Code ${row.code} is also used by a different item (${others}). Each item needs its own code.`)
    }

    const match = existingByKey.get(rowKey(row.code, row.name))
    if (match) {
      row.existingId = match.id
      row.category = row.category ?? match.cat
      const differs = {}
      if (row.price !== null && Math.abs(row.price - match.price) > 0.005) differs.price = { database: match.price, file: row.price }
      if (row.quantity !== null && row.quantity !== match.stock) differs.stock = { database: match.stock, file: row.quantity }
      row.differs = Object.keys(differs).length ? differs : null
      const willUpdate = (opts.updatePrice && differs.price) || (opts.updateStock && differs.stock)
      row.action = willUpdate ? 'update' : 'unchanged'
      continue
    }

    const sameCode = existingByCode.get(row.code.toUpperCase())
    if (sameCode?.length) {
      reportShared(row, `Code ${row.code} already belongs to "${sameCode[0].name}" in the database.`)
    }

    row.action = 'create'
    if (!row.category) {
      row.suggestedCategory = suggestCategory(row.code, existing)
      const chosen = opts.categoryOverrides[row.rowNumber] ?? opts.defaultCategory
      if (chosen) {
        const found = categoryByName.get(String(chosen).toLowerCase())
        if (found) row.category = found
        else row.errors.push({ field: 'category', column: 'Category', letter: '', message: `Category "${chosen}" does not exist.` })
      } else {
        row.errors.push({ field: 'category', column: 'Category', letter: '', message: 'This is a new product. Choose a category for it.' })
      }
    }
  }

  for (const row of rows) {
    if (excluded.has(row.rowNumber)) {
      row.action = 'excluded'
      row.errors = []
    } else if (row.errors.length) {
      row.action = 'invalid'
    }
  }

  const count = (action) => rows.filter((r) => r.action === action).length
  const calculated = rows.reduce(
    (total, r) => (r.price !== null && r.quantity !== null ? total + Math.round(r.price * 100) * r.quantity : total),
    0,
  ) / 100

  const summary = {
    rows: rows.length,
    blankRows,
    create: count('create'),
    update: count('update'),
    unchanged: count('unchanged'),
    excluded: count('excluded'),
    invalid: count('invalid'),
    warnings: rows.filter((r) => r.warnings.length).length,
    fileTotalDeclared: declaredTotal,
    fileTotalCalculated: calculated,
    fileTotalMatches: declaredTotal === null ? null : Math.abs(declaredTotal - calculated) < 0.5,
  }

  return {
    rows,
    summary,
    errors: rows.flatMap((r) => r.errors.map((e) => ({ row: r.rowNumber, column: e.column, letter: e.letter, message: e.message }))),
    canCommit: summary.invalid === 0 && summary.create + summary.update > 0,
  }
}

export function buildCommitPlan(validation, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  return {
    creates: validation.rows
      .filter((r) => r.action === 'create')
      .map((r) => ({ code: r.code, name: r.name, price: r.price, quantity: r.quantity, unit: r.unit, category: r.category, minStock: opts.defaultMinStock })),
    updates: validation.rows
      .filter((r) => r.action === 'update')
      .map((r) => ({
        id: r.existingId,
        price: opts.updatePrice && r.differs?.price ? r.price : undefined,
        quantity: opts.updateStock && r.differs?.stock ? r.quantity : undefined,
      })),
  }
}
