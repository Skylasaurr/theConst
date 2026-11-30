export const initialRequests = [
  { id: 'Q-1', by: 'Darren Jake Payoran', text: 'Stock count adjustment: PPR PIPE 1 32mm to 152', reason: 'Physical count is higher than the system', type: 'stock', payload: { productId: 'p3', stock: 152 }, status: 'pending', decidedAt: null },
  { id: 'Q-2', by: 'Christine Joy San Pablo', text: 'DTR correction: 07:40 to 17:05', reason: 'Forgot to time in', type: 'dtr', payload: { employeeId: 'u5', timeIn: '7:40 AM', timeOut: '5:05 PM' }, status: 'pending', decidedAt: null },
  { id: 'Q-3', by: 'Darren Jake Payoran', text: 'Stock count adjustment: FUSION MACHINE 6 pcs to 10 pcs', reason: 'Delivery received but not yet encoded', type: 'stock', payload: { productId: 'p19', stock: 10 }, status: 'pending', decidedAt: null },
]

const demo = (id, by, text, reason, status, day, hour, minute) => ({
  id,
  by,
  text,
  reason,
  status,
  time: new Date(2026, 10, day, hour, minute).getTime(),
})

export const demoRequestsFor = (role, name) =>
  role === 'inventory'
    ? [
        demo('D-1', name, 'Stock count adjustment: PPR PIPE 1 32mm to 148', 'Two pieces were damaged during delivery', 'pending', 27, 9, 15),
        demo('D-2', name, 'Restock request: FUSION MACHINE 5 pcs', 'Only 2 pcs left and it is a fast-moving item', 'approved', 26, 15, 40),
        demo('D-3', name, 'Damaged or lost item: PPR PIPE 1 32mm 2 pcs', 'Damaged while unloading the delivery', 'rejected', 25, 11, 20),
      ]
    : [
        demo('D-1', name, 'Stock count adjustment: PPR PIPE 1 32mm to 148', 'Two pieces were damaged during delivery', 'pending', 27, 9, 15),
        demo('D-2', name, 'Void sale: Receipt 0042', 'Wrong item was scanned', 'approved', 26, 15, 40),
      ]
