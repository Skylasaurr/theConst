import { daysAgo } from '../utils/format'

const tx = (id, ago, category, note, amount, type) => ({ id, date: daysAgo(ago), category, note, amount, type })

export const initialTransactions = [
  tx(1, 6, 'Stock purchase', 'Supplier restock', 7450, 'Cash out'),
  tx(2, 5, 'Sales', 'Materials sales', 12000, 'Cash in'),
  tx(3, 4, 'Fuel & delivery', 'Truck diesel', 1600, 'Cash out'),
  tx(4, 3, 'Utilities', 'Electricity and water', 3800, 'Cash out'),
  tx(5, 2, 'Repayment', 'Employee loan repayment', 5200, 'Cash in'),
  tx(6, 1, 'Sales', 'Construction materials sales', 8500, 'Cash in'),
  tx(7, 0, 'Sales', 'Daily sales', 12000, 'Cash in'),
  tx(8, 9, 'Stock purchase', 'Cement and steel bars', 18400, 'Cash out'),
  tx(9, 10, 'Sales', 'Bulk order, contractor', 15200, 'Cash in'),
  tx(10, 12, 'Utilities', 'Internet and electricity', 4100, 'Cash out'),
  tx(11, 14, 'Salaries', 'Bi-monthly payroll', 22000, 'Cash out'),
  tx(12, 15, 'Fuel & delivery', 'Delivery truck diesel', 2100, 'Cash out'),
  tx(13, 18, 'Sales', 'Materials sales', 9800, 'Cash in'),
  tx(14, 21, 'Stock purchase', 'Plumbing supplies restock', 12600, 'Cash out'),
  tx(15, 24, 'Supplies', 'Packaging and receipts', 1850, 'Cash out'),
  tx(16, 27, 'Salaries', 'Bi-monthly payroll', 22000, 'Cash out'),
]
