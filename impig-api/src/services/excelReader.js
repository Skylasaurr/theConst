import ExcelJS from 'exceljs'
import { HttpError } from '../errors.js'
import { findHeader } from './excelImport.js'

const plain = (value) => {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value
  if (typeof value === 'object') {
    if ('result' in value) return plain(value.result)
    if ('richText' in value) return value.richText.map((part) => part.text).join('')
    if ('text' in value) return value.text
    return null
  }
  return value
}

export async function readWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    throw new HttpError(400, 'This file could not be read. Make sure it is a valid .xlsx workbook.')
  }

  for (const sheet of workbook.worksheets) {
    const rows = []
    for (let number = 1; number <= sheet.rowCount; number++) {
      const row = sheet.getRow(number)
      rows.push(Array.from({ length: row.cellCount }, (_, i) => plain(row.getCell(i + 1).value)))
    }
    if (findHeader(rows)) return { rows, sheetName: sheet.name }
  }

  throw new HttpError(422, 'No worksheet has a header row with a product code and an item description column.')
}
