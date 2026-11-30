import { initialSales } from '../data/sales'
import { PAYMENT_METHODS, SALE_STATUS } from '../constants/sales'
import { daysAgo, isoDate, peso, pluralUnit, receiptNumber } from '../utils/format'
import { nextNumber } from '../utils/ids'

const toCents = (n) => Math.round(Number(n) * 100)
export const roundMoney = (n) => toCents(n) / 100

export const getSales = () =>
  initialSales.map((s) => ({
    ...s,
    items: s.items.map((i) => ({ ...i })),
    payment: { ...s.payment },
  }))

export const isCounted = (sale) => sale.status !== SALE_STATUS.voided
export const countedSales = (sales) => sales.filter(isCounted)

export const salesByDay = (sales, days = 7) =>
  Array.from({ length: days }, (_, i) => {
    const date = daysAgo(days - 1 - i)
    const day = sales.filter((s) => s.date === date)
    return {
      label: new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short' }),
      value: day.reduce((t, s) => t + s.total, 0),
      count: day.length,
    }
  })

export const newestFirst = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)

export const cartTotals = (items) => {
  const cents = items.reduce((t, i) => t + toCents(i.price) * i.qty, 0)
  const subtotal = cents / 100
  return {
    subtotal,
    total: subtotal,
    count: items.reduce((t, i) => t + i.qty, 0),
    lines: items.length,
  }
}

const stockMessage = (product) =>
  `Only ${product.stock} ${pluralUnit(product.unit, product.stock)} of ${product.name} available.`

export const addToCart = (items, product, qty = 1) => {
  if (product.stock <= 0) return { items, error: `${product.name} is out of stock.` }
  const existing = items.find((i) => i.productId === product.id)
  const wanted = (existing?.qty ?? 0) + qty
  if (wanted > product.stock) return { items, error: stockMessage(product) }
  if (existing) {
    return { items: items.map((i) => (i.productId === product.id ? { ...i, qty: wanted } : i)) }
  }
  return {
    items: [
      ...items,
      { productId: product.id, sku: product.sku, name: product.name, unit: product.unit, price: product.price, qty },
    ],
  }
}

export const setCartQty = (items, products, productId, qty) => {
  const product = products.find((p) => p.id === productId)
  const parsed = Math.floor(Number(qty))
  let next = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
  let error
  if (product && next > product.stock) {
    next = Math.max(1, product.stock)
    error = stockMessage(product)
  }
  return {
    items: items.map((i) => (i.productId === productId ? { ...i, qty: next } : i)),
    error,
  }
}

export const removeFromCart = (items, productId) =>
  items.filter((i) => i.productId !== productId)

export const validateCheckout = ({ items, products, method, received }) => {
  if (!items.length) return 'Add at least one item to the sale.'

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)
    if (!product) return `${item.name} is no longer in the product list.`
    if (!Number.isInteger(item.qty) || item.qty < 1) return `Check the quantity for ${item.name}.`
    if (item.qty > product.stock) return stockMessage(product)
  }

  if (!PAYMENT_METHODS.includes(method)) return 'Choose a mode of payment.'

  if (method === 'Cash') {
    const amount = Number(received)
    if (received === '' || !Number.isFinite(amount)) return 'Enter the cash received.'
    const { total } = cartTotals(items)
    if (toCents(amount) < toCents(total)) {
      return `Cash received is short by ${peso(roundMoney(total - amount))}.`
    }
  }

  return null
}

const createSale = ({ sales, items, method, received, cashier, now = new Date() }) => {
  const { subtotal, total } = cartTotals(items)
  const paid = method === 'Cash' ? roundMoney(received) : total
  return {
    id: receiptNumber(nextNumber(sales.map((s) => s.id), /^R-(\d+)$/)),
    date: isoDate(now),
    createdAt: now.toISOString(),
    cashier,
    items: items.map(({ productId, sku, name, unit, price, qty }) => ({
      productId, sku, name, unit, price, qty,
    })),
    subtotal,
    total,
    payment: { method, received: paid, change: roundMoney(paid - total) },
    status: SALE_STATUS.paid,
  }
}

export const checkout = ({ products, sales, items, method, received, cashier }) => {
  const error = validateCheckout({ items, products, method, received })
  if (error) return { ok: false, error }
  return { ok: true, sale: createSale({ sales, items, method, received, cashier }) }
}

export const voidSale = (sales, id) =>
  sales.map((s) =>
    s.id === id ? { ...s, status: SALE_STATUS.voided, voidedAt: new Date().toISOString() } : s,
  )
