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

export const shortDateTime = (iso) => {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${date}, ${time}`
}

export const pluralUnit = (unit, qty) => (qty === 1 || /s$/.test(unit) ? unit : `${unit}s`)

// GCash reference numbers are 13 digits, shown as "6028 871 884223".
export const GCASH_REF_DIGITS = 13
export const gcashRefDigits = (value) => String(value ?? '').replace(/\D/g, '').slice(0, GCASH_REF_DIGITS)
export const formatGcashRef = (value) => {
  const d = gcashRefDigits(value)
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7)].filter(Boolean).join(' ')
}
export const isGcashRefComplete = (value) => gcashRefDigits(value).length === GCASH_REF_DIGITS
// For display: format GCash references; leave other methods (and odd legacy values) untouched.
export const displayReference = (method, reference) => {
  const ref = String(reference ?? '').trim()
  if (method !== 'GCash') return ref
  return String(ref).replace(/\D/g, '').length === GCASH_REF_DIGITS && /^[\d\s]+$/.test(ref) ? formatGcashRef(ref) : ref
}
