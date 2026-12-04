export const ROLES = [
  ['owner', 'Administrator'],
  ['cashier', 'Cashier'],
  ['inventory', 'Inventory Staff'],
]

export const NAV = {
  owner: [
    ['dash', 'Dashboard'],
    ['inv', 'Inventory'],
    ['dtr', 'IWS Employees'],
    ['att', 'Employees Attendance'],
    ['exp', 'Expenses & Cash Flow'],
    ['rep', 'Reports & Analytics'],
    ['req', 'Requests'],
    ['out', 'Logout'],
  ],
  cashier: [
    ['dash', 'Dashboard'],
    ['inv', 'Stock'],
    ['pos', 'POS & sales'],
    ['exp', 'Expenses'],
    ['rep', 'Sales report'],
    ['req', 'My requests'],
    ['out', 'Logout'],
  ],
  inventory: [
    ['dash', 'Dashboard'],
    ['inv', 'Inventory'],
    ['rep', 'Inventory report'],
    ['req', 'My requests'],
    ['out', 'Logout'],
  ],
}
