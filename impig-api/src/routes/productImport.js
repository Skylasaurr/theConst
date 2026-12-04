import { Router } from 'express'
import multer from 'multer'
import { pool, withTransaction } from '../db.js'
import { HttpError, route } from '../errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { readWorkbook } from '../services/excelReader.js'
import { buildCommitPlan, readRecords, validateImport } from '../services/excelImport.js'
import { commitImport, loadReferenceData } from '../services/importCommit.js'

const MAX_BYTES = 5 * 1024 * 1024
const router = Router()
const editors = requireRole('owner')
router.use(requireAuth)

const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } }).single('file')

const upload = (req, res, next) =>
  receive(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'The file is larger than 5 MB.'))
    next(new HttpError(400, 'The file could not be uploaded.'))
  })

function readOptions(text) {
  let raw = {}
  if (text) {
    try {
      raw = JSON.parse(text)
    } catch {
      throw new HttpError(400, 'The import options are not valid.')
    }
  }
  const minStock = Number(raw.defaultMinStock ?? 10)
  if (!Number.isInteger(minStock) || minStock < 0 || minStock > 1000000) {
    throw new HttpError(400, 'The default minimum stock must be a whole number.')
  }
  return {
    allowSharedCodes: raw.allowSharedCodes === true,
    updatePrice: raw.updatePrice === true,
    updateStock: raw.updateStock === true,
    defaultCategory: typeof raw.defaultCategory === 'string' && raw.defaultCategory ? raw.defaultCategory : null,
    categoryOverrides: Object.fromEntries(
      Object.entries(raw.categoryOverrides ?? {}).filter(([, value]) => typeof value === 'string'),
    ),
    excludeRows: Array.isArray(raw.excludeRows) ? raw.excludeRows.map(Number).filter(Number.isInteger) : [],
    defaultMinStock: minStock,
  }
}

function checkFile(file) {
  if (!file) throw new HttpError(400, 'Choose an Excel file (.xlsx) to import.')
  const name = file.originalname.toLowerCase()
  if (name.endsWith('.xls')) {
    throw new HttpError(400, 'Old .xls files are not supported. Open the file in Excel and use Save As, then choose .xlsx.')
  }
  if (!name.endsWith('.xlsx')) throw new HttpError(400, 'Only .xlsx files can be imported.')
  if (file.buffer.subarray(0, 2).toString('latin1') !== 'PK') {
    throw new HttpError(400, 'This file is not a real .xlsx workbook.')
  }
}

async function analyze(conn, req) {
  checkFile(req.file)
  const options = readOptions(req.body.options)
  const { rows, sheetName } = await readWorkbook(req.file.buffer)
  const parsed = readRecords(rows)
  if (!parsed.ok) throw new HttpError(422, parsed.fileErrors.join(' '))
  const reference = await loadReferenceData(conn)
  const validation = validateImport({ ...parsed, ...reference, options })
  return { validation, options, sheetName, columns: parsed.header.columns }
}

router.post('/preview', editors, upload, route(async (req, res) => {
  const { validation, options, sheetName, columns } = await analyze(pool, req)
  res.json({
    file: { name: req.file.originalname, size: req.file.size, sheet: sheetName },
    columns: Object.fromEntries(Object.entries(columns).map(([field, c]) => [field, `${c.letter}: ${c.label}`])),
    options,
    ...validation,
  })
}))

router.post('/commit', editors, upload, route(async (req, res) => {
  const result = await withTransaction(async (conn) => {
    const { validation, options } = await analyze(conn, req)
    if (!validation.canCommit) {
      const reason = validation.summary.invalid
        ? `${validation.summary.invalid} row(s) still have errors. Nothing was imported.`
        : 'There is nothing to import.'
      throw Object.assign(new HttpError(422, reason), { details: { summary: validation.summary, errors: validation.errors } })
    }
    const done = await commitImport(conn, buildCommitPlan(validation, options))
    return { ...done, summary: validation.summary }
  })
  res.status(201).json(result)
}))

export default router
