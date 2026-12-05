# IMPIG API

## Configure and run

The API uses the MySQL schema provisioned by `database/migrations/`.
Configure `.env` from `.env.example`, set `DB_ADMIN_USER` and
`DB_ADMIN_PASSWORD` for an account allowed to create databases and tables,
set a private `KIOSK_KEY` of at least 16 characters, then run `npm run migrate`
before starting the API.

`npm run migrate` applies reviewed, forward-only SQL files in
`impig-api/database/migrations/`. The included migration adds a unique
product-code/name index and will fail if duplicate pairs need cleanup. Review
and back up the database before applying it. Set `DB_ADMIN_USER` and
`DB_ADMIN_PASSWORD` to a database account with permission to create the
migration tracker and alter the product table; otherwise the migration command
uses `DB_USER` and `DB_PASSWORD`. The baseline migration creates the database when it is missing and creates
the full business schema, lookup tables, and lookup rows. `npm run accounts`
creates only missing predefined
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
employee ID for time-in/time-out. It requires the private `KIOSK_KEY` access
code and issues a one-hour kiosk session; failed unlock attempts are rate
limited. Its daily log contains only active employees with a time-in record
today, showing their names, IDs, and today's attendance times; it does not
expose contact or account data. Keep the access code private and use the kiosk
only at a physically guarded station. Administrative attendance changes
remain authenticated.

Attendance is split into AM and PM sessions: punches before noon are assigned
to AM and noon or later to PM. New clock-ins at or after the scheduled shift
end are rejected. Early clock-ins and clock-outs retain their actual times;
missing clock-outs are not fabricated. Regular-hour caps, missed-punch display,
and optional per-shift overtime approval are handled by the frontend DTR.

## Authentication and hosting

`AUTH_MODE` chooses how a signed-in browser proves who it is:

- `cookie` (default): login sets an httpOnly `impig_session` cookie. Page scripts can never read it, so an
  injected script cannot steal the session. Cookie requests that change data must come from an origin listed
  in `CLIENT_ORIGIN` (CSRF protection). Use this on localhost and whenever the website and API share one
  registrable domain, for example `app.example.com` and `api.example.com`.
- `token`: login returns a token that the website keeps and sends as a Bearer header. Use this when the website
  and API are on different sites (GitHub Pages + Render), because Safari/iOS blocks cross-site cookies and
  `COOKIE_SAMESITE=none` would not sign those users in. `render.yaml` ships with `token` for this reason.

Both modes check on every request that the account is still active and still has the same role, and
`POST /api/auth/logout` clears the cookie.

## Code layout

`src/routes/index.js` mounts one router per area (kiosk, bootstrap, products, employees, attendance, requests,
cash flow, sales). Business rules live in `src/services/` (for example `salesService.js` and
`requestApproval.js`), shared helpers in `src/lib/`. Money is calculated in whole centavos
(`src/lib/money.js`) so totals are exact. Sales lock product rows in ascending id order and re-check stock on the
update, so concurrent sales cannot oversell or deadlock.

`GET /api/bootstrap` returns the last 90 days of sales, cash flow and decided requests (pending requests are
always included). Older ledger history is paged with `GET /api/cash-flow?before=YYYY-MM-DD[&beforeId=n]`.
Tests in `tests/` run the real Express app against an in-memory fake database, so `npm test` needs no MySQL.

Set the React build variable `VITE_API_URL` to the API base URL (including
`/api`); it defaults to `http://localhost:3001/api`.
