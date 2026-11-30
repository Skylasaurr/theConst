export const users = [
  { id: 'u1', no: 'E-001', name: 'Patricia Bonto', role: 'owner', pos: 'Administrator', contact: '0917 000 0001', in: '7:45 AM' },
  { id: 'u2', no: 'E-002', name: 'Justine Oriola', role: 'cashier', pos: 'Cashier', contact: '0917 000 0002', in: '7:52 AM' },
  { id: 'u3', no: 'E-003', name: 'Darren Jake Payoran', role: 'inventory', pos: 'Inventory staff', contact: '0917 000 0003', in: '8:03 AM' },
  { id: 'u4', no: 'E-004', name: 'Christian Angelo Basbas', role: 'staff', pos: 'Sales helper', contact: '0917 000 0004', in: null },
  { id: 'u5', no: 'E-005', name: 'Christine Joy San Pablo', role: 'staff', pos: 'Delivery helper', contact: '0917 000 0005', in: '8:10 AM' },
]

export const DEMO_USER = { owner: 'u1', cashier: 'u2', inventory: 'u3' }
export const PASSWORD = 'Impig_123'

const emp = (id, no, first, middle, last, role, pos, contact, email, birthdate, hired, username) => ({
  id, no, first, middle, last, role, pos, contact, email, birthdate, hired, username, created: hired,
})

export const initialEmployees = [
  emp('u1', 'E-001', 'Patricia', '', 'Bonto', 'owner', 'Administrator', '0917 000 0001', 'patricia.bonto@impig.example', '1985-03-14', '2023-01-09', 'pbonto'),
  emp('u2', 'E-002', 'Justine', '', 'Oriola', 'cashier', 'Cashier', '0917 000 0002', 'justine.oriola@impig.example', '1999-07-21', '2024-02-12', 'joriola'),
  emp('u3', 'E-003', 'Darren Jake', '', 'Payoran', 'inventory', 'Inventory staff', '0917 000 0003', 'darren.payoran@impig.example', '2000-11-02', '2024-05-20', 'dpayoran'),
  emp('u4', 'E-004', 'Christian Angelo', '', 'Basbas', 'staff', 'Sales helper', '0917 000 0004', 'christian.basbas@impig.example', '2001-01-30', '2025-03-03', ''),
  emp('u5', 'E-005', 'Christine Joy', '', 'San Pablo', 'staff', 'Delivery helper', '0917 000 0005', 'christine.sanpablo@impig.example', '2000-09-18', '2025-06-16', ''),
]

export const initialAttendance = Object.fromEntries(
  users.map((u) => [u.id, { timeIn: u.in, timeOut: null }]),
)
