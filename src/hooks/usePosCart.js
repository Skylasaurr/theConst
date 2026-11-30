import { useState } from 'react'
import * as sales from '../services/salesService'

const EMPTY = { items: [], method: 'Cash', received: '' }

export default function usePosCart(products) {
  const [state, setState] = useState(EMPTY)
  const totals = sales.cartTotals(state.items)

  const apply = (change) => {
    const result = change(state.items)
    setState((s) => ({ ...s, items: result.items }))
    return result.error ?? null
  }

  return {
    ...state,
    ...totals,
    add: (product, qty = 1) => apply((items) => sales.addToCart(items, product, qty)),
    setQty: (productId, qty) =>
      apply((items) => sales.setCartQty(items, products, productId, qty)),
    remove: (productId) => apply((items) => ({ items: sales.removeFromCart(items, productId) })),
    setMethod: (method) => setState((s) => ({ ...s, method, received: '' })),
    setReceived: (received) => setState((s) => ({ ...s, received })),
    clear: () => setState((s) => ({ ...EMPTY, method: s.method })),
    reset: () => setState(EMPTY),
  }
}
