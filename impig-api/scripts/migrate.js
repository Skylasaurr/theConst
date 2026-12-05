import 'dotenv/config'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import { sslOptionsFor } from '../src/dbConfig.js'

const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'database', 'migrations')
const dryRun = process.argv.includes('--dry-run')

if (!fs.existsSync(folder)) {
  console.error(`Migration directory not found: ${folder}`)
  process.exit(1)
}
const files = fs.readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()
if (!files.length) {
  console.log('No migration files found. Existing databases must be provisioned from the documented schema before running this tool.')
  process.exit(0)
}

const host = process.env.DB_HOST
const database = process.env.DB_NAME

if (!host || !database) {
  console.error('Set DB_HOST and DB_NAME in impig-api/.env before running migrations.')
  process.exit(1)
}
if (!/^[A-Za-z0-9_$-]+$/.test(database)) {
  console.error('DB_NAME contains unsupported characters. Use letters, numbers, underscores, dollar signs, or hyphens.')
  process.exit(1)
}

const adminConnection = await mysql.createConnection({
  host,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_ADMIN_USER ?? process.env.DB_USER,
  password: process.env.DB_ADMIN_PASSWORD ?? process.env.DB_PASSWORD,
  ssl: sslOptionsFor(host),
  multipleStatements: true,
  charset: 'utf8mb4',
})

const escapedDatabase = `\`${database.replaceAll('`', '``')}\``
if (!dryRun) {
  await adminConnection.query(
    `CREATE DATABASE IF NOT EXISTS ${escapedDatabase} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  )
  console.log(`database ${database} ready`)
}
if (dryRun) {
  const [[databaseRow]] = await adminConnection.query(
    'SELECT COUNT(*) AS n FROM information_schema.schemata WHERE schema_name = ?',
    [database],
  )
  await adminConnection.end()
  if (!databaseRow.n) {
    for (const file of files) console.log(`would run ${file}`)
    console.log(`${files.length} migration(s) pending. Database ${database} will be created.`)
    process.exit(0)
  }
} else {
  await adminConnection.end()
}

const conn = await mysql.createConnection({
  host,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_ADMIN_USER ?? process.env.DB_USER,
  password: process.env.DB_ADMIN_PASSWORD ?? process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: sslOptionsFor(host),
  multipleStatements: true,
  charset: 'utf8mb4',
})

const [[trackingTable]] = await conn.query(
  "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='schema_migrations'",
)
if (!Number(trackingTable.n) && dryRun) {
  for (const file of files) console.log(`would run ${file}`)
  console.log(`${files.length} migration(s) pending.`)
  await conn.end()
  process.exit(0)
}

if (!Number(trackingTable.n)) {
  await conn.query(
    `CREATE TABLE schema_migrations (
      filename VARCHAR(190) PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  )
}

const [applied] = Number(trackingTable.n)
  ? await conn.query('SELECT filename, checksum FROM schema_migrations')
  : [[]]
const done = new Map(applied.map((row) => [row.filename, row.checksum]))

let pending = 0
for (const file of files) {
  const sql = fs.readFileSync(path.join(folder, file), 'utf8')
  const checksum = crypto.createHash('sha256').update(sql).digest('hex')

  if (done.has(file)) {
    const note = done.get(file) === checksum ? 'already applied' : 'already applied (file changed since, not re-run)'
    console.log(`skip   ${file}  ${note}`)
    continue
  }

  pending++
  if (dryRun) {
    console.log(`would run ${file}`)
    continue
  }

  console.log(`run    ${file}`)
  try {
    await conn.query(sql)
    await conn.query('INSERT INTO schema_migrations (filename, checksum) VALUES (?, ?)', [file, checksum])
  } catch (error) {
    console.error(`FAILED ${file}: ${error.message}`)
    console.error('Earlier files stay applied. Fix the problem and run again. Nothing is rolled back for DDL statements.')
    await conn.end()
    process.exit(1)
  }
}

console.log(pending === 0 ? 'Nothing to do.' : dryRun ? `${pending} migration(s) pending.` : `${pending} migration(s) applied.`)
await conn.end()
