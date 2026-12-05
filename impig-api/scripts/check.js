import 'dotenv/config'
import mysql from 'mysql2/promise'
import { sslOptionsFor } from '../src/dbConfig.js'

const REQUIRED = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET', 'CLIENT_ORIGIN', 'KIOSK_PIN']
const TABLES = [
  'unit', 'category', 'product', 'position', 'user_role', 'employee_info', 'users',
  'attendance_category', 'attendance', 'cash_flow_category', 'business_transaction',
  'order_details', 'cash_flow', 'employee_request',
]

let failures = 0
const report = (ok, label, hint) => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
  if (!ok && hint) console.log(`        ${hint}`)
}

const explain = (error) => {
  const hints = {
    ECONNREFUSED: 'MySQL is not running or the host/port is wrong. Start the MySQL80 service and check DB_HOST and DB_PORT.',
    ER_ACCESS_DENIED_ERROR: 'The user or password is wrong. DB_USER and DB_PASSWORD must match the account created in database/setup.sql.',
    ER_BAD_DB_ERROR: 'The database does not exist. Run database/setup.sql as root first.',
  }
  return hints[error.code] ?? error.message
}

for (const name of REQUIRED) {
  report(!!process.env[name], `.env has ${name}`, `Add ${name} to backend/.env (see .env.example).`)
}
if (process.env.DB_PORT) {
  const port = Number(process.env.DB_PORT)
  report(Number.isInteger(port) && port > 0 && port <= 65535, 'DB_PORT is valid', 'Use a port between 1 and 65535.')
}
if (process.env.JWT_SECRET) {
  report(process.env.JWT_SECRET.length >= 32, 'JWT_SECRET is at least 32 characters', 'Use a longer random value.')
}
if (process.env.KIOSK_PIN) {
  report(Buffer.byteLength(process.env.KIOSK_PIN) >= 16, 'KIOSK_PIN is at least 16 characters', 'Use a longer private access code.')
}
let conn
try {
  conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: sslOptionsFor(process.env.DB_HOST),
  })
  const [[info]] = await conn.query('SELECT VERSION() AS version, DATABASE() AS db')
  report(true, `Connected to MySQL ${info.version}, database ${info.db}`)
} catch (error) {
  report(false, 'Connect to MySQL', explain(error))
}

if (conn) {
  const [schema] = await conn.query(
    'SELECT DEFAULT_CHARACTER_SET_NAME AS charset, DEFAULT_COLLATION_NAME AS collation FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = DATABASE()',
  )
  report(schema[0]?.charset === 'utf8mb4', `Database character set is ${schema[0]?.charset} (${schema[0]?.collation})`, 'Expected utf8mb4 with utf8mb4_unicode_ci.')

  const [present] = await conn.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()')
  const have = new Set(present.map((row) => row.name.toLowerCase()))
  const missing = TABLES.filter((table) => !have.has(table))
  report(missing.length === 0, `All ${TABLES.length} tables exist`, `Missing: ${missing.join(', ')}. Provision the approved schema as documented in impig-api/README.md.`)

  if (missing.length === 0) {
    for (const table of ['product', 'category', 'unit', 'employee_info', 'users', 'user_role', 'business_transaction']) {
      const [[row]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``)
      report(true, `${table}: ${row.n} row(s)`)
    }
    const [[users]] = await conn.query('SELECT COUNT(*) AS n FROM users')
    report(users.n > 0, 'At least one login account exists', 'Run npm run accounts to create the accounts.')
    const [hashes] = await conn.query('SELECT user_name FROM users WHERE password_hash NOT LIKE \'$2%\'')
    report(hashes.length === 0, 'Every password is stored as a bcrypt hash', `Fix: ${hashes.map((h) => h.user_name).join(', ')}`)
    const [[key]] = await conn.query(
      'SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = \'product\' AND index_name = \'uq_product_code_name\'',
    )
    report(key.n > 0, 'Products are protected from duplicate code and name pairs', 'Run npm run migrate to apply 003_update_existing_install.sql.')
  }

  const [grants] = await conn.query('SHOW GRANTS')
  console.log('\nPermissions of this database user:')
  grants.forEach((row) => console.log('  ', Object.values(row)[0]))
  await conn.end()
}

console.log(failures ? `\n${failures} problem(s) found.` : '\nEverything looks good.')
process.exit(failures ? 1 : 0)
