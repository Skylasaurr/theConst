import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { readRecords, validateImport, buildCommitPlan, parseNumber, findHeader } from '../src/services/excelImport.js'

const rows = JSON.parse(fs.readFileSync(new URL('./fixtures/impig_inventory_09-26.rows.json', import.meta.url), 'utf8'))
const products = JSON.parse(fs.readFileSync(new URL('../seed/products.json', import.meta.url), 'utf8'))

const units = ['piece', 'box', 'set', 'roll', 'pouch', 'meter', 'centimeter', 'milimeter', 'inches', 'kilo', 'kilogram', 'grams', 'liter', 'gallon'].map((name) => ({ name }))
const categories = [...new Set(products.map((p) => p.cat))]
const existing = products.map((p) => ({ id: Number(p.id.slice(1)), sku: p.sku, name: p.name, cat: p.cat, unit: p.unit, price: p.price, stock: Math.max(0, p.stock) }))

const parsed = readRecords(rows)
const run = (options = {}, db = existing) =>
  validateImport({ ...parsed, units, categories, existing: db, options })

test('finds the header row and the five required columns', () => {
  const header = findHeader(rows)
  assert.equal(header.rowIndex, 5)
  for (const field of ['code', 'name', 'price', 'quantity', 'unit', 'total']) assert.ok(header.columns[field], field)
  assert.equal(header.columns.code.letter, 'A')
  assert.equal(header.columns.price.letter, 'G')
})

test('does not treat TOTAL COST as the purchase price', () => {
  const header = findHeader(rows)
  assert.equal(header.columns.cost, undefined)
})

test('reads every product row and stops at the TOTAL row', () => {
  assert.equal(parsed.ok, true)
  assert.equal(parsed.records.length, 691)
  assert.equal(parsed.records[0].rowNumber, 10)
  assert.equal(parsed.records.at(-1).rowNumber, 700)
  assert.equal(parsed.declaredTotal, 7902073)
})

test('reconciles with the total printed in the file', () => {
  const result = run()
  assert.equal(result.summary.fileTotalCalculated, 7902073)
  assert.equal(result.summary.fileTotalMatches, true)
})

test('numbers: commas, text prices, blanks', () => {
  assert.equal(parseNumber('4,500.00'), 4500)
  assert.equal(parseNumber('₱1,234.50'), 1234.5)
  assert.equal(parseNumber(''), null)
  assert.ok(Number.isNaN(parseNumber('abc')))
})

test('numeric descriptions such as 2.2 are read as text', () => {
  const row = run().rows.find((r) => r.code === 'MM004')
  assert.equal(row.name, '2.2')
})

test('unit spelling is matched without case, "LIter" becomes liter', () => {
  const result = run()
  assert.ok(result.rows.some((r) => r.unit === 'liter'))
  assert.ok(result.rows.every((r) => r.unit === null || units.some((u) => u.name === r.unit)))
  assert.equal(result.summary.warnings, result.rows.filter((r) => r.warnings.length).length)
  assert.ok(result.summary.warnings < 100)
})

test('against the existing 668 products: 668 already exist and 23 need attention', () => {
  const result = run({ allowSharedCodes: true })
  const present = result.rows.filter((r) => r.existingId)
  assert.equal(present.length, 668)
  assert.equal(result.summary.create + result.summary.invalid, 23)
  assert.equal(result.rows.filter((r) => r.action === 'unchanged').length, 668)
})

test('the 23 incomplete rows are rejected with the exact missing column', () => {
  const result = run({ allowSharedCodes: true })
  const missing = result.errors.filter((e) => /missing/i.test(e.message))
  const codes = new Set(missing.map((e) => e.row))
  assert.equal(codes.size, 23)
  const kep = result.rows.find((r) => r.code === 'KEP001')
  assert.deepEqual(kep.errors.map((e) => e.column), ['QUANTITY IN STOCKS', 'Category'])
  const pip = result.rows.find((r) => r.code === 'PIP009')
  assert.equal(pip.errors[0].column, 'UNIT PRICE')
  assert.equal(pip.errors[0].letter, 'G')
})

test('24 codes shared by two different items are blocked unless allowed', () => {
  const blocked = run()
  const shared = blocked.errors.filter((e) => e.message.includes('Each item needs its own code'))
  assert.equal(shared.length, 48)
  const allowed = run({ allowSharedCodes: true })
  assert.equal(allowed.errors.filter((e) => e.message.includes('Each item needs its own code')).length, 0)
  assert.equal(allowed.rows.filter((r) => r.warnings.some((w) => w.message.includes('Each item needs its own code'))).length, 48)
})

test('existing products are never changed unless an update option is on', () => {
  const same = run({ allowSharedCodes: true })
  assert.equal(same.summary.update, 0)
  const differing = same.rows.filter((r) => r.differs?.stock).length
  assert.ok(differing > 0)
  const stock = run({ allowSharedCodes: true, updateStock: true })
  assert.equal(stock.summary.update, differing)
  const plan = buildCommitPlan(stock, { updateStock: true })
  assert.equal(plan.updates.length, differing)
  assert.ok(plan.updates.every((u) => u.price === undefined && typeof u.quantity === 'number'))
})

test('prices in the file match the database for all 668 existing products', () => {
  const result = run({ allowSharedCodes: true })
  assert.equal(result.rows.filter((r) => r.differs?.price).length, 0)
})

test('importing into an empty database: new products need a category', () => {
  const result = run({ allowSharedCodes: true }, [])
  const noCategory = result.errors.filter((e) => e.message.includes('Choose a category'))
  assert.ok(noCategory.length > 600)
  const withDefault = run({ allowSharedCodes: true, defaultCategory: 'Plumbing Supplies' }, [])
  assert.equal(withDefault.errors.filter((e) => e.message.includes('Choose a category')).length, 0)
  assert.equal(withDefault.rows.find((r) => r.code === 'PPR001').suggestedCategory, null)
})

test('suggestions use the code prefix only when all known items agree', () => {
  const result = run({ allowSharedCodes: true })
  const wur = result.rows.find((r) => r.code === 'WUR001')
  assert.equal(wur.suggestedCategory, null)
  const ret = result.rows.find((r) => r.code === 'RET002')
  assert.equal(ret.suggestedCategory, null)
  const ppr = result.rows.find((r) => r.code === 'PPR018')
  assert.equal(ppr.suggestedCategory, 'Plumbing Supplies')
})

test('a category override fixes a new product, an invalid one is reported', () => {
  const base = run({ allowSharedCodes: true })
  const row = base.rows.find((r) => r.code === 'PPR018')
  const fixedPriceRows = parsed.records.map((rec) => rec.rowNumber === row.rowNumber ? { ...rec, raw: { ...rec.raw, price: '40.00', quantity: 5 } } : rec)
  const fixed = validateImport({ ...parsed, records: fixedPriceRows, units, categories, existing, options: { allowSharedCodes: true, categoryOverrides: { [row.rowNumber]: 'Plumbing Supplies' } } })
  assert.equal(fixed.rows.find((r) => r.code === 'PPR018').action, 'create')
  const bad = validateImport({ ...parsed, records: fixedPriceRows, units, categories, existing, options: { allowSharedCodes: true, categoryOverrides: { [row.rowNumber]: 'Nonsense' } } })
  assert.ok(bad.rows.find((r) => r.code === 'PPR018').errors.some((e) => e.message.includes('does not exist')))
})

test('excluded rows are listed as excluded, never silently dropped', () => {
  const base = run({ allowSharedCodes: true })
  const invalid = base.rows.filter((r) => r.action === 'invalid').map((r) => r.rowNumber)
  assert.equal(invalid.length, 23)
  const result = run({ allowSharedCodes: true, excludeRows: invalid })
  assert.equal(result.summary.invalid, 0)
  assert.equal(result.summary.excluded, 23)
})

test('canCommit is false while any row is invalid and with nothing to do', () => {
  assert.equal(run().canCommit, false)
  const base = run({ allowSharedCodes: true })
  const invalid = base.rows.filter((r) => r.action === 'invalid').map((r) => r.rowNumber)
  const clean = run({ allowSharedCodes: true, excludeRows: invalid })
  assert.equal(clean.summary.create + clean.summary.update, 0)
  assert.equal(clean.canCommit, false)
  assert.equal(run({ allowSharedCodes: true, excludeRows: invalid, updateStock: true }).canCommit, true)
})

test('importing the same file twice creates nothing the second time', () => {
  const first = run({ allowSharedCodes: true, defaultCategory: 'Plumbing Supplies', excludeRows: [26, 27] })
  const plan = buildCommitPlan(first)
  const created = plan.creates.map((c, i) => ({ id: 1000 + i, sku: c.code, name: c.name, cat: c.category, unit: c.unit, price: c.price, stock: c.quantity }))
  const second = run({ allowSharedCodes: true, defaultCategory: 'Plumbing Supplies', excludeRows: [26, 27] }, [...existing, ...created])
  assert.equal(second.summary.create, 0)
  assert.equal(second.summary.unchanged + second.summary.excluded + second.summary.invalid, second.summary.rows)
})

test('rejects a sheet without the required columns', () => {
  const result = readRecords([['Name', 'Qty'], ['A', 1]])
  assert.equal(result.ok, false)
  assert.match(result.fileErrors[0], /header row/)
  const partial = readRecords([['Product Code', 'Item Description', 'Unit Price'], ['A1', 'X', 5]])
  assert.equal(partial.ok, false)
  assert.match(partial.fileErrors[0], /quantity in stocks, unit of measurement/)
})

test('rejects negative, decimal and text values with row and column', () => {
  const sheet = [
    ['PRODUCT / INVENTORY CODE', 'ITEM DESCRIPTION', 'UNIT PRICE', 'QUANTITY IN STOCKS', 'UNIT OF MEASUREMENT'],
    ['T001', 'Good', '10.00', 5, 'Piece'],
    ['T002', 'Negative price', -1, 5, 'Piece'],
    ['T003', 'Decimal qty', 10, 2.5, 'Piece'],
    ['T004', 'Text qty', 10, 'five', 'Piece'],
    ['T005', 'Bad unit', 10, 1, 'Barrel'],
    ['T006', 'Three decimals', 10.123, 1, 'Piece'],
    ['T007', 'x'.repeat(101), 10, 1, 'Piece'],
    [null, 'No code', 10, 1, 'Piece'],
    [],
    ['T001', 'Good', 10, 5, 'Piece'],
  ]
  const p = readRecords(sheet)
  const result = validateImport({ ...p, units, categories, existing: [], options: { defaultCategory: 'Plumbing Supplies' } })
  const byCode = Object.fromEntries(result.rows.map((r) => [r.code || `row${r.rowNumber}`, r]))
  assert.equal(byCode.T001.action, 'invalid')
  assert.match(byCode.T001.errors[0].message, /Duplicate of row 2/)
  assert.equal(byCode.T002.errors[0].column, 'UNIT PRICE')
  assert.match(byCode.T003.errors[0].message, /whole number/)
  assert.match(byCode.T004.errors[0].message, /not a number/)
  assert.match(byCode.T005.errors[0].message, /does not exist/)
  assert.match(byCode.T006.errors[0].message, /decimal/)
  assert.match(byCode.T007.errors[0].message, /longer than 100/)
  assert.equal(byCode.row9.errors[0].message, 'Product code is missing.')
  assert.equal(p.blankRows, 1)
})
