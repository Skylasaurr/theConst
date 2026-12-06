import { PAYMENT_METHODS } from '../constants/sales'
import { daysAgo, peso, pluralUnit } from '../utils/format'
import { roundMoney, sumMoney, toCents } from '../utils/money'

export { roundMoney }

export const salesByDay = (sales, days = 7) =>
  Array.from({ length: days }, (_, i) => {
    const date = daysAgo(days - 1 - i)
    const day = sales.filter((s) => s.date === date)
    return {
      label: new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short' }),
      value: sumMoney(day, (s) => s.total),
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

export const validateCheckout = ({ items, products, method, received, paymentReference, otherPaymentName }) => {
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
  if (method === 'GCash') {
    if (!String(paymentReference ?? '').trim()) return 'Enter the GCash reference number.'
    if (!/^\d{13}$/.test(String(paymentReference).replace(/\D/g, ''))) {
      return 'GCash reference number must contain exactly 13 digits.'
    }
  }
  if (method === 'Other E-Payment') {
    if (!String(otherPaymentName ?? '').trim()) return 'Enter the actual payment method name.'
    if (!String(paymentReference ?? '').trim()) return 'Enter the e-payment reference number.'
  }

  return null
}
