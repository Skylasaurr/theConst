export const peso = (n) =>
  '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const kpeso = (n) => (n >= 1000 ? '₱' + (n / 1000).toFixed(1) + 'k' : '₱' + Math.round(n))

export const isoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDate(d)
}
export const withinLastDays = (iso, days) => iso >= daysAgo(days - 1) && iso <= isoDate()
export const fullName = (e) => [e.first, e.middle, e.last].filter(Boolean).join(' ')

export const receiptNumber = (n) => `R-${String(n).padStart(4, '0')}`

export const shortDateTime = (iso) => {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${date}, ${time}`
}

export const pluralUnit = (unit, qty) => (qty === 1 || /s$/.test(unit) ? unit : `${unit}s`)
