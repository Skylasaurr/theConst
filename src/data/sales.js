import products from './products.json'
import { users } from './accounts'
import { PAYMENT_METHODS, SALE_STATUS } from '../constants/sales'
import { isoDate, receiptNumber } from '../utils/format'

let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const sellable = products.filter((p) => p.stock > 1)
const seedCashier = users.find((u) => u.role === 'cashier').name

const makeItem = () => {
  const p = sellable[Math.floor(rnd() * sellable.length)]
  return {
    productId: p.id,
    sku: p.sku,
    name: p.name,
    unit: p.unit,
    price: p.price,
    qty: 1 + Math.floor(rnd() * (p.price < 100 ? 10 : 4)),
  }
}

export const initialSales = (() => {
  const out = []
  let number = 0
  for (let n = 29; n >= 0; n--) {
    const day = new Date()
    day.setDate(day.getDate() - n)
    const count = n === 0 ? 3 : 3 + Math.floor(rnd() * 3)
    for (let i = 0; i < count; i++) {
      const items = Array.from({ length: 1 + Math.floor(rnd() * 3) }, makeItem)
      const total = Math.round(items.reduce((t, it) => t + it.price * it.qty, 0))
      const method = number % 3 === 2 ? PAYMENT_METHODS[1] : PAYMENT_METHODS[0]
      const received = method === 'Cash' ? Math.ceil(total / 100) * 100 : total
      number += 1
      out.push({
        id: receiptNumber(number),
        date: isoDate(day),
        createdAt: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8, i * 70).toISOString(),
        cashier: seedCashier,
        items,
        subtotal: total,
        total,
        payment: { method, received, change: received - total },
        status: SALE_STATUS.paid,
      })
    }
  }
  return out
})()
