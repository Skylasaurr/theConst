# IMPIG API

## Configure and run

The API uses the existing MySQL schema (`product`, `category`, `employee_info`,
`users`, `attendance`, `employee_request`, `business_transaction`,
`order_details`, `cash_flow`, and their lookup tables). Configure `.env` from
`.env.example`, then provision the schema and lookup rows through the approved
database setup process before starting the API.

`npm run migrate` applies reviewed, forward-only SQL files in
`impig-api/database/migrations/`. The included migration adds a unique
product-code/name index and will fail if duplicate pairs need cleanup. Review
and back up the database before applying it. Set `DB_ADMIN_USER` and
`DB_ADMIN_PASSWORD` to a database account with permission to create the
migration tracker and alter the product table; otherwise the migration command
uses `DB_USER` and `DB_PASSWORD`. This project does not create the full
business schema automatically; a fresh database must first be provisioned
from an approved schema. `npm run accounts` creates only missing predefined
login accounts in one transaction; set a strong `SEED_PASSWORD` first.
Existing accounts are never reset by default. To explicitly reset the
predefined accounts' password hashes to the local `SEED_PASSWORD`, run
`npm run accounts -- --reset-existing`. Neither command runs automatically.

After configuring the database, install dependencies and start the development
server from this directory:

```sh
npm install
npm run dev
```

Run the API test suite with `npm test`. Tests use Node's built-in test runner.

`DB_SSL_CA` can contain a trusted CA certificate for remote MySQL TLS. A
self-signed certificate is accepted only when `DB_HOST` is explicitly
`localhost`, `127.0.0.1`, or `::1`. Remote database connections should use a
trusted certificate.

The attendance kiosk is available from the login screen and accepts an
employee ID for time-in/time-out. Its public daily log contains only active
employees with a time-in record today, showing their names, IDs, and today's
attendance times; it does not expose contact or account data. Kiosk submissions
are limited. Use it only at a physically guarded station on a trusted private
network; do not expose the unauthenticated kiosk endpoints to the public
internet. Administrative attendance changes remain authenticated.

Attendance is split into AM and PM sessions: punches before noon are assigned
to AM and noon or later to PM. New clock-ins at or after the scheduled shift
end are rejected. Early clock-ins and clock-outs retain their actual times;
missing clock-outs are not fabricated. Regular-hour caps, missed-punch display,
and optional per-shift overtime approval are handled by the frontend DTR.

Set the React build variable `VITE_API_URL` to the API base URL (including
`/api`); it defaults to `http://localhost:3001/api`.
