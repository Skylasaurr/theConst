import { useEffect, useMemo, useRef, useState } from 'react'
import * as products from '../services/productService'
import * as categories from '../services/categoryService'
import * as transactions from '../services/transactionService'
import * as employees from '../services/employeeService'
import * as attendance from '../services/attendanceService'
import * as requests from '../services/requestService'
import * as sales from '../services/salesService'
import { isoDate } from '../utils/format'

export default function useAdminData() {
  const [productRows, setProducts] = useState(products.getProducts)
  const [categoryRows, setCategories] = useState(categories.getCategories)
  const [transactionRows, setTransactions] = useState(transactions.getTransactions)
  const [employeeRows, setEmployees] = useState(employees.getEmployees)
  const [attendanceRows, setAttendance] = useState(() =>
    attendance.loadAttendance(employees.getEmployees()),
  )
  const [requestRows, setRequests] = useState(requests.getRequests)
  const [saleRows, setSales] = useState(sales.getSales)

  const lastDateRef = useRef(isoDate())

  useEffect(() => {
    attendance.saveAttendance(attendanceRows)
  }, [attendanceRows])

  useEffect(() => {
    const checkNewDay = setInterval(() => {
      const today = isoDate()
      if (lastDateRef.current !== today) {
        lastDateRef.current = today
        setAttendance(attendance.emptyAttendance(employeeRows))
      }
    }, 30000)
    return () => clearInterval(checkNewDay)
  }, [employeeRows])

  const countedSales = useMemo(() => sales.countedSales(saleRows), [saleRows])

  const addProduct = (input) => {
    const product = products.buildProduct(productRows, input)
    setProducts((rows) => [product, ...rows])
    return product
  }

  const updateProduct = (id, patch) =>
    setProducts((rows) => products.updateProduct(rows, id, patch))

  const deleteProduct = (id) => setProducts((rows) => products.removeProduct(rows, id))

  const addStock = (id, qty) => setProducts((rows) => products.addStock(rows, id, qty))

  const importProducts = (list) => {
    setProducts((rows) => [...products.buildProducts(rows, list).reverse(), ...rows])
    return list.length
  }

  const addCategory = (name) => {
    const next = categories.addCategory(categoryRows, name)
    if (!next) return false
    setCategories(next)
    return true
  }

  const renameCategory = (id, name) => {
    const next = categories.renameCategory(categoryRows, id, name)
    if (!next) return false
    const previous = categoryRows.find((c) => c.id === id).name
    setCategories(next)
    setProducts((rows) =>
      rows.map((p) => (p.cat === previous ? { ...p, cat: name.trim() } : p)),
    )
    return true
  }

  const deleteCategory = (id) => {
    const next = categories.removeCategory(categoryRows, productRows, id)
    if (!next) return false
    setCategories(next)
    return true
  }

  const addTransaction = (input) =>
    setTransactions((rows) => transactions.addTransaction(rows, input))

  const updateTransaction = (id, patch) =>
    setTransactions((rows) => transactions.updateTransaction(rows, id, patch))

  const deleteTransaction = (id) =>
    setTransactions((rows) => transactions.removeTransaction(rows, id))

  const submitTransactionRequest = (transaction, by) =>
    setRequests((rows) => requests.addTransactionRequest(rows, transaction, by))

  const addEmployee = (input) => {
    const identity = employees.buildEmployeeIdentity(employeeRows)
    setEmployees((rows) => [...rows, { ...input, ...identity }])
    setAttendance((a) => ({ ...a, [identity.id]: { timeIn: null, timeOut: null } }))
    return identity
  }

  const updateEmployee = (id, patch) =>
    setEmployees((rows) => employees.updateEmployee(rows, id, patch))

  const deleteEmployee = (id) => {
    setEmployees((rows) => employees.removeEmployee(rows, id))
    setAttendance((a) => {
      const { [id]: _removed, ...rest } = a
      return rest
    })
  }

  const clockIn = (id) =>
    setAttendance((a) => ({ ...a, [id]: { timeIn: attendance.timeLabel(), timeOut: null } }))

  const clockOut = (id) =>
    setAttendance((a) => ({ ...a, [id]: { ...a[id], timeOut: attendance.timeLabel() } }))

  const submitRequest = (input) => setRequests((rows) => requests.addRequest(rows, input))

  const completeSale = ({ items, method, received, cashier }) => {
    const result = sales.checkout({
      products: productRows,
      sales: saleRows,
      items,
      method,
      received,
      cashier,
    })
    if (!result.ok) return result
    setProducts((rows) => products.deductStock(rows, result.sale.items))
    setSales((rows) => [result.sale, ...rows])
    setTransactions((rows) =>
      transactions.addTransaction(rows, transactions.transactionFromSale(result.sale)),
    )
    return result
  }

  const requestVoid = (sale, by, reason) =>
    setRequests((rows) =>
      requests.addRequest(rows, {
        by,
        text: `Void sale: Receipt ${sale.id}`,
        reason,
        type: 'void',
        payload: { saleId: sale.id },
      }),
    )

  const applyApproval = (req) => {
    if (req.type === 'stock') {
      updateProduct(req.payload.productId, { stock: req.payload.stock })
    }

    if (req.type === 'dtr') {
      const { employeeId, timeIn, timeOut } = req.payload
      setAttendance((a) => ({ ...a, [employeeId]: { timeIn, timeOut } }))
    }

    if (req.type === 'transaction') addTransaction(req.payload)

    if (req.type === 'void') {
      const sale = saleRows.find((s) => s.id === req.payload.saleId)
      if (sale && sales.isCounted(sale)) {
        setSales((rows) => sales.voidSale(rows, sale.id))
        setProducts((rows) => products.restoreStock(rows, sale.items))
        setTransactions((rows) => transactions.removeSaleTransactions(rows, sale.id))
      }
    }
  }

  const decideRequest = (id, status) => {
    const req = requestRows.find((r) => r.id === id)
    if (!req || req.status !== 'pending') return
    if (status === 'approved') applyApproval(req)
    setRequests((rows) => requests.decideRequest(rows, id, status))
  }

  const resetAll = () => {
    setProducts(products.getProducts())
    setCategories(categories.getCategories())
    setTransactions(transactions.getTransactions())
    setEmployees(employees.getEmployees())
    setAttendance(attendance.defaultAttendance())
    setRequests(requests.getRequests())
    setSales(sales.getSales())
  }

  return {
    products: productRows, addProduct, updateProduct, deleteProduct, addStock, importProducts,
    categories: categoryRows, addCategory, renameCategory, deleteCategory,
    transactions: transactionRows, addTransaction, updateTransaction, deleteTransaction,
    submitTransactionRequest,
    employees: employeeRows, addEmployee, updateEmployee, deleteEmployee,
    attendance: attendanceRows, clockIn, clockOut,
    requests: requestRows, decideRequest, submitRequest,
    sales: countedSales, salesLog: saleRows, completeSale, requestVoid,
    resetAll,
  }
}
