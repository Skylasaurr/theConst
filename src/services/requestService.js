import { initialRequests } from '../data/requests'
import { nextNumber } from '../utils/ids'

export const getRequests = () => structuredClone(initialRequests)

const requestId = (rows) => `Q-${nextNumber(rows.map((r) => r.id), /^Q-(\d+)$/)}`

export const addRequest = (rows, { by, text, reason, type, payload }) => [
  {
    id: requestId(rows),
    by,
    text,
    reason,
    ...(type ? { type, payload } : {}),
    status: 'pending',
    decidedAt: null,
    sentAt: new Date().toISOString(),
  },
  ...rows,
]

export const addTransactionRequest = (rows, transaction, by) =>
  addRequest(rows, {
    by,
    text: `${transaction.type} transaction: ${transaction.category} (${transaction.date})`,
    reason: 'Submitted for admin review',
    type: 'transaction',
    payload: transaction,
  })

export const decideRequest = (rows, id, status) =>
  rows.map((r) =>
    r.id === id ? { ...r, status, decidedAt: new Date().toISOString() } : r,
  )

export const pendingVoidSaleIds = (requests) =>
  new Set(
    requests
      .filter((r) => r.type === 'void' && r.status === 'pending')
      .map((r) => r.payload.saleId),
  )
