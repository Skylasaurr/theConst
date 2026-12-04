import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pool, withTransaction } from '../src/db.js'

const ACCOUNTS = [
  { username: 'pbonto', first: 'Patricia', last: 'Bonto', role: 'Administrator' },
  { username: 'joriola', first: 'Justine', last: 'Oriola', role: 'Cashier' },
  { username: 'dpayoran', first: 'Darren Jake', last: 'Payoran', role: 'Inventory Staff' },
]

const password = process.env.SEED_PASSWORD
if (!password || password.length < 10) {
  console.error('Set SEED_PASSWORD in impig-api/.env first (at least 10 characters). It is used only when creating or explicitly resetting the predefined accounts.')
  process.exit(1)
}
const resetExisting = process.argv.includes('--reset-existing')

try {
  await withTransaction(async (conn) => {
    for (const account of ACCOUNTS) {
      const [[employee]] = await conn.query(
        'SELECT employee_id FROM employee_info WHERE first_name = ? AND last_name = ?',
        [account.first, account.last],
      )
      if (!employee) {
        console.log(`skip   ${account.username}: employee ${account.first} ${account.last} not found`)
        continue
      }
      const [[existing]] = await conn.query('SELECT user_id FROM users WHERE employee_id = ?', [employee.employee_id])
      if (existing) {
        if (resetExisting) {
          const passwordHash = await bcrypt.hash(password, 10)
          await conn.query('UPDATE users SET password_hash = ? WHERE employee_id = ?', [passwordHash, employee.employee_id])
          console.log(`reset  ${account.username}: password hash updated`)
        } else {
          console.log(`skip   ${account.username}: account already exists, password not changed`)
        }
        continue
      }
      const [[role]] = await conn.query('SELECT role_id FROM user_role WHERE role_name = ?', [account.role])
      if (!role) throw new Error(`Required role ${account.role} is missing; no accounts were created.`)
      const passwordHash = await bcrypt.hash(password, 10)
      await conn.query(
        'INSERT INTO users (employee_id, user_name, password_hash, role_id) VALUES (?, ?, ?, ?)',
        [employee.employee_id, account.username, passwordHash, role.role_id],
      )
      console.log(`created ${account.username} (${account.role})`)
    }
  })
} finally {
  await pool.end()
}
