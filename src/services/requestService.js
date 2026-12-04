export const pendingVoidSaleIds = (requests) =>
  new Set(
    requests
      .filter((r) => r.type === 'void' && r.status === 'pending')
      .map((r) => r.payload.saleId),
  )
